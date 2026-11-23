import { readFileSync } from 'node:fs';
import { createHmac, randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { Client } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { EntitlementService } from '../../src/modules/billing/services/EntitlementService';

const target = process.env.PHASE15B_DATABASE_URL;
const migrations = resolve(__dirname, '../../supabase/migrations');
const first = '56da53b0-899b-4f73-8501-44c20068c5d1';
const second = '56da53b0-899b-4f73-8501-44c20068c5d2';
const third = '56da53b0-899b-4f73-8501-44c20068c5d3';
const checkoutId = '56da53b0-899b-4f73-8501-44c20068c5e1';
const secondCheckoutId = '56da53b0-899b-4f73-8501-44c20068c5e2';
const legacyCheckoutId = '56da53b0-899b-4f73-8501-44c20068c5e3';
const providerId = 'sub_Phase15Database1';
const secondProviderId = 'sub_Phase15Database2';
const legacyProviderId = 'sub_Phase15Legacy01';
const monthlyPlan = 'plan_Phase15Monthly1';
const annualPlan = 'plan_Phase15Annual01';
const now = Date.now();
const day = 86_400_000;
const time = (offset: number) => new Date(now + offset).toISOString();
const entitlement = new EntitlementService({} as any);
let client: Client;

async function connect() {
  const database = new Client({ connectionString: target, connectionTimeoutMillis: 3000 });
  await database.connect();
  return database;
}

async function useRole(role: 'anon' | 'authenticated' | 'service_role', userId: string | null, action: () => Promise<void>) {
  await client.query('BEGIN');
  try {
    await client.query(`SET LOCAL ROLE ${role}`);
    await client.query("SELECT set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: userId })]);
    await action();
  } finally {
    await client.query('ROLLBACK');
  }
}

const reserve = (db: Client, id = checkoutId, userId = first, interval = 'monthly') => db.query(
  'SELECT * FROM public.reserve_consumer_checkout($1, $2, $3, $4, $5, $6, $7)',
  [id, userId, interval, interval === 'monthly' ? monthlyPlan : annualPlan,
    interval === 'monthly' ? 79900 : 699900, interval === 'monthly' ? 12 : 5, 'test'],
);

const charge = (suffix: number, amountPaise = 79900, start = -day, end = 30 * day) => ({
  paymentId: `pay_Phase15Database${suffix}`, invoiceId: `inv_Phase15Database${suffix}`,
  amountPaise, currency: 'INR', periodStart: time(start), periodEnd: time(end), paidAt: time(-1000),
});

async function register(id: string, type = 'subscription.charged') {
  await client.query(`
    INSERT INTO public.payment_events (event_id, event_type, status, payload_sha256)
    VALUES ($1, $2, 'PENDING', $1)
  `, [id, type]);
}

const apply = (db: Client, event: string, revision: number, state: string, count: number, occurredAt: string,
  receipt: ReturnType<typeof charge> | null = null, id = checkoutId, endedAt = state === 'cancelled' ? time(-100) : null) => db.query(
  'SELECT public.apply_consumer_billing_event($1, $1, $2, $3, $4, $5, $6, $7, NULL, $8, NULL) AS outcome',
  [event, id, revision, state, count, occurredAt, receipt, endedAt],
);

const subscription = async (userId: string) =>
  (await client.query('SELECT * FROM public.subscriptions WHERE user_id = $1', [userId])).rows[0];
const revision = async (id = checkoutId) =>
  (await client.query('SELECT revision FROM public.consumer_checkouts WHERE id = $1', [id])).rows[0].revision;
const evaluate = (row: any, at = now) => entitlement.evaluateSubscription(JSON.parse(JSON.stringify(row)), { id: row.user_id }, new Date(at));

describe.skipIf(!target)('Real PostgreSQL billing policies and transactions', () => {
  beforeAll(async () => {
    const url = new URL(target!);
    if (!['localhost', '127.0.0.1'].includes(url.hostname) || url.pathname !== '/striva_phase15b_test' || url.search) {
      throw new Error('Use a fresh disposable local database named striva_phase15b_test');
    }
    client = await connect();
    const existing = await client.query("SELECT to_regclass('auth.users') AS users, to_regclass('public.subscriptions') AS subscriptions");
    expect(existing.rows[0]).toEqual({ users: null, subscriptions: null });
    await client.query(`
      CREATE ROLE anon NOLOGIN;
      CREATE ROLE authenticated NOLOGIN;
      CREATE ROLE service_role NOLOGIN BYPASSRLS;
      CREATE ROLE supabase_auth_admin NOLOGIN;
      CREATE SCHEMA auth;
      CREATE TABLE auth.users (id uuid PRIMARY KEY, email text, raw_user_meta_data jsonb, raw_app_meta_data jsonb);
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
      $$ SELECT (nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'sub')::uuid $$;
      GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
      CREATE TABLE public.profiles (id uuid PRIMARY KEY REFERENCES auth.users(id), email text, full_name text, avatar_url text, organization_id uuid);
      CREATE TABLE public.v2_fitness_profiles (id uuid PRIMARY KEY);
      CREATE TABLE public.user_preferences (id uuid PRIMARY KEY);
      CREATE TABLE public.member_settings (id uuid PRIMARY KEY);
      CREATE TABLE public.organizations (id uuid PRIMARY KEY, owner_id uuid);
      CREATE TABLE public.organization_members (organization_id uuid, user_id uuid);
      CREATE FUNCTION public.update_modified_column() RETURNS trigger LANGUAGE plpgsql AS
      $$ BEGIN NEW.updated_at = now(); RETURN NEW; END $$;
    `);
    for (const file of ['phase_7a_billing.sql', 'phase_7b_trial_foundation.sql', 'phase_11_prelaunch_hardening.sql']) {
      await client.query(readFileSync(resolve(migrations, file), 'utf8'));
    }
    await client.query('GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO anon, authenticated, service_role');
    await client.query(readFileSync(resolve(migrations, 'phase_15b_consumer_billing_integrity.sql'), 'utf8'));
    await client.query(`INSERT INTO public.payment_events (event_id, event_type, status, payload_sha256, outcome, processed_at) VALUES
      ('legacy-refund', 'refund.processed', 'PROCESSED', 'legacy-refund', 'UNHANDLED_EVENT', now()),
      ('legacy-cancel', 'subscription.cancelled', 'PROCESSED', 'legacy-cancel', 'APPLIED', now())`);
    await client.query(readFileSync(resolve(migrations, 'phase_15c1_billing_state_corrections.sql'), 'utf8'));
    for (const user of [first, second, third]) {
      await client.query("INSERT INTO auth.users VALUES ($1, 'fixture@example.test', '{}')", [user]);
    }
    await client.query("INSERT INTO public.invoices (user_id, amount_paid, currency) VALUES ($1, 799, 'INR'), ($2, 6999, 'INR')", [first, second]);
  }, 20_000);

  afterAll(async () => {
    await client?.end();
  });

  it('provisions a single authoritative trial and enforces the exact end', async () => {
    const row = await subscription(first);
    expect(row.status).toBe('trialing');
    const cutoff = row.trial_ends_at.getTime();
    expect(cutoff - row.trial_started_at.getTime()).toBe(14 * day);
    expect(evaluate(row, cutoff - 1).hasAccess).toBe(true);
    expect(evaluate(row, cutoff).hasAccess).toBe(false);
    await client.query("UPDATE auth.users SET raw_user_meta_data = '{\"role\":\"admin\"}' WHERE id = $1", [first]);
    expect((await subscription(first)).trial_ends_at.getTime()).toBe(cutoff);
    expect((await client.query('SELECT id FROM public.subscriptions WHERE user_id = $1', [first])).rowCount).toBe(1);
  });

  it('restricts authenticated reads to own rows and denies consumer writes', async () => {
    await useRole('authenticated', first, async () => {
      expect((await client.query('SELECT user_id FROM public.subscriptions')).rows).toEqual([{ user_id: first }]);
      expect((await client.query('SELECT user_id FROM public.invoices')).rows).toEqual([{ user_id: first }]);
      await expect(client.query("UPDATE public.subscriptions SET status = 'active' WHERE user_id = $1", [first]))
        .rejects.toMatchObject({ code: '42501' });
    });
    for (const table of ['invoices', 'payment_events', 'consumer_checkouts']) {
      await useRole('authenticated', first, async () => {
        await expect(client.query(`INSERT INTO public.${table} DEFAULT VALUES`)).rejects.toMatchObject({ code: '42501' });
      });
    }
    await useRole('authenticated', first, async () => {
      await expect(reserve(client)).rejects.toMatchObject({ code: '42501' });
    });
    await useRole('authenticated', first, async () => {
      await expect(apply(client, 'fabricated', 0, 'active', 1, time(0), charge(1)))
        .rejects.toMatchObject({ code: '42501' });
    });
  });

  it('denies anonymous reads of owned records and writes to payment state', async () => {
    await useRole('anon', null, async () => {
      expect((await client.query('SELECT id FROM public.subscriptions')).rowCount).toBe(0);
      expect((await client.query('SELECT id FROM public.invoices')).rowCount).toBe(0);
      await expect(client.query('SELECT id FROM public.payment_events')).rejects.toMatchObject({ code: '42501' });
    });
    await useRole('anon', null, async () => {
      await expect(client.query('UPDATE public.invoices SET amount_paid = 1')).rejects.toMatchObject({ code: '42501' });
    });
  });

  it('serializes concurrent checkout reservation and service-role event delivery', async () => {
    const [a, b] = await Promise.all([connect(), connect()]);
    try {
      await a.query('SET ROLE service_role');
      await b.query('SET ROLE service_role');
      const [one, two] = await Promise.all([reserve(a), reserve(b, '56da53b0-899b-4f73-8501-44c20068c5f1')]);
      expect(one.rows[0].id).toBe(two.rows[0].id);
      // Keep a stable fixture ID regardless of which reservation won the race.
      await a.query('UPDATE public.consumer_checkouts SET id = $1 WHERE user_id = $2', [checkoutId, first]);
      await a.query("UPDATE public.consumer_checkouts SET state = 'open', provider_subscription_id = $1 WHERE id = $2", [providerId, checkoutId]);
      await register('concurrent-charge');
      const outcomes = await Promise.all([
        apply(a, 'concurrent-charge', 0, 'active', 1, time(0), charge(1)),
        apply(b, 'concurrent-charge', 0, 'active', 1, time(0), charge(1)),
      ]);
      expect(outcomes.map((result) => result.rows[0].outcome).sort()).toEqual(['APPLIED', 'DUPLICATE']);
      expect((await subscription(first)).razorpay_payment_id).toBe(charge(1).paymentId);
      expect((await client.query('SELECT id FROM public.invoices WHERE razorpay_payment_id = $1', [charge(1).paymentId])).rowCount).toBe(1);
      expect(evaluate(await subscription(first)).hasAccess).toBe(true);
    } finally {
      await Promise.all([a.end(), b.end()]);
    }
  });

  it('rolls back invoice, subscription and event success when an update fails, then safely retries', async () => {
    const before = await subscription(first);
    await register('retry-renewal');
    await client.query(`
      CREATE FUNCTION public.fail_fixture_paid_update() RETURNS trigger LANGUAGE plpgsql AS
      $$ BEGIN RAISE EXCEPTION 'fixture write failure'; END $$;
      CREATE TRIGGER fail_fixture_paid_update BEFORE UPDATE ON public.subscriptions
      FOR EACH ROW EXECUTE FUNCTION public.fail_fixture_paid_update();
    `);
    try {
      await expect(apply(client, 'retry-renewal', await revision(), 'active', 2, time(1000), charge(2, 79900, 30 * day, 61 * day)))
        .rejects.toMatchObject({ code: 'P0001' });
      expect((await client.query('SELECT status FROM public.payment_events WHERE event_id = $1', ['retry-renewal'])).rows[0].status).toBe('PENDING');
      expect((await client.query('SELECT id FROM public.invoices WHERE razorpay_payment_id = $1', [charge(2).paymentId])).rowCount).toBe(0);
      expect((await subscription(first)).current_period_end).toEqual(before.current_period_end);
    } finally {
      await client.query('DROP TRIGGER fail_fixture_paid_update ON public.subscriptions');
    }
    await client.query("UPDATE public.payment_events SET status = 'FAILED' WHERE event_id = 'retry-renewal'");
    expect((await apply(client, 'retry-renewal', await revision(), 'active', 2, time(1000), charge(2, 79900, 30 * day, 61 * day))).rows[0].outcome).toBe('APPLIED');
    const updated = await subscription(first);
    expect(updated.current_period_end.toISOString()).toBe(time(61 * day));
    expect(updated.trial_ends_at).toEqual(before.trial_ends_at);
    expect(evaluate(updated, now).hasAccess).toBe(true);
    expect(evaluate(updated, now + 61 * day).hasAccess).toBe(false);
  });

  it('rejects concurrent stale snapshots and keeps late failed events from regressing a paid renewal', async () => {
    const current = await revision();
    await register('pause-newer');
    await register('pending-older');
    await apply(client, 'pause-newer', current, 'paused', 2, time(3000));
    await expect(apply(client, 'pending-older', current, 'pending', 1, time(2000))).rejects.toMatchObject({ code: '40001' });
    await apply(client, 'pending-older', await revision(), 'pending', 2, time(2000));
    expect((await subscription(first)).razorpay_state).toBe('paused');

    await register('resume-newer');
    await apply(client, 'resume-newer', await revision(), 'active', 2, time(4000));
    expect((await subscription(first)).status).toBe('active');
    await register('duplicate-receipt-mismatch');
    await expect(apply(client, 'duplicate-receipt-mismatch', await revision(), 'active', 2, time(5000),
      charge(2, 79900, 30 * day, 150 * day))).rejects.toMatchObject({ code: '23514' });
    expect((await subscription(first)).current_period_end.toISOString()).toBe(time(61 * day));
  });

  it('commits a verified annual payment and rejects reuse of a payment ID across accounts', async () => {
    await reserve(client, secondCheckoutId, second, 'yearly');
    await client.query("UPDATE public.consumer_checkouts SET state = 'open', provider_subscription_id = $1 WHERE id = $2", [secondProviderId, secondCheckoutId]);
    await register('annual-replay');
    const annual = charge(3, 699900, -day, 365 * day);
    await expect(apply(client, 'annual-replay', 0, 'active', 1, time(0), { ...annual, paymentId: charge(1).paymentId }, secondCheckoutId))
      .rejects.toMatchObject({ code: '23505' });
    expect((await subscription(second)).status).toBe('trialing');
    await register('annual-payment');
    await apply(client, 'annual-payment', 0, 'active', 1, time(0), annual, secondCheckoutId);
    const row = await subscription(second);
    expect(row.interval).toBe('yearly');
    expect(evaluate(row, now + 365 * day - 1).hasAccess).toBe(true);
    expect(evaluate(row, now + 365 * day).hasAccess).toBe(false);

    await register('annual-renewal');
    const renewal = { ...charge(5, 699900, 365 * day, 730 * day), paidAt: time(365 * day) };
    await apply(client, 'annual-renewal', await revision(secondCheckoutId), 'active', 2, time(365 * day), renewal, secondCheckoutId);
    const renewed = await subscription(second);
    expect(evaluate(renewed, now + 365 * day).hasAccess).toBe(true);
    expect(evaluate(renewed, now + 730 * day).hasAccess).toBe(false);
    expect(renewed.trial_ends_at).toEqual(row.trial_ends_at);
  });

  it('grants only verified paid coverage and applies exact grace, halt, cancellation and expiry cutoffs', async () => {
    const finish = now + 61 * day;
    let row = await subscription(first);
    const noProof = { ...row, verified_paid_at: null };
    for (const status of ['active', 'past_due', 'canceled']) {
      expect(evaluate({ ...noProof, status, cancel_at_period_end: true }).hasAccess).toBe(false);
    }
    expect(evaluate({ ...row, tier: 'free' }).hasAccess).toBe(false);
    await register('pending-newer');
    await apply(client, 'pending-newer', await revision(), 'pending', 2, time(6000));
    row = await subscription(first);
    expect(evaluate(row, finish + 3 * day - 1).state).toBe('GRACE_PERIOD');
    expect(evaluate(row, finish + 3 * day).hasAccess).toBe(false);

    await register('halt-newer');
    await apply(client, 'halt-newer', await revision(), 'halted', 2, time(7000));
    row = await subscription(first);
    expect(evaluate(row, finish - 1).hasAccess).toBe(true);
    expect(evaluate(row, finish).hasAccess).toBe(false);

    await client.query('UPDATE public.subscriptions SET cancel_at_period_end = true WHERE user_id = $1', [first]);
    expect(evaluate(await subscription(first), finish - 1)).toMatchObject({ state: 'CANCELLED', hasAccess: true });
    await register('cancellation');
    await apply(client, 'cancellation', await revision(), 'cancelled', 2, time(8000));
    row = await subscription(first);
    expect(row.cancel_at_period_end).toBe(false);
    expect(evaluate(row, now - 101).hasAccess).toBe(true);
    expect(evaluate(row, now - 100)).toMatchObject({ state: 'CANCELLED', hasAccess: false });
    expect(evaluate(row, finish).hasAccess).toBe(false);
    await register('stale-terminal-reopen');
    await apply(client, 'stale-terminal-reopen', await revision(), 'active', 2, time(9000));
    expect((await subscription(first)).razorpay_state).toBe('cancelled');

    await register('provider-expired');
    await apply(client, 'provider-expired', await revision(secondCheckoutId), 'expired', 2, time(730 * day), null, secondCheckoutId);
    expect(evaluate(await subscription(second)).hasAccess).toBe(false);
  });

  it('reconciles a legacy subscription only through the matching stored ownership binding', async () => {
    const sql = 'SELECT * FROM public.bind_legacy_consumer_checkout($1, $2, $3, $4, $5, $6, $7)';
    await client.query("UPDATE public.subscriptions SET tier = 'pro', status = 'active', razorpay_subscription_id = $1 WHERE user_id = $2", [legacyProviderId, third]);
    expect(evaluate(await subscription(third)).hasAccess).toBe(false);
    await expect(client.query(sql, [legacyCheckoutId, first, legacyProviderId, monthlyPlan, 79900, 12, 'test']))
      .rejects.toMatchObject({ code: 'P0002' });
    expect((await client.query(sql, [legacyCheckoutId, third, legacyProviderId, monthlyPlan, 79900, 12, 'test'])).rows[0].user_id).toBe(third);
    await register('legacy-reconciled');
    await apply(client, 'legacy-reconciled', 0, 'active', 1, time(0), charge(4), legacyCheckoutId);
    expect(evaluate(await subscription(third)).hasAccess).toBe(true);
  });

  it('retries a signed cancellation on the mounted route when the real PostgreSQL transaction cannot apply it', async () => {
    const origin = 'http://phase15c1-fixture.test';
    const account = 'acc_Phase15Fixture1';
    const secret = 'webhook-fixture-only';
    const eventId = `razorpay:test:${account}:event_cancel_stale`;
    const endedAt = Math.floor(now / 1000);
    const raw = JSON.stringify({
      entity: 'event', account_id: account, event: 'subscription.cancelled', created_at: Math.floor(now / 1000) + 1,
      payload: { subscription: { entity: { id: legacyProviderId, status: 'cancelled', ended_at: endedAt } } },
    });
    const signature = createHmac('sha256', secret).update(raw).digest('hex');
    const provider = { id: legacyProviderId, status: 'active', plan_id: monthlyPlan, paid_count: 1, total_count: 12, quantity: 1, ended_at: null as number | null };
    const event = async () => (await client.query('SELECT status, outcome FROM public.payment_events WHERE event_id = $1', [eventId])).rows[0];
    const invoices = async () => (await client.query('SELECT * FROM public.invoices WHERE user_id = $1 ORDER BY id', [third])).rows;
    const receipts = await invoices();
    const beforeRevision = await revision(legacyCheckoutId);
    await client.query('UPDATE public.subscriptions SET cancel_at_period_end = true WHERE user_id = $1', [third]);
    for (const [key, value] of Object.entries({
      SUPABASE_URL: origin, SUPABASE_ANON_KEY: 'anon-fixture', SUPABASE_SERVICE_ROLE_KEY: 'service-fixture',
      RAZORPAY_MODE: 'test', RAZORPAY_KEY_ID: 'rzp_test_fixture', RAZORPAY_KEY_SECRET: 'checkout-fixture-only',
      RAZORPAY_WEBHOOK_SECRET: secret, RAZORPAY_ACCOUNT_ID: account,
    })) vi.stubEnv(key, value);

    // Only the provider transport and the PostgREST HTTP adapter are fixtures.
    // The billing RPC, locks, event rows, invoices and subscription are real PostgreSQL.
    const db = await connect();
    await db.query('SET ROLE service_role');
    const json = (value: unknown, status = 200) => Response.json(value, { status });
    vi.stubGlobal('fetch', async (input: string | URL, init?: RequestInit) => {
      const url = new URL(input);
      if (url.href === `https://api.razorpay.com/v1/subscriptions/${legacyProviderId}`) return json(provider);
      if (url.origin !== origin) throw new Error('Unexpected external request');
      const method = init?.method ?? 'GET';
      const body = init?.body ? JSON.parse(String(init.body)) : null;
      const resource = url.pathname.replace('/rest/v1/', '');
      if (resource === 'consumer_checkouts' && method === 'GET') {
        return json((await db.query('SELECT * FROM public.consumer_checkouts WHERE provider_subscription_id = $1', [legacyProviderId])).rows);
      }
      if (resource === 'payment_events' && method === 'POST') {
        await db.query(`INSERT INTO public.payment_events (event_id, event_type, payload_sha256, payload, status)
          VALUES ($1, $2, $3, $4, $5) ON CONFLICT (event_id) DO NOTHING`,
        [body.event_id, body.event_type, body.payload_sha256, body.payload, body.status]);
        return json([]);
      }
      if (resource === 'payment_events' && method === 'GET') {
        return json((await db.query('SELECT * FROM public.payment_events WHERE event_id = $1', [eventId])).rows[0]);
      }
      if (resource === 'payment_events' && method === 'PATCH') {
        await db.query(`UPDATE public.payment_events SET status = $1, error_message = $2
          WHERE event_id = $3 AND status NOT IN ('PROCESSED', 'REVIEW_REQUIRED')`, [body.status, body.error_message, eventId]);
        return json([]);
      }
      if (resource === 'rpc/apply_consumer_billing_event') {
        try {
          const { rows } = await db.query('SELECT public.apply_consumer_billing_event($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) AS outcome', [
            body.p_event_id, body.p_payload_sha256, body.p_checkout_id, body.p_revision, body.p_provider_state,
            body.p_paid_count, body.p_event_at, body.p_charge, body.p_ignore_reason, body.p_provider_ended_at, body.p_signed_state,
          ]);
          return json(rows[0].outcome);
        } catch (error) {
          return json({ code: (error as { code?: string }).code, message: 'Billing transaction rejected' }, 400);
        }
      }
      throw new Error('Unexpected database request');
    });
    try {
      const { app } = await import('../../src/app/app');
      const deliver = () => request(app).post('/api/v1/billing/webhook/razorpay').set('Content-Type', 'application/json')
        .set('x-razorpay-event-id', 'event_cancel_stale').set('x-razorpay-signature', signature).send(raw);
      expect((await deliver()).status).toBe(503);
      expect(await event()).toMatchObject({ status: 'FAILED', outcome: null });
      expect(await revision(legacyCheckoutId)).toBe(beforeRevision);
      expect(evaluate(await subscription(third)).hasAccess).toBe(true);
      provider.status = 'cancelled';
      expect((await deliver()).status).toBe(503);
      provider.ended_at = endedAt - 1;
      expect((await deliver()).status).toBe(503);
      provider.ended_at = endedAt + 3600;
      expect((await deliver()).status).toBe(503);
      provider.ended_at = endedAt;
      const applied = await deliver();
      expect(applied.status).toBe(200);
      expect(applied.body.processed).toBe(true);
      expect((await deliver()).body).toMatchObject({ processed: false, reason: 'DUPLICATE' });
      expect(await event()).toMatchObject({ status: 'PROCESSED', outcome: 'APPLIED' });
      const row = await subscription(third);
      expect(row).toMatchObject({ razorpay_state: 'cancelled', cancel_at_period_end: false, razorpay_ended_at: new Date(endedAt * 1000) });
      expect(evaluate(row, endedAt * 1000 - 1).hasAccess).toBe(true);
      expect(evaluate(row, endedAt * 1000).hasAccess).toBe(false);
      expect(await invoices()).toEqual(receipts);
    } finally {
      await db.end();
      vi.unstubAllEnvs();
      vi.unstubAllGlobals();
    }
  });

  it('rejects conflicting halt, pause, resume, pending and completion snapshots and records superseded events distinctly', async () => {
    // A separate current checkout whose latest provider event is after the original charge.
    const id = '56da53b0-899b-4f73-8501-44c20068c5e4';
    const user = '56da53b0-899b-4f73-8501-44c20068c5d4';
    await client.query("INSERT INTO auth.users VALUES ($1, 'fixture@example.test', '{}')", [user]);
    await reserve(client, id, user);
    await client.query("UPDATE public.consumer_checkouts SET state = 'open', provider_subscription_id = 'sub_Phase15Database4' WHERE id = $1", [id]);
    await register('transition-charge');
    await apply(client, 'transition-charge', 0, 'active', 1, time(0), charge(8), id);
    await register('halt-before-generic-snapshot', 'subscription.halted');
    await expect(apply(client, 'halt-before-generic-snapshot', await revision(id), 'active', 1, time(-500), null, id))
      .rejects.toMatchObject({ code: 'P1501' });
    for (const [event, stale, confirmed] of [
      ['halted', 'active', 'halted'], ['paused', 'halted', 'paused'], ['resumed', 'paused', 'active'],
      ['pending', 'active', 'pending'], ['completed', 'pending', 'completed'],
    ]) {
      const eventId = `transition-${event}`;
      await register(eventId, `subscription.${event}`);
      const rev = await revision(id);
      await expect(apply(client, eventId, rev, stale, 1, time(1000), null, id)).rejects.toMatchObject({ code: 'P1501' });
      expect(await revision(id)).toBe(rev);
      expect((await apply(client, eventId, rev, confirmed, 1, time(1000), null, id)).rows[0].outcome).toBe('APPLIED');
    }
    await register('late-pause', 'subscription.paused');
    expect((await apply(client, 'late-pause', await revision(id), 'completed', 1, time(500), null, id)).rows[0].outcome).toBe('SUPERSEDED');
    await register('invalid-ended-at', 'subscription.cancelled');
    const invalidCutoff = time(day);
    await expect(apply(client, 'invalid-ended-at', await revision(checkoutId), 'cancelled', 2, time(10_000), null, checkoutId, invalidCutoff))
      .rejects.toMatchObject({ code: 'P1501' });
  });

  it('migrates previously ignored reversals and cancellation receipts and keeps duplicate reversals under review', async () => {
    expect((await client.query("SELECT event_id, status, outcome FROM public.payment_events WHERE event_id IN ('legacy-cancel','legacy-refund') ORDER BY event_id")).rows).toEqual([
      { event_id: 'legacy-cancel', status: 'FAILED', outcome: 'CANCELLATION_REPLAY_REQUIRED' },
      { event_id: 'legacy-refund', status: 'REVIEW_REQUIRED', outcome: 'RECONCILIATION_REQUIRED' },
    ]);
    await register('refund-review', 'refund.processed');
    const sql = "SELECT public.apply_consumer_billing_event($1,$1,NULL,NULL,NULL,NULL,NULL,NULL,'RECONCILIATION_REQUIRED',NULL,NULL) AS outcome";
    const [a, b] = await Promise.all([connect(), connect()]);
    try {
      for (const connection of [a, b]) await connection.query('SET ROLE service_role');
      const results = await Promise.all([a.query(sql, ['refund-review']), b.query(sql, ['refund-review'])]);
      expect(results.map(({ rows }) => rows[0].outcome)).toEqual(['RECONCILIATION_REQUIRED', 'RECONCILIATION_REQUIRED']);
      expect((await client.query("SELECT status, processed_at FROM public.payment_events WHERE event_id = 'refund-review'")).rows).toEqual([
        { status: 'REVIEW_REQUIRED', processed_at: null },
      ]);
    } finally {
      await Promise.all([a.end(), b.end()]);
    }
  });

  describe('Phase 15C-2 verified reversals', () => {
    const account = 'acc_Phase15Fixture1';
    const unix = (offset: number) => Math.floor((now + offset) / 1000);
    const cutoff = unix(-8_000);
    const sql = 'SELECT public.apply_consumer_reversal($1,$2,$3,$4,$5,$6) AS outcome';
    let next = 20;

    async function paid(interval = 'monthly') {
      const user = randomUUID();
      const id = randomUUID();
      const provider = `sub_Phase15Reversal${next}`;
      const amount = interval === 'yearly' ? 699900 : 79900;
      const firstCharge = {
        ...charge(next++, amount, -day, day),
        periodStart: new Date(unix(-day) * 1000).toISOString(),
        periodEnd: new Date(unix(day) * 1000).toISOString(),
        paidAt: new Date(unix(-40_000) * 1000).toISOString(),
      };
      await client.query("INSERT INTO auth.users VALUES ($1, 'fixture@example.test', '{}')", [user]);
      await reserve(client, id, user, interval);
      await client.query("UPDATE public.consumer_checkouts SET state = 'open', provider_subscription_id = $1 WHERE id = $2", [provider, id]);
      const renew = async (receipt = { ...charge(next++, amount, day, 30 * day), paidAt: firstCharge.paidAt }) => {
        const event = randomUUID();
        const currentRevision = await revision(id);
        await register(event);
        await apply(client, event, currentRevision, 'active', currentRevision + 1, time(-30_000), receipt, id);
        return receipt;
      };
      await renew(firstCharge);
      return { user, id, provider, firstCharge, renew };
    }

    type Paid = Awaited<ReturnType<typeof paid>>;
    const snapshot = ({ provider, firstCharge: receipt }: Paid, refundedPaise = 0) => ({
      paymentId: receipt.paymentId, invoiceId: receipt.invoiceId, subscriptionId: provider,
      capturedPaise: receipt.amountPaise, refundedPaise, currency: 'INR', paidAt: receipt.paidAt,
      periodStart: receipt.periodStart, periodEnd: receipt.periodEnd,
    });
    const refund = (label: string, amount: number, epoch: number | null, source = 'webhook_created_at') => ({
      id: `rfnd_Phase15${label}`, amount, epoch, source: epoch ? source : null,
    });
    const refunds = (fixture: Paid, ...records: ReturnType<typeof refund>[]) => ({
      ...snapshot(fixture, records.reduce((sum, record) => sum + record.amount, 0)),
      decision: 'REFUND_PROCESSED', refunds: records,
    });
    const dispute = (label: string, status: string, epoch = cutoff, source = 'webhook_created_at') => ({
      id: `disp_Phase15${label}`, amount: 20000, status, epoch, source,
    });
    const disputeEvidence = (fixture: Paid, record: ReturnType<typeof dispute>) => ({
      ...snapshot(fixture), decision: 'DISPUTE_RECORDED', dispute: record,
    });
    async function disputeDelivery(fixture: Paid, record: ReturnType<typeof dispute>) {
      const eventType = record.status === 'open' ? 'created' : record.status;
      const event = await reversal(fixture, `payment.dispute.${eventType}`, record, record.epoch);
      return { event, evidence: disputeEvidence(fixture, record) };
    }
    async function operator() {
      const id = randomUUID();
      await client.query(`INSERT INTO auth.users (id, email, raw_user_meta_data, raw_app_meta_data)
        VALUES ($1,'operator@example.test','{}','{"role":"Platform Super Admin"}')`, [id]);
      return id;
    }
    async function reversal(fixture: Paid, type: string, record: { id: string; amount: number }, epoch: number | null = cutoff) {
      const id = `razorpay:test:${account}:${randomUUID()}`;
      await client.query(`INSERT INTO public.payment_events (event_id, event_type, status, payload_sha256, payload)
        VALUES ($1,$2,'PENDING',$1,$3)`, [id, type, {
        paymentId: fixture.firstCharge.paymentId, reversalId: record.id, amountPaise: record.amount, createdAt: epoch,
      }]);
      return id;
    }
    async function applyReversal(event: string, evidence: object, database = client, operator?: string, dismiss = false) {
      const { rows } = await database.query(sql, [event, event, evidence, operator ?? null, operator ? 'Verified fixture disposition' : null, dismiss]);
      return rows[0].outcome;
    }
    async function coverage(user: string, at: number) {
      let row: any;
      await useRole('authenticated', user, async () => {
        row = (await client.query('SELECT s.*, public.paid_coverage(s) FROM public.subscriptions s WHERE user_id = $1', [user])).rows[0];
      });
      return evaluate(row, at);
    }
    const invoiceHistory = async (user: string) =>
      (await client.query('SELECT * FROM public.invoices WHERE user_id = $1 ORDER BY id', [user])).rows;
    const ledger = async (paymentId: string) =>
      (await client.query('SELECT * FROM public.consumer_payment_reversals WHERE payment_id = $1', [paymentId])).rows[0];
    const queued = async (eventId: string) =>
      (await client.query('SELECT * FROM public.consumer_reversal_reviews WHERE event_id = $1', [eventId])).rows[0];

    beforeAll(async () => {
      await client.query(readFileSync(resolve(migrations, 'phase_15c2_consumer_reversal_policy.sql'), 'utf8'));
    });

    it('uses signed webhooks and fresh Razorpay evidence to revoke and restore access through authenticated HTTP', async () => {
      const fixture = await paid();
      const { firstCharge: charge, user } = fixture;
      const origin = 'http://phase15c1-fixture.test';
      const secret = 'webhook-fixture-only';
      const refundId = 'rfnd_Phase15Mounted';
      const disputeId = 'disp_Phase15Mounted';
      const payment = { id: charge.paymentId, invoice_id: charge.invoiceId, captured: true, status: 'captured',
        amount: charge.amountPaise, currency: 'INR', amount_refunded: 0 };
      const invoice = { id: charge.invoiceId, payment_id: charge.paymentId, subscription_id: fixture.provider,
        status: 'paid', amount: charge.amountPaise, amount_paid: charge.amountPaise, amount_due: 0, currency: 'INR',
        paid_at: Date.parse(charge.paidAt) / 1000, billing_start: Date.parse(charge.periodStart) / 1000, billing_end: Date.parse(charge.periodEnd) / 1000 };
      const providerRefund = { id: refundId, payment_id: payment.id, amount: charge.amountPaise,
        currency: 'INR', status: 'pending', created_at: cutoff - 5, processed_at: undefined as number | undefined };
      const providerDispute = { id: disputeId, payment_id: payment.id, amount: 20000,
        currency: 'INR', status: 'open', created_at: cutoff - 3 };
      const admin = await operator();
      for (const [key, value] of Object.entries({
        SUPABASE_URL: origin, SUPABASE_ANON_KEY: 'anon-fixture', SUPABASE_SERVICE_ROLE_KEY: 'service-fixture',
        RAZORPAY_MODE: 'test', RAZORPAY_KEY_ID: 'rzp_test_fixture', RAZORPAY_KEY_SECRET: 'checkout-fixture-only',
        RAZORPAY_WEBHOOK_SECRET: secret, RAZORPAY_ACCOUNT_ID: account,
      })) vi.stubEnv(key, value);
      const db = await connect();
      await db.query('SET ROLE service_role');
      const json = (value: unknown, status = 200) => Response.json(value, { status });
      vi.stubGlobal('fetch', async (input: string | URL, init?: RequestInit) => {
        const url = new URL(input);
        const method = init?.method ?? 'GET';
        if (url.origin === 'https://api.razorpay.com') {
          expect(method).toBe('GET');
          if (url.pathname === `/v1/payments/${payment.id}`) return json(payment);
          if (url.pathname === `/v1/invoices/${invoice.id}`) return json(invoice);
          if (url.pathname === `/v1/payments/${payment.id}/refunds`) return json({ items: [providerRefund] });
          if (url.pathname === '/v1/disputes') return json({ items: [providerDispute] });
        }
        if (url.origin !== origin) throw new Error('Unexpected external request');
        const token = new Headers(init?.headers).get('authorization');
        const isAdmin = token === 'Bearer operator-fixture';
        if (url.pathname === '/auth/v1/user') {
          return json({
            id: isAdmin ? admin : user, email: 'fixture@example.test', role: 'authenticated',
            app_metadata: isAdmin ? { role: 'Platform Super Admin' } : {}, user_metadata: {},
          });
        }
        const body = init?.body ? JSON.parse(String(init.body)) : null;
        const eventId = url.searchParams.get('event_id')?.slice(3);
        const resource = url.pathname.replace('/rest/v1/', '');
        if (resource === 'payment_events' && method === 'POST') {
          await db.query(`INSERT INTO public.payment_events (event_id, event_type, payload_sha256, payload, status)
            VALUES ($1,$2,$3,$4,$5) ON CONFLICT (event_id) DO NOTHING`,
          [body.event_id, body.event_type, body.payload_sha256, body.payload, body.status]);
          return json([]);
        }
        if (resource === 'payment_events' && method === 'GET') {
          const { rows } = await db.query('SELECT * FROM public.payment_events WHERE event_id = $1', [eventId]);
          return json(new Headers(init?.headers).get('accept')?.includes('vnd.pgrst.object') ? rows[0] : rows);
        }
        if (resource === 'rpc/apply_consumer_reversal') {
          const { rows } = await db.query(sql, [body.p_event_id, body.p_digest, body.p_evidence,
            body.p_operator, body.p_reason, body.p_dismiss]);
          return json(rows[0].outcome);
        }
        if (resource === 'subscriptions' && method === 'GET') {
          expect(token).toBe('Bearer member-fixture');
          expect(url.searchParams.get('select')).toBe('*,paid_coverage');
          let rows: any[] = [];
          await useRole('authenticated', user, async () => {
            rows = (await client.query('SELECT s.*, public.paid_coverage(s) FROM public.subscriptions s WHERE user_id = $1', [user])).rows;
          });
          return json(rows);
        }
        if (resource === 'consumer_reversal_reviews' && method === 'GET') {
          expect(token).toBe('Bearer service-fixture');
          return json((await db.query('SELECT * FROM public.consumer_reversal_reviews WHERE payload->>\'paymentId\' = $1', [payment.id])).rows);
        }
        if (resource === 'v2_workout_plans') return json([]);
        throw new Error(`Unexpected fixture request ${method} ${resource}`);
      });
      try {
        const { app } = await import('../../src/app/app');
        const api = '/api/v1/billing';
        const bearer = { type: 'bearer' as const };
        const status = () => request(app).get(`${api}/status`).auth('member-fixture', bearer);
        const deliver = (event: string, eventId: string, kind: string, entity: object, createdAt: unknown) => {
          const raw = JSON.stringify({ entity: 'event', account_id: account, event, created_at: createdAt,
            payload: { [kind]: { entity } } });
          return request(app).post(`${api}/webhook/razorpay`).set('Content-Type', 'application/json')
            .set('x-razorpay-event-id', eventId).set('x-razorpay-signature', createHmac('sha256', secret).update(raw).digest('hex')).send(raw);
        };
        expect((await status()).body.data.hasVerifiedPaidAccess).toBe(true);
        expect((await deliver('refund.created', 'mounted_refund_created', 'refund', providerRefund, cutoff - 5)).body)
          .toMatchObject({ processed: true, reason: 'REFUND_STATUS_RECORDED' });
        providerRefund.status = 'failed';
        expect((await deliver('refund.failed', 'mounted_refund_failed', 'refund', providerRefund, cutoff - 4)).body)
          .toMatchObject({ processed: true, reason: 'REFUND_STATUS_RECORDED' });
        expect((await deliver('payment.dispute.created', 'mounted_dispute_open', 'dispute', providerDispute, cutoff - 3)).body)
          .toMatchObject({ processed: true, reason: 'DISPUTE_REVIEW_OPEN' });
        expect((await status()).body.data.hasVerifiedPaidAccess).toBe(true);
        const queue = () => request(app).get(`${api}/admin/reversal-reviews`);
        expect((await queue().auth('member-fixture', bearer)).status).toBe(403);
        expect((await queue().auth('operator-fixture', bearer)).body.data).toMatchObject([{ dispute_status: 'open' }]);
        const submitLoss = () => deliver('payment.dispute.lost', 'mounted_dispute_lost', 'dispute',
          { ...providerDispute, status: 'lost' }, cutoff - 2);
        expect((await submitLoss()).body).toMatchObject({ processed: false, reason: 'RECONCILIATION_REQUIRED' });
        expect((await status()).body.data.hasVerifiedPaidAccess).toBe(true);
        providerDispute.status = 'lost';
        const decision = await request(app).post(`${api}/admin/reversal-reviews/decision`).auth('operator-fixture', bearer).send({
          eventId: `razorpay:test:${account}:mounted_dispute_lost`, action: 'recheck', reason: 'Provider confirmed final state',
        });
        expect(decision.body).toMatchObject({ data: { outcome: 'DISPUTE_LOST' } });
        expect((await submitLoss()).body).toMatchObject({ processed: false, reason: 'DUPLICATE' });
        expect((await status()).body.data).toMatchObject({ hasAccess: false, hasVerifiedPaidAccess: false });
        expect((await request(app).get('/api/v1/workouts/plans').auth('member-fixture', bearer)).status).toBe(403);
        expect(await ledger(payment.id)).toMatchObject({ dispute_cutoff: new Date((cutoff - 2) * 1000) });

        const history = await invoiceHistory(user);
        const submitWin = () => deliver('payment.dispute.won', 'mounted_dispute_won', 'dispute',
          { ...providerDispute, status: 'won' }, cutoff - 1);
        expect((await submitWin()).body).toMatchObject({ processed: false, reason: 'RECONCILIATION_REQUIRED' });
        expect((await status()).body.data.hasAccess).toBe(false);
        providerDispute.status = 'won';
        expect((await submitWin()).body).toMatchObject({ processed: true, reason: 'DISPUTE_WON' });
        expect((await submitWin()).body).toMatchObject({ processed: false, reason: 'DUPLICATE' });
        expect((await status()).body.data).toMatchObject({ hasAccess: true, hasVerifiedPaidAccess: true });
        expect((await request(app).get('/api/v1/workouts/plans').auth('member-fixture', bearer)).status).toBe(200);
        expect(await invoiceHistory(user)).toEqual(history);
        expect((await deliver('payment.dispute.lost', 'mounted_dispute_late_loss', 'dispute',
          { ...providerDispute, status: 'lost' }, cutoff - 2)).body)
          .toMatchObject({ processed: false, reason: 'RECONCILIATION_REQUIRED' });
        expect((await status()).body.data.hasAccess).toBe(true);

        providerRefund.status = 'processed';
        payment.status = 'refunded';
        payment.amount_refunded = charge.amountPaise;
        const submitRefund = () => deliver('refund.processed', 'mounted_refund_processed', 'refund', providerRefund, null);
        expect((await submitRefund()).body).toMatchObject({ processed: false, reason: 'RECONCILIATION_REQUIRED' });
        providerRefund.processed_at = cutoff;
        expect((await deliver('refund.processed', 'mounted_refund_processed_new', 'refund', providerRefund, null)).body)
          .toMatchObject({ processed: true, reason: 'FULL_REFUND_VERIFIED' });
        expect(await ledger(payment.id)).toMatchObject({ refund_cutoff: new Date(cutoff * 1000), refunded_paise: '79900' });
        providerRefund.processed_at = undefined;
        expect((await deliver('refund.processed', 'mounted_refund_signed_time', 'refund', { ...providerRefund, processed_at: cutoff }, null)).body)
          .toMatchObject({ processed: true, reason: 'FULL_REFUND_VERIFIED' });
        expect((await deliver('refund.processed', 'mounted_refund_conflict_time', 'refund',
          { ...providerRefund, processed_at: cutoff - 1 }, null)).body)
          .toMatchObject({ processed: false, reason: 'RECONCILIATION_REQUIRED' });
      } finally {
        await db.end();
        vi.unstubAllEnvs();
        vi.unstubAllGlobals();
      }
    });

    it('preserves a partial refund and terminates cumulative coverage once at the final refund timestamp', async () => {
      const fixture = await paid('yearly');
      const history = await invoiceHistory(fixture.user);
      const firstRefund = refund('CumulativeA', 300000, cutoff - 1);
      const finalRefund = refund('CumulativeB', 399900, cutoff, 'provider_processed_at');
      const firstEvent = await reversal(fixture, 'refund.processed', firstRefund, cutoff - 1);
      const finalEvent = await reversal(fixture, 'refund.processed', finalRefund, cutoff + 3);
      expect(await applyReversal(firstEvent, refunds(fixture, firstRefund))).toBe('PARTIAL_REFUND_VERIFIED');
      expect(await ledger(fixture.firstCharge.paymentId)).toMatchObject({ refunded_paise: '300000', refund_cutoff: null });
      expect((await coverage(fixture.user, now)).hasAccess).toBe(true);
      const full = refunds(fixture, { ...firstRefund, epoch: null, source: null }, finalRefund);
      expect(await applyReversal(finalEvent, full)).toBe('FULL_REFUND_VERIFIED');
      expect(await applyReversal(finalEvent, full)).toBe('DUPLICATE');
      const retryEvent = await reversal(fixture, 'refund.processed', finalRefund, cutoff + 4);
      expect(await applyReversal(retryEvent, full)).toBe('FULL_REFUND_VERIFIED');
      expect((await client.query('SELECT refund_id FROM public.consumer_processed_refunds WHERE payment_id = $1',
        [fixture.firstCharge.paymentId])).rowCount).toBe(2);
      expect(await ledger(fixture.firstCharge.paymentId)).toMatchObject({ refunded_paise: '699900', refund_cutoff: new Date(cutoff * 1000) });
      expect((await coverage(fixture.user, cutoff * 1000 - 1)).hasAccess).toBe(true);
      expect((await coverage(fixture.user, cutoff * 1000)).hasAccess).toBe(false);
      expect(await invoiceHistory(fixture.user)).toEqual(history);
    });

    it('serializes distinct concurrent partials and duplicate deliveries with out-of-order timestamp evidence', async () => {
      const fixture = await paid();
      const earlier = refund('ConcurrentA', 40000, cutoff - 1);
      const later = refund('ConcurrentB', 39900, cutoff);
      const firstEvent = await reversal(fixture, 'refund.processed', earlier, cutoff - 1);
      const finalEvent = await reversal(fixture, 'refund.processed', later, cutoff);
      const finalSnapshot = refunds(fixture, { ...earlier, epoch: null, source: null }, later);
      const connections = await Promise.all([connect(), connect(), connect()]);
      try {
        await Promise.all(connections.map((connection) => connection.query('SET ROLE service_role')));
        const outcomes = await Promise.all([
          applyReversal(firstEvent, refunds(fixture, earlier), connections[0]),
          applyReversal(finalEvent, finalSnapshot, connections[1]),
          applyReversal(firstEvent, refunds(fixture, earlier), connections[2]),
        ]);
        expect(outcomes).toContain('FULL_REFUND_VERIFIED');
        expect(outcomes).toContain('DUPLICATE');
        expect(await ledger(fixture.firstCharge.paymentId)).toMatchObject({ refunded_paise: '79900', refund_cutoff: new Date(cutoff * 1000) });
        expect((await coverage(fixture.user, cutoff * 1000)).hasAccess).toBe(false);
      } finally {
        await Promise.all(connections.map((connection) => connection.end()));
      }
    });

    it('preserves historical access and independently paid renewal after refund', async () => {
      const fixture = await paid();
      await fixture.renew();
      const history = await invoiceHistory(fixture.user);
      const record = refund('AfterRenewal', 79900, cutoff);
      const event = await reversal(fixture, 'refund.processed', record);
      expect(await applyReversal(event, refunds(fixture, record))).toBe('FULL_REFUND_VERIFIED');
      expect((await coverage(fixture.user, cutoff * 1000 - 1)).hasAccess).toBe(true);
      expect((await coverage(fixture.user, now)).hasAccess).toBe(false);
      expect((await coverage(fixture.user, now + day)).hasAccess).toBe(true);
      expect(await invoiceHistory(fixture.user)).toEqual(history);
    });

    it('retains open and won coverage, queues closed outcomes, and applies the earlier verified loss once', async () => {
      const fixture = await paid();
      const opened = dispute('Lifecycle', 'open', cutoff - 2);
      const openEvent = await reversal(fixture, 'payment.dispute.created', opened, opened.epoch);
      expect(await applyReversal(openEvent, disputeEvidence(fixture, opened))).toBe('DISPUTE_REVIEW_OPEN');
      expect(await queued(openEvent)).toMatchObject({ dispute_status: 'open' });
      expect((await coverage(fixture.user, now)).hasAccess).toBe(true);
      const closedEvent = await reversal(fixture, 'payment.dispute.closed', opened);
      expect(await applyReversal(closedEvent, { reason: 'DISPUTE_FINAL_OUTCOME_UNCONFIRMED' })).toBe('RECONCILIATION_REQUIRED');
      expect((await coverage(fixture.user, now)).hasAccess).toBe(true);
      const won = { ...opened, status: 'won', epoch: cutoff };
      const wonEvent = await reversal(fixture, 'payment.dispute.won', won);
      expect(await applyReversal(wonEvent, disputeEvidence(fixture, won))).toBe('DISPUTE_WON');
      expect(await queued(openEvent)).toBeUndefined();
      expect(await queued(closedEvent)).toBeUndefined();
      expect((await coverage(fixture.user, now)).hasAccess).toBe(true);
      expect((await coverage(fixture.user, now + day)).hasAccess).toBe(false);

      const lossFixture = await paid();
      const record = refund('DisputedRefund', 79900, cutoff);
      const refundEvent = await reversal(lossFixture, 'refund.processed', record);
      expect(await applyReversal(refundEvent, refunds(lossFixture, record))).toBe('FULL_REFUND_VERIFIED');
      const lost = dispute('LostOutcome', 'lost', cutoff - 2, 'provider_resolved_at');
      const lostEvent = await reversal(lossFixture, 'payment.dispute.lost', lost, null);
      expect(await applyReversal(lostEvent, disputeEvidence(lossFixture, lost))).toBe('DISPUTE_LOST');
      expect(await applyReversal(lostEvent, disputeEvidence(lossFixture, lost))).toBe('DUPLICATE');
      expect(await queued(lostEvent)).toMatchObject({ dispute_status: 'lost' });
      expect(await ledger(lossFixture.firstCharge.paymentId)).toMatchObject({
        refunded_paise: '79900', refund_cutoff: new Date(cutoff * 1000), dispute_cutoff: new Date(lost.epoch * 1000),
        effective_termination_at: new Date(lost.epoch * 1000),
      });
      expect((await coverage(lossFixture.user, lost.epoch * 1000 - 1)).hasAccess).toBe(true);
      expect((await coverage(lossFixture.user, lost.epoch * 1000)).hasAccess).toBe(false);
    });

    it('keeps a full refund cutoff after the same dispute changes from lost to won', async () => {
      const fixture = await paid();
      const history = await invoiceHistory(fixture.user);
      const lost = dispute('RefundStillApplies', 'lost', cutoff - 3);
      const loss = await disputeDelivery(fixture, lost);
      expect(await applyReversal(loss.event, loss.evidence)).toBe('DISPUTE_LOST');

      const processedRefund = refund('IndependentFullRefund', 79900, cutoff - 1);
      const refundEvent = await reversal(fixture, 'refund.processed', processedRefund, processedRefund.epoch);
      expect(await applyReversal(refundEvent, refunds(fixture, processedRefund))).toBe('FULL_REFUND_VERIFIED');
      const win = await disputeDelivery(fixture, { ...lost, status: 'won', epoch: cutoff });
      expect(await applyReversal(win.event, { ...win.evidence, refundedPaise: 79900 })).toBe('DISPUTE_WON');

      expect(await ledger(fixture.firstCharge.paymentId)).toMatchObject({
        refunded_paise: '79900', refund_cutoff: new Date((cutoff - 1) * 1000), dispute_cutoff: null,
        effective_termination_at: new Date((cutoff - 1) * 1000),
      });
      expect((await coverage(fixture.user, (cutoff - 1) * 1000)).hasAccess).toBe(false);
      expect(await invoiceHistory(fixture.user)).toEqual(history);
      const { rows } = await client.query('SELECT outcome, payload FROM public.payment_events WHERE event_id = $1', [win.event]);
      expect(rows[0]).toMatchObject({ outcome: 'DISPUTE_WON', payload: {
        previousDisputeOutcome: { status: 'lost', epoch: lost.epoch, eventId: loss.event }, disputeCutoff: null,
      } });
    });

    it('preserves another dispute’s review flag and only clears the cutoff for the dispute that was won', async () => {
      const fixture = await paid();
      const admin = await operator();
      const first = dispute('MultipleFirst', 'lost', cutoff - 4);
      const second = dispute('MultipleSecond', 'open', cutoff - 3);
      const initialLoss = await disputeDelivery(fixture, first);
      const otherOpen = await disputeDelivery(fixture, second);
      expect(await applyReversal(initialLoss.event, initialLoss.evidence)).toBe('DISPUTE_LOST');
      expect(await applyReversal(otherOpen.event, { reason: 'MULTIPLE_DISPUTES' })).toBe('RECONCILIATION_REQUIRED');
      expect(await applyReversal(otherOpen.event, otherOpen.evidence, client, admin)).toBe('DISPUTE_REVIEW_OPEN');

      const firstWin = await disputeDelivery(fixture, { ...first, status: 'won', epoch: cutoff - 2 });
      expect(await applyReversal(firstWin.event, { reason: 'MULTIPLE_DISPUTES' })).toBe('RECONCILIATION_REQUIRED');
      expect(await applyReversal(firstWin.event, firstWin.evidence, client, admin)).toBe('DISPUTE_WON');
      expect((await coverage(fixture.user, now)).hasAccess).toBe(true);
      expect(await queued(initialLoss.event)).toBeUndefined();
      expect(await queued(otherOpen.event)).toMatchObject({ dispute_status: 'open' });

      const secondLoss = await disputeDelivery(fixture, { ...second, status: 'lost', epoch: cutoff - 1 });
      expect(await applyReversal(secondLoss.event, secondLoss.evidence)).toBe('DISPUTE_LOST');
      const laterFirstLoss = await disputeDelivery(fixture, { ...first, epoch: cutoff });
      expect(await applyReversal(laterFirstLoss.event, laterFirstLoss.evidence)).toBe('DISPUTE_LOST');
      const laterFirstWin = await disputeDelivery(fixture, { ...first, status: 'won', epoch: cutoff + 1 });
      expect(await applyReversal(laterFirstWin.event, laterFirstWin.evidence)).toBe('DISPUTE_WON');
      expect(await ledger(fixture.firstCharge.paymentId)).toMatchObject({ dispute_cutoff: new Date((cutoff - 1) * 1000) });
      expect(await queued(secondLoss.event)).toMatchObject({ dispute_status: 'lost' });
      expect((await coverage(fixture.user, now)).hasAccess).toBe(false);
    });

    it('rejects tied outcomes and supersedes older contradictory outcomes even when the lookup was captured before the commit', async () => {
      const fixture = await paid();
      const loss = dispute('StaleOutcome', 'lost', cutoff - 2);
      const win = dispute('StaleOutcome', 'won', cutoff);
      const current = await disputeDelivery(fixture, win);
      expect(await applyReversal(current.event, current.evidence)).toBe('DISPUTE_WON');

      const stale = await disputeDelivery(fixture, loss);
      expect(await applyReversal(stale.event, stale.evidence)).toBe('SUPERSEDED');
      const recentLookup = { ...loss, source: 'provider_resolved_at', epoch: cutoff + 1 };
      const oldSignedLoss = await reversal(fixture, 'payment.dispute.lost', recentLookup, loss.epoch);
      expect(await applyReversal(oldSignedLoss, disputeEvidence(fixture, recentLookup))).toBe('SUPERSEDED');
      const sameTime = await disputeDelivery(fixture, { ...loss, epoch: win.epoch });
      expect(await applyReversal(sameTime.event, sameTime.evidence)).toBe('RECONCILIATION_REQUIRED');
      expect(await queued(sameTime.event)).toMatchObject({ error_message: 'DISPUTE_OUTCOME_TIME_CONFLICT' });
      expect((await coverage(fixture.user, now)).hasAccess).toBe(true);

      const freshLoss = await disputeDelivery(fixture, { ...loss, epoch: cutoff + 1 });
      expect(await applyReversal(freshLoss.event, freshLoss.evidence)).toBe('DISPUTE_LOST');
      expect(await applyReversal(freshLoss.event, freshLoss.evidence)).toBe('DUPLICATE');
      const repeatedLoss = await disputeDelivery(fixture, { ...loss, epoch: cutoff + 1 });
      expect(await applyReversal(repeatedLoss.event, repeatedLoss.evidence)).toBe('DISPUTE_LOST');
      expect(await queued(freshLoss.event)).toMatchObject({ dispute_status: 'lost' });
      expect(await queued(repeatedLoss.event)).toBeUndefined();
      expect(await ledger(fixture.firstCharge.paymentId)).toMatchObject({ dispute_cutoff: new Date((cutoff + 1) * 1000) });
      const staleWin = await disputeDelivery(fixture, win);
      expect(await applyReversal(staleWin.event, staleWin.evidence)).toBe('SUPERSEDED');
      expect((await coverage(fixture.user, now)).hasAccess).toBe(false);
    });

    it('preserves outcome ordering when a provider timestamp refines an earlier cutoff', async () => {
      const fixture = await paid();
      const loss = dispute('RefinedTimestamp', 'lost', cutoff);
      const first = await disputeDelivery(fixture, loss);
      expect(await applyReversal(first.event, first.evidence)).toBe('DISPUTE_LOST');
      const refined = await disputeDelivery(fixture, { ...loss, epoch: cutoff - 2, source: 'provider_resolved_at' });
      expect(await applyReversal(refined.event, refined.evidence)).toBe('DISPUTE_LOST');
      expect(await ledger(fixture.firstCharge.paymentId)).toMatchObject({ dispute_cutoff: new Date((cutoff - 2) * 1000) });

      const staleWin = await disputeDelivery(fixture, { ...loss, status: 'won', epoch: cutoff - 1 });
      expect(await applyReversal(staleWin.event, staleWin.evidence)).toBe('SUPERSEDED');
      expect((await coverage(fixture.user, now)).hasAccess).toBe(false);
      const newerWin = await disputeDelivery(fixture, { ...loss, status: 'won', epoch: cutoff + 1 });
      expect(await applyReversal(newerWin.event, newerWin.evidence)).toBe('DISPUTE_WON');
      expect((await coverage(fixture.user, now)).hasAccess).toBe(true);
      expect((await coverage(fixture.user, now + day)).hasAccess).toBe(false);
    });

    it.each(['lost', 'won'])('serializes competing dispute updates when %s obtains the lock first', async (firstStatus) => {
      const fixture = await paid();
      const label = `ConcurrentVerdicts${firstStatus}`;
      const lost = await disputeDelivery(fixture, dispute(label, 'lost', cutoff - 1));
      const won = await disputeDelivery(fixture, dispute(label, 'won', cutoff));
      const [firstUpdate, secondUpdate] = firstStatus === 'lost' ? [lost, won] : [won, lost];
      const [a, b] = await Promise.all([connect(), connect()]);
      try {
        await Promise.all([a.query('SET ROLE service_role'), b.query('SET ROLE service_role')]);
        await a.query('BEGIN');
        expect(await applyReversal(firstUpdate.event, firstUpdate.evidence, a)).toBe(firstStatus === 'lost' ? 'DISPUTE_LOST' : 'DISPUTE_WON');
        const second = applyReversal(secondUpdate.event, secondUpdate.evidence, b);
        let waiting = false;
        const waitUntil = Date.now() + 2_000;
        while (!waiting && Date.now() < waitUntil) {
          const { rows } = await client.query(
            "SELECT EXISTS (SELECT FROM pg_locks WHERE pid = $1 AND locktype = 'advisory' AND NOT granted) AS waiting",
            [b.processID],
          );
          waiting = rows[0].waiting;
        }
        await a.query('COMMIT');
        expect(waiting).toBe(true);
        expect(await second).toBe(firstStatus === 'lost' ? 'DISPUTE_WON' : 'SUPERSEDED');
        expect((await coverage(fixture.user, now)).hasAccess).toBe(true);
        expect(await queued(lost.event)).toBeUndefined();
      } finally {
        await Promise.all([a.end(), b.end()]);
      }
    });

    it('rolls back the won outcome, cutoff, and delivery audit together and allows retry', async () => {
      const fixture = await paid();
      const lost = await disputeDelivery(fixture, dispute('RollbackVerdict', 'lost', cutoff - 1));
      const won = await disputeDelivery(fixture, dispute('RollbackVerdict', 'won', cutoff));
      expect(await applyReversal(lost.event, lost.evidence)).toBe('DISPUTE_LOST');
      await client.query(`
        CREATE FUNCTION public.fail_dispute_audit() RETURNS trigger LANGUAGE plpgsql AS
        $$ BEGIN RAISE EXCEPTION 'fixture dispute audit failure'; END $$;
        CREATE TRIGGER fail_dispute_audit BEFORE UPDATE ON public.payment_events
        FOR EACH ROW EXECUTE FUNCTION public.fail_dispute_audit();
      `);
      try {
        await expect(applyReversal(won.event, won.evidence)).rejects.toMatchObject({ code: 'P0001' });
        expect(await ledger(fixture.firstCharge.paymentId)).toMatchObject({ dispute_cutoff: new Date((cutoff - 1) * 1000) });
        expect(await queued(lost.event)).toMatchObject({ dispute_status: 'lost' });
        expect((await client.query('SELECT status, outcome FROM public.payment_events WHERE event_id = $1', [won.event])).rows)
          .toEqual([{ status: 'PENDING', outcome: null }]);
        expect((await coverage(fixture.user, now)).hasAccess).toBe(false);
      } finally {
        await client.query('DROP TRIGGER fail_dispute_audit ON public.payment_events');
      }
      expect(await applyReversal(won.event, won.evidence)).toBe('DISPUTE_WON');
      expect(await applyReversal(won.event, won.evidence)).toBe('DUPLICATE');
      expect(await queued(lost.event)).toBeUndefined();
      expect((await coverage(fixture.user, now)).hasAccess).toBe(true);
    });

    it('queues excess or conflicting refund amounts and prevents status-only events from granting or revoking coverage', async () => {
      const fixture = await paid();
      const record = refund('ExcessAmount', 79901, cutoff);
      const excessiveEvent = await reversal(fixture, 'refund.processed', record);
      expect(await applyReversal(excessiveEvent, refunds(fixture, record))).toBe('RECONCILIATION_REQUIRED');
      const mismatched = refund('UnmatchedAmount', 79900, cutoff);
      const mismatchedEvent = await reversal(fixture, 'refund.processed', mismatched);
      expect(await applyReversal(mismatchedEvent, { ...refunds(fixture, mismatched), refundedPaise: 40000 }))
        .toBe('RECONCILIATION_REQUIRED');
      const statusEvent = await reversal(fixture, 'refund.created', mismatched);
      expect(await applyReversal(statusEvent, { ...refunds(fixture, mismatched), decision: 'REFUND_STATUS_RECORDED' }))
        .toBe('REFUND_STATUS_RECORDED');
      expect(await ledger(fixture.firstCharge.paymentId)).toBeUndefined();
      expect((await coverage(fixture.user, now)).hasAccess).toBe(true);
    });

    it('requires matching invoice ownership and timestamp evidence and restricts review to authorized operators', async () => {
      const fixture = await paid();
      const other = await paid();
      const record = refund('ReviewOnly', 79900, null);
      const event = await reversal(fixture, 'refund.processed', record, null);
      expect(await applyReversal(event, { ...refunds(fixture, record), invoiceId: other.firstCharge.invoiceId }))
        .toBe('RECONCILIATION_REQUIRED');
      expect(await queued(event)).toMatchObject({ error_message: 'VERIFIED_INVOICE_BINDING_NOT_FOUND' });
      expect(await applyReversal(event, refunds(fixture, record))).toBe('RECONCILIATION_REQUIRED');
      expect(await queued(event)).toMatchObject({ error_message: 'MISSING_CUMULATIVE_REFUND_TIMESTAMPS', processed_at: null });
      expect((await coverage(fixture.user, now)).hasAccess).toBe(true);

      const foreignSubscriptionId = (await subscription(fixture.user)).id;
      await useRole('authenticated', other.user, async () => {
        await expect(client.query('SELECT * FROM public.consumer_reversal_reviews')).rejects.toMatchObject({ code: '42501' });
      });
      await useRole('authenticated', other.user, async () => {
        const { rows } = await client.query(`SELECT public.paid_coverage(
            jsonb_populate_record(NULL::public.subscriptions, jsonb_build_object('id', $1::uuid, 'user_id', $2::uuid))) AS coverage`,
          [foreignSubscriptionId, fixture.user]);
        expect(rows[0].coverage).toEqual([]);
      });
      await expect(applyReversal(event, {}, client, other.user, true)).rejects.toMatchObject({ code: '42501' });
      await client.query("UPDATE auth.users SET raw_app_meta_data = '{\"role\":\"Platform Super Admin\"}' WHERE id = $1", [other.user]);
      expect(await applyReversal(event, {}, client, other.user, true)).toBe('REVIEW_DISMISSED');
      expect(await queued(event)).toBeUndefined();
      expect((await client.query('SELECT operator_id, reason, outcome FROM public.consumer_reversal_review_audit WHERE event_id = $1', [event])).rows)
        .toEqual([{ operator_id: other.user, reason: 'Verified fixture disposition', outcome: 'REVIEW_DISMISSED' }]);
      const resolved = refund('ReviewOnly', 79900, cutoff, 'provider_processed_at');
      expect(await applyReversal(event, refunds(fixture, resolved), client, other.user)).toBe('FULL_REFUND_VERIFIED');
      expect((await coverage(fixture.user, now)).hasAccess).toBe(false);

      const closed = await reversal(other, 'payment.dispute.closed', dispute('ClosedReview', 'closed'));
      expect(await applyReversal(closed, { reason: 'DISPUTE_FINAL_OUTCOME_UNCONFIRMED' })).toBe('RECONCILIATION_REQUIRED');
      expect(await applyReversal(closed, {}, client, other.user, true)).toBe('FINAL_OUTCOME_REQUIRED');
      expect(await queued(closed)).toMatchObject({ status: 'REVIEW_REQUIRED' });
    });

    it('rolls back refund rows and entitlement cutoff together when the event update fails', async () => {
      const fixture = await paid();
      const record = refund('AtomicRetry', 79900, cutoff);
      const event = await reversal(fixture, 'refund.processed', record);
      await client.query(`
        CREATE FUNCTION public.fail_reversal_update() RETURNS trigger LANGUAGE plpgsql AS
        $$ BEGIN RAISE EXCEPTION 'fixture event write failure'; END $$;
        CREATE TRIGGER fail_reversal_update BEFORE UPDATE ON public.payment_events
        FOR EACH ROW EXECUTE FUNCTION public.fail_reversal_update();
      `);
      try {
        await expect(applyReversal(event, refunds(fixture, record))).rejects.toMatchObject({ code: 'P0001' });
        expect(await ledger(fixture.firstCharge.paymentId)).toBeUndefined();
        expect((await client.query('SELECT refund_id FROM public.consumer_processed_refunds WHERE refund_id = $1', [record.id])).rowCount).toBe(0);
        expect((await coverage(fixture.user, now)).hasAccess).toBe(true);
      } finally {
        await client.query('DROP TRIGGER fail_reversal_update ON public.payment_events');
      }
      expect(await applyReversal(event, refunds(fixture, record))).toBe('FULL_REFUND_VERIFIED');
    });
  });
});
