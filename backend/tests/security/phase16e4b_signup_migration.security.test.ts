import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { app } from '../../src/app/app';
import { dispatchJson } from '../support/dispatchJson';

const unexpectedStorage = vi.hoisted(() => vi.fn(() => {
  throw new Error('Demo identity checks should not query billing or organization storage');
}));

vi.mock('../../src/database/supabase', () => {
  const client = {
    from: unexpectedStorage,
    rpc: unexpectedStorage,
    auth: {
      getUser: async () => ({
        data: { user: { id: 'demo-fixture', email: 'demo@sweatfix.com', app_metadata: {} } },
        error: null,
      }),
    },
  };
  return { supabase: client, supabaseAdmin: client, createUserClient: () => client };
});

const migrations = path.join(__dirname, '../../supabase/migrations');
const filename = 'phase_16e4b_signup_subscription_removal.sql';
const sql = readFileSync(path.join(migrations, filename), 'utf8');
const phase11 = readFileSync(path.join(migrations, 'phase_11_prelaunch_hardening.sql'), 'utf8');
const previousBody = phase11.match(
  /CREATE OR REPLACE FUNCTION public\.handle_new_user\(\)\s+RETURNS trigger AS \$\$([\s\S]*?)\$\$/i,
)?.[1];
const body = sql.match(/\$signup\$([\s\S]*?)\$signup\$/)?.[1];
const stripComments = (text: string) => text.replace(/--[^\n]*/g, '');
const compact = (text: string) => stripComments(text).replace(/\s+/g, ' ').trim();

describe('Phase 16E-4B static SQL contract (source inspection only)', () => {
  it('has a unique migration ID ordered after Phase 11 and Phase 16B', () => {
    const files = readdirSync(migrations).filter(name => name.endsWith('.sql')).sort();
    expect(files.filter(name => /^phase_16e4b(?:_|\.sql)/.test(name))).toEqual([filename]);
    for (const predecessor of ['phase_11_prelaunch_hardening.sql', 'phase_16b_core_mvp.sql']) {
      expect(files).toContain(predecessor);
      expect(files.indexOf(filename)).toBeGreaterThan(files.indexOf(predecessor));
    }
  });

  it('pins the exact hardened Phase 11 predecessor body', () => {
    expect(previousBody).toBeDefined();
    const digest = createHash('md5').update(previousBody!.replace(/\r/g, ''), 'utf8').digest('hex');
    expect(compact(sql)).toContain(
      "pg_catalog.md5(pg_catalog.replace(predecessor.prosrc, pg_catalog.chr(13), '')) <> '" + digest + "'",
    );
    expect(previousBody!.match(/INSERT INTO public\.subscriptions/g)).toHaveLength(2);
  });

  it('keeps the exact Phase 11 personal writes and return for ordinary and demo users', () => {
    const personalWrites = previousBody!.split('-- 2. Subscription & Trial Provisioning')[0];
    expect(compact(body!)).toBe(compact(personalWrites + 'RETURN NEW;\nEND;'));
    expect([...body!.matchAll(/INSERT INTO public\.(\w+)/g)].map(([, table]) => table)).toEqual([
      'profiles', 'v2_fitness_profiles', 'user_preferences', 'member_settings',
    ]);
    expect(body!.match(/ON CONFLICT \(id\) DO NOTHING/g)).toHaveLength(4);
    expect(body).not.toMatch(/\bIF\b|demo@|trialing|subscriptions/i);
  });

  it('defines an in-place replacement with the expected security attributes and catalog guards', () => {
    expect(compact(sql)).toContain(
      'CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS %L',
    );
    expect(sql).toContain("ARRAY['search_path=pg_catalog, pg_temp']");
    expect(sql).toContain('pg_catalog.aclexplode');
    expect(sql).toContain('acl.grantee <> ALL (approved_roles)');
    for (const role of ['anon', 'authenticated']) {
      expect(sql).toContain("has_function_privilege('" + role + "', signup_oid, 'EXECUTE')");
    }
    for (const role of ['supabase_auth_admin', 'service_role', 'postgres']) {
      expect(sql).toContain("'" + role + "'::pg_catalog.regrole");
    }
    expect(sql).toContain('replacement.prosrc IS DISTINCT FROM signup_body');
    expect(sql).toContain("(pg_catalog.to_jsonb(predecessor) - 'prosrc')");
    expect(sql).toContain('auth_trigger.tgfoid <> signup_oid');
    expect(sql).toContain('auth_trigger.tgtype <> 5');
    expect(sql).toContain("auth_trigger.tgenabled <> 'O'");
    expect(sql).toContain('to_jsonb(trigger_after) IS DISTINCT FROM pg_catalog.to_jsonb(auth_trigger)');
  });

  it('has no top-level DML, trigger DDL, owner changes, or privilege writes', () => {
    expect(body).toBeDefined();
    const wrapper = stripComments(sql.replace(body!, ''));
    expect(wrapper).not.toMatch(/\b(?:INSERT\s+INTO|UPDATE\s+(?:ONLY\s+)?public\.|DELETE\s+FROM|TRUNCATE|DROP|ALTER|GRANT|REVOKE)\b/i);
    expect(wrapper).not.toMatch(/\bCREATE\s+(?:CONSTRAINT\s+)?TRIGGER\b/i);
    expect(stripComments(sql)).not.toMatch(/\b(?:subscriptions|invoices|payment_events|consumer_checkouts|consumer_payment_reversals|consumer_processed_refunds|consumer_payment_disputes|consumer_reversal_review_audit|consumer_reversal_reviews|organization_members)\b/i);
    expect(wrapper.match(/\bEXECUTE pg_catalog\.format\b/g)).toHaveLength(1);
  });
});

describe('Demo identity behavior without a subscription row (in-process fixtures)', () => {
  const demo = 'Bearer demo-fixture';
  const dispatch = dispatchJson.bind(undefined, app);
  const fetchGuard = vi.fn(() => { throw new Error('Unexpected provider request'); });

  beforeEach(() => {
    unexpectedStorage.mockClear();
    fetchGuard.mockClear();
    vi.stubGlobal('fetch', fetchGuard);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it.each(['mvp_free', 'subscription'])('retires demo billing status in %s mode', async (mode) => {
    vi.stubEnv('STRIVA_PRODUCT_MODE', mode);
    const status = await dispatch('GET', '/api/v1/billing/status', demo);
    expect(status).toMatchObject({ status: 410, body: { success: false, error: { code: 'BILLING_RETIRED' } } });
    expect(unexpectedStorage).not.toHaveBeenCalled();
    expect(fetchGuard).not.toHaveBeenCalled();
  });

  it.each(['mvp_free', 'subscription'])('blocks demo checkout before any provider call in %s mode', async (mode) => {
    vi.stubEnv('STRIVA_PRODUCT_MODE', mode);
    const checkout = await dispatch('POST', '/api/v1/billing/razorpay/checkout', demo, { tier: 'pro', interval: 'monthly' });
    expect(checkout).toMatchObject({ status: 410, body: { success: false, error: { code: 'BILLING_RETIRED' } } });
    expect(unexpectedStorage).not.toHaveBeenCalled();
    expect(fetchGuard).not.toHaveBeenCalled();
  });

  it('offers no organization-create route and rejects demo staff intake before storage access', async () => {
    vi.stubEnv('STRIVA_PRODUCT_MODE', 'mvp_free');
    const creation = await dispatch('POST', '/api/v1/organizations', demo, { name: 'Fixture organization' });
    expect(creation.status).toBe(404);
    const invitation = await dispatch('POST', '/api/v1/organizations/invitations/accept', demo, { token: 'fixture-invitation' });
    expect(invitation.status).toBe(403);
    expect(invitation.body).toMatchObject({
      success: false,
      error: { code: 'FORBIDDEN_ERROR', message: 'You do not have permission to perform this action.' },
    });
    expect(unexpectedStorage).not.toHaveBeenCalled();
    expect(fetchGuard).not.toHaveBeenCalled();
  });
});
