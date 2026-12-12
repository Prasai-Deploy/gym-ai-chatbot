export const DEFAULT_AUTH_RETURN = '/owner';
const internalRoutes = new Set([
  '/owner', '/owner/dashboard', '/owner/members', '/owner/attendance',
  '/owner/trainers', '/owner/analytics', '/owner/fees', '/owner/staff', '/platform', '/gym-setup',
]);

export const MEMBER_HOME = '/member';

export function memberAuthReturn(path: unknown): string {
  return path === '/member/activate' ? path : MEMBER_HOME;
}

const memberUuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function feeMemberFromSearch(search: unknown): string | null {
  if (typeof search !== 'string') return null;
  const members = new URLSearchParams(search).getAll('member');
  return members.length === 1 && memberUuid.test(members[0]) ? members[0].toLowerCase() : null;
}

export function authReturnPath(path: unknown, search?: unknown): string {
  if (typeof path !== 'string' || !internalRoutes.has(path)) return DEFAULT_AUTH_RETURN;
  const member = path === '/owner/fees' ? feeMemberFromSearch(search) : null;
  return member ? `${path}?${new URLSearchParams({ member })}` : path;
}

export function loginPathForAuthReturn(path: string, search: string): string {
  if (path === MEMBER_HOME || path.startsWith(MEMBER_HOME + '/')) {
    const destination = memberAuthReturn(path);
    return destination === MEMBER_HOME ? '/member/login' : '/member/login?' + new URLSearchParams({ returnTo: destination });
  }
  const returnTo = authReturnPath(path, search);
  return returnTo === DEFAULT_AUTH_RETURN ? '/login' : '/login?' + new URLSearchParams({ returnTo });
}

export function authReturnFromLoginSearch(search: string): string {
  const targets = new URLSearchParams(search).getAll('returnTo');
  if (targets.length !== 1) return DEFAULT_AUTH_RETURN;
  const target = targets[0];
  const queryStart = target.indexOf('?');
  return queryStart === -1
    ? authReturnPath(target)
    : authReturnPath(target.slice(0, queryStart), target.slice(queryStart));
}
