import { createClient } from '@supabase/supabase-js';

function keyRole(key) {
  if (key?.startsWith('sb_publishable_')) return 'anon';
  if (key?.startsWith('sb_secret_')) return 'service_role';
  try {
    return JSON.parse(Buffer.from(key?.split('.')[1] ?? '', 'base64url').toString()).role;
  } catch {
    return undefined;
  }
}

async function verify() {
  const {
    STRIVA_STAGING_PROJECT_REF: staging,
    STRIVA_PRODUCTION_PROJECT_REF: production,
    VITE_SUPABASE_URL: embeddedUrl,
    VITE_SUPABASE_ANON_KEY: embeddedKey,
    SUPABASE_URL: serverUrl,
    SUPABASE_ANON_KEY: serverPublicKey,
    SUPABASE_SERVICE_ROLE_KEY: serverKey,
  } = process.env;

  const publicUrl = embeddedUrl?.trim() || serverUrl;
  const publicKey = embeddedKey?.trim() || serverPublicKey;
  if (Boolean(embeddedUrl?.trim()) !== Boolean(embeddedKey?.trim())) {
    throw new Error('Set both standalone frontend variables or use the runtime configuration.');
  }

  const local = process.argv[2] === '--local';
  let target;
  if (local) {
    try { target = new URL(serverUrl); }
    catch { throw new Error('Set the local Supabase URL.'); }
    if (target.protocol !== 'http:' || target.hostname !== '127.0.0.1' || target.pathname !== '/'
        || target.search || target.hash || target.username || target.password) {
      throw new Error('Local verification requires a bare HTTP URL on 127.0.0.1.');
    }
  } else {
    if (!/^[a-z0-9]{20}$/.test(staging ?? '') || !/^[a-z0-9]{20}$/.test(production ?? '') || staging === production) {
      throw new Error('Set distinct staging and production project references before verifying.');
    }
    target = new URL(`https://${staging}.supabase.co`);
  }

  if (![publicUrl, serverUrl].every(url => url === target.origin || url === target.href)) {
    throw new Error('The frontend and backend must use the same selected Supabase URL.');
  }
  if (process.env.DATABASE_URL?.trim()) {
    throw new Error('Clear the direct database URL for the staff app verification.');
  }
  if (keyRole(publicKey) !== 'anon' || keyRole(serverPublicKey) !== 'anon' || keyRole(serverKey) !== 'service_role') {
    throw new Error('Use public Supabase keys for client settings and a secret key for the server setting.');
  }

  for (const key of new Set([publicKey, serverPublicKey])) {
    const response = await fetch(new URL('/auth/v1/settings', target), {
      headers: { apikey: key },
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error('Supabase Auth did not accept a public key.');
  }

  const server = createClient(target.origin, serverKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await server.from('organizations').select('id', { head: true }).limit(1)
    .abortSignal(AbortSignal.timeout(5000));
  if (error) throw new Error('The server could not read the gym schema with the configured key.');
  console.log('Supabase URL, public Auth keys and server gym-schema access verified.');
}

verify().catch(error => {
  console.error(error instanceof Error ? error.message : 'Environment verification failed.');
  process.exitCode = 1;
});
