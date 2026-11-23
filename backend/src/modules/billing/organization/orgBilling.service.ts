import crypto from 'crypto';
import { createUserClient } from '@database/supabase';
import { OrgBillingRepository, orgBillingRepository } from './orgBilling.repository';
import {
  OrgSubscription,
  OrgSubscriptionPlan,
  OrgBillingAccount,
  OrgInvoice,
  OrgCheckoutIntentResult,
  OrgFinancialSummary,
  OrgSubscriptionStatus,
  VALID_ORG_SUBSCRIPTION_TRANSITIONS,
} from './orgBilling.types';
import { CreateOrgCheckoutDTOType, VerifyOrgPaymentDTOType } from './orgBilling.schemas';
import { ValidationError, PublicAppError, NotFoundError } from '@errors/AppError';
import { logger } from '@logger/index';
import { env } from '@config/env';

export class OrgBillingService {
  private readonly baseUrl: string = 'https://api.razorpay.com/v1';

  constructor(private readonly repo: OrgBillingRepository = orgBillingRepository) {}

  private getKeyId(): string {
    return (
      process.env.RAZORPAY_ORG_KEY_ID ||
      env.RAZORPAY_KEY_ID ||
      process.env.RAZORPAY_KEY_ID ||
      ''
    );
  }

  private getKeySecret(): string {
    return (
      process.env.RAZORPAY_ORG_KEY_SECRET ||
      env.RAZORPAY_KEY_SECRET ||
      process.env.RAZORPAY_KEY_SECRET ||
      ''
    );
  }

  private getWebhookSecret(): string {
    return (
      process.env.RAZORPAY_ORG_WEBHOOK_SECRET ||
      env.RAZORPAY_WEBHOOK_SECRET ||
      process.env.RAZORPAY_WEBHOOK_SECRET ||
      ''
    );
  }

  /**
   * Helper function for constant-time string comparison to prevent timing attacks.
   */
  public constantTimeCompare(a: string, b: string): boolean {
    if (typeof a !== 'string' || typeof b !== 'string') return false;

    const bufA = Buffer.from(a, 'utf8');
    const bufB = Buffer.from(b, 'utf8');

    if (bufA.length !== bufB.length) return false;

    return crypto.timingSafeEqual(bufA, bufB);
  }

  /**
   * Cryptographically verifies Razorpay payment signature using HMAC SHA-256.
   * Format: `${orderOrSubId}|${paymentId}` or `${paymentId}|${orderOrSubId}`
   */
  public verifyPaymentSignature(
    paymentId: string,
    orderOrSubscriptionId: string,
    signature: string
  ): boolean {
    const keySecret = this.getKeySecret();
    if (!signature || !paymentId || !orderOrSubscriptionId || !keySecret) {
      return false;
    }

    try {
      // Razorpay Order format: order_id + "|" + razorpay_payment_id
      const payloadOrder = `${orderOrSubscriptionId}|${paymentId}`;
      const expectedSignatureOrder = crypto
        .createHmac('sha256', keySecret)
        .update(payloadOrder)
        .digest('hex');

      if (this.constantTimeCompare(signature, expectedSignatureOrder)) {
        return true;
      }

      // Razorpay Subscription format: razorpay_payment_id + "|" + subscription_id
      const payloadSub = `${paymentId}|${orderOrSubscriptionId}`;
      const expectedSignatureSub = crypto
        .createHmac('sha256', keySecret)
        .update(payloadSub)
        .digest('hex');

      return this.constantTimeCompare(signature, expectedSignatureSub);
    } catch {
      return false;
    }
  }

  /**
   * Cryptographically verifies Razorpay webhook signature over the exact raw body string.
   */
  public verifyWebhookSignature(rawBody: string, signature: string): boolean {
    const webhookSecret = this.getWebhookSecret();
    if (!signature || !rawBody || !webhookSecret) {
      return false;
    }

    try {
      const expectedSignature = crypto
        .createHmac('sha256', webhookSecret)
        .update(rawBody)
        .digest('hex');

      return this.constantTimeCompare(signature, expectedSignature);
    } catch {
      return false;
    }
  }

  /**
   * Validates if a state machine transition is permitted.
   */
  public validateTransition(
    current: OrgSubscriptionStatus,
    target: OrgSubscriptionStatus
  ): boolean {
    if (current === target) return true;
    const allowed = VALID_ORG_SUBSCRIPTION_TRANSITIONS[current] || [];
    return allowed.includes(target);
  }

  // 1. BILLING STATUS & PLANS
  public async getBillingStatus(orgId: string): Promise<{
    subscription: OrgSubscription | null;
    billingAccount: OrgBillingAccount | null;
    availablePlans: OrgSubscriptionPlan[];
    pricingStatus: 'configured' | 'unconfigured';
    taxStatus: 'configured' | 'unconfigured';
    hasActiveSubscription: boolean;
  }> {
    const [sub, account, plans] = await Promise.all([
      this.repo.getSubscription(orgId),
      this.repo.getBillingAccount(orgId),
      this.repo.listPlans(),
    ]);

    const hasConfiguredPlans = plans.some((p) => p.is_configured && p.amount_paise && p.amount_paise > 0);
    const hasActiveSubscription = sub?.status === 'active';

    return {
      subscription: sub,
      billingAccount: account,
      availablePlans: plans,
      pricingStatus: hasConfiguredPlans ? 'configured' : 'unconfigured',
      taxStatus: account?.tax_status === 'verified' ? 'configured' : 'unconfigured',
      hasActiveSubscription,
    };
  }

  public async getPlans(): Promise<OrgSubscriptionPlan[]> {
    return this.repo.listPlans();
  }

  public async getBillingAccount(orgId: string): Promise<OrgBillingAccount | null> {
    return this.repo.getBillingAccount(orgId);
  }

  public async updateBillingAccount(
    orgId: string,
    data: Partial<OrgBillingAccount>
  ): Promise<OrgBillingAccount> {
    return this.repo.upsertBillingAccount(orgId, data);
  }

  // Checkout and settlement require an attested, atomic payment binding.
  private paymentUnavailable(): never {
    throw new PublicAppError(
      'ORGANIZATION_PAYMENT_UNAVAILABLE',
      'Organization payments are temporarily unavailable. Please try again later.',
      503,
      true,
    );
  }

  public async createCheckoutIntent(_orgId: string, _dto?: CreateOrgCheckoutDTOType): Promise<OrgCheckoutIntentResult> {
    return this.paymentUnavailable();
  }

  public async verifyPayment(_orgId: string, _dto?: VerifyOrgPaymentDTOType): Promise<{
    subscription: OrgSubscription;
    invoice: OrgInvoice;
  }> {
    return this.paymentUnavailable();
  }

  // 4. CANCEL SUBSCRIPTION
  public async cancelSubscription(
    orgId: string,
    cancelAtPeriodEnd: boolean = true,
    reason?: string
  ): Promise<OrgSubscription> {
    const sub = await this.repo.getSubscription(orgId);
    if (!sub || sub.status !== 'active') {
      throw new ValidationError('Organization does not have an active subscription to cancel.');
    }

    // Cancel on Razorpay if provider subscription ID exists
    if (sub.razorpay_subscription_id) {
      const keyId = this.getKeyId();
      const keySecret = this.getKeySecret();
      if (keyId && keySecret) {
        try {
          const authHeader = `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`;
          await fetch(`${this.baseUrl}/subscriptions/${sub.razorpay_subscription_id}/cancel`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: authHeader,
            },
            body: JSON.stringify({
              cancel_at_cycle_end: cancelAtPeriodEnd ? 1 : 0,
            }),
          });
        } catch (err: any) {
          logger.warn({ err, orgId }, '[OrgBillingService] Failed to notify Razorpay of cancellation');
        }
      }
    }

    const now = new Date().toISOString();
    const targetStatus = cancelAtPeriodEnd ? 'active' : 'cancelled';

    return this.repo.updateSubscriptionStatus(orgId, targetStatus, {
      cancel_at_period_end: cancelAtPeriodEnd,
      cancelled_at: now,
    });
  }

  // 5. INVOICES
  public async getInvoices(
    orgId: string,
    options?: { status?: any; limit?: number; offset?: number }
  ): Promise<{ invoices: OrgInvoice[]; total: number }> {
    return this.repo.getInvoices(orgId, options);
  }

  public async getInvoiceById(orgId: string, invoiceId: string): Promise<OrgInvoice> {
    const invoice = await this.repo.getInvoiceById(orgId, invoiceId);
    if (!invoice || invoice.organization_id !== orgId) {
      throw new NotFoundError(`Invoice '${invoiceId}' not found for organization.`);
    }
    return invoice;
  }

  // A retryable failure leaves the event unacknowledged while settlement is paused.
  public async handleWebhook(_rawBody?: string, _signature?: string, _payload?: unknown): Promise<{
    received: boolean;
    status: string;
    idempotent?: boolean;
  }> {
    return this.paymentUnavailable();
  }

  // 7. FINANCIAL SUMMARY FOR PHASE 8G/8H
  public async getFinancialSummary(
    orgId: string,
    from?: string,
    to?: string
  ): Promise<OrgFinancialSummary> {
    const [sub, aggregates, plans] = await Promise.all([
      this.repo.getSubscription(orgId),
      this.repo.getFinancialAggregates(orgId, from, to),
      this.repo.listPlans(),
    ]);

    const hasConfiguredPlans = plans.some((p) => p.is_configured && p.amount_paise && p.amount_paise > 0);
    const amountInRupees = aggregates.totalPaidPaise / 100;
    const formatted = new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 2,
    }).format(amountInRupees);

    return {
      organizationId: orgId,
      timeWindow: from && to ? `${from} to ${to}` : 'all_time',
      period: {
        from: from || 'beginning',
        to: to || 'current',
      },
      currency: 'INR',
      totalCollectedPaise: aggregates.totalPaidPaise,
      totalCollectedFormatted: formatted,
      paidInvoicesCount: aggregates.paidInvoicesCount,
      unpaidInvoicesCount: aggregates.unpaidInvoicesCount,
      activePlanCode: sub?.plan?.plan_code || null,
      subscriptionStatus: sub?.status || 'none',
      pricingStatus: hasConfiguredPlans ? 'configured' : 'unconfigured',
      taxStatus: 'unconfigured',
      accountingNote:
        'Cash receipts collected from B2B gym software licenses. Does not constitute GAAP/accrual-recognized revenue. STRIVA B2C membership subscriptions are strictly isolated.',
    };
  }
}

/** Use only for read routes guarded by verified organization context and RBAC. */
export function createOrgBillingReadService(accessToken: string) {
  return new OrgBillingService(new OrgBillingRepository(createUserClient(accessToken)));
}

export const orgBillingService = new OrgBillingService();
