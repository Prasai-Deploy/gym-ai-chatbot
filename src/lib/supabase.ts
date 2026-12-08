import { createClient } from '@supabase/supabase-js';
import { readSupabasePublicConfig } from '../../backend/src/shared/supabasePublicConfig';

async function loadPublicConfig() {
  const embedded = readSupabasePublicConfig(
    import.meta.env.VITE_SUPABASE_URL,
    import.meta.env.VITE_SUPABASE_ANON_KEY,
  );
  if (embedded) return embedded;

  const response = await fetch('/api/v1/public-config', {
    cache: 'no-store',
    credentials: 'omit',
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) throw new Error('Public sign-in configuration is unavailable.');

  const settings = await response.json();
  const config = readSupabasePublicConfig(settings?.supabaseUrl, settings?.supabasePublishableKey);
  if (!config) throw new Error('Public sign-in configuration is unavailable.');
  return config;
}

const config = await loadPublicConfig();
export const supabase = createClient(config.supabaseUrl, config.supabasePublishableKey);
