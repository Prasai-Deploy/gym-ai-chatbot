function isPublicKey(key: string): boolean {
  if (/^sb_publishable_[\w-]+$/.test(key)) return true;

  const jwt = /^[\w-]+\.([\w-]+)\.[\w-]+$/.exec(key);
  if (!jwt) return false;

  try {
    const payload = JSON.parse(atob(jwt[1].replace(/-/g, '+').replace(/_/g, '/')));
    return payload?.role === 'anon';
  } catch {
    return false;
  }
}

export function readSupabasePublicConfig(url: unknown, key: unknown) {
  if (typeof url !== 'string' || typeof key !== 'string') return undefined;
  const supabaseUrl = url.trim();
  const supabasePublishableKey = key.trim();

  try {
    const parsed = new URL(supabaseUrl);
    if (!['http:', 'https:'].includes(parsed.protocol) ||
        parsed.username || parsed.password || parsed.search || parsed.hash) return undefined;
  } catch {
    return undefined;
  }

  if (!isPublicKey(supabasePublishableKey)) return undefined;
  return { supabaseUrl, supabasePublishableKey };
}
