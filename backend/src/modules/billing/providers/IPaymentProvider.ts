import type {
  BillingInterval, ConsumerCheckout, ConsumerPlan, RazorpaySubscription, VerifiedCharge,
} from '../domain/BillingSchemas';
import type { z } from 'zod';
import type { RazorpayDisputeSchema, RazorpayInvoiceSchema, RazorpayPaymentSchema, RazorpayRefundSchema } from '../domain/BillingSchemas';

export interface CheckoutSessionResult {
  provider: 'razorpay';
  checkoutId: string;
  subscriptionId: string;
  keyId: string;
  amount: number;
  currency: 'INR';
}

export interface PaymentEvidence {
  payment: z.infer<typeof RazorpayPaymentSchema>;
  invoice: z.infer<typeof RazorpayInvoiceSchema> | null;
}

export type ProviderDispute = z.infer<typeof RazorpayDisputeSchema>;
export type ProviderRefund = z.infer<typeof RazorpayRefundSchema>;
export type ChargeBinding = Pick<ConsumerCheckout, 'provider_subscription_id' | 'amount_paise' | 'currency'>;

export interface IPaymentProvider {
  getMode(): ConsumerPlan['mode'];
  assertCredentials(mode?: ConsumerPlan['mode']): void;
  hasWebhookSecret(): boolean;
  resolvePlan(interval: BillingInterval): Promise<ConsumerPlan>;
  createSubscription(checkout: ConsumerCheckout): Promise<string>;
  checkoutResult(checkout: ConsumerCheckout): CheckoutSessionResult;
  getSubscription(subscriptionId: string): Promise<RazorpaySubscription>;
  getPaymentInvoice(paymentId: string): Promise<PaymentEvidence>;
  paidPaymentIds(subscriptionId: string): Promise<string[]>;
  listRefunds(paymentId: string): Promise<ProviderRefund[]>;
  listDisputes(): Promise<ProviderDispute[]>;
  verifyCharge(checkout: ChargeBinding, evidence: PaymentEvidence): VerifiedCharge;
  verifyPaymentSignature(paymentId: string, subscriptionId: string, signature: string): boolean;
  verifyWebhookSignature(rawBody: Buffer | string, signature: string): boolean;
  cancelSubscription(subscriptionId: string): Promise<RazorpaySubscription>;
}
