// Each workspace document stays bound to the gym verified for its signed-in user.
const verifiedGyms = new Map<string, string | null>();
const storageKey = (userId: string) => 'striva:workspace-gym:' + userId;

export function requestedGym(userId: string): string | undefined {
  if (verifiedGyms.has(userId)) return verifiedGyms.get(userId) ?? undefined;
  if (typeof window === 'undefined') return undefined;
  const fromUrl = new URLSearchParams(window.location.search).get('gym');
  if (fromUrl) return fromUrl.trim().toLowerCase();
  try {
    return window.sessionStorage.getItem(storageKey(userId)) ?? undefined;
  } catch {
    return undefined;
  }
}

export function rememberVerifiedGym(userId: string, organizationId: string | null) {
  const currentGym = verifiedGyms.get(userId);
  if (currentGym && currentGym !== organizationId) {
    throw new Error('Open a new workspace to select a different gym.');
  }
  verifiedGyms.set(userId, organizationId);
  try {
    if (organizationId) window.sessionStorage.setItem(storageKey(userId), organizationId);
    else window.sessionStorage.removeItem(storageKey(userId));
  } catch {
    // A restricted browser can still keep the verified gym for the current page.
  }
}

export function verifiedGymFor(userId: string): string | null {
  return verifiedGyms.get(userId) ?? null;
}

export function needsGymSelector(url: string | undefined): boolean {
  return /^\/(?:organizations\/current|attendance|trainers|analytics)(?:[/?]|$)/.test(url ?? '')
    || /^\/organizations\/branding(?:[?]|$)/.test(url ?? '');
}

export function switchGym(organizationId: string) {
  // A new document discards cached gym data, open forms and pending UI state.
  window.location.assign('/owner?gym=' + encodeURIComponent(organizationId));
}

export function openDefaultGym(userId: string) {
  try {
    window.sessionStorage.removeItem(storageKey(userId));
  } catch {
    // Navigation still removes the explicit selector from the URL.
  }
  window.location.replace('/owner');
}
