import { createHash, randomUUID } from 'node:crypto';
import { BillingEvent, CheckoutChangedError, SubscriptionRepository } from '../repositories/SubscriptionRepository';
import {
  BillingInterval, ConsumerCheckout, Invoice, PaidSubscriptionTier, ProviderPaymentId, ProviderSubscriptionId, RazorpayEventId,
  ProviderTimestamp, RazorpayDisputeSchema, RazorpayRefundSchema, RazorpaySubscription, RazorpaySubscriptionState,
  RazorpayWebhookPayloadSchema, Subscription, TIER_LIMITS,
  VerifiedCharge, VerifyRazorpayPaymentDTOType,
} from '../domain/BillingSchemas';
import { RazorpayProvider } from '../providers/RazorpayProvider';
import { CheckoutSessionResult, IPaymentProvider, ProviderDispute } from '../providers/IPaymentProvider';
import { EntitlementService, UserIdentityContext } from './EntitlementService';
import { ConsumerReversalService } from './ConsumerReversalService';
import { Result, ok, fail } from '@shared/core/Result';
import { AppError, ConflictError, DatabaseError, NotFoundError, PublicAppError, ValidationError } from '@errors/AppError';
import { logger } from '@logger/index';
import { assertConsumerBillingEnabled, getProductMode, isFreeMvp, MVP_LIMITS } from '../../../config/productMode';

const lifecycleEvents = new Set([
  'subscription.authenticated', 'subscription.activated', 'subscription.charged', 'subscription.pending',
  'subscription.halted', 'subscription.paused', 'subscription.resumed', 'subscription.cancelled',
  'subscription.completed', 'subscription.expired', 'subscription.updated',
]);
const terminalStates = new Set(['cancelled', 'completed', 'expired']);
const sha256 = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');
const billingError = (error: unknown) => error instanceof AppError
  ? error : new DatabaseError('Unable to complete consumer billing operation');

export class BillingService {
  private readonly reversals: ConsumerReversalService;

  constructor(
    private readonly repo: SubscriptionRepository,
    private readonly razorpayProvider: IPaymentProvider = new RazorpayProvider(),
    private readonly entitlementService = new EntitlementService(repo),
  ) {
    this.reversals = new ConsumerReversalService(repo, razorpayProvider);
  }

  public async getSubscriptionStatus(
    userId: string,
    context: UserIdentityContext = { id: userId },
    readRepository = this.repo,
  ) {
    const identityDecision = this.entitlementService.evaluateSubscription(null, context);
    // Access is independent of billing storage, including missing rows and billing outages.
    // Historical invoices remain available through the separate authenticated read endpoint.
    if (isFreeMvp()) {
      return ok({
        productMode: getProductMode(), consumerBillingEnabled: false,
        hasVerifiedPaidAccess: false, entitlement: identityDecision, subscription: null,
        limits: MVP_LIMITS, state: identityDecision.state, hasAccess: identityDecision.hasAccess,
        daysRemaining: 0, trialEndsAt: null, currentPeriodEnd: null,
        tier: 'free', status: 'mvp_free', cancelAtPeriodEnd: false,
      });
    }
    const subResult = identityDecision.isDemo ? ok(null) : await readRepository.findSubscriptionByUserId(userId);
    if (subResult.isFailure()) return fail(subResult.error);
    const sub = subResult.value;
    const entitlement = sub ? this.entitlementService.evaluateSubscription(sub, context) : identityDecision;
    const tier = entitlement.isDemo ? 'pro' : entitlement.hasAccess ? sub?.tier ?? 'free' : 'free';
    const status = sub?.status ?? 'incomplete';
    const paidDecision = this.entitlementService.evaluateSubscription(sub, { id: userId });
    const hasVerifiedPaidAccess = Boolean(sub?.verified_paid_at && paidDecision.hasAccess && paidDecision.state !== 'TRIAL');
    const useCoverageEnd = (sub?.paid_coverage !== undefined && status !== 'trialing') || sub?.razorpay_state === 'cancelled';
    const coverageEnd = useCoverageEnd
      ? paidDecision.currentPeriodEnd ?? null : sub?.current_period_end ?? null;

    return ok({
      productMode: getProductMode(), consumerBillingEnabled: true,
      hasVerifiedPaidAccess,
      entitlement,
      subscription: {
        tier: sub?.tier ?? tier,
        interval: sub?.interval ?? 'monthly',
        status,
        current_period_start: sub?.current_period_start ?? null,
        current_period_end: coverageEnd,
        cancel_at_period_end: sub?.cancel_at_period_end ?? false,
        trial_started_at: sub?.trial_started_at ?? null,
        trial_ends_at: sub?.trial_ends_at ?? null,
      },
      limits: TIER_LIMITS[tier],
      state: entitlement.state,
      hasAccess: entitlement.hasAccess,
      daysRemaining: entitlement.daysRemaining ?? 0,
      trialEndsAt: sub?.trial_ends_at ?? null,
      currentPeriodEnd: coverageEnd,
      tier,
      status,
      cancelAtPeriodEnd: sub?.cancel_at_period_end ?? false,
    });
  }

  public async createRazorpayCheckout(
    _userId: string,
    _tier: PaidSubscriptionTier = 'pro',
    _interval: BillingInterval = 'monthly',
    _userContext?: Pick<UserIdentityContext, 'email' | 'role'>,
  ): Promise<Result<CheckoutSessionResult, AppError>> {
    return fail(new PublicAppError('BILLING_RETIRED', 'Razorpay mandate setup is no longer available.', 410));
  }

  public async verifyRazorpayPayment(userId: string, payload: VerifyRazorpayPaymentDTOType): Promise<Result<{ verified: true }, AppError>> {
    try {
      assertConsumerBillingEnabled();
      const checkout = await this.repo.findCheckout({
        checkoutId: payload.checkout_id, providerId: payload.razorpay_subscription_id, userId,
      });
      if (!checkout?.provider_subscription_id) throw new NotFoundError('Checkout not found for this account');
      if ((payload.interval && payload.interval !== checkout.interval) || (payload.tier && payload.tier !== checkout.tier)) {
        throw new ValidationError('Checkout selection does not match the stored plan');
      }

      this.razorpayProvider.assertCredentials(checkout.mode);
      const paymentId = payload.razorpay_payment_id;
      const subscriptionId = checkout.provider_subscription_id;
      if (!this.razorpayProvider.verifyPaymentSignature(paymentId, subscriptionId, payload.razorpay_signature)) {
        throw new ValidationError('Invalid Razorpay payment signature');
      }

      const event = this.internalEvent('checkout.verified', `${checkout.id}:${paymentId}`);
      await this.processEvent(event, async () => {
        const evidence = await this.razorpayProvider.getPaymentInvoice(paymentId);
        return this.applySnapshot(event, subscriptionId, this.razorpayProvider.verifyCharge(checkout, evidence));
      });
      return ok({ verified: true });
    } catch (error) {
      return fail(billingError(error));
    }
  }

  public async handleRazorpayWebhook(
    rawBody: Buffer | string,
    signature: string,
    eventHeader: unknown,
  ): Promise<Result<{ processed: boolean; reason?: string }, AppError>> {
    try {
      assertConsumerBillingEnabled();
      if (!this.razorpayProvider.hasWebhookSecret()) throw new AppError('Razorpay webhook is unconfigured', 503);
      if (!this.razorpayProvider.verifyWebhookSignature(rawBody, signature)) {
        throw new ValidationError('Invalid Razorpay webhook signature');
      }
      const eventId = RazorpayEventId.safeParse(eventHeader);
      if (!eventId.success) throw new ValidationError('Missing or invalid Razorpay event ID header');
      let body: unknown;
      try {
        body = JSON.parse(rawBody.toString());
      } catch {
        throw new ValidationError('Invalid Razorpay webhook JSON');
      }

      const validated = RazorpayWebhookPayloadSchema.safeParse(body);
      if (!validated.success) throw new ValidationError('Malformed Razorpay webhook payload');
      const data = validated.data;
      const account = process.env.RAZORPAY_ACCOUNT_ID?.trim();
      if (!account) throw new AppError('Razorpay webhook account is unconfigured', 503);
      if (data.account_id !== account) throw new ValidationError('Unexpected Razorpay webhook account');

      const subscriptionId = data.payload.subscription?.entity.id;
      const paymentId = data.payload.payment?.entity.id;
      const refund = data.event.startsWith('refund.');
      const dispute = data.event.startsWith('payment.dispute.');
      const reversal = refund ? RazorpayRefundSchema.safeParse(data.payload.refund?.entity)
        : dispute ? RazorpayDisputeSchema.safeParse(data.payload.dispute?.entity) : null;
      const timestamp = ProviderTimestamp.safeParse(data.created_at);
      const occurredAt = timestamp.success && timestamp.data * 1000 <= Date.now() + 300_000
        ? new Date(timestamp.data * 1000).toISOString() : null;
      if (!reversal && !occurredAt) throw new ValidationError('Invalid Razorpay event timestamp');
      const event: BillingEvent = {
        id: `razorpay:${this.razorpayProvider.getMode()}:${account}:${eventId.data}`,
        type: data.event,
        digest: sha256(rawBody),
        occurredAt,
        payload: {
          accountId: account, mode: this.razorpayProvider.getMode(), subscriptionId, paymentId,
          createdAt: typeof data.created_at === 'number' ? data.created_at : null,
          signedSubscriptionState: data.payload.subscription?.entity.status,
          signedSubscriptionEndedAt: data.payload.subscription?.entity.ended_at,
        },
      };
      if (reversal) {
        const facts = reversal.data;
        const rawEntity = (refund ? data.payload.refund?.entity : data.payload.dispute?.entity) as
          { processed_at?: unknown; resolved_at?: unknown } | null | undefined;
        const signedResolution = refund ? rawEntity?.processed_at : rawEntity?.resolved_at;
        event.payload = {
          ...event.payload,
          paymentId: facts?.payment_id ?? paymentId,
          reversalId: facts?.id,
          reversalStatus: facts?.status,
          amountPaise: facts?.amount,
          currency: facts?.currency,
          reversalCreatedAt: facts?.created_at,
          signedResolutionAt: typeof signedResolution === 'number' ? signedResolution : null,
          evidenceIssue: !facts ? 'UNRECOGNIZED_REVERSAL_ENTITY'
            : paymentId && paymentId !== facts.payment_id ? 'PAYMENT_ID_MISMATCH' : undefined,
        };
      }

      const outcome = await this.processEvent(event, async () => {
        if (reversal) return this.reversals.process(event);
        const isPaymentEvent = data.event === 'payment.captured' || data.event === 'payment.failed';
        if (!isPaymentEvent && !lifecycleEvents.has(data.event)) {
          return this.repo.applyEvent(event, { ignoreReason: 'UNHANDLED_EVENT' });
        }
        const needsCharge = data.event === 'subscription.charged' || data.event === 'payment.captured';
        if ((needsCharge || isPaymentEvent) && !paymentId) throw new ValidationError('Razorpay event is missing a payment ID');

        const evidence = (needsCharge || isPaymentEvent) && paymentId
          ? await this.razorpayProvider.getPaymentInvoice(paymentId)
          : null;
        const invoiceSubscriptionId = evidence?.invoice?.subscription_id;
        if (subscriptionId && invoiceSubscriptionId && subscriptionId !== invoiceSubscriptionId) {
          throw new ConflictError('Webhook payment and subscription disagree');
        }
        const boundId = subscriptionId ?? invoiceSubscriptionId;
        if (!boundId) {
          if (isPaymentEvent && evidence?.invoice && !invoiceSubscriptionId) {
            return this.repo.applyEvent(event, { ignoreReason: 'NON_SUBSCRIPTION_PAYMENT' });
          }
          throw new ConflictError('Razorpay event has no verifiable subscription relationship');
        }
        const checkout = await this.resolveWebhookCheckout(boundId);
        const charge = needsCharge && evidence ? this.razorpayProvider.verifyCharge(checkout, evidence) : null;
        return this.applySnapshot(event, boundId, charge, data.payload.subscription?.entity);
      });
      if (outcome === 'APPLIED') return ok({ processed: true });
      const processed = reversal !== null && !['RECONCILIATION_REQUIRED', 'DUPLICATE', 'SUPERSEDED'].includes(outcome);
      return ok({ processed, reason: outcome });
    } catch (error) {
      return fail(billingError(error));
    }
  }

  public listReversalReviews(offset: number, limit: number) {
    return this.repo.listReversalReviews(offset, limit);
  }

  public async reviewReversal(eventId: string, operator: { id: string; reason: string; dismiss: boolean }) {
    const event = await this.repo.findReversalEvent(eventId);
    if (!event) throw new NotFoundError('Reversal event not found');
    return operator.dismiss ? this.repo.applyReversal(event, {}, operator) : this.reversals.process(event, operator);
  }

  /** Operator reconciliation uses the same invoice verification and transaction as webhook processing. */
  public async reconcileSubscription(userId: string, providerId: string): Promise<void> {
    assertConsumerBillingEnabled();
    const subscription = await this.repo.findLegacySubscription(providerId);
    if (subscription?.user_id !== userId) throw new NotFoundError('Subscription is not bound to the requested account');
    const review = await this.inspectReconciliation(subscription, await this.razorpayProvider.listDisputes());
    if (!review.qualifies || !review.charge) throw new ConflictError('Subscription requires reconciliation review');
    const checkout = await this.resolveWebhookCheckout(providerId);
    this.razorpayProvider.assertCredentials(checkout.mode);
    if (checkout.user_id !== userId) throw new ConflictError('Checkout and account ownership disagree');
    const paymentId = review.charge.paymentId;
    const event = this.internalEvent('subscription.reconciled', `${checkout.id}:${paymentId}`);
    await this.processEvent(event, async () => {
      const evidence = await this.razorpayProvider.getPaymentInvoice(paymentId);
      return this.applySnapshot(event, providerId, this.razorpayProvider.verifyCharge(checkout, evidence));
    });
  }

  /** Evidence-only inspection. Every repository and provider operation here is a read. */
  public async inspectReconciliation(subscription: Subscription, disputes: ProviderDispute[] | null) {
    const providerId = subscription.razorpay_subscription_id;
    const issues: string[] = [];
    const report = {
      userId: subscription.user_id, subscriptionId: providerId, localTier: subscription.tier,
      localVerifiedPaidAt: subscription.verified_paid_at ?? null,
      providerState: null as RazorpaySubscriptionState | null, planId: null as string | null,
      expectedPlanId: null as string | null,
      paidPaymentIds: [] as string[], refunds: [] as Array<{ paymentId: string; amountPaise: number }>,
      receipts: [] as Array<{
        paymentId: string; invoiceId: string | null; paymentStatus: string; invoiceStatus: string | null;
        billingStart: number | null; billingEnd: number | null; amountPaise: number; currency: string;
      }>,
      disputes: [] as ProviderDispute[], reversalReviewEventIds: [] as string[],
      charge: null as VerifiedCharge | null, issues, qualifies: false,
    };
    if (!providerId || !ProviderSubscriptionId.safeParse(providerId).success || subscription.provider !== 'razorpay') {
      issues.push('INVALID_LOCAL_SUBSCRIPTION_BINDING');
      return report;
    }

    const [provider, plan, checkout, paymentIds] = await Promise.all([
      this.razorpayProvider.getSubscription(providerId).catch(() => { issues.push('PROVIDER_SUBSCRIPTION_UNAVAILABLE'); return null; }),
      this.razorpayProvider.resolvePlan(subscription.interval).catch(() => { issues.push('CONFIGURED_PLAN_UNAVAILABLE_OR_INVALID'); return null; }),
      this.repo.findCheckout({ providerId }),
      this.razorpayProvider.paidPaymentIds(providerId).catch(() => { issues.push('PROVIDER_INVOICE_LIST_UNAVAILABLE'); return []; }),
    ]);
    report.providerState = provider?.status ?? null;
    report.planId = provider?.plan_id ?? null;
    report.expectedPlanId = plan?.planId ?? null;
    if (subscription.tier === 'free') issues.push('LOCAL_TIER_NOT_PAID');
    if (provider && !provider.notes?.user_id) issues.push('PROVIDER_OWNER_NOTE_MISSING');
    if (provider?.notes?.user_id && provider.notes.user_id !== subscription.user_id) issues.push('PROVIDER_OWNER_NOTE_MISMATCH');
    if (provider && plan && provider.plan_id !== plan.planId) issues.push('PROVIDER_PLAN_MISMATCH');
    if (checkout && (checkout.user_id !== subscription.user_id || checkout.interval !== subscription.interval ||
        checkout.mode !== this.razorpayProvider.getMode() || checkout.plan_id !== provider?.plan_id ||
        checkout.total_count !== provider?.total_count || (provider?.notes?.checkout_id && provider.notes.checkout_id !== checkout.id))) {
      issues.push('EXISTING_CHECKOUT_BINDING_MISMATCH');
    }
    if (!checkout && provider?.notes?.checkout_id) {
      const pending = await this.repo.findCheckout({ checkoutId: provider.notes.checkout_id });
      if (!pending || pending.user_id !== subscription.user_id || pending.state !== 'creating' ||
          pending.plan_id !== provider.plan_id || pending.interval !== subscription.interval ||
          pending.mode !== this.razorpayProvider.getMode() || pending.total_count !== provider.total_count) {
        issues.push('PROVIDER_CHECKOUT_NOTE_MISMATCH');
      }
    }
    if (provider && (provider.paid_count < 1 || ['created', 'authenticated'].includes(provider.status))) {
      issues.push('PROVIDER_CHARGE_NOT_CONFIRMED');
    }
    if (provider?.status === 'cancelled' && (!provider.ended_at || provider.ended_at * 1000 > Date.now() ||
        (provider.created_at && provider.ended_at < provider.created_at))) issues.push('PROVIDER_CANCELLATION_END_UNCONFIRMED');

    report.paidPaymentIds = paymentIds;
    const paymentIdSet = new Set([...paymentIds, subscription.razorpay_payment_id]);
    report.disputes = (disputes ?? []).filter(({ payment_id }) => paymentIdSet.has(payment_id));
    if (!disputes) issues.push('PROVIDER_DISPUTE_LIST_UNAVAILABLE');
    if (report.disputes.length) issues.push('PROVIDER_DISPUTE_REVIEW_REQUIRED');
    const validPaymentIds = [...paymentIdSet].filter((id): id is string => ProviderPaymentId.safeParse(id).success);
    const reviews = await this.repo.findReversalReviews(providerId, validPaymentIds);
    report.reversalReviewEventIds = reviews.map(({ event_id }) => event_id);
    if (reviews.length) issues.push('SIGNED_REVERSAL_REVIEW_REQUIRED');
    if (!paymentIds.length) issues.push('MATCHING_PAID_INVOICE_MISSING');
    for (const paymentId of paymentIds) {
      try {
        const evidence = await this.razorpayProvider.getPaymentInvoice(paymentId);
        report.receipts.push({
          paymentId, invoiceId: evidence.invoice?.id ?? null, paymentStatus: evidence.payment.status,
          invoiceStatus: evidence.invoice?.status ?? null, billingStart: evidence.invoice?.billing_start ?? null,
          billingEnd: evidence.invoice?.billing_end ?? null, amountPaise: evidence.payment.amount,
          currency: evidence.payment.currency,
        });
        if (evidence.payment.amount_refunded > 0) {
          report.refunds.push({ paymentId, amountPaise: evidence.payment.amount_refunded });
        }
        if (!evidence.invoice || evidence.invoice.subscription_id !== providerId || evidence.invoice.payment_id !== paymentId) {
          issues.push(`INVOICE_PAYMENT_BINDING_MISMATCH:${paymentId}`);
        }
        if (plan && paymentId === paymentIds[0]) {
          report.charge = this.razorpayProvider.verifyCharge({
            provider_subscription_id: providerId, amount_paise: plan.amountPaise, currency: plan.currency,
          }, evidence);
        }
      } catch {
        issues.push(`PAYMENT_OR_INVOICE_UNVERIFIED:${paymentId}`);
      }
    }
    if (report.refunds.length) issues.push('PROVIDER_REFUND_REVIEW_REQUIRED');
    issues.sort();
    report.qualifies = Boolean(report.charge && !issues.length);
    return report;
  }

  public async cancelSubscription(userId: string, readRepository = this.repo): Promise<Result<Subscription, AppError>> {
    try {
      assertConsumerBillingEnabled();
      const lookup = await readRepository.findSubscriptionByUserId(userId);
      if (lookup.isFailure()) return fail(lookup.error);
      const sub = lookup.value;
      const providerId = sub?.razorpay_subscription_id;
      if (!sub || !providerId) throw new NotFoundError('No Razorpay subscription to cancel');
      if (sub.cancel_at_period_end) return ok(sub);
      if (sub.razorpay_state && terminalStates.has(sub.razorpay_state)) {
        throw new ConflictError('Subscription is already closed');
      }
      const checkout = await this.repo.findCheckout({ providerId, userId });
      if (!checkout) throw new ConflictError('Subscription must be reconciled before cancellation');
      this.razorpayProvider.assertCredentials(checkout.mode);
      const provider = await this.razorpayProvider.cancelSubscription(providerId);
      this.assertProviderBinding(checkout, provider);
      if (terminalStates.has(provider.status)) {
        const event = this.internalEvent(`subscription.${provider.status}`, `cancel:${checkout.id}`);
        await this.processEvent(event, () => this.applySnapshot(event, providerId, null));
        const updated = await readRepository.findSubscriptionByUserId(userId);
        if (updated.isFailure()) return fail(updated.error);
        if (updated.value?.razorpay_subscription_id !== providerId) throw new ConflictError('Subscription changed during cancellation');
        return ok(updated.value);
      }
      return ok(await this.repo.scheduleCancellation(userId, providerId));
    } catch (error) {
      return fail(billingError(error));
    }
  }

  public getInvoices(userId: string, readRepository = this.repo): Promise<Result<Invoice[], AppError>> {
    return readRepository.getInvoices(userId);
  }

  public getAdminMetrics(repository: SubscriptionRepository) {
    return repository.getAdminRevenueMetrics();
  }

  private internalEvent(type: string, key: string): BillingEvent {
    return { id: `razorpay:${type}:${key}`, type, digest: sha256(key), payload: { reference: key }, occurredAt: null };
  }

  private async processEvent(event: BillingEvent, apply: () => Promise<string>): Promise<string> {
    if (await this.repo.beginEvent(event)) return 'DUPLICATE';
    try {
      return await apply();
    } catch (error) {
      try {
        await this.repo.markEventFailed(event, billingError(error).message);
      } catch {
        logger.error({ eventId: event.id }, 'Unable to persist billing retry status');
      }
      throw error;
    }
  }

  private async applySnapshot(event: BillingEvent, providerId: string, charge: VerifiedCharge | null,
    signed?: { status?: RazorpaySubscriptionState; ended_at?: number | null }): Promise<string> {
    for (let attempt = 0; attempt < 3; attempt++) {
      const checkout = await this.repo.findCheckout({ providerId });
      if (!checkout) throw new ConflictError('Razorpay subscription is not bound to a consumer checkout');
      this.razorpayProvider.assertCredentials(checkout.mode);
      const provider = await this.razorpayProvider.getSubscription(providerId);
      this.assertProviderBinding(checkout, provider);
      const signedCancellation = event.type === 'subscription.cancelled' ||
        (event.type === 'subscription.updated' && signed?.status === 'cancelled');
      if (signedCancellation && signed?.ended_at && provider.status === 'cancelled' && provider.ended_at !== signed.ended_at) {
        throw new AppError('Provider cancellation end time has not matched the signed event', 503);
      }
      if (provider.ended_at && provider.created_at && provider.ended_at < provider.created_at) {
        throw new AppError('Provider termination precedes subscription creation', 503);
      }
      if (charge && (provider.paid_count < 1 || provider.status === 'created' || provider.status === 'authenticated')) {
        throw new ConflictError('Razorpay has not confirmed the subscription charge');
      }
      try {
        return await this.repo.applyEvent(event, {
          checkout, providerState: provider.status, paidCount: provider.paid_count, charge,
          endedAt: provider.ended_at ? new Date(provider.ended_at * 1000).toISOString() : null,
          signedState: signed?.status ?? null,
        });
      } catch (error) {
        if (!(error instanceof CheckoutChangedError)) throw error;
      }
    }
    throw new AppError('Subscription changed during verification. Retry this request', 503);
  }

  private assertProviderBinding(checkout: ConsumerCheckout, provider: RazorpaySubscription): void {
    if (checkout.provider_subscription_id !== provider.id || checkout.plan_id !== provider.plan_id ||
        checkout.total_count !== provider.total_count) {
      throw new ConflictError('Razorpay subscription does not match the stored checkout');
    }
  }

  private async resolveWebhookCheckout(providerId: string): Promise<ConsumerCheckout> {
    const known = await this.repo.findCheckout({ providerId });
    if (known) return known;

    const provider = await this.razorpayProvider.getSubscription(providerId);
    if (provider.notes?.checkout_id) {
      const pending = await this.repo.findCheckout({ checkoutId: provider.notes.checkout_id });
      if (!pending || pending.user_id !== provider.notes.user_id ||
          pending.plan_id !== provider.plan_id || pending.total_count !== provider.total_count) {
        throw new ConflictError('Provider notes do not match the pending checkout');
      }
      this.razorpayProvider.assertCredentials(pending.mode);
      if (pending.provider_subscription_id === providerId) return pending;
      if (pending.state !== 'creating') throw new ConflictError('Checkout is already bound to another subscription');
      return this.repo.bindCheckout(pending, providerId);
    }

    const legacy = await this.repo.findLegacySubscription(providerId);
    if (!legacy || legacy.tier === 'free' || provider.notes?.user_id !== legacy.user_id) {
      throw new ConflictError('Razorpay subscription has no verified consumer ownership binding');
    }
    const plan = await this.razorpayProvider.resolvePlan(legacy.interval);
    if (provider.plan_id !== plan.planId) throw new ConflictError('Historical Razorpay plan does not match STRIVA pricing');
    return this.repo.bindLegacyCheckout(randomUUID(), legacy, plan, provider.total_count);
  }
}
