import { SupabaseClient } from '@supabase/supabase-js';
import { BaseRepository } from '@shared/database/repositories/BaseRepository';
import { Result, ok, fail } from '@shared/core/Result';
import { AppError, ConflictError, DatabaseError, ForbiddenError } from '@errors/AppError';
import {
  Subscription, Invoice, ConsumerCheckout, ConsumerPlan, RazorpaySubscriptionState, VerifiedCharge,
} from '../domain/BillingSchemas';

export class CheckoutChangedError extends Error {}

export interface BillingEvent {
  id: string;
  type: string;
  digest: string;
  payload: Record<string, unknown>;
  occurredAt: string | null;
}

export class SubscriptionRepository extends BaseRepository<Subscription> {
  constructor(supabase: SupabaseClient) {
    super(supabase, 'subscriptions');
  }

  public async findSubscriptionByUserId(userId: string): Promise<Result<Subscription | null, AppError>> {
    try {
      const { data, error } = await this.supabase.from('subscriptions').select('*,paid_coverage').eq('user_id', userId).maybeSingle();
      if (error) throw error;
      return ok(data as Subscription | null);
    } catch {
      return fail(new DatabaseError('Unable to read subscription records'));
    }
  }

  public async getInvoices(userId: string): Promise<Result<Invoice[], AppError>> {
    try {
      const { data, error } = await this.supabase.from('invoices')
        .select('id, amount_paid, currency, status, invoice_pdf, paid_at, created_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return ok(data as Invoice[]);
    } catch {
      return fail(new DatabaseError('Unable to read billing invoices'));
    }
  }

  public async reserveCheckout(id: string, userId: string, plan: ConsumerPlan): Promise<ConsumerCheckout> {
    const { data, error } = await this.supabase.rpc('reserve_consumer_checkout', {
      p_id: id, p_user_id: userId, p_interval: plan.interval,
      p_plan_id: plan.planId, p_amount_paise: plan.amountPaise, p_total_count: plan.totalCount, p_mode: plan.mode,
    });
    if (error?.code === '23514') throw new ConflictError('An existing subscription must be resolved first');
    if (error || !data) throw new DatabaseError('Unable to reserve checkout');
    return data;
  }

  public async bindCheckout(checkout: ConsumerCheckout, providerId: string): Promise<ConsumerCheckout> {
    const { data, error } = await this.supabase.from('consumer_checkouts')
      .update({ provider_subscription_id: providerId, state: 'open', provider_state: 'created' })
      .eq('id', checkout.id).eq('user_id', checkout.user_id).eq('state', 'creating').select().maybeSingle();
    if (error) throw new DatabaseError('Unable to save Razorpay checkout');
    if (data) return data;

    const existing = await this.findCheckout({ checkoutId: checkout.id, userId: checkout.user_id, providerId });
    if (!existing) throw new ConflictError('Checkout changed before the subscription could be bound');
    return existing;
  }

  public async findCheckout(selector: {
    checkoutId?: string;
    providerId?: string;
    userId?: string;
  }): Promise<ConsumerCheckout | null> {
    if (!selector.checkoutId && !selector.providerId) throw new DatabaseError('Checkout lookup requires a checkout identifier');
    let query = this.supabase.from('consumer_checkouts').select('*');
    if (selector.checkoutId) query = query.eq('id', selector.checkoutId);
    if (selector.providerId) query = query.eq('provider_subscription_id', selector.providerId);
    if (selector.userId) query = query.eq('user_id', selector.userId);
    const { data, error } = await query.maybeSingle();
    if (error) throw new DatabaseError('Unable to read checkout binding');
    return data;
  }

  public async findLegacySubscription(providerId: string): Promise<Subscription | null> {
    const { data, error } = await this.supabase.from('subscriptions').select('*')
      .eq('razorpay_subscription_id', providerId).eq('provider', 'razorpay').maybeSingle();
    if (error) throw new DatabaseError('Unable to read historical checkout binding');
    return data;
  }

  public async listReconciliationCandidates(offset: number, limit: number): Promise<Subscription[]> {
    const { data, error } = await this.supabase.from('subscriptions').select('*').eq('provider', 'razorpay')
      .not('razorpay_subscription_id', 'is', null).order('id').range(offset, offset + limit - 1);
    if (error) throw new DatabaseError('Unable to list historical subscriptions');
    return data;
  }

  public async listReversalReviews(offset: number, limit: number) {
    const { data, error } = await this.supabase.from('consumer_reversal_reviews')
      .select('*').order('created_at').order('event_id').range(offset, offset + limit - 1);
    if (error) throw new DatabaseError('Unable to list reversal reviews');
    return data;
  }

  public async applyReversal(event: BillingEvent, evidence: Record<string, unknown>, operator?: { id: string; reason: string; dismiss: boolean }) {
    const { data, error } = await this.supabase.rpc('apply_consumer_reversal', {
      p_event_id: event.id, p_digest: event.digest, p_evidence: evidence,
      p_operator: operator?.id ?? null, p_reason: operator?.reason ?? null, p_dismiss: operator?.dismiss ?? false,
    });
    if (error?.code === '42501' && operator) throw new ForbiddenError('Current platform administrator access required');
    if (error || typeof data !== 'string') throw new DatabaseError('Unable to apply payment reversal');
    return data;
  }

  public async findReversalEvent(id: string): Promise<BillingEvent | null> {
    const { data, error } = await this.supabase.from('payment_events')
      .select('event_id,event_type,payload,payload_sha256').eq('event_id', id).maybeSingle();
    if (error) throw new DatabaseError('Unable to read reversal evidence');
    if (!data?.payload_sha256 || !/^(refund\.|payment\.dispute\.)/.test(data.event_type)) return null;
    return { id: data.event_id, type: data.event_type, digest: data.payload_sha256, payload: data.payload, occurredAt: null };
  }

  public async findReversalReviews(subscriptionId: string, paymentIds: string[]) {
    // Provider identifiers in these filters have already passed the domain schemas.
    const subscription = `payload->>subscriptionId.eq.${subscriptionId}`;
    const { data, error } = await this.supabase.from('consumer_reversal_reviews').select('event_id,event_type,payload')
      .or(paymentIds.length ? `${subscription},payload->>paymentId.in.(${paymentIds.join(',')})` : subscription)
      .limit(100);
    if (error) throw new DatabaseError('Unable to match reversal reviews to subscription evidence');
    return data;
  }

  public async bindLegacyCheckout(id: string, subscription: Subscription, plan: ConsumerPlan, count: number): Promise<ConsumerCheckout> {
    const { data, error } = await this.supabase.rpc('bind_legacy_consumer_checkout', {
      p_id: id, p_user_id: subscription.user_id, p_subscription_id: subscription.razorpay_subscription_id,
      p_plan_id: plan.planId, p_amount_paise: plan.amountPaise, p_total_count: count, p_mode: plan.mode,
    });
    if (error || !data) throw new DatabaseError('Unable to bind historical checkout');
    return data;
  }

  public async beginEvent(event: BillingEvent): Promise<boolean> {
    const { error } = await this.supabase.from('payment_events').upsert({
      event_id: event.id, event_type: event.type, payload_sha256: event.digest, payload: event.payload, status: 'PENDING',
    }, { onConflict: 'event_id', ignoreDuplicates: true });
    if (error) throw new DatabaseError('Unable to record billing event');
    const { data, error: lookupError } = await this.supabase.from('payment_events')
      .select('payload_sha256, status').eq('event_id', event.id).single();
    if (lookupError || !data) throw new DatabaseError('Unable to read billing event');
    if (data.payload_sha256 !== event.digest) throw new ConflictError('Billing event ID was reused with different content');
    return data.status === 'PROCESSED';
  }

  public async markEventFailed(event: BillingEvent, message: string): Promise<void> {
    const { error } = await this.supabase.from('payment_events').update({ status: 'FAILED', error_message: message })
      .eq('event_id', event.id).eq('payload_sha256', event.digest).not('status', 'in', '(PROCESSED,REVIEW_REQUIRED)');
    if (error) throw new DatabaseError('Unable to record billing event failure');
  }

  public async applyEvent(event: BillingEvent, change: {
    checkout: ConsumerCheckout;
    providerState: RazorpaySubscriptionState;
    paidCount: number;
    charge: VerifiedCharge | null;
    endedAt: string | null;
    signedState: RazorpaySubscriptionState | null;
  } | { ignoreReason: string }): Promise<string> {
    const update = 'checkout' in change ? change : undefined;
    const { data, error } = await this.supabase.rpc('apply_consumer_billing_event', {
      p_event_id: event.id,
      p_payload_sha256: event.digest,
      p_checkout_id: update?.checkout.id ?? null,
      p_revision: update?.checkout.revision ?? null,
      p_provider_state: update?.providerState ?? null,
      p_paid_count: update?.paidCount ?? null,
      p_event_at: event.occurredAt,
      p_charge: update?.charge ?? null,
      p_ignore_reason: 'ignoreReason' in change ? change.ignoreReason : null,
      p_provider_ended_at: update?.endedAt ?? null,
      p_signed_state: update?.signedState ?? null,
    });
    if (error?.code === '40001') throw new CheckoutChangedError();
    if (error?.code === 'P1501') throw new AppError('Provider has not confirmed the subscription transition', 503);
    if (error?.code === '23514' || error?.code === '23505') throw new ConflictError('Billing event conflicts with verified records');
    if (error || typeof data !== 'string') throw new DatabaseError('Unable to apply billing event');
    return data;
  }

  public async scheduleCancellation(userId: string, providerId: string): Promise<Subscription> {
    const { data, error } = await this.supabase.from('subscriptions')
      .update({ cancel_at_period_end: true, canceled_at: new Date().toISOString() })
      .eq('user_id', userId).eq('razorpay_subscription_id', providerId)
      .not('razorpay_state', 'in', '(cancelled,completed,expired)').select().maybeSingle();
    if (error) throw new DatabaseError('Unable to save subscription cancellation');
    if (data) return data;
    const current = await this.findSubscriptionByUserId(userId);
    if (current.isFailure()) throw current.error;
    if (current.value?.razorpay_subscription_id === providerId && current.value.razorpay_state &&
        ['cancelled', 'completed', 'expired'].includes(current.value.razorpay_state)) return current.value;
    throw new ConflictError('Subscription changed before cancellation could be recorded');
  }

  public async checkAndUpdateFeatureUsage(userId: string, featureKey: string, limit: number): Promise<Result<{ allowed: boolean; remaining: number }, AppError>> {
    try {
      const now = new Date();
      const { data: existing, error } = await this.supabase
        .from('feature_usage')
        .select('*')
        .eq('user_id', userId)
        .eq('feature_key', featureKey)
        .single();

      if (error && error.code !== 'PGRST116') throw error;

      if (!existing || new Date(existing.reset_at) <= now) {
        // Reset or initialize counter
        const resetAt = new Date(now.valueOf() + 24 * 60 * 60 * 1000).toISOString();
        const { data: upserted, error: upErr } = await this.supabase
          .from('feature_usage')
          .upsert({
            user_id: userId,
            feature_key: featureKey,
            usage_count: 1,
            reset_at: resetAt
          }, { onConflict: 'user_id,feature_key' })
          .select()
          .single();

        if (upErr) throw upErr;
        return ok({ allowed: true, remaining: limit - 1 });
      }

      if (existing.usage_count >= limit) {
        return ok({ allowed: false, remaining: 0 });
      }

      // Increment counter
      const { data: updated, error: incErr } = await this.supabase
        .from('feature_usage')
        .update({ usage_count: existing.usage_count + 1 })
        .eq('id', existing.id)
        .select()
        .single();

      if (incErr) throw incErr;
      return ok({ allowed: true, remaining: limit - updated.usage_count });
    } catch (err: any) {
      return fail(new DatabaseError('Unable to update feature usage'));
    }
  }

  public async getAdminRevenueMetrics(): Promise<Result<{ totalMRR: number; totalARR: number; activeSubscriptions: number; failedPaymentsCount: number; tierBreakdown: Record<string, number> }, AppError>> {
    try {
      const { data: subs, error: subErr } = await this.supabase.rpc('get_platform_subscription_counts');

      if (subErr?.code === '42501') return fail(new ForbiddenError('Platform administrator access required'));
      if (subErr) throw subErr;

      let totalMRR = 0;
      let totalARR = 0;
      let activeSubs = 0;
      let failedPayments = 0;
      const tierBreakdown: Record<string, number> = { free: 0, pro: 0, elite: 0 };

      for (const s of subs || []) {
        const count = Number(s.subscription_count);
        tierBreakdown[s.tier] = (tierBreakdown[s.tier] || 0) + count;
        if (s.status === 'active') {
          activeSubs += count;
          if (s.tier === 'pro') {
            totalMRR += (s.interval === 'monthly' ? 19 : 15.83) * count;
            totalARR += (s.interval === 'yearly' ? 190 : 228) * count;
          } else if (s.tier === 'elite') {
            totalMRR += (s.interval === 'monthly' ? 49 : 40.83) * count;
            totalARR += (s.interval === 'yearly' ? 490 : 588) * count;
          }
        } else if (s.status === 'past_due' || s.status === 'incomplete') {
          failedPayments += count;
        }
      }

      return ok({
        totalMRR: Math.round(totalMRR),
        totalARR: Math.round(totalARR),
        activeSubscriptions: activeSubs,
        failedPaymentsCount: failedPayments,
        tierBreakdown
      });
    } catch (err: any) {
      return fail(new AppError(err.message, 500));
    }
  }
}
