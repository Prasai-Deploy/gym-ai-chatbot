import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const target = process.env.PHASE15A_DATABASE_URL;
const migrations = resolve(__dirname, '../../supabase/migrations');

const orgA = '6f55a02d-9820-4a7d-808c-e27e7b3942c0';
const orgB = '6f55a02d-9820-4a7d-808c-e27e7b3942c1';
const member = '6f55a02d-9820-4a7d-808c-e27e7b3942d0';
const owner = '6f55a02d-9820-4a7d-808c-e27e7b3942d1';
const manager = '6f55a02d-9820-4a7d-808c-e27e7b3942d2';
const suspended = '6f55a02d-9820-4a7d-808c-e27e7b3942d3';
const admin = '6f55a02d-9820-4a7d-808c-e27e7b3942d4';
const legacyStaff = '6f55a02d-9820-4a7d-808c-e27e7b3942d5';
const advisor = '6f55a02d-9820-4a7d-808c-e27e7b3942e0';

describe.skipIf(!target)('Phase 15A authorization in disposable PostgreSQL', () => {
  let client: Client;

  beforeAll(async () => {
    const url = new URL(target!);
    if (!['localhost', '127.0.0.1'].includes(url.hostname) || url.pathname !== '/striva_phase15a_test' || url.search) {
      throw new Error('Use a fresh local database named striva_phase15a_test');
    }
    client = new Client({ connectionString: target, connectionTimeoutMillis: 3000 });
    await client.connect();
    const existing = await client.query("SELECT to_regclass('public.organizations') AS organizations, to_regclass('auth.users') AS users");
    expect(existing.rows[0]).toEqual({ organizations: null, users: null });

    await client.query(`
      CREATE ROLE anon NOLOGIN;
      CREATE ROLE authenticated NOLOGIN;
      CREATE ROLE service_role NOLOGIN BYPASSRLS;
      CREATE SCHEMA auth;
      CREATE TABLE auth.users (
        id uuid PRIMARY KEY,
        email text,
        raw_app_meta_data jsonb,
        raw_user_meta_data jsonb
      );
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
      $$ SELECT (nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'sub')::uuid $$;
      GRANT USAGE ON SCHEMA auth TO anon, authenticated;
      CREATE TABLE public.profiles (id uuid PRIMARY KEY REFERENCES auth.users(id));
      CREATE FUNCTION public.update_modified_column() RETURNS trigger LANGUAGE plpgsql AS
      $$ BEGIN NEW.updated_at = now(); RETURN NEW; END $$;
    `);

    for (const name of [
      '008_multi_tenant_saas_foundation.sql',
      'phase_4f_ai_runtime.sql',
      'phase_7a_billing.sql',
      'phase_8b_organization_staff_foundation.sql',
      'phase_8h_organization_billing.sql',
      'phase_8j_b2b_trinetra.sql',
      'phase_9a_rls_recursion_fix.sql',
    ]) {
      await client.query(readFileSync(resolve(migrations, name), 'utf8'));
    }

    // Model the Data API grants and exercise removal of the historical permissive policy.
    await client.query(`
      GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO anon, authenticated;
      CREATE POLICY "Members manage own conversations" ON public.ai_conversations FOR ALL USING (auth.uid() = user_id);
    `);
    await client.query(readFileSync(resolve(migrations, 'phase_15a_authorization_security.sql'), 'utf8'));

    await client.query(`
      INSERT INTO auth.users (id, raw_app_meta_data, raw_user_meta_data) VALUES
        ('${member}', '{}', '{"role":"Platform Super Admin"}'),
        ('${owner}', '{}', '{}'),
        ('${manager}', '{}', '{}'),
        ('${suspended}', '{}', '{}'),
        ('${admin}', '{"role":"Platform Super Admin"}', '{"role":"Member"}'),
        ('${legacyStaff}', '{}', '{}');
      INSERT INTO public.organizations (id, name, slug, owner_id) VALUES
        ('${orgA}', 'Gym A', 'gym-a', '${owner}'),
        ('${orgB}', 'Gym B', 'gym-b', NULL);
      INSERT INTO public.organization_members (organization_id, user_id, role, status) VALUES
        ('${orgA}', '${member}', 'Member', 'active'),
        ('${orgA}', '${manager}', 'gym_manager', 'active'),
        ('${orgA}', '${suspended}', 'Organization Owner', 'suspended'),
        ('${orgB}', '${legacyStaff}', 'Platform Super Admin', 'active');
      INSERT INTO public.organization_staff (organization_id, user_id, role_key)
        VALUES ('${orgA}', '${legacyStaff}', 'owner');
      INSERT INTO public.ai_conversations (id, user_id, organization_id, scope) VALUES
        ('${advisor}', '${member}', '${orgA}', 'organization_advisor');
      INSERT INTO public.ai_messages (conversation_id, role, content)
        VALUES ('${advisor}', 'assistant', 'Legacy advisor row');
      INSERT INTO public.organization_invoices (organization_id, invoice_number) VALUES
        ('${orgA}', 'phase15a-a'), ('${orgB}', 'phase15a-b');
      INSERT INTO public.organization_payment_events (organization_id, event_id, event_type)
        VALUES ('${orgA}', 'phase15a-event', 'fixture');
      INSERT INTO public.subscriptions (user_id, tier, interval, status) VALUES
        ('${member}', 'pro', 'monthly', 'active'), ('${owner}', 'pro', 'monthly', 'active');
    `);
  }, 20_000);

  afterAll(async () => {
    await client?.end();
  });

  async function asUser(userId: string | null, action: () => Promise<void>) {
    await client.query('BEGIN');
    try {
      await client.query(userId ? 'SET LOCAL ROLE authenticated' : 'SET LOCAL ROLE anon');
      await client.query("SELECT set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({ sub: userId, app_metadata: { role: 'Platform Super Admin' } }),
      ]);
      await action();
    } finally {
      await client.query('ROLLBACK');
    }
  }

  const advisorInsert = (userId: string, orgId: string) => client.query(
    "INSERT INTO public.ai_conversations (user_id, organization_id, scope) VALUES ($1, $2, 'organization_advisor') RETURNING id",
    [userId, orgId],
  );

  it.each([member, suspended, legacyStaff])('rejects advisor inserts without an active verified staff role (%s)', async (userId) => {
    await asUser(userId, async () => {
      await expect(advisorInsert(userId, orgA)).rejects.toMatchObject({ code: '42501' });
    });
  });

  it('blocks access and writes to a legacy unauthorized advisor conversation and its messages', async () => {
    await asUser(member, async () => {
      expect((await client.query('SELECT id FROM public.ai_conversations WHERE id = $1', [advisor])).rowCount).toBe(0);
      expect((await client.query('SELECT id FROM public.ai_messages WHERE conversation_id = $1', [advisor])).rowCount).toBe(0);
      expect((await client.query("UPDATE public.ai_conversations SET title = 'changed' WHERE id = $1", [advisor])).rowCount).toBe(0);
      expect((await client.query('DELETE FROM public.ai_conversations WHERE id = $1', [advisor])).rowCount).toBe(0);
      await expect(client.query("INSERT INTO public.ai_messages (conversation_id, role) VALUES ($1, 'user')", [advisor]))
        .rejects.toMatchObject({ code: '42501' });
    });
  });

  it('allows direct owners, active managers and trusted platform admins to use permitted advisor scopes', async () => {
    for (const [userId, orgId] of [[owner, orgA], [manager, orgA], [admin, orgB]]) {
      await asUser(userId, async () => {
        const { rows } = await advisorInsert(userId, orgId);
        const id = rows[0].id;
        expect((await client.query("UPDATE public.ai_conversations SET title = 'renamed' WHERE id = $1", [id])).rowCount).toBe(1);
        expect((await client.query("INSERT INTO public.ai_messages (conversation_id, role) VALUES ($1, 'user') RETURNING id", [id])).rowCount).toBe(1);
        expect((await client.query('DELETE FROM public.ai_conversations WHERE id = $1', [id])).rowCount).toBe(1);
      });
    }
  });

  it('rejects cross-organization inserts and conversation scope or tenant reassignment', async () => {
    await asUser(owner, async () => {
      await expect(advisorInsert(owner, orgB)).rejects.toMatchObject({ code: '42501' });
    });
    await asUser(owner, async () => {
      const { rows } = await advisorInsert(owner, orgA);
      await expect(client.query("UPDATE public.ai_conversations SET organization_id = NULL, scope = 'consumer' WHERE id = $1", [rows[0].id]))
        .rejects.toMatchObject({ code: '42501' });
    });
  });

  it('preserves personal legacy conversations and rejects tenant-tagged consumer writes', async () => {
    await asUser(member, async () => {
      expect((await client.query('INSERT INTO public.ai_conversations (user_id, scope) VALUES ($1, NULL) RETURNING id', [member])).rowCount).toBe(1);
      await expect(client.query("INSERT INTO public.ai_conversations (user_id, organization_id, scope) VALUES ($1, $2, 'consumer')", [member, orgA]))
        .rejects.toMatchObject({ code: '42501' });
    });
  });

  it('prevents managers from promoting their membership or creating a privileged invitation directly', async () => {
    await asUser(manager, async () => {
      await expect(client.query("UPDATE public.organization_members SET role = 'Organization Owner' WHERE user_id = $1", [manager]))
        .rejects.toMatchObject({ code: '42501' });
    });
    await asUser(manager, async () => {
      await expect(client.query(`
        INSERT INTO public.organization_invitations (organization_id, email, token, role_key, expires_at)
        VALUES ($1, 'fixture@example.test', 'fixture-token', 'Organization Owner', now() + interval '1 day')
      `, [orgA])).rejects.toMatchObject({ code: '42501' });
    });
  });

  it('scopes owner financial records and denies the platform aggregate and events', async () => {
    await asUser(owner, async () => {
      const invoices = await client.query('SELECT organization_id FROM public.organization_invoices');
      expect(invoices.rows).toEqual([{ organization_id: orgA }]);
      expect((await client.query('SELECT id FROM public.organization_payment_events')).rowCount).toBe(0);
      await expect(client.query('SELECT * FROM public.get_platform_subscription_counts()'))
        .rejects.toMatchObject({ code: '42501' });
    });
    await asUser(legacyStaff, async () => {
      expect((await client.query('SELECT id FROM public.organization_payment_events')).rowCount).toBe(0);
      expect((await client.query('SELECT id FROM public.organization_invoices')).rowCount).toBe(0);
    });
  });

  it('permits only trusted platform administrators to read aggregate counts', async () => {
    await asUser(null, async () => {
      await expect(client.query('SELECT * FROM public.get_platform_subscription_counts()'))
        .rejects.toMatchObject({ code: '42501' });
    });
    await asUser(admin, async () => {
      expect((await client.query('SELECT * FROM public.get_platform_subscription_counts()')).rows)
        .toEqual([{ tier: 'pro', interval: 'monthly', status: 'active', subscription_count: '2' }]);
      expect((await client.query('SELECT id FROM public.subscriptions')).rowCount).toBe(0);
    });
    await client.query("UPDATE auth.users SET raw_app_meta_data = '{}' WHERE id = $1", [admin]);
    try {
      await asUser(admin, async () => {
        await expect(client.query('SELECT * FROM public.get_platform_subscription_counts()'))
          .rejects.toMatchObject({ code: '42501' });
      });
    } finally {
      await client.query(`UPDATE auth.users SET raw_app_meta_data = '{"role":"Platform Super Admin"}' WHERE id = $1`, [admin]);
    }
  });
});
