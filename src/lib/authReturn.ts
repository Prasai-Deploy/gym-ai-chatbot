export const DEFAULT_AUTH_RETURN = '/owner';
const internalRoutes = new Set([
  '/owner', '/owner/dashboard', '/owner/members', '/owner/attendance',
  '/owner/trainers', '/owner/analytics', '/owner/assigned', '/owner/fees', '/owner/staff', '/platform', '/staff/invite',
]);

export function authReturnPath(path: unknown): string {
  return typeof path === 'string' && internalRoutes.has(path) ? path : DEFAULT_AUTH_RETURN;
}
