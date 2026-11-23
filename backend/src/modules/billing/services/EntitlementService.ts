import { SubscriptionRepository } from '../repositories/SubscriptionRepository';
import { PaidInvoiceCoverage, Subscription } from '../domain/BillingSchemas';
import { DatabaseError } from '@errors/AppError';
import { isFreeMvp } from '../../../config/productMode';

export type EntitlementState =
  | 'MVP_FREE'
  | 'DEMO'
  | 'TRIAL'
  | 'ACTIVE'
  | 'GRACE_PERIOD'
  | 'EXPIRED'
  | 'CANCELLED';

export interface EntitlementResult {
  state: EntitlementState;
  hasAccess: boolean;
  daysRemaining?: number;
  trialEndsAt?: string | null;
  currentPeriodEnd?: string | null;
  reason: string;
  tier?: string;
  isDemo?: boolean;
}

export interface UserIdentityContext {
  id: string;
  email?: string;
  role?: string;
}

export function getFreeMvpEntitlement(userId: string): EntitlementResult | undefined {
  if (!userId.trim() || !isFreeMvp()) return undefined;
  return { state: 'MVP_FREE', hasAccess: true, tier: 'free', reason: 'AUTHENTICATED_MVP_ACCESS' };
}

/**
 * STRIVA V2 — Central Server-Side Entitlement Engine
 * Evaluates persisted billing facts into application-level entitlement states.
 * Strictly read-only: never mutates database records, never creates subscriptions or extends trials.
 */
export class EntitlementService {
  constructor(private readonly repo: SubscriptionRepository) {}

  /**
   * Authoritatively evaluates access for an authenticated user.
   * Derives decision strictly from req.user identity, never from client body or headers.
   */
  public async getEntitlement(
    user: UserIdentityContext,
    now?: Date,
  ): Promise<EntitlementResult> {
    const identityEntitlement = this.getIdentityEntitlement(user);
    if (identityEntitlement) return identityEntitlement;

    const result = await this.repo.findSubscriptionByUserId(user.id).catch(() => {
      throw new DatabaseError('Unable to determine subscription entitlement');
    });
    if (result.isFailure()) throw new DatabaseError('Unable to determine subscription entitlement');
    return this.evaluateSubscription(result.value, user, now ?? new Date());
  }

  public evaluateSubscription(
    sub: Subscription | null,
    user: UserIdentityContext,
    now: Date = new Date(),
  ): EntitlementResult {
    const identityEntitlement = this.getIdentityEntitlement(user);
    if (identityEntitlement) return identityEntitlement;
    if (!sub) return this.denied('NO_SUBSCRIPTION_RECORD');

    const nowMs = now.getTime();
    if (sub.status === 'trialing') {
      const trialEnd = Date.parse(sub.trial_ends_at ?? '');
      if (!Number.isFinite(trialEnd)) return this.denied('MALFORMED_TRIAL_DATES', sub);
      if (nowMs >= trialEnd) return this.denied('TRIAL_PERIOD_EXPIRED', sub);
      return this.allowed('TRIAL', 'ACTIVE_14_DAY_TRIAL', sub, trialEnd, nowMs);
    }

    if (sub.paid_coverage) return this.evaluateInvoiceCoverage(sub, sub.paid_coverage, nowMs);

    return this.evaluatePaidPeriod(sub, nowMs);
  }

  private evaluateInvoiceCoverage(sub: Subscription, coverage: PaidInvoiceCoverage[], now: number): EntitlementResult {
    if (sub.tier === 'free' || sub.provider !== 'razorpay' || !sub.verified_paid_at) {
      return this.denied('NO_VERIFIED_PAID_PERIOD', sub);
    }
    const decisions = coverage.map((invoice) => {
      const current = invoice.providerSubscriptionId === sub.razorpay_subscription_id;
      const originalEnd = Date.parse(invoice.periodEnd);
      const reversal = Date.parse(invoice.reversedAt ?? '');
      const end = Number.isFinite(reversal) ? Math.min(originalEnd, reversal) : originalEnd;
      if (!Number.isFinite(end) || now >= reversal) return null;

      const providerState = current ? sub.razorpay_state : invoice.providerState;
      const pending = providerState === 'pending';
      const period = {
        ...sub,
        status: current ? sub.status : providerState === 'cancelled' || providerState === 'completed' ? 'canceled' as const
          : ['pending', 'paused', 'halted'].includes(providerState ?? '') ? 'past_due' as const : 'active' as const,
        razorpay_state: pending && (!current || invoice.paymentId !== sub.razorpay_payment_id || end < originalEnd)
          ? 'halted' as const : providerState,
        razorpay_ended_at: current ? sub.razorpay_ended_at : invoice.providerEndedAt,
        razorpay_subscription_id: invoice.providerSubscriptionId,
        razorpay_payment_id: invoice.paymentId,
        verified_paid_at: invoice.paidAt,
        current_period_start: invoice.periodStart,
        current_period_end: new Date(end).toISOString(),
        cancel_at_period_end: current && sub.cancel_at_period_end,
      };
      const decision = this.evaluatePaidPeriod(period, now);
      if (!decision.hasAccess || decision.state !== 'GRACE_PERIOD' || !Number.isFinite(reversal)) return decision;
      const graceEnd = Math.min(originalEnd + 3 * 86_400_000, reversal);
      return { ...decision, daysRemaining: Math.ceil((graceEnd - now) / 86_400_000), currentPeriodEnd: new Date(graceEnd).toISOString() };
    });

    const active = decisions.filter((decision): decision is EntitlementResult => Boolean(decision?.hasAccess))
      .sort((left, right) => Number(left.state === 'GRACE_PERIOD') - Number(right.state === 'GRACE_PERIOD')
        || Date.parse(right.currentPeriodEnd ?? '') - Date.parse(left.currentPeriodEnd ?? ''));
    if (active.length) return active[0];

    const cancelled = decisions.find((decision) => decision?.state === 'CANCELLED');
    const denied = cancelled ?? this.denied('NO_CURRENT_PAID_INVOICE_COVERAGE', sub);
    return { ...denied, currentPeriodEnd: cancelled?.currentPeriodEnd ?? null };
  }

  private evaluatePaidPeriod(sub: Subscription, nowMs: number): EntitlementResult {
    const periodEnd = Date.parse(sub.current_period_end);
    const periodStart = Date.parse(sub.current_period_start);
    const paidAt = Date.parse(sub.verified_paid_at ?? '');
    if (sub.tier === 'free' || sub.provider !== 'razorpay' || !sub.razorpay_payment_id ||
        !sub.razorpay_subscription_id || !Number.isFinite(paidAt) || paidAt > nowMs ||
        !Number.isFinite(periodStart) || !Number.isFinite(periodEnd) || periodEnd <= periodStart ||
        nowMs < periodStart) {
      return this.denied('NO_VERIFIED_PAID_PERIOD', sub);
    }

    if (sub.razorpay_state === 'expired') return this.denied('PROVIDER_SUBSCRIPTION_EXPIRED', sub);
    if (sub.razorpay_state === 'cancelled') {
      const providerEnd = Date.parse(sub.razorpay_ended_at ?? '');
      const cutoff = Number.isFinite(providerEnd) ? Math.min(periodEnd, providerEnd) : null;
      const result = cutoff !== null && nowMs < cutoff
        ? this.allowed('CANCELLED', 'PAID_COVERAGE_UNTIL_CANCELLATION', sub, cutoff, nowMs)
        : { ...this.denied('CANCELLATION_FINAL_PERIOD_ENDED', sub), state: 'CANCELLED' as const };
      return { ...result, currentPeriodEnd: cutoff === null ? null : new Date(cutoff).toISOString() };
    }
    if (sub.status === 'canceled' || sub.razorpay_state === 'completed' || sub.cancel_at_period_end) {
      const retainsCoverage = sub.razorpay_state === 'completed' || sub.cancel_at_period_end;
      return retainsCoverage && nowMs < periodEnd
        ? this.allowed('CANCELLED', 'CANCELLED_ACTIVE_GRACE_UNTIL_PERIOD_END', sub, periodEnd, nowMs)
        : { ...this.denied('CANCELLATION_FINAL_PERIOD_ENDED', sub), state: 'CANCELLED' };
    }

    if (sub.status === 'active' && ['active', 'resumed'].includes(sub.razorpay_state ?? '')) {
      return nowMs < periodEnd
        ? this.allowed('ACTIVE', 'ACTIVE_PAID_SUBSCRIPTION', sub, periodEnd, nowMs)
        : this.denied('PAID_PERIOD_EXPIRED', sub);
    }

    if (sub.status === 'past_due' && sub.razorpay_state === 'pending') {
      const graceEnd = periodEnd + 3 * 86_400_000;
      return nowMs < graceEnd
        ? this.allowed('GRACE_PERIOD', 'PAYMENT_FAILED_IN_GRACE_PERIOD', sub, graceEnd, nowMs)
        : this.denied('GRACE_PERIOD_EXPIRED', sub);
    }

    if (sub.status === 'past_due' && ['halted', 'paused'].includes(sub.razorpay_state ?? '') && nowMs < periodEnd) {
      return this.allowed('ACTIVE', 'PAID_COVERAGE_UNTIL_PERIOD_END', sub, periodEnd, nowMs);
    }
    return this.denied('UNENTITLED_SUBSCRIPTION_STATE', sub);
  }

  private getIdentityEntitlement(user: UserIdentityContext): EntitlementResult | undefined {
    if (!user?.id?.trim()) return this.denied('UNAUTHENTICATED_USER_IDENTITY');
    const free = getFreeMvpEntitlement(user.id);
    if (free) return free;
    if (user.email?.toLowerCase() === 'demo@sweatfix.com' || user.role === 'Demo User') {
      return { state: 'DEMO', hasAccess: true, isDemo: true, reason: 'DEMO_SANDBOX_ACCESS' };
    }
    if (user.role === 'Platform Super Admin' || user.role === 'Organization Owner') {
      return { state: 'ACTIVE', hasAccess: true, reason: 'ADMINISTRATIVE_ROLE_ACCESS' };
    }
  }

  private denied(reason: string, sub?: Subscription): EntitlementResult {
    return {
      state: 'EXPIRED', hasAccess: false, daysRemaining: 0, reason,
      trialEndsAt: sub?.trial_ends_at ?? null,
      currentPeriodEnd: sub?.current_period_end ?? null,
      tier: sub?.tier,
    };
  }

  private allowed(state: EntitlementState, reason: string, sub: Subscription, end: number, now: number): EntitlementResult {
    return {
      state, hasAccess: true, reason, daysRemaining: Math.ceil((end - now) / 86_400_000),
      trialEndsAt: sub.trial_ends_at ?? null,
      currentPeriodEnd: sub.current_period_end,
      tier: sub.tier,
    };
  }
}
