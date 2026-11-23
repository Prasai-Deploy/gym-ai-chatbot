import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const { requests, supabaseUrl, anonKey, serviceKey } = vi.hoisted(() => {
  const supabaseUrl = 'http://phase15a-supabase.test';
  const anonKey = 'phase15a-test-anon';
  const serviceKey = 'phase15a-test-service';
  vi.stubEnv('SUPABASE_URL', supabaseUrl);
  vi.stubEnv('SUPABASE_ANON_KEY', anonKey);
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', serviceKey);
  return { requests: [] as Array<{ method: string; resource: string; query: URLSearchParams; bearer: string; body: any }>, supabaseUrl, anonKey, serviceKey };
});

const orgA = '6f55a02d-9820-4a7d-808c-e27e7b3942c0';
const orgB = '6f55a02d-9820-4a7d-808c-e27e7b3942c1';
const resourceId = '6f55a02d-9820-4a7d-808c-e27e7b3942c2';
const otherResource = '6f55a02d-9820-4a7d-808c-e27e7b3942c3';
const users: Record<string, Record<string, unknown>> = {
  member: { id: 'member', role: 'authenticated', user_metadata: { role: 'admin' } },
  'editable-platform': { id: 'member', role: 'authenticated', user_metadata: { role: 'Platform Super Admin' } },
  'editable-demo': { id: 'member', role: 'authenticated', user_metadata: { role: 'Demo User' } },
  'top-level-platform': { id: 'member', role: 'Platform Super Admin' },
  'legacy-membership-platform': { id: 'legacy' },
  owner: { id: 'owner', user_metadata: { role: 'Member' } },
  'membership-owner': { id: 'membership-owner', user_metadata: { role: 'Member' } },
  'paid-member': { id: 'paid-member', user_metadata: { role: 'Member' } },
  'claimed-owner': { id: 'member', app_metadata: { role: 'Organization Owner' } },
  'suspended-owner': { id: 'suspended', app_metadata: { role: 'Organization Owner' } },
  unassigned: { id: 'unassigned' },
  admin: { id: 'admin', app_metadata: { role: 'Platform Super Admin' }, user_metadata: { role: 'Member' } },
};
const memberships = [
  { user_id: 'member', organization_id: orgA, role: 'Member', status: 'active' },
  { user_id: 'owner', organization_id: orgA, role: 'Member', status: 'active' },
  { user_id: 'owner', organization_id: orgB, role: 'Member', status: 'active' },
  { user_id: 'membership-owner', organization_id: orgB, role: 'Organization Owner', status: 'active' },
  { user_id: 'suspended', organization_id: orgA, role: 'Organization Owner', status: 'suspended' },
  { user_id: 'legacy', organization_id: orgA, role: 'Platform Super Admin', status: 'active' },
];
const organizations = [
  { id: orgA, owner_id: 'owner', name: 'Organization A' },
  { id: orgB, owner_id: 'other-owner', name: 'Organization B' },
];
const invoices = [
  { id: resourceId, organization_id: orgA, amount_paise: 30000, status: 'paid' },
  { id: otherResource, organization_id: orgB, amount_paise: 99000, status: 'paid' },
];

let app: typeof import('../../src/app/app').app;
let membershipReadFails = false;

function json(value: unknown, status = 200) {
  return new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } });
}

beforeAll(async () => {
  vi.stubGlobal('fetch', vi.fn(async (input: string | URL, init?: RequestInit) => {
    const url = new URL(input);
    if (url.origin !== supabaseUrl) throw new Error('Unexpected external request');
    const bearer = new Headers(init?.headers).get('authorization')?.replace(/^Bearer /, '') ?? '';
    const method = init?.method ?? 'GET';
    const resource = url.pathname.replace(/^\/rest\/v1\//, '');
    const query = url.searchParams;
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    requests.push({ method, resource, query, bearer, body });

    if (resource === '/auth/v1/user') {
      const user = users[bearer];
      return user ? json({ email: 'fixture@example.test', ...user }) : json({ message: 'Invalid JWT' }, 401);
    }

    const filter = (field: string) => query.get(field)?.replace(/^eq\./, '');
    switch (resource) {
      case 'organizations':
        if (filter('id')) return json(organizations.find((organization) => organization.id === filter('id')) ?? null);
        return json(organizations.filter((organization) => organization.owner_id === filter('owner_id')));
      case 'organization_members':
        if (membershipReadFails) return json({ message: 'Lookup failed' }, 500);
        return json(memberships.filter((member) => member.user_id === filter('user_id')));
      case 'subscriptions':
        return json(filter('user_id') === 'paid-member' ? [{
          user_id: 'paid-member', tier: 'pro', status: 'trialing',
          trial_ends_at: new Date(Date.now() + 86_400_000).toISOString(),
        }] : []);
      case 'v2_workout_plans':
        if (method === 'GET') return json({ code: 'PGRST116', message: 'No matching plan' }, 406);
        return json({ id: resourceId, ...body });
      case 'organization_invoices': {
        const rows = invoices.filter((invoice) => invoice.organization_id === filter('organization_id'));
        return json(filter('id') ? rows.filter((invoice) => invoice.id === filter('id')) : rows);
      }
      case 'organization_subscription_plans':
      case 'organization_subscriptions':
      case 'ai_conversations':
      case 'v2_workout_sessions':
        return json([]);
      case 'rpc/get_platform_subscription_counts':
        return json([{ tier: 'pro', interval: 'monthly', status: 'active', subscription_count: 2 }]);
      case 'programs':
      case 'exercises':
        return json(method === 'POST' || method === 'PATCH' ? { id: resourceId, ...body } : []);
      case 'program_versions':
        return json([]);
      default:
        throw new Error(`Unexpected Supabase request: ${resource}`);
    }
  }));
  ({ app } = await import('../../src/app/app'));
});

beforeEach(() => {
  requests.length = 0;
  membershipReadFails = false;
});

const publishPath = `/api/v1/admin/workouts/programs/${resourceId}/versions/${otherResource}/publish`;
const exercise = {
  name: 'Split squat', slug: 'split-squat', description: null, category_id: null,
  movement_pattern_id: null, exercise_type_id: null, estimated_calories: null,
  estimated_met: null, image_url: null, video_url: null, thumbnail_url: null,
};

describe('Phase 15A authorization through mounted API routes', () => {
  it.each(['member', 'editable-platform', 'top-level-platform', 'legacy-membership-platform', 'claimed-owner'])(
    'rejects %s at platform billing metrics before the RPC',
    async (token) => {
      const res = await request(app).get('/api/v1/billing/admin/metrics').auth(token, { type: 'bearer' });
      expect(res.status).toBe(403);
      expect(requests.map(({ resource }) => resource)).toEqual(['/auth/v1/user']);
    },
  );

  it('rejects a forged JWT with a platform role in its payload', async () => {
    const header = Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url');
    const payload = Buffer.from(JSON.stringify({ sub: 'admin', app_metadata: { role: 'Platform Super Admin' } })).toString('base64url');
    const token = `${header}.${payload}.invalid-signature`;
    const res = await request(app).get('/api/v1/billing/admin/metrics').auth(token, { type: 'bearer' });
    expect(res.status).toBe(401);
    expect(requests).toMatchObject([{ resource: '/auth/v1/user', bearer: token }]);
  });

  it.each(['editable-platform', 'editable-demo'])('ignores %s when evaluating workout entitlement', async (token) => {
    const res = await request(app).get('/api/v1/workouts/plans').auth(token, { type: 'bearer' });
    expect(res.status).toBe(403);
    expect(requests.some(({ resource }) => resource === 'subscriptions')).toBe(true);
    expect(requests.some(({ resource }) => resource === 'v2_workout_plans')).toBe(false);
  });

  it.each([
    ['post', '/api/v1/admin/workouts/programs', { title: 'Test program' }],
    ['post', publishPath, {}],
    ['post', '/api/v1/admin/assign-plan', { user_id: otherResource, plan_id: resourceId }],
    ['post', '/api/v1/admin/exercises', exercise],
    ['put', `/api/v1/admin/exercises/${resourceId}`, { name: 'Updated squat' }],
    ['delete', `/api/v1/admin/exercises/${resourceId}`, {}],
  ] as const)('blocks member and organization owner from %s %s before any repository access', async (method, path, body) => {
    for (const token of ['member', 'owner']) {
      const res = await request(app)[method](path).auth(token, { type: 'bearer' }).send(body);
      expect(res.status).toBe(403);
    }
    expect(requests.every(({ resource, bearer }) => resource === '/auth/v1/user' && bearer !== serviceKey)).toBe(true);
  });

  it('allows verified platform administrators to manage both shared catalogs', async () => {
    const authorized = { type: 'bearer' as const };
    expect((await request(app).post('/api/v1/admin/workouts/programs').auth('admin', authorized).send({ title: 'Test program' })).status).toBe(201);
    expect((await request(app).post(publishPath).auth('admin', authorized)).status).toBe(200);
    expect((await request(app).post('/api/v1/admin/exercises').auth('admin', authorized).send(exercise)).status).toBe(201);
    expect((await request(app).put(`/api/v1/admin/exercises/${resourceId}`).auth('admin', authorized).send({ name: 'Updated squat' })).status).toBe(200);
    expect((await request(app).delete(`/api/v1/admin/exercises/${resourceId}`).auth('admin', authorized)).status).toBe(200);
    expect(requests.filter(({ method }) => ['POST', 'PATCH', 'DELETE'].includes(method))).toMatchObject([
      { resource: 'programs', bearer: serviceKey, body: { author_id: 'admin' } },
      { resource: 'program_versions', bearer: serviceKey, body: { is_published: true } },
      { resource: 'exercises', bearer: serviceKey, body: { name: exercise.name } },
      { resource: 'exercises', bearer: serviceKey, body: { name: 'Updated squat' } },
      { resource: 'exercises', bearer: serviceKey, method: 'DELETE' },
    ]);
  });

  it('preserves authenticated member workout history', async () => {
    const res = await request(app).get('/api/v1/workouts/history').auth('member', { type: 'bearer' });
    expect(res.status).toBe(200);
    const query = requests.find(({ resource }) => resource === 'v2_workout_sessions')?.query;
    expect(query?.get('user_id')).toBe('eq.member');
  });

  it('preserves personal workout plan writes with verified user ownership', async () => {
    const auth = { type: 'bearer' as const };
    const create = await request(app).post('/api/v1/workouts/plans').auth('paid-member', auth)
      .send({ title: 'Personal routine', user_id: 'another-user' });
    expect(create.status).toBe(201);
    const write = requests.find(({ resource, method }) => resource === 'v2_workout_plans' && method === 'POST');
    expect(write?.body).toMatchObject({ user_id: 'paid-member', organization_id: null, title: 'Personal routine' });

    const edit = await request(app).patch(`/api/v1/workouts/plans/${resourceId}`).auth('paid-member', auth)
      .send({ title: 'Renamed routine', user_id: 'another-user' });
    expect(edit.status).toBe(200);
    const update = requests.find(({ resource, method }) => resource === 'v2_workout_plans' && method === 'PATCH');
    expect(update?.body).toEqual({ title: 'Renamed routine' });
    expect(update?.query.get('user_id')).toBe('eq.paid-member');
  });

  it('rejects a foreign organization on personal workout writes and a foreign plan on session start', async () => {
    const auth = { type: 'bearer' as const };
    const edit = await request(app).patch(`/api/v1/workouts/plans/${resourceId}`).auth('paid-member', auth)
      .send({ title: 'Foreign routine', organization_id: orgB });
    expect(edit.status).toBe(403);
    const session = await request(app).post('/api/v1/workouts/sessions/start').auth('paid-member', auth)
      .send({ planId: otherResource });
    expect(session.status).toBe(404);
    expect(requests.some(({ method }) => ['POST', 'PATCH'].includes(method))).toBe(false);
  });

  it('authorizes platform metrics using only the verified caller token and aggregate RPC', async () => {
    const res = await request(app).get('/api/v1/billing/admin/metrics').auth('admin', { type: 'bearer' });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ activeSubscriptions: 2, totalMRR: 38, tierBreakdown: { pro: 2 } });
    expect(requests.map(({ resource, bearer }) => [resource, bearer])).toEqual([
      ['/auth/v1/user', 'admin'], ['rpc/get_platform_subscription_counts', 'admin'],
    ]);
  });

  it('allows a direct owner to read organization financials but denies platform metrics', async () => {
    const auth = { type: 'bearer' as const };
    const result = await request(app).get('/api/v1/organizations/current/billing/financials').auth('owner', auth);
    expect(result.status).toBe(200);
    expect(result.body.data).toMatchObject({ organizationId: orgA, totalCollectedPaise: 30000 });
    const scoped = requests.filter(({ resource }) => ['organization_invoices', 'organization_subscriptions'].includes(resource));
    expect(scoped).toHaveLength(2);
    for (const call of scoped) {
      expect(call.query.get('organization_id')).toBe(`eq.${orgA}`);
      expect(call.bearer).toBe('owner');
    }
    expect((await request(app).get('/api/v1/billing/admin/metrics').auth('owner', auth)).status).toBe(403);
  });

  it('allows a membership-based owner to use the financials alias for the assigned organization', async () => {
    const res = await request(app).get('/api/v1/analytics/financials').auth('membership-owner', { type: 'bearer' });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ organizationId: orgB, totalCollectedPaise: 99000 });
  });

  it.each(['x-organization-id', 'query', 'body', 'path', 'conflict'])('rejects an unauthorized organization selector from %s', async (selector) => {
    const client = request(app);
    const route = '/api/v1/organizations/current/billing/financials';
    const calls = {
      'x-organization-id': () => client.get(route).set('x-organization-id', orgB),
      query: () => client.get(route).query({ organization_id: orgB }),
      body: () => client.patch('/api/v1/organizations/current/billing/account').send({ organization_id: orgB }),
      path: () => client.get(`/api/v1/organizations/${orgB}/members`),
      conflict: () => client.get(route).set('x-organization-id', orgA).query({ organization_id: orgB }),
    };
    const res = await calls[selector as keyof typeof calls]().auth('owner', { type: 'bearer' });
    expect(res.status).toBe(403);
    expect(requests.some(({ resource }) => resource.startsWith('organization_') && resource !== 'organization_members')).toBe(false);
  });

  it('rejects unassigned, suspended and forged tenant roles on owner and advisor routes', async () => {
    for (const token of ['editable-platform', 'legacy-membership-platform', 'unassigned', 'suspended-owner', 'claimed-owner']) {
      for (const route of ['/api/v1/organizations/current/billing/financials', '/api/v1/organizations/current/advisor/conversations']) {
        expect((await request(app).get(route).auth(token, { type: 'bearer' })).status).toBe(403);
      }
    }
    expect(requests.every(({ resource }) => ['/auth/v1/user', 'organizations', 'organization_members'].includes(resource))).toBe(true);
  });

  it('denies member exports of tenant reports with financial figures', async () => {
    const res = await request(app).post('/api/v1/analytics/reports').auth('member', { type: 'bearer' })
      .send({ reportType: 'executive', format: 'csv' });
    expect(res.status).toBe(403);
    expect(requests.every(({ resource }) => ['/auth/v1/user', 'organizations', 'organization_members'].includes(resource))).toBe(true);
  });

  it('fails closed when membership lookup fails', async () => {
    membershipReadFails = true;
    expect((await request(app).get('/api/v1/organizations/current/billing/financials').auth('owner', { type: 'bearer' })).status).toBe(403);
  });

  it('filters invoice IDs and advisor conversation access by the verified tenant', async () => {
    const auth = { type: 'bearer' as const };
    expect((await request(app).get(`/api/v1/billing/organization/invoices/${otherResource}`).auth('owner', auth)).status).toBe(404);
    const res = await request(app).post('/api/v1/organizations/current/advisor/chat').auth('owner', auth)
      .send({ message: 'Check access', conversationId: otherResource });
    expect(res.status).toBe(404);
    const conversationRead = requests.find(({ resource }) => resource === 'ai_conversations');
    expect(conversationRead?.query.get('organization_id')).toBe(`eq.${orgA}`);
    expect(conversationRead?.query.get('scope')).toBe('eq.organization_advisor');
    expect(conversationRead?.bearer).toBe('owner');
    expect(requests.some(({ resource }) => resource === 'ai_messages')).toBe(false);
  });
});
