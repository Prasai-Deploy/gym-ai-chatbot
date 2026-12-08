import { beforeEach, describe, expect, it, vi } from 'vitest';
import { dispatchJson } from '../support/dispatchJson';

const db = vi.hoisted(() => ({
  from: vi.fn(), rpc: vi.fn(),
  auth: { getUser: vi.fn(), admin: { getUserById: vi.fn() } },
}));
vi.mock('../../src/database/supabase', () => ({ supabase: db, supabaseAdmin: db, createUserClient: () => db }));

import { app } from '../../src/app/app';

const ownerId = 'b2c76708-73ba-4370-ab0d-289e0cb48a19';
const gymId = '2703f112-632d-41e5-938d-61b319230a4c';
const payload = { name: 'North Gym', slug: 'north-gym', locationName: 'Main Hall', ownerId };
const ownerRecord = { id: ownerId, email: 'owner@example.test', email_confirmed_at: '2026-12-08T04:00:00Z', app_metadata: {} };
const send = (method: string, path: string, actor?: string, body?: object) =>
  dispatchJson(app, method, '/api/v1/platform/gyms' + path, actor ? 'Bearer ' + actor : undefined, body);

beforeEach(() => {
  vi.resetAllMocks();
  db.auth.getUser.mockImplementation(async (actor: string) => ({
    data: { user: {
      id: actor,
      email: actor === 'demo' ? 'demo@sweatfix.com' : actor + '@example.test',
      app_metadata: actor === 'platform' || actor === 'demo' ? { role: 'Platform Super Admin' } : {},
      user_metadata: actor === 'spoofed' ? { role: 'Platform Super Admin' } : {},
    } },
    error: null,
  }));
  db.auth.admin.getUserById.mockResolvedValue({ data: { user: ownerRecord }, error: null });
});

describe('platform gym administration', () => {
  it.each(['owner', 'trainer', 'spoofed', 'demo', undefined])('keeps reads and writes away from %s', async actor => {
    const status = actor ? 403 : 401;
    expect((await send('GET', '', actor)).status).toBe(status);
    expect((await send('POST', '', actor, payload)).status).toBe(status);
    expect((await send('PUT', '/' + gymId + '/owner', actor, { ownerId })).status).toBe(status);
    expect(db.rpc).not.toHaveBeenCalled();
    expect(db.auth.admin.getUserById).not.toHaveBeenCalled();
  });

  it('passes bounded directory queries and preserves the exact total', async () => {
    db.rpc.mockResolvedValueOnce({ data: { items: [], total: 25 }, error: null });
    expect(await send('GET', '?page=3&search=%25_', 'platform')).toMatchObject({
      status: 200, body: { data: { items: [], total: 25, page: 3 } },
    });
    expect(db.rpc).toHaveBeenCalledWith('read_platform_gyms', { p_page: 3, p_search: '%_' });
    expect((await send('GET', '?page=0', 'platform')).status).toBe(400);
  });

  it('verifies the owner in Auth and sends only trusted identity to gym creation', async () => {
    db.rpc.mockResolvedValueOnce({ data: { id: gymId, created: true }, error: null });
    expect(await send('POST', '', 'platform', { ...payload, slug: ' North-Gym ' })).toMatchObject({
      status: 201, body: { data: { id: gymId, created: true } },
    });
    expect(db.auth.admin.getUserById).toHaveBeenCalledExactlyOnceWith(ownerId);
    expect(db.rpc).toHaveBeenCalledExactlyOnceWith('create_platform_gym', {
      p_name: 'North Gym', p_slug: 'north-gym', p_location: 'Main Hall', p_owner: ownerId, p_actor: 'platform',
    });
  });

  it('rejects client-supplied actors and ineligible owners before database writes', async () => {
    expect((await send('POST', '', 'platform', { ...payload, actorId: 'forged' })).status).toBe(400);
    expect((await send('PUT', '/' + gymId + '/owner', 'platform', { ownerId: 'wrong' })).status).toBe(400);
    db.auth.admin.getUserById.mockResolvedValueOnce({ data: { user: { ...ownerRecord, email_confirmed_at: undefined } }, error: null });
    expect((await send('POST', '', 'platform', payload)).status).toBe(404);
    db.auth.admin.getUserById.mockResolvedValueOnce({ data: { user: { ...ownerRecord, email: 'demo@sweatfix.com' } }, error: null });
    expect((await send('PUT', '/' + gymId + '/owner', 'platform', { ownerId })).status).toBe(404);
    expect(db.rpc).not.toHaveBeenCalled();
  });

  it('reports conflicts without surfacing the upstream error', async () => {
    db.rpc.mockResolvedValueOnce({ data: null, error: { code: '23505', message: 'database details' } });
    const result = await send('PUT', '/' + gymId + '/owner', 'platform', { ownerId });
    expect(result).toMatchObject({ status: 409, body: { error: { code: 'PLATFORM_GYM_CONFLICT' } } });
    expect(JSON.stringify(result.body)).not.toContain('database details');
  });
});
