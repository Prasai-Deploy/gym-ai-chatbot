import { beforeEach, expect, it, vi } from 'vitest';

const { createClient } = vi.hoisted(() => ({ createClient: vi.fn() }));
vi.mock('@supabase/supabase-js', () => ({ createClient }));

const settings = {
  supabaseUrl: 'https://example.supabase.co',
  supabasePublishableKey: 'sb_publishable_fixture',
};

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubEnv('VITE_SUPABASE_URL', '');
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', '');
});

it('loads the public settings from the server when the build has no keys', async () => {
  vi.mocked(fetch).mockResolvedValueOnce(Response.json(settings));
  await import('../lib/supabase');
  expect(fetch).toHaveBeenCalledExactlyOnceWith('/api/v1/public-config', expect.objectContaining({
    credentials: 'omit',
    cache: 'no-store',
  }));
  expect(createClient).toHaveBeenCalledExactlyOnceWith(settings.supabaseUrl, settings.supabasePublishableKey);
});

it('preserves an explicitly configured standalone frontend', async () => {
  vi.stubEnv('VITE_SUPABASE_URL', settings.supabaseUrl);
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', settings.supabasePublishableKey);
  await import('../lib/supabase');
  expect(fetch).not.toHaveBeenCalled();
  expect(createClient).toHaveBeenCalledExactlyOnceWith(settings.supabaseUrl, settings.supabasePublishableKey);
});

it('does not initialize sign-in from a private runtime key', async () => {
  vi.mocked(fetch).mockResolvedValueOnce(Response.json({
    ...settings,
    supabasePublishableKey: 'sb_secret_fixture',
  }));
  await expect(import('../lib/supabase')).rejects.toThrow('Public sign-in configuration is unavailable.');
  expect(createClient).not.toHaveBeenCalled();
});
