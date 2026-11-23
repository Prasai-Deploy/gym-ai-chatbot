import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import { app } from '../../src/app/app';
import { BillingService } from '../../src/modules/billing/services/BillingService';
import { RazorpayProvider } from '../../src/modules/billing/providers/RazorpayProvider';
import { SubscriptionRepository } from '../../src/modules/billing/repositories/SubscriptionRepository';
import { EntitlementService } from '../../src/modules/billing/services/EntitlementService';
import { ok } from '../../src/shared/core/Result';
import { Subscription } from '../../src/modules/billing/domain/BillingSchemas';

// Mock Supabase Auth
vi.mock('../../src/database/supabase', () => {
  const mockDb = {
    auth: {
      getUser: vi.fn(async (token: string) => {
        if (token === 'token-member-valid') {
          return {
            data: {
              user: {
                id: 'usr-member-canonical',
                email: 'member@striva.app',
                user_metadata: { role: 'Member' },
              },
            },
            error: null,
          };
        }
        if (token === 'token-demo-user') {
          return {
            data: {
              user: {
                id: 'usr-demo-1',
                email: 'demo@sweatfix.com',
                user_metadata: { role: 'Demo User' },
              },
            },
            error: null,
          };
        }
        if (token === 'token-owner') {
          return {
            data: {
              user: {
                id: 'usr-owner-1',
                email: 'owner@striva.app',
                user_metadata: { role: 'Gym Owner' },
              },
            },
            error: null,
          };
        }
        return { data: { user: null }, error: new Error('Invalid token') };
      }),
    },
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      insert: vi.fn().mockReturnThis(),
      update: vi.fn().mockReturnThis(),
      upsert: vi.fn().mockReturnThis(),
      delete: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      or: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: null, error: null }),
      maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
      then: vi.fn().mockImplementation((resolve) => resolve({ data: [], error: null })),
    })),
  };

  return {
    supabase: mockDb,
    supabaseAdmin: mockDb,
    createUserClient: () => mockDb,
  };
});

describe('STRIVA V2 Phase 7.5F — Single-Plan Pricing & Razorpay Checkout Hardening', () => {
  const testKeyId = 'rzp_test_canonical_key';
  const testKeySecret = 'secret_test_canonical_secret';
  let mockProvider: RazorpayProvider;
  let mockRepo: any;
  let service: BillingService;

  beforeEach(() => {
    vi.clearAllMocks();

    process.env.RAZORPAY_KEY_ID = testKeyId;
    process.env.RAZORPAY_KEY_SECRET = testKeySecret;
    process.env.RAZORPAY_WEBHOOK_SECRET = 'webhook_secret_test';

    mockProvider = new RazorpayProvider(testKeyId, testKeySecret, 'webhook_secret_test');

    mockRepo = {
      findSubscriptionByUserId: vi.fn(async (userId: string) => {
        return ok<Subscription>({
          id: 'sub-canonical-1',
          user_id: userId,
          tier: 'pro',
          interval: 'monthly',
          status: 'trialing',
          current_period_start: new Date(Date.now() - 1000).toISOString(),
          current_period_end: new Date(Date.now() + 10 * 86400000).toISOString(),
          trial_started_at: new Date().toISOString(),
          trial_ends_at: new Date(Date.now() + 10 * 86400000).toISOString(),
          cancel_at_period_end: false,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });
      }),
      findCheckout: vi.fn().mockResolvedValue(null),
      beginEvent: vi.fn(),
    };

    const entitlementService = new EntitlementService(mockRepo);
    service = new BillingService(mockRepo, mockProvider, entitlementService);
  });

  // TEST 6: Checkout requires authenticated user
  // The mounted checkout pricing, ownership and verification cases are in the Phase 15B suite.
  it('TEST 6: Checkout requires authenticated user (fails closed with 401)', async () => {
    const httpRes = await request(app)
      .post('/api/v1/billing/razorpay/checkout')
      .send({ interval: 'monthly' });

    expect(httpRes.status).toBe(401);
  });

  // TEST 10: Unverified payment cannot activate membership
  it('TEST 10: Unverified payment cannot activate membership', async () => {
    const paymentId = 'pay_canonical_888';
    const subId = 'sub_canonical_888';
    const tamperedSignature = 'tampered_signature_hex_000';

    const res = await service.verifyRazorpayPayment('usr-member-canonical', {
      razorpay_payment_id: paymentId,
      razorpay_subscription_id: subId,
      razorpay_signature: tamperedSignature,
      tier: 'pro',
      interval: 'monthly',
    });

    expect(res.isFailure()).toBe(true);
    expect(mockRepo.beginEvent).not.toHaveBeenCalled();
  });

  // TEST 11: Canceled checkout does not alter membership
  it('TEST 11: Canceled checkout does not alter membership state', async () => {
    // Calling status endpoint confirms subscription state remains intact
    const statusRes = await service.getSubscriptionStatus('usr-member-canonical');
    expect(statusRes.isSuccess()).toBe(true);
    expect(statusRes.value.hasAccess).toBe(true);
    expect(statusRes.value.state).toBe('TRIAL');
    expect(mockRepo.beginEvent).not.toHaveBeenCalled();
  });

  // TEST 12: Existing paid user is not downgraded
  it('TEST 12: Existing paid user is not downgraded', async () => {
    mockRepo.findSubscriptionByUserId.mockResolvedValueOnce(
      ok<Subscription>({
        id: 'sub-paid-user',
        user_id: 'usr-paid-1',
        tier: 'pro',
        interval: 'yearly',
        provider: 'razorpay',
        razorpay_state: 'active',
        razorpay_subscription_id: 'sub_VerifiedFixture',
        razorpay_payment_id: 'pay_VerifiedFixture',
        verified_paid_at: new Date(Date.now() - 1000).toISOString(),
        status: 'active',
        current_period_start: new Date(Date.now() - 1000).toISOString(),
        current_period_end: new Date(Date.now() + 200 * 86400000).toISOString(),
        cancel_at_period_end: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
    );

    const statusRes = await service.getSubscriptionStatus('usr-paid-1');
    expect(statusRes.isSuccess()).toBe(true);
    expect(statusRes.value.state).toBe('ACTIVE');
    expect(statusRes.value.hasAccess).toBe(true);
  });

  // TEST 16: Demo user cannot create a real Razorpay subscription
  it('TEST 16: Demo user cannot create a real Razorpay subscription (fails closed)', async () => {
    const res = await service.createRazorpayCheckout(
      'usr-demo-1',
      'pro',
      'monthly',
      { email: 'demo@sweatfix.com', role: 'Demo User' }
    );

    expect(res.isFailure()).toBe(true);
    expect(res.error).toMatchObject({ code: 'BILLING_RETIRED', statusCode: 410 });
  });

  // TEST 17: B2B billing remains isolated from member billing
  it('TEST 17: B2B billing remains isolated from member billing', async () => {
    // Normal member requesting admin metrics gets 403 Forbidden
    const memberRes = await request(app)
      .get('/api/v1/billing/admin/metrics')
      .set('Authorization', 'Bearer token-member-valid');

    expect(memberRes.status).toBe(403);

    // Gym Owner requesting platform metrics gets 403 Forbidden
    const ownerRes = await request(app)
      .get('/api/v1/billing/admin/metrics')
      .set('Authorization', 'Bearer token-owner');

    expect(ownerRes.status).toBe(403);
  });
});
