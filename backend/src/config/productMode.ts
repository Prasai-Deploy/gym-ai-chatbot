import { z } from 'zod';
import { PublicAppError } from '../errors/AppError';

export const productModeSchema = z.enum(['mvp_free', 'subscription']).default('mvp_free');
export type ProductMode = z.infer<typeof productModeSchema>;

// Server configuration only. Never accept product mode from requests or user metadata.
export function getProductMode(): ProductMode {
  return productModeSchema.parse(process.env.STRIVA_PRODUCT_MODE);
}

export function isFreeMvp(): boolean {
  return getProductMode() === 'mvp_free';
}

export class ConsumerBillingDisabledError extends PublicAppError {

  constructor() {
    super('CONSUMER_BILLING_DISABLED', 'Consumer payments are disabled. STRIVA MVP access is free.', 410);
  }
}

export function assertConsumerBillingEnabled(): void {
  if (isFreeMvp()) throw new ConsumerBillingDisabledError();
}

// Operational caps apply equally to every consumer; they do not represent a paid tier.
export const MVP_LIMITS = {
  ai_queries_daily: 100,
  ai_plans_monthly: 10,
  pt_assignment: false,
  history_days: null,
} as const;
