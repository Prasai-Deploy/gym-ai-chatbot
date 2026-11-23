export const DEFAULT_AUTH_RETURN = '/v3/dashboard';
const storageKey = 'striva.oauth.return';
const continuationLifetimeMs = 15 * 60_000;
const internalRoutes = new Set([
  '/', '/settings',
  '/v3/dashboard', '/v3/coach', '/v3/workout', '/v3/nutrition', '/v3/progress', '/v3/profile',
  '/owner', '/owner/dashboard', '/owner/advisor', '/owner/members', '/owner/attendance',
  '/owner/trainers', '/owner/analytics',
]);

export function authReturnPath(path: unknown): string {
  if (typeof path !== 'string') return DEFAULT_AUTH_RETURN;
  if (['/past-payments', '/v3/billing', '/checkout'].includes(path) || path.startsWith('/checkout/')) return '/v3/profile';
  if (['/owner/billing', '/admin/billing', '/v3/owner/billing'].includes(path) || path.startsWith('/owner/billing/')) return '/owner/dashboard';
  return internalRoutes.has(path) ? path : DEFAULT_AUTH_RETURN;
}

export function rememberAuthReturn(path: string) {
  try {
    sessionStorage.setItem(storageKey, JSON.stringify({ path: authReturnPath(path), expiresAt: Date.now() + continuationLifetimeMs }));
  } catch {
    // Login can continue with the default destination when browser storage is unavailable.
  }
}

export function consumeAuthReturn(): string {
  try {
    const value = sessionStorage.getItem(storageKey);
    sessionStorage.removeItem(storageKey);
    const continuation = value ? JSON.parse(value) : null;
    if (typeof continuation?.expiresAt === 'number' && continuation.expiresAt > Date.now()) return authReturnPath(continuation.path);
  } catch {
    // A missing or malformed continuation falls back to the dashboard.
  }
  return DEFAULT_AUTH_RETURN;
}
