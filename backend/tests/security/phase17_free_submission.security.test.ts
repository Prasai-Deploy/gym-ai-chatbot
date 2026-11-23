import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dispatchJson } from '../support/dispatchJson';

const db = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn(), auth: { getUser: vi.fn() } }));
vi.mock('../../src/database/supabase', () => ({ supabase: db, supabaseAdmin: db, createUserClient: () => db }));

import { app } from '../../src/app/app';
import { analyticsEngine } from '../../src/modules/analytics/AnalyticsEngine';

const dispatch = dispatchJson.bind(undefined, app);

const providerFetch = vi.fn(() => { throw new Error('Unexpected provider request'); });
beforeEach(() => {
  vi.clearAllMocks();
  db.auth.getUser.mockReset();
  db.from.mockReset();
  db.rpc.mockReset();
  vi.stubGlobal('fetch', providerFetch);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const organizationBillingRoutes = [
  ['GET', '/status'],
  ['GET', '/plans'],
  ['GET', '/account'],
  ['PATCH', '/account'],
  ['POST', '/webhook'],
  ['POST', '/checkout'],
  ['POST', '/verify'],
  ['POST', '/cancel'],
  ['DELETE', '/subscription'],
  ['GET', '/invoices'],
  ['GET', '/invoices/invoice-id'],
  ['GET', '/financials'],
] as const;

function authenticateOrganizationMember(role = 'Gym Manager') {
  const userId = 'fixture-member';
  const organizationId = 'fixture-organization';
  db.auth.getUser.mockResolvedValue({ data: { user: { id: userId } }, error: null });
  db.from.mockImplementation((table: string) => {
    if (table !== 'organization_members' && table !== 'organizations') {
      throw new Error(`Unexpected storage access in report route: ${table}`);
    }
    const data = table === 'organization_members' ? [{ organization_id: organizationId, user_id: userId, role, status: 'active' }] : [];
    return { select: () => ({ eq: async () => ({ data, error: null }) }) };
  });
  return organizationId;
}

describe('Free submission app routes', () => {
  it.each([
    ['GET', '/api/v1/billing/status'],
    ['GET', '/api/v1/billing/invoices'],
    ['POST', '/api/v1/billing/checkout'],
    ['POST', '/api/v1/billing/razorpay/checkout'],
    ['POST', '/api/v1/billing/razorpay/verify'],
    ['DELETE', '/api/v1/billing/subscription'],
    ['POST', '/api/v1/billing/webhook'],
    ['POST', '/api/v1/billing/webhook/razorpay'],
    ['POST', '/api/v1/billing/webhook/razorpay/organization'],
    ['POST', '/api/v1/billing/webhook/organization'],
    ['GET', '/api/v1/billing/admin/metrics'],
    ['GET', '/api/v1/billing/admin/reversal-reviews'],
    ['POST', '/api/v1/billing/admin/reversal-reviews/decision'],
    ...['/api/v1/billing/organization', '/api/v1/organizations/current/billing'].flatMap(prefix =>
      organizationBillingRoutes.map(([method, route]) => [method, prefix + route] as const),
    ),
    ['GET', '/api/v1/analytics/financials'],
    ['GET', '/api/v1/analytics/revenue'],
    ['GET', '/api/v1/analytics/executive'],
    ['GET', '/api/v1/analytics/kpis'],
  ])('retires %s %s without auth or storage calls', async (method, url) => {
    expect(await dispatch(method, url)).toMatchObject({
      status: 410,
      body: { success: false, error: { code: 'BILLING_RETIRED' } },
    });
    expect(db.auth.getUser).not.toHaveBeenCalled();
    expect(db.from).not.toHaveBeenCalled();
    expect(db.rpc).not.toHaveBeenCalled();
    expect(providerFetch).not.toHaveBeenCalled();
  });

  it.each(['executive', 'revenue', 'members', 'trainers', 'retention'])('retires the %s report for authorized staff', async reportType => {
    authenticateOrganizationMember();
    const exportReport = vi.spyOn(analyticsEngine, 'exportReport');
    expect(await dispatch('POST', '/api/v1/analytics/reports', 'Bearer fixture-token', { reportType, format: 'json' })).toMatchObject({
      status: 410,
      body: { success: false, error: { code: 'BILLING_RETIRED' } },
    });
    expect(exportReport).not.toHaveBeenCalled();
    expect(db.from.mock.calls.map(([table]) => table)).toEqual(['organization_members', 'organizations']);
    expect(db.rpc).not.toHaveBeenCalled();
    expect(providerFetch).not.toHaveBeenCalled();
  });

  it.each(['attendance', 'workouts', 'nutrition'] as const)('keeps the %s report available for authorized staff', async reportType => {
    const organizationId = authenticateOrganizationMember();
    const exportReport = vi.spyOn(analyticsEngine, 'exportReport').mockResolvedValue({
      reportId: 'fixture-report', reportType, format: 'json', generatedAt: '2026-11-01T00:00:00Z', rowCount: 0, data: {},
    });
    expect(await dispatch('POST', '/api/v1/analytics/reports', 'Bearer fixture-token', { reportType, format: 'json' })).toMatchObject({
      status: 200,
      body: { success: true, data: { reportType } },
    });
    expect(exportReport).toHaveBeenCalledExactlyOnceWith(organizationId, expect.any(Object), reportType, 'json');
    expect(providerFetch).not.toHaveBeenCalled();
  });

  it('keeps the shared report route restricted to authorized organization staff', async () => {
    const payload = { reportType: 'attendance', format: 'json' };
    const exportReport = vi.spyOn(analyticsEngine, 'exportReport');
    expect((await dispatch('POST', '/api/v1/analytics/reports', undefined, payload)).status).toBe(401);
    authenticateOrganizationMember('Member');
    expect((await dispatch('POST', '/api/v1/analytics/reports', 'Bearer fixture-token', payload)).status).toBe(403);
    expect(exportReport).not.toHaveBeenCalled();
  });

  it('keeps the workout catalog authenticated and accessible without a subscription', async () => {
    expect((await dispatch('GET', '/api/v1/workouts/exercises')).status).toBe(401);
    expect(db.from).not.toHaveBeenCalled();

    const data = [{ id: 'exercise-a', name: 'Squat' }];
    db.auth.getUser.mockResolvedValue({ data: { user: { id: 'fixture-member' } }, error: null });
    db.from.mockReturnValue({ select: () => ({ order: () => ({ limit: async () => ({ data, error: null }) }) }) });
    expect(await dispatch('GET', '/api/v1/workouts/exercises', 'Bearer fixture-token')).toEqual({
      status: 200,
      body: { success: true, data },
    });
    expect(db.auth.getUser).toHaveBeenCalledExactlyOnceWith('fixture-token');
    expect(db.from).toHaveBeenCalledExactlyOnceWith('exercises');
  });
});
