import crypto from 'node:crypto';
import { z } from 'zod';
import { ChargeBinding, CheckoutSessionResult, IPaymentProvider, PaymentEvidence } from './IPaymentProvider';
import {
  BillingInterval, ConsumerCheckout, ConsumerPlan, ProviderPlanId, RazorpayDisputeSchema, RazorpayInvoiceSchema,
  ProviderPaymentId, ProviderSubscriptionId, RazorpayPaymentSchema, RazorpayRefundSchema, RazorpaySubscriptionSchema, STRIVA_BILLING_CYCLES, STRIVA_PRICING,
  VerifiedCharge,
} from '../domain/BillingSchemas';
import { AppError, ConflictError, PublicAppError } from '@errors/AppError';
import { env } from '@config/env';

export { STRIVA_PRICING };

const planSchema = z.object({
  id: ProviderPlanId,
  interval: z.number().int(),
  period: z.string(),
  item: z.object({ amount: z.number().int(), currency: z.string() }),
});

const isoDate = (seconds: number) => new Date(seconds * 1000).toISOString();

export class RazorpayProvider implements IPaymentProvider {
  constructor(
    private readonly keyId = '',
    private readonly keySecret = '',
    private readonly webhookSecret = '',
  ) {}

  public getKeyId(): string {
    return this.keyId || process.env.RAZORPAY_KEY_ID || env.RAZORPAY_KEY_ID || '';
  }

  public getKeySecret(): string {
    return this.keySecret || process.env.RAZORPAY_KEY_SECRET || env.RAZORPAY_KEY_SECRET || '';
  }

  public getWebhookSecret(): string {
    return this.webhookSecret || process.env.RAZORPAY_WEBHOOK_SECRET || env.RAZORPAY_WEBHOOK_SECRET || '';
  }

  public hasWebhookSecret(): boolean {
    return Boolean(this.getWebhookSecret().trim());
  }

  public getMode(): ConsumerPlan['mode'] {
    const mode = process.env.RAZORPAY_MODE ?? 'test';
    if (mode !== 'test' && mode !== 'live') throw new AppError('Razorpay mode is unconfigured', 503);
    return mode;
  }

  public assertCredentials(mode = this.getMode()): void {
    if (mode !== this.getMode() || !this.getKeyId().startsWith(`rzp_${mode}_`) || !this.getKeySecret().trim()) {
      throw new AppError('Razorpay credentials are unconfigured for the selected mode', 503);
    }
  }

  public async resolvePlan(interval: BillingInterval): Promise<ConsumerPlan> {
    const mode = this.getMode();
    this.assertCredentials(mode);
    const planId = ProviderPlanId.safeParse(process.env[`RAZORPAY_PLAN_STRIVA_${interval.toUpperCase()}`]);
    if (!planId.success) throw new AppError('Razorpay plan is unconfigured for the selected interval', 503);

    const amountPaise = STRIVA_PRICING[interval] * 100;
    const plan = await this.request(`/plans/${planId.data}`, planSchema);
    if (plan.id !== planId.data || plan.period !== interval || plan.interval !== 1 ||
        plan.item.amount !== amountPaise || plan.item.currency !== 'INR') {
      throw new AppError('Configured Razorpay plan does not match STRIVA pricing and cadence', 503);
    }
    return { planId: plan.id, interval, amountPaise, currency: 'INR', totalCount: STRIVA_BILLING_CYCLES[interval], mode };
  }

  public async createSubscription(_checkout: ConsumerCheckout): Promise<string> {
    throw new PublicAppError('BILLING_RETIRED', 'Razorpay mandate setup is no longer available.', 410);
  }

  public checkoutResult(checkout: ConsumerCheckout): CheckoutSessionResult {
    this.assertCredentials(checkout.mode);
    if (!checkout.provider_subscription_id) throw new ConflictError('Checkout is still being prepared');
    return {
      provider: 'razorpay',
      checkoutId: checkout.id,
      subscriptionId: checkout.provider_subscription_id,
      keyId: this.getKeyId(),
      amount: checkout.amount_paise,
      currency: checkout.currency,
    };
  }

  public async getSubscription(subscriptionId: string) {
    const result = await this.request(`/subscriptions/${encodeURIComponent(subscriptionId)}`, RazorpaySubscriptionSchema);
    if (result.id !== subscriptionId) throw new AppError('Razorpay returned an unexpected subscription', 502);
    return result;
  }

  public async getPaymentInvoice(paymentId: string) {
    const payment = await this.request(`/payments/${encodeURIComponent(paymentId)}`, RazorpayPaymentSchema);
    if (payment.id !== paymentId) throw new AppError('Razorpay returned an unexpected payment', 502);
    const invoice = payment.invoice_id
      ? await this.request(`/invoices/${encodeURIComponent(payment.invoice_id)}`, RazorpayInvoiceSchema)
      : null;
    if (invoice && invoice.id !== payment.invoice_id) throw new AppError('Razorpay returned an unexpected invoice', 502);
    return { payment, invoice };
  }

  public async paidPaymentIds(subscriptionId: string): Promise<string[]> {
    const items = await this.list('/invoices', z.object({
      subscription_id: ProviderSubscriptionId.nullish(),
      payment_id: ProviderPaymentId.nullish(),
      status: z.string(),
      billing_end: z.number().int().positive().nullish(),
    }), { subscription_id: subscriptionId });
    const sorted = items
      .filter((item) => item.subscription_id === subscriptionId && item.status === 'paid' && item.payment_id && item.billing_end)
      .sort((left, right) => (right.billing_end ?? 0) - (left.billing_end ?? 0));
    return [...new Set(sorted.flatMap(({ payment_id }) => payment_id ? [payment_id] : []))];
  }

  public listDisputes() {
    return this.list('/disputes', RazorpayDisputeSchema);
  }

  public listRefunds(paymentId: string) {
    return this.list(`/payments/${encodeURIComponent(paymentId)}/refunds`, RazorpayRefundSchema);
  }

  private async list<S extends z.ZodTypeAny>(resource: string, item: S, filters: Record<string, string> = {}): Promise<z.output<S>[]> {
    const items: z.output<S>[] = [];
    const pageSize = 100;
    for (let skip = 0; skip < 10_000; skip += pageSize) {
      const query = new URLSearchParams({ ...filters, count: String(pageSize), skip: String(skip) });
      const page = await this.request(`${resource}?${query}`, z.object({ items: z.array(item) }));
      items.push(...page.items);
      if (page.items.length < pageSize) return items;
    }
    throw new AppError('Provider evidence exceeds the reconciliation page limit', 503);
  }

  public verifyCharge(checkout: ChargeBinding, evidence: PaymentEvidence): VerifiedCharge {
    const { payment, invoice } = evidence;
    if (!invoice || invoice.subscription_id !== checkout.provider_subscription_id || invoice.payment_id !== payment.id ||
        payment.status !== 'captured' || !payment.captured || payment.amount_refunded !== 0 || invoice.status !== 'paid' ||
        invoice.amount_due !== 0 || !invoice.paid_at || !invoice.billing_start || !invoice.billing_end ||
        invoice.billing_end <= invoice.billing_start) {
      throw new ConflictError('Razorpay has not confirmed a paid subscription invoice');
    }
    if (payment.amount !== checkout.amount_paise || payment.currency !== checkout.currency ||
        invoice.amount !== checkout.amount_paise || invoice.amount_paid !== checkout.amount_paise ||
        invoice.currency !== checkout.currency) {
      throw new ConflictError('Razorpay payment does not match the checkout price or currency');
    }
    return {
      paymentId: payment.id,
      invoiceId: invoice.id,
      amountPaise: payment.amount,
      currency: checkout.currency,
      paidAt: isoDate(invoice.paid_at),
      periodStart: isoDate(invoice.billing_start),
      periodEnd: isoDate(invoice.billing_end),
    };
  }

  public verifyPaymentSignature(paymentId: string, subscriptionId: string, signature: string): boolean {
    return this.verifySignature(`${paymentId}|${subscriptionId}`, signature, this.getKeySecret());
  }

  public verifyWebhookSignature(rawBody: Buffer | string, signature: string): boolean {
    return this.verifySignature(rawBody, signature, this.getWebhookSecret());
  }

  public async cancelSubscription(subscriptionId: string) {
    const result = await this.request(`/subscriptions/${encodeURIComponent(subscriptionId)}/cancel`, RazorpaySubscriptionSchema, {
      cancel_at_cycle_end: true,
    });
    if (result.id !== subscriptionId) throw new AppError('Razorpay returned an unexpected subscription', 502);
    return result;
  }

  private verifySignature(body: Buffer | string, signature: string, secret: string): boolean {
    if (!body.length || !secret.trim() || !/^[a-fA-F0-9]{64}$/.test(signature)) return false;
    const expected = crypto.createHmac('sha256', secret).update(body).digest();
    return crypto.timingSafeEqual(Buffer.from(signature, 'hex'), expected);
  }

  private async request<S extends z.ZodTypeAny>(path: string, schema: S, body?: object): Promise<z.output<S>> {
    this.assertCredentials();
    try {
      const response = await fetch(`https://api.razorpay.com/v1${path}`, {
        method: body ? 'POST' : 'GET',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Basic ${Buffer.from(`${this.getKeyId()}:${this.getKeySecret()}`).toString('base64')}`,
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(3000),
      });
      if (!response.ok) {
        throw new AppError('Razorpay could not complete the billing request', 502);
      }
      const parsed = schema.safeParse(await response.json());
      if (!parsed.success) throw new AppError('Razorpay returned invalid billing information', 502);
      return parsed.data;
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError('Unable to reach Razorpay to confirm billing information', 502);
    }
  }
}
