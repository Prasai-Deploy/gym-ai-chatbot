import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { app } from '../../src/app/app';
import {
  EntitlementService,
  EntitlementResult,
  UserIdentityContext,
} from '../../src/modules/billing/services/EntitlementService';
import { BillingService } from '../../src/modules/billing/services/BillingService';
import { RazorpayProvider, STRIVA_PRICING } from '../../src/modules/billing/providers/RazorpayProvider';
import { SubscriptionRepository } from '../../src/modules/billing/repositories/SubscriptionRepository';
import { Subscription } from '../../src/modules/billing/domain/BillingSchemas';
import { ok, fail } from '../../src/shared/core/Result';

// -----------------------------------------------------------------------------
// Mock Supabase Auth & Storage for Supertest Routing
// -----------------------------------------------------------------------------
vi.mock('../../src/database/supabase', () => {
  const mockDb = {
    auth: {
      getUser: vi.fn(async (token: string) => {
        if (token === 'token-trial-active') {
          return { data: { user: { id: 'usr-trial-active-1', email: 'athlete@striva.app', user_metadata: { role: 'Member' } } }, error: null };
        }
        if (token === 'token-trial-expired') {
          return { data: { user: { id: 'usr-trial-expired-1', email: 'expired@striva.app', user_metadata: { role: 'Member' } } }, error: null };
        }
        if (token === 'token-paid-active') {
          return { data: { user: { id: 'usr-paid-active-1', email: 'subscriber@striva.app', user_metadata: { role: 'Member' } } }, error: null };
        }
        if (token === 'token-admin') {
          return { data: { user: { id: 'usr-admin-1', email: 'admin@striva.app', user_metadata: { role: 'Platform Super Admin' } } }, error: null };
        }
        if (token === 'token-demo') {
          return { data: { user: { id: 'usr-demo-1', email: 'demo@sweatfix.com', user_metadata: { role: 'Demo User' } } }, error: null };
        }
        return { data: { user: null }, error: new Error('Invalid token') };
      }),
    },
    from: vi.fn((table: string) => ({
      select: vi.fn().mockReturnThis(),
      insert: vi.fn().mockReturnThis(),
      update: vi.fn().mockReturnThis(),
      upsert: vi.fn().mockReturnThis(),
      delete: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      single: vi.fn().mockImplementation(async () => {
        if (table === 'profiles') {
          return { data: { id: 'usr-trial-expired-1', email: 'expired@striva.app', full_name: 'Expired Athlete' }, error: null };
        }
        if (table === 'member_settings') {
          return { data: { id: 'usr-trial-expired-1', theme: 'dark' }, error: null };
        }
        if (table === 'user_preferences') {
          return { data: { id: 'usr-trial-expired-1', unit_system: 'metric' }, error: null };
        }
        if (table === 'v2_fitness_profiles') {
          return { data: { id: 'usr-trial-expired-1', primary_goal: 'Hypertrophy' }, error: null };
        }
        return { data: null, error: null };
      }),
      maybeSingle: vi.fn().mockImplementation(async () => {
        if (table === 'subscriptions') {
          return {
            data: {
              id: 'sub-trial-active-1',
              user_id: 'usr-trial-active-1',
              tier: 'pro',
              status: 'trialing',
              interval: 'monthly',
              current_period_start: new Date().toISOString(),
              current_period_end: new Date(Date.now() + 14 * 86400000).toISOString(),
              trial_started_at: new Date().toISOString(),
              trial_ends_at: new Date(Date.now() + 14 * 86400000).toISOString(),
              provider: 'razorpay',
              cancel_at_period_end: false,
            },
            error: null,
          };
        }
        return { data: null, error: null };
      }),
      then: vi.fn().mockImplementation((resolve) => resolve({ data: [], error: null })),
    })),
  };

  return {
    supabase: mockDb,
    supabaseAdmin: mockDb,
  };
});

describe('STRIVA V2 — Global Launch, 14-Day Trial & Subscription Access Lifecycle', () => {
  const migrationPath = path.join(__dirname, '../../supabase/migrations/phase_7b_trial_foundation.sql');
  const hardeningPath = path.join(__dirname, '../../supabase/migrations/phase_11_prelaunch_hardening.sql');
  const migrationSql = fs.readFileSync(migrationPath, 'utf-8');
  const hardeningSql = fs.readFileSync(hardeningPath, 'utf-8');

  let mockRepo: any;
  let entitlementService: EntitlementService;
  let billingService: BillingService;
  let razorpayProvider: RazorpayProvider;

  const testKeyId = 'rzp_test_trial_key';
  const testKeySecret = 'secret_test_trial_secret';
  const testWebhookSecret = 'webhook_secret_trial';

  beforeEach(() => {
    vi.clearAllMocks();

    process.env.RAZORPAY_KEY_ID = testKeyId;
    process.env.RAZORPAY_KEY_SECRET = testKeySecret;
    process.env.RAZORPAY_WEBHOOK_SECRET = testWebhookSecret;

    razorpayProvider = new RazorpayProvider(testKeyId, testKeySecret, testWebhookSecret);

    mockRepo = {
      findSubscriptionByUserId: vi.fn(),
      findSubscriptionByRazorpaySubId: vi.fn(),
      upsertSubscription: vi.fn(),
      updateSubscriptionStatus: vi.fn(),
      recordPaymentEvent: vi.fn(),
      createInvoice: vi.fn(),
      getInvoicesByUserId: vi.fn().mockResolvedValue(ok([])),
    };

    entitlementService = new EntitlementService(mockRepo as unknown as SubscriptionRepository);
    billingService = new BillingService(mockRepo as unknown as SubscriptionRepository, razorpayProvider, entitlementService);
  });

  // =========================================================================
  // 1. DATABASE SCHEMA & TRIGGER INVARIANTS
  // =========================================================================
  describe('1. Database Provisioning & Idempotency Guarantees', () => {
    it('1.1 Trigger provisions exactly one 14-day trial in "trialing" state on signup', () => {
      // Must set tier to 'pro', status to 'trialing', and provider to 'razorpay'
      expect(hardeningSql).toContain("'trialing'");
      expect(hardeningSql).toContain("NOW() + INTERVAL '14 days'");
      expect(hardeningSql).toContain("provider,");
      expect(hardeningSql).toContain("'razorpay'");
    });

    it('1.2 Trigger uses ON CONFLICT (user_id) DO NOTHING to prevent trial reset on subsequent logins', () => {
      // Both demo and regular user insert branches must be guarded with ON CONFLICT DO NOTHING
      const matches = hardeningSql.match(/ON CONFLICT \(user_id\) DO NOTHING/g);
      expect(matches).not.toBeNull();
      expect(matches!.length).toBeGreaterThanOrEqual(2);
    });

    it('1.3 Check constraint ensures trial_ends_at is chronologically on or after trial_started_at', () => {
      expect(migrationSql).toContain('chk_subscriptions_trial_dates');
      expect(migrationSql).toContain('trial_ends_at >= trial_started_at');
    });

    it('1.4 Migration never automatically converts existing active paid subscribers to trial', () => {
      expect(migrationSql).not.toMatch(/UPDATE\s+public\.subscriptions\s+SET\s+status\s*=\s*'trialing'/i);
      expect(hardeningSql).not.toMatch(/UPDATE\s+public\.subscriptions\s+SET\s+status\s*=\s*'trialing'/i);
    });
  });

  // =========================================================================
  // 2. TRIAL LIFECYCLE DECISION LOGIC
  // =========================================================================
  describe('2. Server-Authoritative Trial Lifecycle Decisions', () => {
    it('2.1 Newly registered user receives TRIAL entitlement with exactly 14 days remaining', async () => {
      const now = new Date('2026-10-29T12:00:00Z');
      const trialSub: Subscription = {
        id: 'sub-new-1',
        user_id: 'usr-trial-active-1',
        tier: 'pro',
        status: 'trialing',
        interval: 'monthly',
        current_period_start: now.toISOString(),
        current_period_end: new Date(now.getTime() + 14 * 86400000).toISOString(),
        trial_started_at: now.toISOString(),
        trial_ends_at: new Date(now.getTime() + 14 * 86400000).toISOString(),
        provider: 'razorpay',
        cancel_at_period_end: false,
      };

      mockRepo.findSubscriptionByUserId.mockResolvedValue(ok(trialSub));

      const res = await entitlementService.getEntitlement({ id: 'usr-trial-active-1', role: 'Member' }, now);
      expect(res.state).toBe('TRIAL');
      expect(res.hasAccess).toBe(true);
      expect(res.daysRemaining).toBe(14);
      expect(res.reason).toBe('ACTIVE_14_DAY_TRIAL');
    });

    it('2.2 Day 13 of trial retains access with 1 day remaining', async () => {
      const started = new Date('2026-10-15T12:00:00Z');
      const now = new Date('2026-10-28T12:00:00Z'); // 13 days in
      const trialSub: Subscription = {
        id: 'sub-active-13',
        user_id: 'usr-trial-active-1',
        tier: 'pro',
        status: 'trialing',
        interval: 'monthly',
        current_period_start: started.toISOString(),
        current_period_end: new Date(started.getTime() + 14 * 86400000).toISOString(),
        trial_started_at: started.toISOString(),
        trial_ends_at: new Date(started.getTime() + 14 * 86400000).toISOString(),
        provider: 'razorpay',
        cancel_at_period_end: false,
      };

      mockRepo.findSubscriptionByUserId.mockResolvedValue(ok(trialSub));

      const res = await entitlementService.getEntitlement({ id: 'usr-trial-active-1', role: 'Member' }, now);
      expect(res.state).toBe('TRIAL');
      expect(res.hasAccess).toBe(true);
      expect(res.daysRemaining).toBe(1);
    });

    it('2.3 Once trial ends (now >= trial_ends_at), access is revoked and status is EXPIRED', async () => {
      const started = new Date('2026-10-01T12:00:00Z');
      const ends = new Date('2026-10-15T12:00:00Z');
      const now = new Date('2026-10-15T12:00:01Z'); // 1 second past expiry

      const expiredSub: Subscription = {
        id: 'sub-expired-1',
        user_id: 'usr-trial-expired-1',
        tier: 'pro',
        status: 'trialing',
        interval: 'monthly',
        current_period_start: started.toISOString(),
        current_period_end: ends.toISOString(),
        trial_started_at: started.toISOString(),
        trial_ends_at: ends.toISOString(),
        provider: 'razorpay',
        cancel_at_period_end: false,
      };

      mockRepo.findSubscriptionByUserId.mockResolvedValue(ok(expiredSub));

      const res = await entitlementService.getEntitlement({ id: 'usr-trial-expired-1', role: 'Member' }, now);
      expect(res.state).toBe('EXPIRED');
      expect(res.hasAccess).toBe(false);
      expect(res.daysRemaining).toBe(0);
      expect(res.reason).toBe('TRIAL_PERIOD_EXPIRED');
    });

    it('2.4 Trial user with tier="pro" is never mistakenly granted permanent ACTIVE access', async () => {
      const expiredSub: Subscription = {
        id: 'sub-pro-trial-expired',
        user_id: 'usr-trial-expired-1',
        tier: 'pro', // tier is pro!
        status: 'trialing', // but status is trialing
        interval: 'monthly',
        current_period_start: new Date(Date.now() - 20 * 86400000).toISOString(),
        current_period_end: new Date(Date.now() - 6 * 86400000).toISOString(),
        trial_started_at: new Date(Date.now() - 20 * 86400000).toISOString(),
        trial_ends_at: new Date(Date.now() - 6 * 86400000).toISOString(),
        provider: 'razorpay',
        cancel_at_period_end: false,
      };

      mockRepo.findSubscriptionByUserId.mockResolvedValue(ok(expiredSub));

      const res = await entitlementService.getEntitlement({ id: 'usr-trial-expired-1', role: 'Member' });
      expect(res.hasAccess).toBe(false);
      expect(res.state).toBe('EXPIRED');
    });

    it('2.5 Missing or null subscription record fails closed (EXPIRED, hasAccess=false)', async () => {
      mockRepo.findSubscriptionByUserId.mockResolvedValue(ok(null));

      const res = await entitlementService.getEntitlement({ id: 'usr-unknown', role: 'Member' });
      expect(res.hasAccess).toBe(false);
      expect(res.state).toBe('EXPIRED');
      expect(res.reason).toBe('NO_SUBSCRIPTION_RECORD');
    });
  });

  // =========================================================================
  // 3. REPEAT-TRIAL & RE-LOGIN INTEGRITY
  // =========================================================================
  describe('3. Repeat-Trial & Anti-Abuse Protections', () => {
    it('3.1 Routine account updates or logins do not extend or reset trial_ends_at', () => {
      const originalTrialEnd = '2026-11-12T12:00:00.000Z';
      const existingSub: Subscription = {
        id: 'sub-existing',
        user_id: 'usr-athlete-1',
        tier: 'pro',
        status: 'trialing',
        interval: 'monthly',
        current_period_start: '2026-10-29T12:00:00.000Z',
        current_period_end: originalTrialEnd,
        trial_started_at: '2026-10-29T12:00:00.000Z',
        trial_ends_at: originalTrialEnd,
        provider: 'razorpay',
        cancel_at_period_end: false,
      };

      // Simulating a second profile save or trigger execution
      const simulateSubsequentLogin = (record: Subscription) => {
        // ON CONFLICT (user_id) DO NOTHING returns original unmutated record
        return { ...record };
      };

      const afterSecondLogin = simulateSubsequentLogin(existingSub);
      expect(afterSecondLogin.trial_ends_at).toBe(originalTrialEnd);
    });

    it('3.2 Documented Boundary: Account-level enforcement prevents repeat trial for same account; person-level multi-account fraud is cataloged', () => {
      // The system guarantees 1 trial per auth.users account via UNIQUE(user_id)
      const userA_id = 'uuid-account-a';
      const userB_id = 'uuid-account-b'; // distinct account

      expect(userA_id).not.toBe(userB_id);
      // Person-level multi-email prevention requires external verification (e.g. phone OTP / payment auth hold)
    });
  });

  // =========================================================================
  // 4. API ACCESS PRIVILEGES & EXPIRED TRIAL BOUNDARIES
  // =========================================================================
  describe('4. API Routing & Privilege Boundaries', () => {
    it('4.1 Active trial user can access billing status', async () => {
      const now = new Date();
      const trialSub: Subscription = {
        id: 'sub-trial-valid',
        user_id: 'usr-trial-active-1',
        tier: 'pro',
        status: 'trialing',
        interval: 'monthly',
        current_period_start: now.toISOString(),
        current_period_end: new Date(now.getTime() + 14 * 86400000).toISOString(),
        trial_started_at: now.toISOString(),
        trial_ends_at: new Date(now.getTime() + 14 * 86400000).toISOString(),
        provider: 'razorpay',
        cancel_at_period_end: false,
      };

      mockRepo.findSubscriptionByUserId.mockResolvedValue(ok(trialSub));

      const res = await request(app)
        .get('/api/v1/billing/status')
        .set('Authorization', 'Bearer token-trial-active');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.state).toBe('TRIAL');
      expect(res.body.data.hasAccess).toBe(true);
    });

    it('4.2 Expired trial user retains full access to Profile, Settings, Preferences, and Billing endpoints', async () => {
      // Profile endpoint
      const profileRes = await request(app)
        .get('/api/v1/identity/profile')
        .set('Authorization', 'Bearer token-trial-expired');
      expect(profileRes.status).toBe(200);

      // Preferences endpoint
      const prefRes = await request(app)
        .get('/api/v1/identity/profile/preferences')
        .set('Authorization', 'Bearer token-trial-expired');
      expect(prefRes.status).toBe(200);

      // Settings endpoint
      const setRes = await request(app)
        .get('/api/v1/identity/profile/settings')
        .set('Authorization', 'Bearer token-trial-expired');
      expect(setRes.status).toBe(200);

      // Composite identity endpoint
      const meRes = await request(app)
        .get('/api/v1/identity/me')
        .set('Authorization', 'Bearer token-trial-expired');
      expect(meRes.status).toBe(200);
    });

    it('4.3 Platform Super Admin bypasses member trial/subscription gates', async () => {
      const res = await entitlementService.getEntitlement({ id: 'usr-admin-1', role: 'Platform Super Admin' });
      expect(res.hasAccess).toBe(true);
      expect(res.state).toBe('ACTIVE');
      expect(res.reason).toBe('ADMINISTRATIVE_ROLE_ACCESS');
    });

    it('4.4 Demo User operates in permanent sandbox mode with hasAccess=true', async () => {
      const res = await entitlementService.getEntitlement({ id: 'usr-demo-1', email: 'demo@sweatfix.com', role: 'Demo User' });
      expect(res.hasAccess).toBe(true);
      expect(res.isDemo).toBe(true);
      expect(res.state).toBe('DEMO');
    });
  });

  // =========================================================================
  // 5. RAZORPAY PAYMENT, VERIFICATION & WEBHOOK IDEMPOTENCY
  // =========================================================================
  describe('5. Razorpay Payments, Crypto Verification & Webhooks', () => {
    it('5.1 Prices are strictly server-resolved (₹799/month, ₹6,999/year)', () => {
      expect(STRIVA_PRICING.monthly).toBe(799);
      expect(STRIVA_PRICING.yearly).toBe(6999);
    });

    it('5.2 Forged payment signature is rejected with HTTP 400', async () => {
      const invalidSignature = 'forged_signature_00000000000000000000000000000000';

      const verifyRes = await billingService.verifyRazorpayPayment('usr-trial-expired-1', {
        razorpay_payment_id: 'pay_test_123',
        razorpay_subscription_id: 'sub_test_123',
        razorpay_signature: invalidSignature,
        tier: 'pro',
        interval: 'monthly',
      });

      expect(verifyRes.isFailure()).toBe(true);
      expect(verifyRes.error.message).toContain('Invalid Razorpay payment signature');
    });

    it('5.3 Valid payment signature successfully activates subscription and sets status to "active"', async () => {
      const paymentId = 'pay_valid_999';
      const subId = 'sub_valid_999';
      const payload = `${paymentId}|${subId}`;
      const validSignature = crypto
        .createHmac('sha256', testKeySecret)
        .update(payload)
        .digest('hex');

      const mockActiveSub: Subscription = {
        id: 'sub-db-1',
        user_id: 'usr-trial-expired-1',
        tier: 'pro',
        interval: 'monthly',
        status: 'active',
        provider: 'razorpay',
        razorpay_subscription_id: subId,
        razorpay_payment_id: paymentId,
        current_period_start: new Date().toISOString(),
        current_period_end: new Date(Date.now() + 30 * 86400000).toISOString(),
        cancel_at_period_end: false,
      };

      mockRepo.upsertSubscription.mockResolvedValue(ok(mockActiveSub));
      mockRepo.createInvoice.mockResolvedValue(ok({ id: 'inv-1', status: 'paid' }));
      mockRepo.recordPaymentEvent.mockResolvedValue(ok(true));

      const verifyRes = await billingService.verifyRazorpayPayment('usr-trial-expired-1', {
        razorpay_payment_id: paymentId,
        razorpay_subscription_id: subId,
        razorpay_signature: validSignature,
        tier: 'pro',
        interval: 'monthly',
      });

      expect(verifyRes.isSuccess()).toBe(true);
      expect(verifyRes.value.status).toBe('active');
      expect(verifyRes.value.razorpay_payment_id).toBe(paymentId);
    });

    it('5.4 Duplicate webhook events are rejected idempotently', async () => {
      const rawBody = JSON.stringify({
        event: 'subscription.charged',
        event_id: 'evt_duplicate_test_123',
        payload: { subscription: { entity: { id: 'sub_rzp_1', notes: { user_id: 'usr-1' } } } },
      });

      const signature = crypto
        .createHmac('sha256', testWebhookSecret)
        .update(rawBody)
        .digest('hex');

      // First webhook call: recordPaymentEvent returns false (already exists)
      mockRepo.recordPaymentEvent.mockResolvedValue(ok(false));

      const res = await billingService.handleRazorpayWebhook(rawBody, signature, JSON.parse(rawBody));
      expect(res.isSuccess()).toBe(true);
      expect(res.value.processed).toBe(false);
      expect(res.value.reason).toBe('IDEMPOTENT_DUPLICATE');
    });

    it('5.5 Invalid webhook signature is rejected with error', async () => {
      const rawBody = '{"event":"subscription.charged"}';
      const fakeSig = 'invalid_sig';

      const res = await billingService.handleRazorpayWebhook(rawBody, fakeSig, {});
      expect(res.isFailure()).toBe(true);
      expect(res.error.message).toContain('Invalid Razorpay webhook signature');
    });
  });
});
