import { ZodError } from 'zod';
import { AppError, PublicAppError, SubscriptionRequiredError, ValidationError } from './AppError';

const safeMessages: Readonly<Record<number, string>> = {
  400: 'Check the request and try again.',
  401: 'Sign in again to continue.',
  403: 'You do not have permission to perform this action.',
  404: 'The requested resource was not found.',
  409: 'This action conflicts with the current state. Refresh and try again.',
  410: 'This action is no longer available.',
  413: 'The request is too large.',
  422: 'This request could not be processed.',
  429: 'Too many requests. Please wait and try again.',
  502: 'An upstream service is temporarily unavailable. Please retry.',
  503: 'This service is temporarily unavailable. Please retry.',
  504: 'The request timed out. Please retry.',
};

export function toPublicError(error: unknown) {
  if (error instanceof PublicAppError) {
    return { status: error.statusCode, code: error.code, message: error.message, retryable: error.retryable };
  }
  if (error instanceof SubscriptionRequiredError) {
    return { status: 403, code: error.code, message: 'An active STRIVA subscription is required to access this feature.',
      entitlementState: error.entitlementState, retryable: false };
  }
  if (error instanceof SyntaxError && 'type' in error && error.type === 'entity.parse.failed') {
    return { status: 400, code: 'VALIDATION_ERROR', message: 'Send a valid JSON request.' };
  }
  if (error instanceof Error && 'type' in error && error.type === 'entity.too.large') {
    return { status: 413, code: 'PAYLOAD_TOO_LARGE', message: safeMessages[413] };
  }
  if (error instanceof ZodError || error instanceof ValidationError) {
    return { status: 400, code: 'VALIDATION_ERROR', message: safeMessages[400] };
  }
  if (error instanceof AppError) {
    const status = error.statusCode;
    const code = error.constructor.name.replace('Error', '').toUpperCase() + '_ERROR';
    return { status, code, message: safeMessages[status] ?? 'An unexpected error occurred.' };
  }
  return { status: 500, code: 'INTERNAL_SERVER_ERROR', message: 'An unexpected error occurred.' };
}
