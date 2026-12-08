import { beforeEach, describe, expect, it, vi } from 'vitest';

const runtime = vi.hoisted(() => ({
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_fixture',
  SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_fixture',
}));

vi.mock('../../src/config/env', () => ({ env: runtime }));

import { publicConfigRouter } from '../../src/app/publicConfig';

const handler = publicConfigRouter.stack.find(layer => layer.route?.path === '/')!.route!.stack[0].handle;
const publicKey = 'sb_publishable_fixture';
const serverKey = 'sb_secret_fixture';

beforeEach(() => {
  runtime.SUPABASE_ANON_KEY = publicKey;
  runtime.SUPABASE_SERVICE_ROLE_KEY = serverKey;
});

function requestConfig() {
  const response = { set: vi.fn(), json: vi.fn() };
  const next = vi.fn();
  handler({}, response, next);
  expect(response.set).toHaveBeenCalledWith('Cache-Control', 'no-store');
  return { response, next };
}

describe('public sign-in configuration', () => {
  it.each([
    publicKey,
    'header.' + Buffer.from(JSON.stringify({ role: 'anon' })).toString('base64url') + '.signature',
  ])('returns only the URL and configured public key', (key) => {
    runtime.SUPABASE_ANON_KEY = key;
    const { response, next } = requestConfig();
    expect(response.json).toHaveBeenCalledExactlyOnceWith({
      supabaseUrl: runtime.SUPABASE_URL,
      supabasePublishableKey: key,
    });
    expect(next).not.toHaveBeenCalled();
  });

  it.each([
    '',
    serverKey,
    'header.' + Buffer.from(JSON.stringify({ role: 'service_role' })).toString('base64url') + '.signature',
  ])('rejects missing or private sign-in settings', (key) => {
    runtime.SUPABASE_ANON_KEY = key;
    const { response, next } = requestConfig();
    expect(response.json).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledWith(expect.objectContaining({
      code: 'PUBLIC_CONFIG_UNAVAILABLE',
      statusCode: 503,
    }));
  });

  it('rejects a public-looking value duplicated in the server secret setting', () => {
    runtime.SUPABASE_SERVICE_ROLE_KEY = publicKey;
    const { response, next } = requestConfig();
    expect(response.json).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 503 }));
  });
});
