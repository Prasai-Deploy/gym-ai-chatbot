import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EntitlementService } from '../../src/modules/billing/services/EntitlementService';
import { BillingService } from '../../src/modules/billing/services/BillingService';
import { RateLimitGuard } from '../../src/modules/ai/safety/RateLimitGuard';
import { getProductMode } from '../../src/config/productMode';
import { app } from '../../src/app/app';
import { runConsumerReconciliation } from '../../scripts/reconcile_consumer_subscription';

const fixture = vi.hoisted(() => {
  vi.stubEnv('SUPABASE_URL', 'http://127.0.0.1:54321');
  vi.stubEnv('SUPABASE_ANON_KEY', 'phase16a-anon-fixture');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'phase16a-service-fixture');
  const records = new Map<string, any[]>();
  const from = vi.fn();
  return { records, from, rpc: vi.fn(), createUserClient: vi.fn() };
});

vi.mock('../../src/database/supabase', () => {
  fixture.from.mockImplementation((table: string) => {
    if (table === 'subscriptions') throw new Error('MVP must not query subscriptions');
    let filters: Array<[string, unknown]> = [];
    const predicates: Array<(row: Record<string, unknown>) => boolean> = [];
    let inserted: any;
    let patch: any;
    let remove = false;
    let range: [number, number] | undefined;
    const result = () => {
      const records = fixture.records.get(table) ?? [];
      if (inserted) {
        const row = { id: `fixture-${records.length + 1}`, created_at: new Date().toISOString(), ...inserted };
        records.push(row);
        fixture.records.set(table, records);
        inserted = undefined;
        return { data: [row], error: null };
      }
      const rows = records.filter(row =>
        filters.every(([key, value]) => row[key] === value) && predicates.every(matches => matches(row))
      );
      if (patch) rows.forEach(row => Object.assign(row, patch));
      if (remove) fixture.records.set(table, records.filter(row => !rows.includes(row)));
      return { data: range ? rows.slice(range[0], range[1] + 1) : rows, error: null };
    };
    const builder: any = {
      select: () => builder, order: () => builder, limit: () => builder,
      gte: () => builder, lt: () => builder,
      range: (start: number, end: number) => { range = [start, end]; return builder; },
      is: (key: string, value: unknown) => { filters.push([key, value]); return builder; },
      in: (key: string, values: unknown[]) => { predicates.push(row => values.includes(row[key])); return builder; },
      or: (filter: string) => {
        if (filter !== 'scope.eq.consumer,scope.is.null') throw new Error('Unexpected fixture query');
        predicates.push(row => row.scope === 'consumer' || row.scope == null);
        return builder;
      },
      eq: (key: string, value: unknown) => { filters.push([key, value]); return builder; },
      insert: (row: any) => { inserted = row; return builder; },
      update: (row: any) => { patch = row; return builder; },
      delete: () => { remove = true; return builder; },
      single: async () => { const response = result(); return { data: response.data[0] ?? null,
        error: response.data.length ? null : { code: 'PGRST116', message: 'No rows' } }; },
      maybeSingle: async () => ({ data: result().data[0] ?? null, error: null }),
      then: (resolve: any) => Promise.resolve(result()).then(resolve),
    };
    return builder;
  });
  const client = {
    from: fixture.from,
    rpc: fixture.rpc,
    auth: { getUser: vi.fn(async (token: string) => ({
      data: { user: token === 'invalid' ? null : {
        id: token === 'bob' ? 'bob' : 'alice', email: 'athlete@example.test',
        user_metadata: { role: 'Platform Super Admin', productMode: 'subscription' },
        app_metadata: token === 'admin' ? { role: 'Platform Super Admin' } : {},
      } }, error: null,
    })) },
  };
  fixture.createUserClient.mockReturnValue(client);
  return { supabase: client, supabaseAdmin: client, createUserClient: fixture.createUserClient };
});

beforeEach(() => {
  vi.stubEnv('STRIVA_PRODUCT_MODE', 'mvp_free');
  // Any accidental provider request fails the test; no real credentials or network are used.
  vi.stubGlobal('fetch', vi.fn(() => { throw new Error('Network forbidden in Phase 16A tests'); }));
  fixture.from.mockClear();
  fixture.createUserClient.mockClear();
  fixture.rpc.mockReset().mockResolvedValue({ data: null, error: null });
  fixture.records.clear();
  fixture.records.set('profiles', [{ id: 'alice', email: 'athlete@example.test', full_name: 'Athlete' }]);
  fixture.records.set('v2_fitness_profiles', [{ id: 'alice', level: 'beginner' }]);
  fixture.records.set('user_preferences', [{ id: 'alice', unit_system: 'metric' }]);
  fixture.records.set('member_settings', [{ id: 'alice' }]);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('Phase 16A server product mode', () => {
  it('defaults to free access and rejects unknown server configuration', () => {
    vi.stubEnv('STRIVA_PRODUCT_MODE', undefined);
    expect(getProductMode()).toBe('mvp_free');
    vi.stubEnv('STRIVA_PRODUCT_MODE', 'unexpected');
    expect(() => getProductMode()).toThrow();
  });

  it.each([null, 'trialing', 'active', 'expired', 'canceled', 'past_due', 'refunded'] as const)(
    'grants identical MVP access for subscription state %s without reading billing storage', async (status) => {
      const repo: any = { findSubscriptionByUserId: vi.fn(() => { throw new Error('Billing storage unavailable'); }) };
      const service = new EntitlementService(repo);
      const result = await service.getEntitlement({ id: 'alice' });
      expect(result).toEqual({ state: 'MVP_FREE', hasAccess: true, tier: 'free', reason: 'AUTHENTICATED_MVP_ACCESS' });
      expect(repo.findSubscriptionByUserId).not.toHaveBeenCalled();
      const snapshot: any = status === null ? null : {
        status, trial_ends_at: '2000-01-01',
        current_period_end: '2000-01-01', tier: 'elite', verified_paid_at: '1999-01-01',
      };
      expect(service.evaluateSubscription(snapshot, { id: 'alice' })).toEqual(result);
    },
  );

  it('never grants access for a missing identity', async () => {
    expect((await new EntitlementService({} as any).getEntitlement({ id: '' })).hasAccess).toBe(false);
  });

  it('returns free status during billing storage failure without representing it as paid access', async () => {
    const res = await request(app).get('/api/v1/billing/status').set('Authorization', 'Bearer alice');
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ productMode: 'mvp_free', consumerBillingEnabled: false,
      state: 'MVP_FREE', hasAccess: true, hasVerifiedPaidAccess: false, subscription: null, trialEndsAt: null });
    expect(fixture.from).not.toHaveBeenCalled();
    expect(fixture.createUserClient).not.toHaveBeenCalled();
  });

  it.each([
    '/identity/me', '/identity/profile/preferences', '/identity/profile/settings',
    '/workouts/plans', '/workouts/today', '/nutrition/history', '/nutrition/water',
    '/progress/statistics', '/progress/history', '/ai/conversations',
  ])('serves %s while billing storage is unavailable', async (path) => {
    const res = await request(app).get('/api/v1' + path).set('Authorization', 'Bearer alice');
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.success).toBe(true);
    expect(fixture.from).not.toHaveBeenCalledWith('subscriptions');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('starts an authenticated workout session during a billing outage', async () => {
    const res = await request(app).post('/api/v1/workouts/sessions/start').set('Authorization', 'Bearer alice')
      .send({ title: 'Strength workout' });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(res.body.data).toMatchObject({ user_id: 'alice', state: 'started' });
    expect(fixture.from).not.toHaveBeenCalledWith('subscriptions');
  });

  it.each(['/api/v1/billing/status', '/api/v1/workouts/plans', '/api/v1/nutrition/daily', '/api/v1/progress/statistics', '/api/v1/ai/conversations'])(
    'requires verified authentication at %s', async (path) => {
      expect((await request(app).get(path)).status).toBe(401);
      expect((await request(app).get(path).set('Authorization', 'Bearer invalid')).status).toBe(401);
    },
  );

  it.each(['/api/v1/billing/checkout', '/api/v1/billing/razorpay/checkout', '/api/v1/billing/razorpay/verify', '/api/v1/billing/webhook/razorpay', '/api/v1/billing/webhook'])(
    'rejects disabled consumer billing endpoint %s before storage/provider side effects', async (path) => {
      const res = await request(app).post(path).set('Authorization', 'Bearer alice')
        .set('x-product-mode', 'subscription').send({ productMode: 'subscription', role: 'Platform Super Admin' });
      expect(res.status).toBe(410);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('CONSUMER_BILLING_DISABLED');
      expect(fixture.from).not.toHaveBeenCalled();
      expect(fetch).not.toHaveBeenCalled();
    },
  );

  it('requires authentication for retired cancellation and blocks it before billing work', async () => {
    const path = '/api/v1/billing/subscription';
    expect((await request(app).delete(path)).status).toBe(401);
    const res = await request(app).delete(path).set('Authorization', 'Bearer alice');
    expect(res.status).toBe(410);
    expect(res.body).toMatchObject({ success: false, error: { code: 'CONSUMER_BILLING_DISABLED' } });
    expect(fixture.from).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('rejects reconciliation apply before target or provider setup in free mode', async () => {
    await expect(runConsumerReconciliation([
      '--apply', 'decafbad-0000-4000-8000-000000000001', 'sub_HistoricalFixture', '--confirm', 'sub_HistoricalFixture',
    ])).rejects.toMatchObject({ statusCode: 410, code: 'CONSUMER_BILLING_DISABLED' });
    expect(fixture.from).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('returns only authenticated invoice history and exposes no consumer invoice write or ID lookup', async () => {
    const path = '/api/v1/billing/invoices';
    const aliceInvoice = { id: 'alice-invoice', user_id: 'alice', status: 'refunded' };
    const bobInvoice = { id: 'bob-invoice', user_id: 'bob', status: 'paid' };
    fixture.records.set('invoices', [aliceInvoice, bobInvoice]);
    expect((await request(app).get(path)).status).toBe(401);
    const history = await request(app).get(path).set('Authorization', 'Bearer alice');
    expect(history.status).toBe(200);
    expect(history.body.data.map((invoice: { id: string }) => invoice.id)).toEqual(['alice-invoice']);
    expect(fixture.createUserClient).toHaveBeenCalledWith('alice');
    expect((await request(app).get(path + '/alice-invoice').set('Authorization', 'Bearer bob')).status).toBe(404);
    expect((await request(app).post(path).set('Authorization', 'Bearer alice').send({ status: 'paid' })).status).toBe(404);
    expect(fixture.records.get('invoices')).toEqual([aliceInvoice, bobInvoice]);
    expect(fixture.from).not.toHaveBeenCalledWith('subscriptions');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('blocks direct billing services and reconciliation as well as HTTP entry points', async () => {
    const billing = new BillingService({} as any, {} as any);
    const checkout = await billing.createRazorpayCheckout('alice');
    expect(checkout.isFailure()).toBe(true);
    expect(checkout.error).toMatchObject({ code: 'BILLING_RETIRED', statusCode: 410 });
    for (const result of [await billing.verifyRazorpayPayment('alice', {} as any),
      await billing.handleRazorpayWebhook('{}', '', ''), await billing.cancelSubscription('alice')]) {
      expect(result.isFailure()).toBe(true);
      expect((result.error as any).code).toBe('CONSUMER_BILLING_DISABLED');
    }
    await expect(billing.reconcileSubscription('alice', 'sub_HistoricalFixture')).rejects.toMatchObject({ statusCode: 410 });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('keeps platform administration protected from browser metadata and free access', async () => {
    expect((await request(app).get('/api/v1/billing/admin/metrics').set('Authorization', 'Bearer alice')).status).toBe(403);
    expect((await request(app).post('/api/v1/admin/exercises').set('Authorization', 'Bearer alice').send({})).status).toBe(403);
    expect((await request(app).get('/api/v1/organizations/current').set('Authorization', 'Bearer alice')
      .set('x-organization-id', 'foreign-organization')).status).toBe(403);
    expect((await request(app).get('/api/v1/billing/admin/reversal-reviews')
      .set('Authorization', 'Bearer alice')).status).toBe(403);
    expect((await request(app).post('/api/v1/billing/admin/reversal-reviews/decision')
      .set('Authorization', 'Bearer alice').send({})).status).toBe(403);
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    { reply: { data: [{ allowed: false, resets_at: '2026-11-21T12:00:00Z' }], error: null }, status: 429 },
    { reply: { data: null, error: { message: 'Quota store unavailable' } }, status: 500 },
  ])('fails closed before AI provider use when the durable quota returns $status', async ({ reply, status }) => {
    fixture.rpc.mockResolvedValue(reply);
    fixture.records.set('ai_conversations', [
      { id: 'consumer-chat', user_id: 'alice', organization_id: null, scope: 'consumer' },
    ]);
    const res = await request(app).post('/api/v1/ai/chat').set('Authorization', 'Bearer alice')
      .send({ message: 'Suggest a workout', conversationId: 'consumer-chat' });
    expect(res.status, JSON.stringify(res.body)).toBe(status);
    expect(fixture.rpc).toHaveBeenCalledWith('consume_consumer_ai_quota', { p_user_id: 'alice' });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('preserves authenticated profile UUID, fitness and preferences across requests', async () => {
    const patch = await request(app).patch('/api/v1/identity/profile/fitness')
      .set('Authorization', 'Bearer alice').send({ primary_goal: 'Build strength' });
    expect(patch.status).toBe(200);
    const load = () => request(app).get('/api/v1/identity/me').set('Authorization', 'Bearer alice');
    for (const res of [await load(), await load()]) {
      expect(res.status).toBe(200);
      expect(res.body.data.profile.id).toBe('alice');
      expect(res.body.data.fitness.primary_goal).toBe('Build strength');
    }
  });

  it('logs and reloads meals and water while denying cross-user meal updates', async () => {
    const meal = await request(app).post('/api/v1/nutrition/meals').set('Authorization', 'Bearer alice')
      .send({ food_name: 'Oats', calories: 200, protein_g: 8 });
    expect(meal.status).toBe(201);
    expect((await request(app).post('/api/v1/nutrition/water').set('Authorization', 'Bearer alice').send({ amount_ml: 250 })).status).toBe(201);
    const daily = await request(app).get('/api/v1/nutrition/daily').set('Authorization', 'Bearer alice');
    expect(daily.status).toBe(200);
    expect(daily.body.data.totalCalories).toBe(200);
    expect(daily.body.data.totalWaterMl).toBe(250);
    const foreign = await request(app).patch(`/api/v1/nutrition/meals/${meal.body.data.id}`)
      .set('Authorization', 'Bearer bob').send({ calories: 999 });
    expect(foreign.status).toBe(404);
    expect(fixture.records.get('v2_nutrition_logs')?.[0].calories).toBe(200);
  });

  it('retains Zod validation for free consumer writes', async () => {
    expect((await request(app).post('/api/v1/nutrition/water').set('Authorization', 'Bearer alice')
      .send({ amount_ml: -1 })).status).toBe(400);
    expect((await request(app).post('/api/v1/ai/chat').set('Authorization', 'Bearer alice')
      .send({ message: '' })).status).toBe(400);
  });

  it('retains per-user minute protection; the daily quota is now tested atomically in PostgreSQL', () => {
    vi.useFakeTimers();
    const guard = new RateLimitGuard();
    for (let index = 0; index < 30; index++) expect(guard.checkRateLimit('alice').isSuccess()).toBe(true);
    expect(guard.checkRateLimit('alice').error.statusCode).toBe(429);
    expect(guard.checkRateLimit('bob').isSuccess()).toBe(true);
    vi.advanceTimersByTime(61_000);
    expect(guard.checkRateLimit('alice').isSuccess()).toBe(true);
  });
});
