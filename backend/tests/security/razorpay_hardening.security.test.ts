import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import crypto from 'crypto';
import { app } from '../../src/app/app';
import { BillingService } from '../../src/modules/billing/services/BillingService';
import { RazorpayProvider } from '../../src/modules/billing/providers/RazorpayProvider';
import { SubscriptionRepository } from '../../src/modules/billing/repositories/SubscriptionRepository';
import { EntitlementService } from '../../src/modules/billing/services/EntitlementService';
import { ok } from '../../src/shared/core/Result';
import { Subscription } from '../../src/modules/billing/domain/BillingSchemas';

// ---------------------------------------------------------------------------
// Supabase & Auth Mocks for Route Tests
// ---------------------------------------------------------------------------
vi.mock('../../src/database/supabase', () => {
  const mockDb = {
    auth: {
      getUser: vi.fn(async (token: string) => {
        if (token === 'token-member-1') {
          return { data: { user: { id: 'usr-member-100', email: 'member100@striva.app', user_metadata: { role: 'Member' } } }, error: null };
        }
        if (token === 'token-demo') {
          return { data: { user: { id: 'usr-demo-1', email: 'demo@sweatfix.com', user_metadata: { role: 'Demo User' } } }, error: null };
        }
        return { data: { user: null }, error: new Error('Invalid token') };
      }),
    },
    from: vi.fn((table: string) => {
      return {
        select: vi.fn().mockReturnThis(),
        insert: vi.fn().mockReturnThis(),
        update: vi.fn().mockReturnThis(),
        upsert: vi.fn().mockReturnThis(),
        delete: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        or: vi.fn().mockReturnThis(),
        order: vi.fn().mockReturnThis(),
        limit: vi.fn().mockReturnThis(),
        single: vi.fn().mockImplementation(async () => {
          if (table === 'subscriptions') {
            return {
              data: {
                id: 'sub-100',
                user_id: 'usr-member-100',
                tier: 'pro',
                interval: 'monthly',
                status: 'trialing',
                current_period_start: new Date(Date.now() - 1000).toISOString(),
                current_period_end: new Date(Date.now() + 10 * 86400000).toISOString(),
                trial_started_at: new Date().toISOString(),
                trial_ends_at: new Date(Date.now() + 10 * 86400000).toISOString(),
                cancel_at_period_end: false,
              },
              error: null,
            };
          }
          return { data: null, error: null };
        }),
        maybeSingle: vi.fn().mockImplementation(async () => {
          if (table === 'subscriptions') {
            return {
              data: {
                id: 'sub-100',
                user_id: 'usr-member-100',
                tier: 'pro',
                interval: 'monthly',
                status: 'trialing',
                current_period_start: new Date(Date.now() - 1000).toISOString(),
                current_period_end: new Date(Date.now() + 10 * 86400000).toISOString(),
                trial_started_at: new Date().toISOString(),
                trial_ends_at: new Date(Date.now() + 10 * 86400000).toISOString(),
                cancel_at_period_end: false,
              },
              error: null,
            };
          }
          return { data: null, error: null };
        }),
        then: vi.fn().mockImplementation((resolve) => resolve({ data: [], error: null })),
      };
    }),
  };

  return {
    supabase: mockDb,
    supabaseAdmin: mockDb,
    createUserClient: () => mockDb,
  };
});

describe('STRIVA V2 — Phase 7.5D Razorpay & Subscription Hardening Suite', () => {
  const testKeyId = 'rzp_test_key_phase7d';
  const testKeySecret = 'test_secret_key_phase7d';
  const testWebhookSecret = 'test_whsec_secret_phase7d';

  let provider: RazorpayProvider;
  let mockRepo: any;
  let entitlementService: EntitlementService;
  let service: BillingService;

  beforeEach(() => {
    provider = new RazorpayProvider(testKeyId, testKeySecret, testWebhookSecret);
    mockRepo = {
      findCheckout: vi.fn(),
      beginEvent: vi.fn(),
      findSubscriptionByUserId: vi.fn(),
      getInvoices: vi.fn().mockResolvedValue(ok([])),
    };
    entitlementService = new EntitlementService(mockRepo);
    service = new BillingService(mockRepo, provider, entitlementService);
  });

  const computeHmac = (payload: string, secret: string): string => {
    return crypto.createHmac('sha256', secret).update(payload).digest('hex');
  };

  // =========================================================================
  // 1. REMOVE CLIENT-CONTROLLED SUBSCRIPTION MUTATION
  // =========================================================================
  it('TEST 1: PATCH /api/v1/billing/subscription is completely removed (returns 404)', async () => {
    const res = await request(app)
      .patch('/api/v1/billing/subscription')
      .set('Authorization', 'Bearer token-member-1')
      .send({ tier: 'elite', status: 'active' });

    expect(res.status).toBe(404);
  });

  it('TEST 2: Normal member cannot call any client endpoint to grant itself active paid subscription', async () => {
    // Attempting to self-upgrade via PATCH /api/v1/billing/subscription fails with 404
    const res = await request(app)
      .patch('/api/v1/billing/subscription')
      .set('Authorization', 'Bearer token-member-1')
      .send({ tier: 'pro', status: 'active', current_period_end: '2099-01-01T00:00:00.000Z' });

    expect(res.status).toBe(404);
  });

  // =========================================================================
  // 2. LEGACY UNVERIFIED WEBHOOK DEPRECATION
  // =========================================================================
  it('TEST 3: Legacy POST /api/v1/billing/webhook is deprecated and returns HTTP 410 Gone', async () => {
    const res = await request(app)
      .post('/api/v1/billing/webhook')
      .send({ event: 'checkout.session.completed', user_id: 'usr-member-100', tier: 'pro' });

    expect(res.status).toBe(410);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('ENDPOINT_DEPRECATED');
  });

  // =========================================================================
  // 3. CANONICAL RAZORPAY WEBHOOK HARDENING
  // =========================================================================
  it('TEST 4: Webhook rejects request when HMAC SHA-256 signature is missing or invalid', async () => {
    const rawBody = JSON.stringify({ event: 'payment.captured' });

    // Missing signature
    const resMissing = await service.handleRazorpayWebhook(rawBody, '', 'event_fixture01');
    expect(resMissing.isFailure()).toBe(true);
    expect(resMissing.error.message).toContain('Invalid Razorpay webhook signature');

    // Invalid signature
    const resInvalid = await service.handleRazorpayWebhook(rawBody, 'invalid_sig', 'event_fixture01');
    expect(resInvalid.isFailure()).toBe(true);
    expect(resInvalid.error.message).toContain('Invalid Razorpay webhook signature');
  });

  it('TEST 5: Webhook signature verification fails closed if webhook secret is not configured on server', async () => {
    const providerWithoutSecret = new RazorpayProvider(testKeyId, testKeySecret, '');
    vi.spyOn(providerWithoutSecret, 'getWebhookSecret').mockReturnValue('');
    const serviceWithoutSecret = new BillingService(mockRepo, providerWithoutSecret);

    const rawBody = JSON.stringify({ event: 'payment.captured' });
    const sig = computeHmac(rawBody, 'some_secret');

    const res = await serviceWithoutSecret.handleRazorpayWebhook(rawBody, sig, 'event_fixture01');
    expect(res.isFailure()).toBe(true);
    expect(res.error.message).toContain('Razorpay webhook is unconfigured');
  });

  it('TEST 6: Webhook rejects request when raw body is tampered with', async () => {
    const originalBody = JSON.stringify({ event: 'payment.captured', amount: 149900 });
    const signature = computeHmac(originalBody, testWebhookSecret);

    const tamperedBody = JSON.stringify({ event: 'payment.captured', amount: 0 });

    const res = await service.handleRazorpayWebhook(tamperedBody, signature, 'event_fixture01');
    expect(res.isFailure()).toBe(true);
    expect(res.error.message).toContain('Invalid Razorpay webhook signature');
  });

  it('TEST 7: Webhook rejects malformed payloads missing event name', async () => {
    const rawBody = JSON.stringify({ some_random_field: 123 });
    const signature = computeHmac(rawBody, testWebhookSecret);

    const res = await service.handleRazorpayWebhook(rawBody, signature, 'event_fixture01');
    expect(res.isFailure()).toBe(true);
    expect(res.error.message).toContain('Malformed Razorpay webhook payload');
  });

  // =========================================================================
  // Phase 15B covers durable webhook transitions through the mounted routes and PostgreSQL.
  // =========================================================================
  it('TEST 14: the checkout service rejects mandate setup for the free tier', async () => {
    const res = await service.createRazorpayCheckout('usr-member-100', 'free' as any, 'monthly');
    expect(res.isFailure()).toBe(true);
    expect(res.error).toMatchObject({ code: 'BILLING_RETIRED', statusCode: 410 });
  });

  it('TEST 15: POST /api/v1/billing/razorpay/verify requires valid cryptographic signature', async () => {
    const paymentId = 'pay_test_555';
    const subId = 'sub_test_555';
    const invalidSignature = 'invalid_signature_hex';
    mockRepo.findCheckout.mockResolvedValue({
      tier: 'pro', interval: 'monthly', mode: 'test', provider_subscription_id: subId,
    });

    const res = await service.verifyRazorpayPayment('usr-member-100', {
      razorpay_payment_id: paymentId,
      razorpay_subscription_id: subId,
      razorpay_signature: invalidSignature,
      tier: 'pro',
      interval: 'monthly',
    });

    expect(res.isFailure()).toBe(true);
    expect(res.error.message).toContain('Invalid Razorpay payment signature');
    expect(mockRepo.beginEvent).not.toHaveBeenCalled();
  });

  // =========================================================================
  // 5. BILLING STATUS & SENSITIVE CREDENTIAL EXCLUSION
  // =========================================================================
  it('TEST 17: GET /api/v1/billing/status returns authoritative entitlement without exposing provider secrets', async () => {
    const existingSub: Subscription = {
      id: 'sub-100',
      user_id: 'usr-member-100',
      tier: 'pro',
      interval: 'monthly',
      status: 'active',
      provider: 'razorpay',
      razorpay_state: 'active',
      razorpay_subscription_id: 'sub_VerifiedFixture',
      razorpay_payment_id: 'pay_VerifiedFixture',
      verified_paid_at: new Date(Date.now() - 1000).toISOString(),
      current_period_start: new Date(Date.now() - 1000).toISOString(),
      current_period_end: new Date(Date.now() + 20 * 86400000).toISOString(),
      cancel_at_period_end: false,
      canceled_at: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    mockRepo.findSubscriptionByUserId.mockResolvedValue(ok(existingSub));

    const res = await service.getSubscriptionStatus('usr-member-100', { id: 'usr-member-100', role: 'Member' });
    expect(res.isSuccess()).toBe(true);
    const data = res.value;

    // Must include authoritative fields
    expect(data.state).toBe('ACTIVE');
    expect(data.hasAccess).toBe(true);
    expect(data.daysRemaining).toBe(20);
    expect(data.tier).toBe('pro');
    expect(data.status).toBe('active');
    expect(data.cancelAtPeriodEnd).toBe(false);

    // Must NEVER leak secrets
    expect((data as any).razorpay_key_secret).toBeUndefined();
    expect((data as any).keySecret).toBeUndefined();
    expect((data as any).webhookSecret).toBeUndefined();
  });

  it('TEST 18: GET /api/v1/billing/status works for Demo User without database lookups', async () => {
    const res = await service.getSubscriptionStatus('usr-demo-1', {
      id: 'usr-demo-1',
      email: 'demo@sweatfix.com',
      role: 'Demo User',
    });

    expect(res.isSuccess()).toBe(true);
    const data = res.value;
    expect(data.state).toBe('DEMO');
    expect(data.hasAccess).toBe(true);
  });
});
