import { createHmac } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const users = {
  alice: 'aebbe23b-7cd5-4673-88a4-7cbe6ed2d901',
  bob: 'aebbe23b-7cd5-4673-88a4-7cbe6ed2d902',
};
const planIds = { monthly: 'plan_Phase15Monthly1', yearly: 'plan_Phase15Annual01' };
const keyId = 'rzp_test_phase15fixture';
const keySecret = 'checkout-signature-fixture';
const webhookSecret = 'webhook-signature-fixture';
const account = 'acc_Phase15Account1';
const anon = 'phase15b-anon-key';
const service = 'phase15b-service-key';
const origin = 'http://127.0.0.1:54321';
const now = Math.floor(Date.now() / 1000);
const iso = (seconds: number) => new Date(seconds * 1000).toISOString();
const signature = (secret: string, raw: string) => createHmac('sha256', secret).update(raw).digest('hex');
const checkouts = new Map<string, any>();
const subscriptions = new Map<string, any>();
const providerSubscriptions = new Map<string, any>();
const payments = new Map<string, any>();
const invoices = new Map<string, any>();
const providerInvoices = new Map<string, any>();
const providerDisputes: Array<{ id: string; payment_id: string; status: string; amount: number; currency: string }> = [];
const events = new Map<string, any>();
const calls: Array<{ path: string; method: string; token: string; body: any }> = [];
let readDenied = false;
let failNextApply = false;
let failNextBind = false;
let planAmountOverride: number | undefined;
let sequence = 0;
let app: typeof import('../../src/app/app').app;

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
}

function configured() {
  vi.stubEnv('RAZORPAY_MODE', 'test');
  vi.stubEnv('RAZORPAY_KEY_ID', keyId);
  vi.stubEnv('RAZORPAY_KEY_SECRET', keySecret);
  vi.stubEnv('RAZORPAY_WEBHOOK_SECRET', webhookSecret);
  vi.stubEnv('RAZORPAY_ACCOUNT_ID', account);
  vi.stubEnv('RAZORPAY_PLAN_STRIVA_MONTHLY', planIds.monthly);
  vi.stubEnv('RAZORPAY_PLAN_STRIVA_YEARLY', planIds.yearly);
}

function fixtureCharge(providerId: string, amount = 79900, currency = 'INR', start = now - 60, end = now + 2_592_000) {
  const paymentId = `pay_Phase15Fixture${++sequence}`;
  const invoiceId = `inv_Phase15Fixture${sequence}`;
  payments.set(paymentId, {
    id: paymentId, invoice_id: invoiceId, status: 'captured', captured: true, amount, amount_refunded: 0, currency,
  });
  providerInvoices.set(invoiceId, {
    id: invoiceId, subscription_id: providerId, payment_id: paymentId, status: 'paid', amount,
    amount_paid: amount, amount_due: 0, currency, paid_at: now - 10, billing_start: start, billing_end: end,
  });
  return paymentId;
}

beforeAll(async () => {
  vi.stubEnv('SUPABASE_URL', origin);
  vi.stubEnv('SUPABASE_ANON_KEY', anon);
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', service);
  configured();
  vi.stubGlobal('fetch', async (input: string | URL, init?: RequestInit) => {
    const url = new URL(input);
    const token = new Headers(init?.headers).get('authorization')?.replace(/^Bearer /, '') ?? '';
    const method = init?.method ?? 'GET';
    const path = url.pathname;
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    calls.push({ path, method, token, body });
    if (url.origin === 'https://api.razorpay.com') {
      expect(token).toBe(`Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`);
      const [, , resource, id, action] = path.split('/');
      if (resource === 'plans') {
        const yearly = id === planIds.yearly;
        return json({ id, period: yearly ? 'yearly' : 'monthly', interval: 1, item: { amount: planAmountOverride ?? (yearly ? 699900 : 79900), currency: 'INR' } });
      }
      if (resource === 'subscriptions' && method === 'POST' && !id) {
        expect(checkouts.get(body.notes.checkout_id)).toMatchObject({ user_id: body.notes.user_id, state: 'creating' });
        const result = {
          id: `sub_Phase15Fixture${++sequence}`, plan_id: body.plan_id, status: 'created', paid_count: 0,
          total_count: body.total_count, notes: body.notes, quantity: 1,
        };
        providerSubscriptions.set(result.id, result);
        return json(result);
      }
      if (resource === 'subscriptions') {
        if (action === 'cancel') expect(body).toEqual({ cancel_at_cycle_end: true });
        return json(providerSubscriptions.get(id));
      }
      if (resource === 'payments') return json(payments.get(id));
      if (resource === 'disputes') return json({ items: providerDisputes });
      if (resource === 'invoices') {
        if (id) return json(providerInvoices.get(id));
        return json({ items: [...providerInvoices.values()].filter((invoice) => invoice.subscription_id === url.searchParams.get('subscription_id')) });
      }
      throw new Error('Unexpected provider call');
    }
    if (url.origin !== origin) throw new Error('Unexpected external request');
    if (path === '/auth/v1/user') {
      const id = users[token as keyof typeof users];
      return id ? json({ id, email: `${token}@example.test`, app_metadata: {}, user_metadata: {}, role: 'authenticated' })
        : json({ message: 'Invalid token' }, 401);
    }
    const eq = (key: string) => url.searchParams.get(key)?.replace(/^eq\./, '');
    const memberId = users[token as keyof typeof users];
    const resource = path.replace('/rest/v1/', '');

    if (resource === 'subscriptions' || resource === 'invoices') {
      if (method === 'GET') {
        if (resource === 'subscriptions' && token === service && url.searchParams.get('razorpay_subscription_id')?.startsWith('eq.')) {
          const row = [...subscriptions.values()].find((item) => item.razorpay_subscription_id === eq('razorpay_subscription_id'));
          return json(row ? [row] : []);
        }
        if (resource === 'subscriptions' && token === service && eq('provider') === 'razorpay' && !eq('user_id')) {
          return json([...subscriptions.values()].filter((row) => row.razorpay_subscription_id));
        }
        if (readDenied) return json({ code: '42501', message: 'fixture database detail' }, 403);
        const uid = eq('user_id');
        if (!uid || uid !== memberId) return json([]);
        if (resource === 'subscriptions') return json(subscriptions.has(uid) ? [subscriptions.get(uid)] : []);
        return json([...invoices.values()].filter((invoice) => invoice.user_id === uid));
      }
      expect(token).toBe(service);
      const row = subscriptions.get(eq('user_id')!);
      Object.assign(row, body);
      return json([row]);
    }
    expect(token).toBe(service);
    if (resource === 'rpc/reserve_consumer_checkout') {
      const existing = [...checkouts.values()].find((row) => row.user_id === body.p_user_id && row.state !== 'closed');
      if (existing) return json(existing);
      const created = {
        id: body.p_id, user_id: body.p_user_id, plan_id: body.p_plan_id, tier: 'pro', interval: body.p_interval,
        amount_paise: body.p_amount_paise, mode: body.p_mode, total_count: body.p_total_count, currency: 'INR',
        state: 'creating', provider_subscription_id: null, expires_at: iso(now + 1800), revision: 0,
      };
      checkouts.set(created.id, created);
      return json(created);
    }
    if (resource === 'consumer_checkouts') {
      const row = [...checkouts.values()].find((candidate) =>
        (!eq('id') || candidate.id === eq('id')) &&
        (!eq('provider_subscription_id') || candidate.provider_subscription_id === eq('provider_subscription_id')) &&
        (!eq('user_id') || candidate.user_id === eq('user_id')));
      if (method === 'PATCH' && failNextBind) {
        failNextBind = false;
        return json({ code: '23502', message: 'fixture binding failure' }, 500);
      }
      if (method === 'PATCH' && row) Object.assign(row, body);
      return json(row ? [row] : []);
    }
    if (resource === 'rpc/bind_legacy_consumer_checkout') {
      const row = {
        id: body.p_id, user_id: body.p_user_id, plan_id: body.p_plan_id, tier: 'pro', interval: 'monthly',
        amount_paise: body.p_amount_paise, currency: 'INR', mode: body.p_mode, total_count: body.p_total_count,
        provider_subscription_id: body.p_subscription_id, state: 'open', revision: 0,
      };
      checkouts.set(row.id, row);
      return json(row);
    }
    if (resource === 'payment_events') {
      if (method === 'POST') {
        if (!events.has(body.event_id)) events.set(body.event_id, body);
        return json([]);
      }
      if (method === 'GET' && !eq('event_id')) return json([...events.values()].filter((row) => row.status === 'REVIEW_REQUIRED'));
      const event = events.get(eq('event_id')!);
      if (method === 'PATCH') {
        if (!['PROCESSED', 'REVIEW_REQUIRED'].includes(event.status)) Object.assign(event, body);
        return json([]);
      }
      return json(event);
    }
    if (resource === 'consumer_reversal_reviews') {
      return json([...events.values()].filter((row) => row.status === 'REVIEW_REQUIRED'));
    }
    if (resource === 'rpc/apply_consumer_reversal') {
      const event = events.get(body.p_event_id);
      expect(event.payload_sha256).toBe(body.p_digest);
      expect(body.p_evidence.reason).toBe('PROVIDER_EVIDENCE_UNAVAILABLE');
      event.status = 'REVIEW_REQUIRED';
      event.outcome = 'RECONCILIATION_REQUIRED';
      return json(event.outcome);
    }
    if (resource === 'rpc/apply_consumer_billing_event') {
      const event = events.get(body.p_event_id);
      if (event.status === 'REVIEW_REQUIRED') return json('RECONCILIATION_REQUIRED');
      if (event.status === 'PROCESSED') return json('DUPLICATE');
      if (failNextApply) {
        failNextApply = false;
        return json({ code: '23502', message: 'fixture database detail' }, 500);
      }
      if (body.p_ignore_reason) {
        event.status = body.p_ignore_reason === 'RECONCILIATION_REQUIRED' ? 'REVIEW_REQUIRED' : 'PROCESSED';
        event.outcome = body.p_ignore_reason;
        return json(body.p_ignore_reason);
      }
      const checkout = checkouts.get(body.p_checkout_id);
      if (checkout.revision !== body.p_revision) return json({ code: '40001', message: 'Concurrent checkout' }, 409);
      checkout.revision++;
      const sub = subscriptions.get(checkout.user_id);
      const charge = body.p_charge;
      if (charge && !invoices.has(charge.paymentId)) {
        invoices.set(charge.paymentId, { id: charge.invoiceId, user_id: checkout.user_id, amount_paid: charge.amountPaise / 100, currency: charge.currency });
        Object.assign(sub, {
          tier: checkout.tier, interval: checkout.interval, razorpay_payment_id: charge.paymentId,
          razorpay_subscription_id: checkout.provider_subscription_id, verified_paid_at: charge.paidAt,
          current_period_start: charge.periodStart, current_period_end: charge.periodEnd,
        });
      }
      if (sub.verified_paid_at) {
        const state = body.p_provider_state;
        sub.razorpay_state = state;
        if (state === 'cancelled') {
          sub.razorpay_ended_at = body.p_provider_ended_at;
          sub.cancel_at_period_end = false;
        }
        sub.status = state === 'cancelled' || state === 'completed' ? 'canceled'
          : ['pending', 'paused', 'halted'].includes(state) ? 'past_due'
          : ['active', 'resumed'].includes(state) ? 'active' : 'incomplete';
      }
      event.status = 'PROCESSED';
      return json('APPLIED');
    }
    if (resource === 'v2_workout_plans') return json([]);
    throw new Error(`Unexpected PostgREST resource: ${resource}`);
  });
  ({ app } = await import('../../src/app/app'));
});

afterAll(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

beforeEach(() => {
  configured();
  for (const collection of [checkouts, subscriptions, providerSubscriptions, payments, invoices, providerInvoices, events]) collection.clear();
  for (const id of Object.values(users)) {
    subscriptions.set(id, {
      user_id: id, provider: 'razorpay', tier: 'pro', status: 'trialing', interval: 'monthly',
      trial_started_at: iso(now - 86_400), trial_ends_at: iso(now + 13 * 86_400),
      current_period_start: iso(now - 86_400), current_period_end: iso(now + 13 * 86_400), cancel_at_period_end: false,
    });
  }
  calls.length = 0;
  providerDisputes.length = 0;
  sequence = 0;
  readDenied = false;
  failNextApply = false;
  failNextBind = false;
  planAmountOverride = undefined;
});

const api = '/api/v1/billing';
const auth = { type: 'bearer' as const };
const postCheckout = (token = 'alice', body: Record<string, unknown> = {}) =>
  request(app).post(`${api}/razorpay/checkout`).auth(token, auth).send(body);
const verify = (checkout: any, paymentId: string, token = 'alice', overrides: object = {}) =>
  request(app).post(`${api}/razorpay/verify`).auth(token, auth).send({
    checkout_id: checkout.checkoutId, razorpay_subscription_id: checkout.subscriptionId,
    razorpay_payment_id: paymentId,
    razorpay_signature: signature(keySecret, `${paymentId}|${checkout.subscriptionId}`),
    ...overrides,
  });
const status = (token = 'alice') => request(app).get(`${api}/status`).auth(token, auth);
const webhook = (id: string, type: string, subscriptionId?: string, paymentId?: string, createdAt = now,
  extraPayload: Record<string, unknown> = {}) => {
  const raw = JSON.stringify({
    entity: 'event', account_id: account, event: type, created_at: createdAt,
    payload: {
      ...(subscriptionId ? { subscription: { entity: { id: subscriptionId, notes: { user_id: users.bob } } } } : {}),
      ...(paymentId ? { payment: { entity: { id: paymentId } } } : {}),
      ...extraPayload,
    },
  }, null, 2);
  return request(app).post(`${api}/webhook/razorpay`).set('Content-Type', 'application/json')
    .set('x-razorpay-event-id', id).set('x-razorpay-signature', signature(webhookSecret, raw)).send(raw);
};
async function paidCheckout(interval: 'monthly' | 'yearly' = 'monthly') {
  const created = await postCheckout('alice', { interval });
  expect(created.status).toBe(200);
  const checkout = created.body.data;
  Object.assign(providerSubscriptions.get(checkout.subscriptionId), { status: 'active', paid_count: 1 });
  return { checkout, paymentId: fixtureCharge(checkout.subscriptionId, checkout.amount) };
}

describe('Phase 15B through mounted consumer billing routes', () => {
  it('uses the verified bearer on status and invoices and fails safely on denied reads', async () => {
    const result = await request(app).get(`${api}/status?user_id=${users.bob}`).auth('alice', auth);
    expect(result.body.data).toMatchObject({ state: 'TRIAL', hasAccess: true });
    expect((await request(app).get(`${api}/invoices`).auth('alice', auth)).status).toBe(200);
    expect(calls.filter((call) => call.path.startsWith('/rest/')).map((call) => call.token)).toEqual(['alice', 'alice']);
    readDenied = true;
    const denied = await status();
    expect(denied.status).toBe(500);
    expect(denied.body.error.message).toBe('Unable to read subscription records');
  });

  it.each([
    ['monthly', 79900, 12], ['yearly', 699900, 5],
  ] as const)('binds %s pricing, cadence, ownership and captured payment', async (interval, amount, count) => {
    const created = await postCheckout('alice', { interval, user_id: users.bob, amount: 1, currency: 'USD', plan_id: planIds.yearly });
    expect(created.status).toBe(200);
    const checkout = created.body.data;
    expect(checkout).toMatchObject({ amount, currency: 'INR' });
    const provider = providerSubscriptions.get(checkout.subscriptionId);
    expect(provider).toMatchObject({ plan_id: planIds[interval], total_count: count, notes: { user_id: users.alice } });
    expect((await status()).body.data.state).toBe('TRIAL');
    Object.assign(provider, { status: 'active', paid_count: 1 });
    const end = now + (interval === 'yearly' ? 366 : 31) * 86_400;
    const payment = fixtureCharge(checkout.subscriptionId, amount, 'INR', now - 60, end);
    expect((await verify(checkout, payment, 'alice', { user_id: users.bob, current_period_end: '2099-01-01' })).status).toBe(200);
    expect((await status()).body.data).toMatchObject({ state: 'ACTIVE', currentPeriodEnd: iso(end) });
    expect((await status('bob')).body.data.state).toBe('TRIAL');
    expect(invoices.size).toBe(1);
  });

  it('allows an expired trial account to open checkout without resetting its trial', async () => {
    const row = subscriptions.get(users.alice);
    row.trial_ends_at = iso(now - 1);
    expect((await status()).body.data).toMatchObject({ state: 'EXPIRED', hasVerifiedPaidAccess: false });
    expect((await postCheckout()).status).toBe(200);
    expect(row.trial_ends_at).toBe(iso(now - 1));
  });

  it('recovers a provider-created subscription after the initial database binding fails', async () => {
    failNextBind = true;
    expect((await postCheckout()).status).toBe(500);
    expect((await postCheckout()).status).toBe(409);
    expect(providerSubscriptions.size).toBe(1);
    const provider = [...providerSubscriptions.values()][0];
    provider.status = 'authenticated';
    expect((await webhook('event_phase15_bind_retry', 'subscription.authenticated', provider.id)).status).toBe(200);
    expect((await postCheckout()).status).toBe(409);
    expect((await status()).body.data.hasVerifiedPaidAccess).toBe(false);
    const checkout = { checkoutId: provider.notes.checkout_id, subscriptionId: provider.id };
    const paymentId = fixtureCharge(provider.id);
    Object.assign(provider, { status: 'active', paid_count: 1 });
    expect((await verify(checkout, paymentId)).status).toBe(200);
  });

  it('reuses an open checkout and blocks a second plan or subscription for that account', async () => {
    const first = await postCheckout();
    expect(first.status).toBe(200);
    const second = await postCheckout();
    expect(second.body.data).toEqual(first.body.data);
    expect((await postCheckout('alice', { interval: 'yearly' })).status).toBe(409);
    expect(providerSubscriptions.size).toBe(1);
  });

  it('normalizes legacy elite checkout requests to the canonical Pro plan and entitlement', async () => {
    const created = await postCheckout('alice', { tier: 'elite' });
    expect(created.status).toBe(200);
    const checkout = created.body.data;
    const provider = providerSubscriptions.get(checkout.subscriptionId);
    expect(provider.notes.tier).toBe('pro');
    Object.assign(provider, { status: 'active', paid_count: 1 });
    const paymentId = fixtureCharge(checkout.subscriptionId);
    expect((await verify(checkout, paymentId)).status).toBe(200);
    expect((await status()).body.data).toMatchObject({ tier: 'pro', limits: { pt_assignment: false } });
  });

  it('rejects a correctly signed callback on another account before requesting payment evidence', async () => {
    const { checkout, paymentId } = await paidCheckout();
    expect((await verify(checkout, paymentId, 'bob')).status).toBe(404);
    expect(events.size).toBe(0);
    expect(calls.some(({ path }) => path.startsWith('/v1/payments/'))).toBe(false);
  });

  it('rejects forged interval, tier and signature before activation', async () => {
    const { checkout, paymentId } = await paidCheckout();
    for (const override of [{ interval: 'yearly' }, { tier: 'elite' }, { razorpay_signature: '0'.repeat(64) }]) {
      expect((await verify(checkout, paymentId, 'alice', override)).status).toBe(400);
    }
    expect(events.size).toBe(0);
    expect((await status()).body.data.state).toBe('TRIAL');
  });

  it.each(['plan', 'amount', 'currency', 'wrong subscription', 'authorized only'])(
    'rejects correctly signed checkout with mismatched provider %s', async (mismatch) => {
      const { checkout, paymentId } = await paidCheckout();
      const payment = payments.get(paymentId);
      if (mismatch === 'plan') providerSubscriptions.get(checkout.subscriptionId).plan_id = planIds.yearly;
      if (mismatch === 'amount') payment.amount = 100;
      if (mismatch === 'currency') payment.currency = 'USD';
      if (mismatch === 'wrong subscription') providerInvoices.get(payment.invoice_id).subscription_id = 'sub_Phase15Foreign1';
      if (mismatch === 'authorized only') Object.assign(payment, { status: 'authorized', captured: false });
      expect((await verify(checkout, paymentId)).status).toBe(409);
      expect((await status()).body.data.state).toBe('TRIAL');
      expect(invoices.size).toBe(0);
    },
  );

  it('replays the same verified callback without a second invoice or paid period extension', async () => {
    const { checkout, paymentId } = await paidCheckout();
    expect((await verify(checkout, paymentId)).status).toBe(200);
    expect((await postCheckout()).status).toBe(409);
    const paidUntil = subscriptions.get(users.alice).current_period_end;
    expect((await verify(checkout, paymentId)).status).toBe(200);
    expect(subscriptions.get(users.alice).current_period_end).toBe(paidUntil);
    expect(invoices.size).toBe(1);
    expect(events.size).toBe(1);
  });

  it('fails closed on missing or mismatched plan configuration and on live keys in test mode', async () => {
    vi.stubEnv('RAZORPAY_PLAN_STRIVA_MONTHLY', 'plan_striva_monthly');
    expect((await postCheckout()).status).toBe(503);
    configured();
    planAmountOverride = 100;
    expect((await postCheckout()).status).toBe(503);
    planAmountOverride = undefined;
    vi.stubEnv('RAZORPAY_KEY_ID', 'rzp_live_fixture');
    expect((await postCheckout()).status).toBe(503);
    expect(checkouts.size).toBe(0);
  });

  it('rejects unsigned, tampered, or missing-event-ID webhooks before persistence', async () => {
    const raw = '{"entity":"event"}';
    const signed = signature(webhookSecret, raw);
    for (const [body, header, sig] of [[raw, 'event_abc001', 'bad'], [`${raw} `, 'event_abc001', signed], [raw, '', signed]]) {
      const result = await request(app).post(`${api}/webhook/razorpay`).set('Content-Type', 'application/json')
        .set('x-razorpay-event-id', header).set('x-razorpay-signature', sig).send(body);
      expect(result.status).toBe(400);
    }
    expect(events.size).toBe(0);
  });

  it('processes a recurring charge and retries an event after its database update fails', async () => {
    const { checkout, paymentId } = await paidCheckout();
    expect((await verify(checkout, paymentId)).status).toBe(200);
    const firstEnd = subscriptions.get(users.alice).current_period_end;
    const nextPayment = fixtureCharge(checkout.subscriptionId, 79900, 'INR', now, now + 5_184_000);
    providerSubscriptions.get(checkout.subscriptionId).paid_count = 2;
    failNextApply = true;
    const deliver = () => webhook('event_phase15_retry', 'subscription.charged', checkout.subscriptionId, nextPayment);
    expect((await deliver()).status).toBe(500);
    expect([...events.values()].at(-1)?.status).toBe('FAILED');
    expect(subscriptions.get(users.alice).current_period_end).toBe(firstEnd);
    expect(invoices.size).toBe(1);
    expect((await deliver()).body.processed).toBe(true);
    expect((await deliver()).body.reason).toBe('DUPLICATE');
    expect(invoices.size).toBe(2);
    expect(subscriptions.get(users.alice).current_period_end).toBe(iso(now + 5_184_000));
  });

  it('serializes duplicate webhook requests and rejects a delivery ID reused with different content', async () => {
    const { checkout, paymentId } = await paidCheckout();
    const deliver = () => webhook('event_phase15_concurrent', 'subscription.charged', checkout.subscriptionId, paymentId);
    const results = await Promise.all([deliver(), deliver()]);
    expect(results.map((result) => result.status)).toEqual([200, 200]);
    expect(results.filter((result) => result.body.processed)).toHaveLength(1);
    expect((await webhook('event_phase15_concurrent', 'subscription.updated', checkout.subscriptionId)).status).toBe(409);
    expect(invoices.size).toBe(1);
  });

  it('reconciles a legacy paid subscription from provider evidence for its stored account only', async () => {
    const providerId = 'sub_Phase15Historical';
    Object.assign(subscriptions.get(users.alice), {
      status: 'active', razorpay_subscription_id: providerId, trial_ends_at: iso(now - 1),
    });
    providerSubscriptions.set(providerId, {
      id: providerId, plan_id: planIds.monthly, quantity: 1, paid_count: 1, total_count: 12, status: 'active',
      notes: { user_id: users.alice },
    });
    fixtureCharge(providerId);
    const { BillingService } = await import('../../src/modules/billing/services/BillingService');
    const { SubscriptionRepository } = await import('../../src/modules/billing/repositories/SubscriptionRepository');
    const { supabaseAdmin } = await import('../../src/database/supabase');
    const billing = new BillingService(new SubscriptionRepository(supabaseAdmin));
    await expect(billing.reconcileSubscription(users.bob, providerId)).rejects.toMatchObject({ statusCode: 404 });
    expect((await status()).body.data.hasVerifiedPaidAccess).toBe(false);
    await billing.reconcileSubscription(users.alice, providerId);
    await billing.reconcileSubscription(users.alice, providerId);
    expect((await status()).body.data).toMatchObject({ hasVerifiedPaidAccess: true, trialEndsAt: iso(now - 1) });
    expect(invoices.size).toBe(1);
  });

  it('records a mandate without payment and never activates an unrelated payment-only event', async () => {
    const created = await postCheckout();
    const checkout = created.body.data;
    providerSubscriptions.get(checkout.subscriptionId).status = 'authenticated';
    expect((await webhook('event_phase15_auth', 'subscription.authenticated', checkout.subscriptionId)).status).toBe(200);
    const unrelated = fixtureCharge('sub_Phase15Unbound1');
    const result = await webhook('event_phase15_unknown', 'payment.captured', undefined, unrelated);
    expect(result.status).toBeGreaterThanOrEqual(400);
    expect((await status()).body.data.state).toBe('TRIAL');
    expect(invoices.size).toBe(0);
  });

  it('uses provider lifecycle for failure, halt, pause, resume, cancellation and expiration', async () => {
    const { checkout, paymentId } = await paidCheckout();
    expect((await verify(checkout, paymentId)).status).toBe(200);
    const provider = providerSubscriptions.get(checkout.subscriptionId);
    for (const [state, event, entitlement] of [
      ['pending', 'subscription.pending', 'GRACE_PERIOD'],
      ['halted', 'subscription.halted', 'ACTIVE'],
      ['paused', 'subscription.paused', 'ACTIVE'],
      ['active', 'subscription.resumed', 'ACTIVE'],
    ]) {
      provider.status = state;
      expect((await webhook(`event_phase15_${state}`, event, checkout.subscriptionId)).status).toBe(200);
      expect((await status()).body.data.state).toBe(entitlement);
    }
    const cancel = await request(app).delete(`${api}/subscription`).auth('alice', auth);
    expect(cancel.status).toBe(200);
    expect((await status()).body.data).toMatchObject({ state: 'CANCELLED', hasAccess: true });
    provider.status = 'expired';
    expect((await webhook('event_phase15_expired', 'subscription.expired', checkout.subscriptionId)).status).toBe(200);
    expect((await status()).body.data).toMatchObject({ state: 'EXPIRED', hasAccess: false });
  });

  it('denies fabricated future paid periods at the status endpoint and premium workout route', async () => {
    const row = subscriptions.get(users.alice);
    Object.assign(row, { tier: 'free', status: 'active', current_period_end: iso(now + 360_000) });
    for (const state of ['active', 'past_due', 'canceled']) {
      row.status = state;
      expect((await status()).body.data.hasAccess).toBe(false);
      expect((await request(app).get('/api/v1/workouts/plans').auth('alice', auth)).status).toBe(403);
    }
    expect((await request(app).post(`${api}/checkout`).auth('alice', auth)).status).toBe(410);
  });

  it.each([
    ['refund.processed', 'refund', 'rfnd_Phase15Fixture', 'processed'],
    ['payment.dispute.created', 'dispute', 'disp_Phase15Fixture', 'open'],
    ['payment.dispute.won', 'dispute', 'disp_Phase15Fixture', 'won'],
    ['payment.dispute.lost', 'dispute', 'disp_Phase15Fixture', 'lost'],
  ])('stores %s as review required with signed payment linkage and no entitlement mutation', async (eventType, kind, id, state) => {
    const { checkout, paymentId } = await paidCheckout();
    expect((await verify(checkout, paymentId)).status).toBe(200);
    const receipt = [...invoices.values()][0];
    const deliver = () => webhook('event_reversal_fixture', eventType, undefined, undefined, now, {
      [kind]: { entity: { id, payment_id: paymentId, status: state, amount: 39900, currency: 'INR' } },
    });
    for (let replay = 0; replay < 2; replay++) {
      const result = await deliver();
      expect(result.status).toBe(200);
      expect(result.body).toMatchObject({ processed: false, reason: 'RECONCILIATION_REQUIRED' });
    }
    expect(events.size).toBe(2);
    expect([...events.values()].at(-1)).toMatchObject({
      status: 'REVIEW_REQUIRED', outcome: 'RECONCILIATION_REQUIRED',
      payload: { paymentId, reversalId: id, reversalStatus: state, amountPaise: 39900, currency: 'INR' },
    });
    expect(invoices.size).toBe(1);
    expect(invoices.get(paymentId)).toEqual(receipt);
    expect((await status()).body.data.hasVerifiedPaidAccess).toBe(true);
  });

  it('runs historical reconciliation dry-run with read-only calls and exposes qualifying and reversed evidence', async () => {
    const providerId = 'sub_Phase15DryRun001';
    Object.assign(subscriptions.get(users.alice), { status: 'active', razorpay_subscription_id: providerId });
    const provider = {
      id: providerId, plan_id: planIds.monthly, quantity: 1, paid_count: 1, total_count: 12, status: 'active',
      notes: { user_id: users.alice },
    };
    providerSubscriptions.set(providerId, provider);
    const paymentId = fixtureCharge(providerId);
    const { runConsumerReconciliation } = await import('../../scripts/reconcile_consumer_subscription');
    const dryRun = async (args = ['--dry-run']) => {
      calls.length = 0;
      const output: string[] = [];
      await runConsumerReconciliation(args, (line: string) => output.push(line));
      expect(calls.length).toBeGreaterThan(0);
      expect(calls.every(({ method }) => method === 'GET')).toBe(true);
      expect(checkouts.size + events.size + invoices.size).toBe(0);
      expect(subscriptions.get(users.alice).verified_paid_at).toBeUndefined();
      expect(output).toHaveLength(1);
      return JSON.parse(output[0]);
    };
    expect(await dryRun()).toMatchObject({ userId: users.alice, subscriptionId: providerId, qualifies: true, charge: { paymentId } });
    const olderPaymentId = fixtureCharge(providerId, 79900, 'INR', now - 5_184_000, now - 2_592_000);
    payments.get(olderPaymentId).amount_refunded = 25000;
    expect(await dryRun()).toMatchObject({ qualifies: false, charge: { paymentId }, refunds: [{ paymentId: olderPaymentId, amountPaise: 25000 }] });
    payments.get(olderPaymentId).amount_refunded = 0;
    provider.notes.user_id = users.bob;
    provider.plan_id = planIds.yearly;
    payments.get(paymentId).amount_refunded = 79900;
    providerDisputes.push({ id: 'disp_Phase15History', payment_id: paymentId, status: 'lost', amount: 79900, currency: 'INR' });
    expect(await dryRun(['--dry-run', users.alice, providerId])).toMatchObject({
      qualifies: false, refunds: [{ paymentId, amountPaise: 79900 }], disputes: [{ status: 'lost' }],
      issues: expect.arrayContaining(['PROVIDER_OWNER_NOTE_MISMATCH', 'PROVIDER_PLAN_MISMATCH', 'PROVIDER_DISPUTE_REVIEW_REQUIRED']),
    });
    delete (provider as { notes?: object }).notes;
    providerInvoices.clear();
    expect(await dryRun()).toMatchObject({ qualifies: false, issues: expect.arrayContaining(['PROVIDER_OWNER_NOTE_MISSING', 'MATCHING_PAID_INVOICE_MISSING']) });
    calls.length = 0;
    await expect(runConsumerReconciliation(['--apply', users.alice, providerId])).rejects.toMatchObject({ statusCode: 400 });
    await expect(runConsumerReconciliation(['--apply', users.alice, providerId, '--confirm', 'sub_WrongConfirmation'])).rejects.toMatchObject({ statusCode: 400 });
    vi.stubEnv('RAZORPAY_MODE', 'live');
    await expect(runConsumerReconciliation(['--dry-run'])).rejects.toMatchObject({ statusCode: 400 });
    expect(calls).toHaveLength(0);
  });
});
