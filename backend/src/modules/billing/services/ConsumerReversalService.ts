import { ProviderPaymentId, ProviderTimestamp, RazorpayDisputeSchema, RazorpayRefundSchema } from '../domain/BillingSchemas';
import { IPaymentProvider } from '../providers/IPaymentProvider';
import { BillingEvent, SubscriptionRepository } from '../repositories/SubscriptionRepository';

type Operator = { id: string; reason: string; dismiss: boolean };

const finalDisputes = new Set(['won', 'lost']);
const disputeStatuses = new Set(['open', 'under_review', 'action_required', 'won', 'lost', 'closed', 'withdrawn']);
const refundStatuses = new Set(['pending', 'failed', 'processed']);
const disputeEventStatuses: Record<string, string> = {
  'payment.dispute.created': 'open',
  'payment.dispute.under_review': 'under_review',
  'payment.dispute.action_required': 'action_required',
  'payment.dispute.won': 'won',
  'payment.dispute.lost': 'lost',
  'payment.dispute.closed': 'closed',
  'payment.dispute.withdrawn': 'withdrawn',
};
const iso = (epoch: number) => new Date(epoch * 1000).toISOString();

export class ConsumerReversalService {
  constructor(private readonly repo: SubscriptionRepository, private readonly provider: IPaymentProvider) {}

  public async process(event: BillingEvent, operator?: Operator): Promise<string> {
    const evidence = await this.verify(event, Boolean(operator));
    return this.repo.applyReversal(event, evidence, operator);
  }

  private async verify(event: BillingEvent, manual: boolean): Promise<Record<string, unknown>> {
    const evidence: Record<string, unknown> = {};
    const review = (reason: string) => ({ ...evidence, reason });
    const { payload, type } = event;
    const isRefund = type.startsWith('refund.');
    const paymentId = ProviderPaymentId.safeParse(payload.paymentId);
    const signed = (isRefund ? RazorpayRefundSchema : RazorpayDisputeSchema).safeParse({
      id: payload.reversalId, payment_id: payload.paymentId, status: payload.reversalStatus,
      amount: payload.amountPaise, currency: payload.currency, created_at: payload.reversalCreatedAt,
    });
    if (!paymentId.success || !signed.success || payload.evidenceIssue) {
      return review(String(payload.evidenceIssue ?? 'MISSING_SIGNED_REVERSAL_EVIDENCE'));
    }
    if (payload.accountId !== process.env.RAZORPAY_ACCOUNT_ID?.trim() ||
        !event.id.startsWith(`razorpay:${this.provider.getMode()}:${payload.accountId}:`)) {
      return review('PROVIDER_ACCOUNT_OR_MODE_MISMATCH');
    }

    const provider = await Promise.allSettled([
      this.provider.getPaymentInvoice(paymentId.data),
      this.provider.listRefunds(paymentId.data),
      this.provider.listDisputes(),
    ]);
    if (provider[0].status === 'rejected' || provider[1].status === 'rejected' || provider[2].status === 'rejected') {
      evidence.unavailable = ['paymentInvoice', 'refunds', 'disputes'].filter((_, index) => provider[index].status === 'rejected');
      return review('PROVIDER_EVIDENCE_UNAVAILABLE');
    }
    const { payment, invoice } = provider[0].value;
    const refunds = provider[1].value;
    const disputes = provider[2].value.filter((item) => item.payment_id === payment.id);
    Object.assign(evidence, {
      paymentId: payment.id, invoiceId: invoice?.id, subscriptionId: invoice?.subscription_id,
      capturedPaise: payment.amount, refundedPaise: payment.amount_refunded, currency: payment.currency,
      paymentStatus: payment.status, refundRecords: refunds, disputeRecords: disputes,
    });
    if (!invoice || !invoice.subscription_id || !invoice.paid_at || !invoice.billing_start || !invoice.billing_end ||
        payment.id !== paymentId.data || payment.invoice_id !== invoice.id || invoice.payment_id !== payment.id ||
        (payload.subscriptionId && payload.subscriptionId !== invoice.subscription_id) ||
        !payment.captured || !['captured', 'refunded'].includes(payment.status) || invoice.status !== 'paid' ||
        invoice.amount_due !== 0 || invoice.amount !== payment.amount || invoice.amount_paid !== payment.amount ||
        invoice.currency !== 'INR' || payment.currency !== 'INR' || payment.amount <= 0 ||
        !Number.isSafeInteger(payment.amount) || !Number.isSafeInteger(payment.amount_refunded)) {
      return review('PAYMENT_INVOICE_EVIDENCE_MISMATCH');
    }
    const paidAt = invoice.paid_at;
    Object.assign(evidence, {
      paidAt: iso(paidAt), periodStart: iso(invoice.billing_start), periodEnd: iso(invoice.billing_end),
    });

    if (new Set(refunds.map(({ id }) => id)).size !== refunds.length ||
        refunds.some((item) => item.payment_id !== payment.id || item.currency !== payment.currency ||
          item.amount <= 0 || item.amount > payment.amount || !refundStatuses.has(item.status))) {
      return review('CONFLICTING_REFUND_RECORDS');
    }
    const processed = refunds.filter((item) => item.status === 'processed');
    const total = processed.reduce((sum, item) => sum + item.amount, 0);
    if (total > payment.amount || total !== payment.amount_refunded ||
        (payment.status === 'refunded' && total !== payment.amount)) {
      return review('REFUND_AGGREGATE_MISMATCH');
    }
    if (new Set(disputes.map(({ id }) => id)).size !== disputes.length ||
        disputes.some((item) => item.currency !== payment.currency || item.amount <= 0 ||
          item.amount > payment.amount || (item.amount_deducted ?? 0) > payment.amount || !disputeStatuses.has(item.status))) {
      return review('CONFLICTING_DISPUTE_RECORDS');
    }
    if (disputes.length > 1 && !manual) return review('MULTIPLE_DISPUTES');

    const match = (isRefund ? refunds : disputes).find(({ id }) => id === signed.data.id);
    if (!match || match.amount !== signed.data.amount || match.currency !== signed.data.currency ||
        (signed.data.created_at && match.created_at && signed.data.created_at !== match.created_at)) {
      return review('REVERSAL_ENTITY_MISMATCH');
    }
    const parsedEventAt = ProviderTimestamp.safeParse(payload.createdAt);
    const validTime = (timestamp: number, created?: number | null) =>
      timestamp >= Math.max(paidAt, created ?? 0) && timestamp * 1000 <= Date.now();
    const eventAt = parsedEventAt.success && validTime(parsedEventAt.data, match.created_at ?? signed.data.created_at)
      ? parsedEventAt.data : null;
    const signedResolution = ProviderTimestamp.safeParse(payload.signedResolutionAt);

    const refundsWithTimes = processed.map((item) => {
      if (item.processed_at) {
        return { id: item.id, amount: item.amount, epoch: item.processed_at, source: 'provider_processed_at' };
      }
      const signedFinal = type === 'refund.processed' && item.id === match.id && signed.data.status === 'processed';
      if (signedFinal && signedResolution.success) {
        return { id: item.id, amount: item.amount, epoch: signedResolution.data, source: 'signed_processed_at' };
      }
      return { id: item.id, amount: item.amount, epoch: signedFinal ? eventAt : null, source: signedFinal && eventAt ? 'webhook_created_at' : null };
    });
    if (processed.some((item) => item.processed_at && !validTime(item.processed_at, item.created_at))) {
      return review('INVALID_REFUND_RESOLUTION_TIMESTAMP');
    }
    evidence.refunds = refundsWithTimes;

    if (isRefund) {
      if (!['refund.created', 'refund.speed_changed', 'refund.processed', 'refund.failed'].includes(type) ||
          (type === 'refund.processed' && (signed.data.status !== 'processed' || match.status !== 'processed')) ||
          (type === 'refund.failed' && (signed.data.status !== 'failed' || match.status !== 'failed')) ||
          (['refund.created', 'refund.speed_changed'].includes(type) &&
            signed.data.status !== match.status && signed.data.status !== 'pending')) {
        return review('REFUND_STATE_UNCONFIRMED');
      }
      const refundTime = refundsWithTimes.find(({ id }) => id === match.id);
      if (type === 'refund.processed' && signedResolution.success &&
          (!validTime(signedResolution.data, match.created_at ?? signed.data.created_at) ||
            ('processed_at' in match && match.processed_at && match.processed_at !== signedResolution.data))) {
        return review('CONFLICTING_REFUND_RESOLUTION_TIMESTAMP');
      }
      if (!eventAt && !(type === 'refund.processed' && refundTime?.epoch)) {
        return review('MISSING_REFUND_EVENT_TIMESTAMP');
      }
      evidence.decision = type === 'refund.processed' ? 'REFUND_PROCESSED' : 'REFUND_STATUS_RECORDED';
      return evidence;
    }

    const actionRequired = type === 'payment.dispute.action_required' && ['open', 'under_review'].includes(signed.data.status);
    if (!actionRequired && signed.data.status !== disputeEventStatuses[type]) {
      return review('DISPUTE_STATE_UNCONFIRMED');
    }
    const dispute = disputes.find(({ id }) => id === match.id)!;
    const ambiguous = ['closed', 'withdrawn'].includes(signed.data.status);
    const final = finalDisputes.has(signed.data.status);
    if (final && dispute.status !== signed.data.status) return review('DISPUTE_FINAL_STATE_UNCONFIRMED');
    if (ambiguous && (!manual || !finalDisputes.has(dispute.status) || !dispute.resolved_at)) {
      return review('DISPUTE_FINAL_OUTCOME_UNCONFIRMED');
    }
    const decisionStatus = final || ambiguous ? dispute.status : disputeEventStatuses[type];
    if (final && signedResolution.success &&
        (!validTime(signedResolution.data, dispute.created_at ?? signed.data.created_at) ||
          (dispute.resolved_at && dispute.resolved_at !== signedResolution.data))) {
      return review('CONFLICTING_DISPUTE_RESOLUTION_TIMESTAMP');
    }
    const explicitTime = finalDisputes.has(decisionStatus) ? dispute.resolved_at : null;
    const signedFinalTime = final && signedResolution.success ? signedResolution.data : null;
    if ((explicitTime && !validTime(explicitTime, dispute.created_at)) || (!explicitTime && !signedFinalTime && !eventAt)) {
      return review('MISSING_OR_INVALID_DISPUTE_TIMESTAMP');
    }
    evidence.dispute = {
      id: dispute.id, status: decisionStatus, amount: dispute.amount, deducted: dispute.amount_deducted,
      epoch: explicitTime ?? signedFinalTime ?? eventAt,
      source: explicitTime ? 'provider_resolved_at' : signedFinalTime ? 'signed_resolved_at' : 'webhook_created_at',
    };
    evidence.decision = 'DISPUTE_RECORDED';
    if (!final && !ambiguous && ['closed', 'withdrawn'].includes(dispute.status)) {
      evidence.disputeNeedsReview = true;
    }
    return evidence;
  }
}
