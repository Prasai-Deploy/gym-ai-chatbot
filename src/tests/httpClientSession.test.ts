import { afterEach, expect, it, vi } from 'vitest';
import { httpClient } from '../api/httpClient';

const auth = vi.hoisted(() => ({
  getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
  signOut: vi.fn().mockResolvedValue({ error: null }),
}));

vi.mock('../lib/supabase', () => ({ supabase: { auth } }));

afterEach(() => vi.unstubAllGlobals());

it('returns to the selected Fees ledger after the API rejects an expired session', async () => {
  const member = 'c93701ef-6650-4013-99bc-abc9e6b4eb91';
  const replace = vi.fn();
  vi.stubGlobal('window', {
    location: { pathname: '/owner/fees', search: `?member=${member.toUpperCase()}&gym=unused`, replace },
  });
  const expired = Object.assign(new Error('Session expired'), { response: { status: 401, data: {} } });
  await expect(httpClient.get('/organizations/current/fees', {
    adapter: async () => { throw expired; },
  })).rejects.toMatchObject({ status: 401 });

  expect(auth.signOut).toHaveBeenCalledOnce();
  expect(replace).toHaveBeenCalledWith('/login?' + new URLSearchParams({ returnTo: `/owner/fees?member=${member}` }));
});
