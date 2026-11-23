import { z } from 'zod';

export const SubscriptionTierEnum = z.enum(['free', 'pro', 'elite']);
export type SubscriptionTier = z.infer<typeof SubscriptionTierEnum>;

export const BillingIntervalEnum = z.enum(['monthly', 'yearly']);
export type BillingInterval = z.infer<typeof BillingIntervalEnum>;

export const SubscriptionStatusEnum = z.enum(['active', 'past_due', 'canceled', 'trialing', 'incomplete']);
export type SubscriptionStatus = z.infer<typeof SubscriptionStatusEnum>;

export interface Subscription {
  id: string;
  user_id: string;
  tier: SubscriptionTier;
  interval: BillingInterval;
  status: SubscriptionStatus;
  stripe_customer_id?: string | null;
  stripe_subscription_id?: string | null;
  provider?: string;
  trial_started_at?: string | null;
  trial_ends_at?: string | null;
  razorpay_customer_id?: string | null;
  razorpay_subscription_id?: string | null;
  razorpay_payment_id?: string | null;
  verified_paid_at?: string | null;
  razorpay_state?: RazorpaySubscriptionState | null;
  razorpay_ended_at?: string | null;
  current_period_start: string;
  current_period_end: string;
  cancel_at_period_end: boolean;
  canceled_at?: string | null;
  created_at: string;
  updated_at: string;
  paid_coverage?: PaidInvoiceCoverage[];
}

export interface PaidInvoiceCoverage {
  paymentId: string;
  providerSubscriptionId: string;
  periodStart: string;
  periodEnd: string;
  paidAt: string;
  reversedAt: string | null;
  providerState: RazorpaySubscriptionState | null;
  providerEndedAt: string | null;
}

export interface Invoice {
  id: string;
  user_id: string;
  subscription_id?: string | null;
  stripe_invoice_id?: string | null;
  razorpay_invoice_id?: string | null;
  razorpay_payment_id?: string | null;
  amount_paid: number;
  currency: string;
  status: 'paid' | 'open' | 'void' | 'uncollectible';
  invoice_pdf?: string | null;
  paid_at?: string | null;
  created_at: string;
}

export interface FeatureUsage {
  id: string;
  user_id: string;
  feature_key: string;
  usage_count: number;
  reset_at: string;
  created_at: string;
  updated_at: string;
}

export const STRIVA_PRICING: Record<BillingInterval, number> = {
  monthly: 799,
  yearly: 6999,
};

export const PaidSubscriptionTierEnum = z.enum(['pro', 'elite']);
export type PaidSubscriptionTier = z.infer<typeof PaidSubscriptionTierEnum>;

export const STRIVA_BILLING_CYCLES: Record<BillingInterval, number> = {
  monthly: 12,
  yearly: 5,
};

const providerId = (prefix: string) => z.string().regex(new RegExp(`^${prefix}_[a-zA-Z0-9]{8,40}$`));
export const ProviderPlanId = providerId('plan');
export const ProviderSubscriptionId = providerId('sub');
export const ProviderPaymentId = providerId('pay');
export const ProviderInvoiceId = providerId('inv');
export const ProviderTimestamp = z.number().int().positive().max(253402300799);

export const CreateCheckoutDTO = z.object({
  tier: PaidSubscriptionTierEnum.default('pro'),
  interval: BillingIntervalEnum.default('monthly'),
});
export type CreateCheckoutDTOType = z.infer<typeof CreateCheckoutDTO>;

export const VerifyRazorpayPaymentDTO = z.object({
  checkout_id: z.string().uuid().optional(),
  razorpay_payment_id: ProviderPaymentId,
  razorpay_subscription_id: ProviderSubscriptionId,
  razorpay_signature: z.string().regex(/^[a-fA-F0-9]{64}$/),
  tier: PaidSubscriptionTierEnum.optional(),
  interval: BillingIntervalEnum.optional(),
});
export type VerifyRazorpayPaymentDTOType = z.infer<typeof VerifyRazorpayPaymentDTO>;

export const RazorpayStateSchema = z.enum([
  'created', 'authenticated', 'active', 'pending', 'halted', 'paused', 'resumed',
  'cancelled', 'completed', 'expired',
]);
export type RazorpaySubscriptionState = z.infer<typeof RazorpayStateSchema>;
export const RazorpaySubscriptionSchema = z.object({
  id: ProviderSubscriptionId,
  plan_id: ProviderPlanId,
  quantity: z.literal(1),
  status: RazorpayStateSchema,
  paid_count: z.number().int().nonnegative(),
  total_count: z.number().int().positive(),
  created_at: ProviderTimestamp.optional(),
  ended_at: ProviderTimestamp.nullish(),
  notes: z.union([
    z.object({ checkout_id: z.string().uuid().optional(), user_id: z.string().optional() }),
    z.tuple([]),
  ]).transform((notes) => Array.isArray(notes) ? undefined : notes).optional(),
});
export type RazorpaySubscription = z.infer<typeof RazorpaySubscriptionSchema>;

export const RazorpayPaymentSchema = z.object({
  id: ProviderPaymentId,
  invoice_id: ProviderInvoiceId.nullish(),
  status: z.string(),
  captured: z.boolean(),
  amount: z.number().int().nonnegative(),
  amount_refunded: z.number().int().nonnegative(),
  currency: z.string(),
});

export const RazorpayInvoiceSchema = z.object({
  id: ProviderInvoiceId,
  subscription_id: ProviderSubscriptionId.nullish(),
  payment_id: ProviderPaymentId.nullish(),
  status: z.string(),
  currency: z.string(),
  amount: z.number().int().nonnegative(),
  amount_paid: z.number().int().nonnegative(),
  amount_due: z.number().int().nonnegative(),
  paid_at: ProviderTimestamp.nullish(),
  billing_start: ProviderTimestamp.nullish(),
  billing_end: ProviderTimestamp.nullish(),
});

export const RazorpayEventId = z.string().regex(/^[a-zA-Z0-9_-]{8,128}$/);
const reversalFields = {
  payment_id: ProviderPaymentId,
  status: z.string().regex(/^[a-z_]{1,40}$/),
  amount: z.number().int().safe().nonnegative(),
  currency: z.string().regex(/^[A-Z]{3}$/),
  created_at: ProviderTimestamp.nullish(),
};
export const RazorpayRefundSchema = z.object({
  id: providerId('rfnd'), ...reversalFields, processed_at: ProviderTimestamp.nullish(),
});
export const RazorpayDisputeSchema = z.object({
  id: providerId('disp'), ...reversalFields, resolved_at: ProviderTimestamp.nullish(),
  amount_deducted: z.number().int().safe().nonnegative().nullish(),
});
export const RazorpayWebhookPayloadSchema = z.object({
  entity: z.literal('event'),
  account_id: providerId('acc'),
  event: z.string().regex(/^[a-z][a-z0-9_]*[.][a-z][a-z0-9_.]*$/).max(100),
  created_at: z.unknown(),
  payload: z.object({
    subscription: z.object({ entity: z.object({
      id: ProviderSubscriptionId, status: RazorpayStateSchema.optional(), ended_at: ProviderTimestamp.nullish(),
    }) }).optional(),
    payment: z.object({ entity: z.object({ id: ProviderPaymentId }) }).optional(),
    refund: z.object({ entity: z.unknown() }).optional(),
    dispute: z.object({ entity: z.unknown() }).optional(),
  }).passthrough(),
}).passthrough();
export type RazorpayWebhookPayload = z.infer<typeof RazorpayWebhookPayloadSchema>;

export interface ConsumerPlan {
  planId: string;
  interval: BillingInterval;
  amountPaise: number;
  currency: 'INR';
  totalCount: number;
  mode: 'test' | 'live';
}

export interface ConsumerCheckout {
  id: string;
  user_id: string;
  tier: PaidSubscriptionTier;
  interval: BillingInterval;
  plan_id: string;
  amount_paise: number;
  currency: 'INR';
  total_count: number;
  mode: 'test' | 'live';
  provider_subscription_id: string | null;
  state: 'creating' | 'open' | 'closed';
  created_at: string;
  expires_at: string;
  revision: number;
}

export interface VerifiedCharge {
  paymentId: string;
  invoiceId: string;
  amountPaise: number;
  currency: 'INR';
  paidAt: string;
  periodStart: string;
  periodEnd: string;
}

export const TIER_LIMITS: Record<SubscriptionTier, { ai_queries_daily: number; ai_plans_monthly: number; pt_assignment: boolean; history_days: number }> = {
  free: {
    ai_queries_daily: 5,
    ai_plans_monthly: 1,
    pt_assignment: false,
    history_days: 7
  },
  pro: {
    ai_queries_daily: 100,
    ai_plans_monthly: 10,
    pt_assignment: false,
    history_days: 365
  },
  elite: {
    ai_queries_daily: 99999, // Unlimited
    ai_plans_monthly: 99999, // Unlimited
    pt_assignment: true,
    history_days: 99999 // Unlimited
  }
};
