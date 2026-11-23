import { isSubscriptionRequiredError } from './errorUtils';

/** Preserve service failures without turning them into consumer purchase prompts. */
export function consumerErrorMessage(error: unknown, fallback: string): string {
  const details = error && typeof error === 'object' ? error as Record<string, any> : {};
  const status = details.status ?? details.response?.status;
  if (isSubscriptionRequiredError(error)) return 'Access to this feature is unavailable. Please reload or sign in again.';
  if (status === 401) return 'Your session has expired. Please sign in again.';
  if (status === 403) return 'You do not have permission to access this resource.';
  if (status === 429 || details.code === 'RATE_LIMIT_EXCEEDED' || details.code === 'FEATURE_LIMIT_EXCEEDED') {
    return 'AI usage limit reached. Please wait until your allowance resets.';
  }
  return typeof details.message === 'string' && details.message.trim() ? details.message : fallback;
}
