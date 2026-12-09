import { beforeEach, describe, expect, it, vi } from 'vitest';
import { dispatchJson } from '../support/dispatchJson';

const db = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn(), auth: { getUser: vi.fn() } }));
vi.mock('../../src/database/supabase', () => ({ supabase: db, supabaseAdmin: db, createUserClient: () => db }));

import { app } from '../../src/app/app';
import { calendarDate } from '../../src/shared/time/calendarDay';

type Row = Record<string, unknown>;
const northLocation = 'd850f823-1c80-4a99-bb2f-7f588a31b533';
const southLocation = '440a8eb2-1db5-436d-84d1-9168212dc1b5';
const membership = (user: string, role: string, status = 'active', gym = 'north'): Row => ({
  id: user + '-' + gym, organization_id: gym, user_id: user, role, status, created_at: '2026-11-01',
});

const rows: Record<string, Row[]> = {
  organizations: [
    { id: 'north', name: 'North Gym', owner_id: 'owner' },
    { id: 'south', name: 'South Gym', owner_id: 'other-owner' },
    { id: 'mixed-owner', name: 'East Gym', owner_id: 'mixed' },
    { id: 'mixed-trainer', name: 'West Gym', owner_id: 'other-owner' },
    { id: 'mixed-suspended', name: 'Hidden Gym', owner_id: 'other-owner' },
  ],
  organization_members: [
    membership('owner', 'Organization Owner', 'suspended'),
    membership('invited-owner', 'owner'),
    membership('trainer', 'Trainer'),
    membership('other-trainer', 'Trainer'),
    membership('suspended', 'Trainer', 'suspended'),
    membership('inactive', 'Trainer', 'inactive'),
    membership('manager', 'Gym Manager'),
    membership('desk', 'Front Desk'),
    membership('member', 'Member'),
    membership('new-member', 'Member'),
    membership('unassigned', 'Member'),
    membership('outside', 'Member', 'active', 'south'),
    membership('mixed', 'Trainer', 'active', 'mixed-owner'),
    membership('mixed', 'Trainer', 'active', 'mixed-trainer'),
    membership('mixed', 'Trainer', 'suspended', 'mixed-suspended'),
  ],
  profiles: [
    { id: 'trainer', full_name: 'Gym Trainer' },
    { id: 'member', full_name: 'Assigned Member' },
    { id: 'outside', full_name: 'Outside Profile' },
    { id: 'unassigned', full_name: 'Unassigned Profile' },
  ],
  organization_locations: [
    { id: northLocation, organization_id: 'north', timezone: 'Asia/Kolkata', is_primary: true },
    { id: southLocation, organization_id: 'south', timezone: 'America/New_York', is_primary: true },
  ],
  trainer_member_assignments: [
    { id: 'active', organization_id: 'north', trainer_user_id: 'trainer', member_user_id: 'member', status: 'active' },
    { id: 'inactive', organization_id: 'north', trainer_user_id: 'trainer', member_user_id: 'unassigned', status: 'inactive' },
    { id: 'stale', organization_id: 'north', trainer_user_id: 'trainer', member_user_id: 'outside', status: 'active' },
    { id: 'foreign', organization_id: 'south', trainer_user_id: 'trainer', member_user_id: 'outside', status: 'active' },
    { id: 'other', organization_id: 'north', trainer_user_id: 'other-trainer', member_user_id: 'unassigned', status: 'active' },
  ],
  attendance_logs: [
    { id: 'north-visit', organization_id: 'north', user_id: 'attendee', check_in_time: '2026-12-02T02:00:00Z', status: 'active' },
    { id: 'south-visit', organization_id: 'south', user_id: 'outside', check_in_time: '2026-12-02T02:00:00Z', status: 'active' },
  ],
  gym_plan_periods: [{
    organization_id: 'north', plan_code: 'growth', plan_version: 1,
    starts_on: calendarDate('Asia/Kolkata').slice(0, 7) + '-01', ends_on: '2027-01-01',
    request_key: 'internal-request', recorded_by: 'internal-actor',
    terms: { monthly_price_minor: 199900, currency: 'INR', active_member_limit: 500, trainer_limit: 8 },
  }],
};

const storageReads: { table: string; column: string; values: string[] }[] = [];
const storageWrites = vi.fn();
let simulateCheckOutRace = false;
let failTrainerRead: 'membership' | 'profiles' | 'assignments' | undefined;

beforeEach(() => {
  vi.clearAllMocks();
  db.rpc.mockReset().mockResolvedValue({ data: null, error: { code: 'PGRST202' } });
  storageReads.length = 0;
  simulateCheckOutRace = false;
  failTrainerRead = undefined;
  db.auth.getUser.mockImplementation(async (id: string) => ({
    data: { user: {
      id,
      app_metadata: id === 'platform' ? { role: 'Platform Super Admin' } : {},
      user_metadata: id === 'spoofed' ? { role: 'Platform Super Admin' } : {},
    } },
    error: null,
  }));
  db.from.mockImplementation((table: string) => {
    let records = [...(rows[table] ?? [])];
    let update: Row | undefined;
    const filters: Record<string, string> = {};
    const result = () => {
      const fault = (failTrainerRead === 'membership' && table === 'organization_members' && filters.role === 'Trainer')
        || (failTrainerRead === 'profiles' && table === 'profiles')
        || (failTrainerRead === 'assignments' && table === 'trainer_member_assignments');
      return fault ? { data: null, error: { message: 'Private storage detail' }, count: null }
        : { data: records, error: null, count: records.length };
    };
    const single = async () => {
      if (result().error) return result();
      const current = records[0] ?? null;
      if (!update || !current) return { ...result(), data: current };
      storageWrites(table, update, filters);
      return { ...result(), data: simulateCheckOutRace ? null : { ...current, ...update } };
    };
    const builder = {
      select: () => builder,
      insert: (values: Row | Row[]) => {
        storageWrites(table, values);
        records = (Array.isArray(values) ? values : [values]).map(value => ({ ...value, id: 'new-record' }));
        if (table === 'organization_notification_reads') rows[table].push(...records);
        return builder;
      },
      update: (values: Row) => {
        update = values;
        return builder;
      },
      eq: (column: string, value: string) => {
        filters[column] = value;
        records = records.filter(row => row[column] === value);
        return builder;
      },
      neq: (column: string, value: string) => {
        records = records.filter(row => row[column] !== value);
        return builder;
      },
      not: (column: string, operator: string, pattern: string) => {
        if (operator !== 'ilike' || !pattern.endsWith('%')) throw new Error('Unsupported test filter');
        records = records.filter(row => !String(row[column]).toLowerCase().startsWith(pattern.slice(0, -1).toLowerCase()));
        return builder;
      },
      or: (expression: string) => {
        const recipient = /^recipient_user_id\.is\.null,recipient_user_id\.eq\.(.+)$/.exec(expression)?.[1];
        if (!recipient) throw new Error('Unsupported test recipient filter');
        records = records.filter(row => row.recipient_user_id === null || row.recipient_user_id === recipient);
        return builder;
      },
      in: (column: string, values: string[]) => {
        storageReads.push({ table, column, values });
        records = records.filter(row => values.some(value => value === row[column]));
        return builder;
      },
      gt: (column: string, value: string) => {
        records = records.filter(row => String(row[column] ?? '') > value);
        return builder;
      },
      gte: (column: string, value: string) => {
        if (table === 'attendance_logs') records = records.filter(row => Date.parse(String(row[column])) >= Date.parse(value));
        return builder;
      },
      lt: (column: string, value: string) => {
        records = records.filter(row => Date.parse(String(row[column])) < Date.parse(value));
        return builder;
      },
      order: () => builder,
      range: (from: number, to: number) => {
        records = records.slice(from, to + 1);
        return builder;
      },
      limit: () => builder,
      single,
      maybeSingle: single,
      then: (resolve: (value: ReturnType<typeof result>) => void) => resolve(result()),
    };
    return builder;
  });
});

const send = (method: string, path: string, actor?: string, payload?: object) =>
  dispatchJson(app, method, '/api/v1' + path, actor ? 'Bearer ' + actor : undefined, payload);

describe('Phase 0 staff workspace', () => {
  it('keeps the public health check available', async () => {
    expect(await send('GET', '/health')).toMatchObject({ status: 200, body: { status: 'OK' } });
  });

  it.each(['/auth/google', '/auth/google/callback'])('returns 404 for retired sign-in route %s', async path => {
    expect((await dispatchJson(app, 'GET', path)).status).toBe(404);
  });

  it('requires verified authentication', async () => {
    expect((await send('GET', '/identity/workspace')).status).toBe(401);
    expect(db.from).not.toHaveBeenCalled();
  });

  it.each([
    ['owner', 'Organization Owner', 'north'],
    ['invited-owner', 'Organization Owner', 'north'],
    ['trainer', 'Trainer', 'north'],
    ['platform', 'Platform Super Admin', null],
  ])('resolves %s to a verified workspace', async (userId, role, organizationId) => {
    expect(await send('GET', '/identity/workspace', userId)).toMatchObject({
      status: 200,
      body: { data: { userId, role, organizationId } },
    });
  });

  it.each(['suspended', 'inactive', 'member', 'manager', 'desk', 'spoofed'])('denies workspace and staff APIs to %s', async actor => {
    expect((await send('GET', '/identity/workspace', actor)).status).toBe(403);
    expect((await send('GET', '/trainers/' + actor, actor)).status).toBe(403);
  });

  it('checks caller-supplied selectors against verified tenant authorization', async () => {
    expect((await send('GET', '/identity/workspace?organization_id=south', 'owner')).status).toBe(403);
    expect((await send('GET', '/organizations/south/members', 'owner')).status).toBe(403);
    expect((await send('GET', '/identity/workspace?organization_id=absent', 'platform')).status).toBe(403);
    expect(await send('GET', '/identity/workspace?organization_id=south', 'platform')).toMatchObject({
      status: 200, body: { data: { role: 'Platform Super Admin', organizationId: 'south' } },
    });
  });

  it('returns gym names and roles only for the caller’s verified choices and changes role with the gym', async () => {
    const gyms = [
      { id: 'mixed-owner', name: 'East Gym', role: 'Organization Owner' },
      { id: 'mixed-trainer', name: 'West Gym', role: 'Trainer' },
    ];
    expect(await send('GET', '/identity/workspace', 'mixed')).toMatchObject({
      status: 200, body: { data: { role: 'Organization Owner', organizationId: 'mixed-owner', gyms } },
    });
    expect(await send('GET', '/identity/workspace?organization_id=mixed-trainer', 'mixed')).toMatchObject({
      status: 200, body: { data: { role: 'Trainer', organizationId: 'mixed-trainer', gyms } },
    });
    expect((await send('GET', '/identity/workspace?organization_id=mixed-suspended', 'mixed')).status).toBe(403);
    expect((await send('GET', '/identity/workspace?organization_id=south', 'mixed')).status).toBe(403);
    expect((await send('GET', '/organizations/current/members?organization_id=mixed-trainer', 'mixed')).status).toBe(403);
    expect((await send('GET', '/organizations/current/members?organization_id=mixed-owner', 'mixed')).status).toBe(200);
  });

  it('returns only active assignments to members of the same gym for the signed-in trainer', async () => {
    const response = await send('GET', '/trainers/trainer', 'trainer');
    expect(response).toMatchObject({
      status: 200, body: { data: { organizationId: 'north', assignedMemberCount: 1,
        assignedMembers: [{ memberUserId: 'member', name: 'Assigned Member' }] } },
    });
    expect(storageReads.filter(read => read.table === 'profiles')).toEqual([
      { table: 'profiles', column: 'id', values: ['member'] },
    ]);
  });

  it.each([
    ['GET', '/trainers'],
    ['GET', '/trainers/other-trainer'],
    ['POST', '/trainers/assignments'],
    ['DELETE', '/trainers/assignments/active'],
    ['GET', '/organizations/current/members'],
    ['GET', '/attendance/members/search'],
    ['GET', '/attendance/today'],
    ['GET', '/attendance/trend'],
    ['POST', '/attendance/checkin'],
    ['POST', '/analytics/attendance/checkin'],
    ['GET', '/analytics/trainers'],
    ['GET', '/organizations/current/notifications'],
  ])('blocks a trainer from %s %s before domain reads or writes', async (method, path) => {
    expect((await send(method, path, 'trainer')).status).toBe(403);
    expect(db.from.mock.calls.map(([table]) => table)).toEqual(['organization_members', 'organizations']);
    expect(db.rpc).not.toHaveBeenCalled();
  });

  it('scopes notification visibility and read state separately for two authorized owners', async () => {
    const shared = '2a60cb08-c2a8-4ec6-aab2-b95c46e5bc08';
    const personal = '3ffb0447-3455-407d-aa07-9d7ffe5e53dc';
    const retired = '4f6237a1-ed46-4fdc-9a03-1efb3bd5e963';
    const foreign = '4afb63d7-8eca-4bf7-ab70-6cc6ca26d31a';
    const path = '/organizations/current/notifications';
    rows.organization_notification_reads = [];
    rows.organization_notifications = [
      { id: shared, organization_id: 'north', recipient_user_id: null, type: 'attendance_unclosed' },
      { id: personal, organization_id: 'north', recipient_user_id: 'owner', type: 'staff_pending_invitations' },
      { id: retired, organization_id: 'north', recipient_user_id: null, type: 'billing_legacy' },
      { id: foreign, organization_id: 'south', recipient_user_id: null, type: 'attendance_unclosed' },
    ].map(row => ({ ...row, is_read: false, read_at: null }));
    try {
      expect(await send('GET', path, 'owner')).toMatchObject({ status: 200, body: { data: {
        total: 2, unreadCount: 2, notifications: [{ id: shared, is_read: false }, { id: personal, is_read: false }],
      } } });
      expect((await send('PATCH', `${path}/${personal}/read`, 'invited-owner')).status).toBe(404);
      expect((await send('PATCH', `${path}/${foreign}/read`, 'owner')).status).toBe(404);
      expect(storageWrites).not.toHaveBeenCalled();

      expect(await send('PATCH', `${path}/${shared}/read`, 'owner')).toMatchObject({ status: 200, body: { data: {
        notification: { id: shared, is_read: true },
      } } });
      expect(await send('GET', path + '?unread_only=true', 'owner')).toMatchObject({ status: 200, body: { data: {
        total: 1, unreadCount: 1, notifications: [{ id: personal, is_read: false }],
      } } });
      expect(await send('GET', path, 'invited-owner')).toMatchObject({ status: 200, body: { data: {
        total: 1, unreadCount: 1, notifications: [{ id: shared, is_read: false }],
      } } });
      expect(rows.organization_notification_reads).toEqual([
        expect.objectContaining({ organization_id: 'north', notification_id: shared, user_id: 'owner' }),
      ]);
    } finally {
      delete rows.organization_notifications;
      delete rows.organization_notification_reads;
    }
  });

  it('keeps owner member management, trainer details and attendance reads available', async () => {
    expect(await send('GET', '/organizations/current/members', 'owner')).toMatchObject({
      status: 200,
      body: { data: expect.arrayContaining([expect.objectContaining({ userId: 'member' })]) },
    });
    expect(await send('GET', '/trainers', 'owner')).toMatchObject({
      status: 200,
      body: { data: expect.arrayContaining([expect.objectContaining({ userId: 'trainer' })]) },
    });
    expect((await send('GET', '/trainers/trainer', 'owner')).status).toBe(200);
    expect((await send('GET', '/attendance/today', 'owner')).status).toBe(200);
    expect(db.from).toHaveBeenCalledWith('attendance_logs');
  });

  it.each(['membership', 'profiles', 'assignments'] as const)('returns a safe roster error for a failed %s read', async failure => {
    failTrainerRead = failure;
    const response = await send('GET', '/trainers', 'owner');
    expect(response).toMatchObject({ status: 500, body: { success: false } });
    expect(JSON.stringify(response.body)).not.toContain('Private storage detail');
  });

  it('keeps trainer coverage gym-wide across filtered and empty rosters', async () => {
    const summary = { registeredTrainers: 4, activeTrainers: 2, assignedMembers: 2, unassignedMembers: 1 };
    expect(await send('GET', '/trainers?search=nomatch', 'owner')).toMatchObject({
      status: 200, body: { data: [], summary },
    });
    expect(await send('GET', '/trainers', 'owner')).toMatchObject({ status: 200, body: { summary } });
    const memberships = rows.organization_members;
    const original = [...memberships];
    memberships.splice(0, memberships.length, ...original.filter(row => !(row.organization_id === 'north' && row.role === 'Trainer')));
    try {
      expect(await send('GET', '/trainers', 'owner')).toMatchObject({ status: 200, body: {
        data: [], summary: { registeredTrainers: 0, activeTrainers: 0, assignedMembers: 0, unassignedMembers: 3 },
      } });
    } finally {
      memberships.splice(0, memberships.length, ...original);
    }
  });

  it('rejects direct Fees requests for trainers and scopes authorized ledgers to the verified gym', async () => {
    const member = 'c93701ef-6650-4013-99bc-abc9e6b4eb91';
    const ledger = `/organizations/current/members/${member}/fees`;
    expect((await send('GET', ledger, 'trainer')).status).toBe(403);
    expect(db.rpc).not.toHaveBeenCalled();
    db.rpc.mockResolvedValueOnce({ data: null, error: { code: 'P0002' } });
    expect((await send('GET', ledger, 'owner')).status).toBe(404);
    expect(db.rpc).toHaveBeenCalledWith('read_gym_member_fees', expect.objectContaining({ p_org: 'north', p_member: member }));
  });

  it('passes the verified trainer identity to plan storage and respects assignment revocation', async () => {
    const member = 'c93701ef-6650-4013-99bc-abc9e6b4eb91';
    const plans = `/organizations/current/members/${member}/plans`;
    db.rpc.mockResolvedValueOnce({ data: [{ kind: 'diet', revision: 2,
      title: 'Diet fixture', instructions: 'Synthetic text', updatedAt: '2026-12-08T12:00:00Z' }], error: null });
    expect((await send('GET', plans, 'trainer')).status).toBe(200);
    expect(db.rpc).toHaveBeenCalledWith('read_gym_member_plans', { p_org: 'north', p_actor: 'trainer', p_member: member });
    db.rpc.mockResolvedValueOnce({ data: null, error: { code: 'P0002' } });
    expect((await send('PUT', plans + '/diet', 'trainer', { title: 'Draft', instructions: 'Synthetic text', expectedRevision: 2 })).status).toBe(404);
    expect(db.rpc).toHaveBeenCalledWith('save_gym_member_plan', expect.objectContaining({ p_org: 'north', p_actor: 'trainer', p_member: member }));
  });

  it('uses the verified gym calendar for overview, attendance and the daily trend', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-02T22:00:00Z'));
    try {
      const reportingDay = { date: '2026-12-03', timezone: 'Asia/Kolkata' };
      expect(await send('GET', '/attendance/today', 'owner')).toMatchObject({ status: 200, body: { data: {
        reportingDay, totalCheckInsToday: 0, completedVisitsToday: 0, currentlyInsideCount: 1,
        activeSessions: [{ id: 'north-visit' }],
      } } });
      expect(await send('GET', '/organizations/current/overview', 'owner')).toMatchObject({ status: 200, body: { data: {
        metrics: { todayCheckIns: 0, currentlyInFacility: 1 },
      } } });
      expect(await send('GET', '/attendance/trend', 'owner')).toMatchObject({ status: 200, body: { data: {
        reportingDay, days: expect.arrayContaining([{ date: '2026-12-02', checkIns: 1 }, { date: '2026-12-03', checkIns: 0 }]),
      } } });
    } finally {
      vi.useRealTimers();
    }
  });

  it('paginates a directory larger than the API row limit and passes literal search to storage', async () => {
    db.rpc.mockResolvedValueOnce({ data: { total: 1500, items: [{ userId: 'member-1499' }] }, error: null });
    const response = await send('GET', '/organizations/current/members?page=150&limit=10&status=inactive&search=%25_', 'owner');
    expect(response).toMatchObject({
      status: 200,
      body: { data: [{ userId: 'member-1499' }], pagination: { total: 1500, page: 150, limit: 10, totalPages: 150 } },
    });
    expect(db.rpc).toHaveBeenCalledExactlyOnceWith('read_gym_member_directory', {
      p_organization_id: 'north', p_page: 150, p_limit: 10, p_status: 'inactive', p_search: '%_', p_role: null,
    });
    expect(db.from.mock.calls.map(([table]) => table)).toEqual(['organization_members', 'organizations']);
  });

  it('rejects invalid directory query values before the database function runs', async () => {
    expect((await send('GET', '/organizations/current/members?page=1&page=2&limit=101', 'owner')).status).toBe(400);
    expect(db.rpc).not.toHaveBeenCalled();
  });

  it('returns a retryable upgrade error when the legacy directory exceeds its returned row count', async () => {
    const fallback = db.from.getMockImplementation()!;
    db.from.mockImplementation(table => {
      const query = fallback(table);
      if (table === 'organization_members') {
        query.limit = () => Promise.resolve({ data: [], count: 1500, error: null });
      }
      return query;
    });
    expect(await send('GET', '/organizations/current/members', 'owner')).toMatchObject({
      status: 503, body: { error: { code: 'GYM_DIRECTORY_UPGRADE_REQUIRED', retryable: true } },
    });
  });

  it('does not turn directory database failures into empty results or disclose provider messages', async () => {
    db.rpc.mockResolvedValueOnce({ data: null, error: { code: '42501', message: 'internal-database-details' } });
    const response = await send('GET', '/organizations/current/members', 'owner');
    expect(response.status).toBe(500);
    expect(JSON.stringify(response.body)).not.toContain('internal-database-details');
    expect(db.from.mock.calls.map(([table]) => table)).toEqual(['organization_members', 'organizations']);
  });

  it('serves current plan data only to the authorized gym owner', async () => {
    const response = await send('GET', '/organizations/current/plan', 'owner');
    expect(response).toMatchObject({
      status: 200, body: { data: { plan: 'growth', version: 1, monthlyPriceMinor: 199900, currency: 'INR', activeMemberLimit: 500 } },
    });
    expect(JSON.stringify(response.body)).not.toMatch(/internal-request|internal-actor/);
    expect(await send('GET', '/organizations/current/plan', 'trainer')).toMatchObject({ status: 403 });
    expect(await send('GET', '/organizations/south/plan', 'owner')).toMatchObject({ status: 403 });
    expect(await send('GET', '/organizations/south/plan', 'other-owner')).toMatchObject({ status: 200, body: { data: null } });
  });

  const planMonth = { plan: 'growth', version: 1, startsOn: '2027-01-01', requestKey: 'ed512426-4c08-43a8-a308-00619bdd4735' };

  it('allows only a verified platform administrator to record a calendar-month plan', async () => {
    expect((await send('POST', '/organizations/north/plan-periods', 'owner', planMonth)).status).toBe(403);
    expect((await send('POST', '/organizations/north/plan-periods', 'spoofed', planMonth)).status).toBe(403);
    expect((await send('POST', '/organizations/unknown/plan-periods', 'platform', planMonth)).status).toBe(403);
    expect(db.rpc).not.toHaveBeenCalled();

    db.rpc.mockResolvedValue({ data: null, error: null });
    expect(await send('POST', '/organizations/north/plan-periods', 'platform', planMonth)).toMatchObject({ status: 200 });
    expect(db.rpc).toHaveBeenCalledExactlyOnceWith('record_gym_plan_month', {
      p_organization_id: 'north', p_recorded_by: 'platform', p_plan_code: 'growth', p_plan_version: 1,
      p_starts_on: '2027-01-01', p_request_key: planMonth.requestKey,
    });
  });

  it('rejects client-supplied price or actor fields and non-monthly start dates', async () => {
    const route = '/organizations/north/plan-periods';
    expect((await send('POST', route, 'platform', { ...planMonth, monthlyPriceMinor: 1 })).status).toBe(400);
    expect((await send('POST', route, 'platform', { ...planMonth, recordedBy: 'another-user' })).status).toBe(400);
    expect((await send('POST', route, 'platform', { ...planMonth, startsOn: '2027-01-15' })).status).toBe(400);
    expect(db.rpc).not.toHaveBeenCalled();
  });

  it.each([
    ['23505', 409, 'GYM_PLAN_MONTH_CONFLICT'],
    ['PGRST202', 503, 'GYM_PLANS_UNAVAILABLE'],
    ['40001', 503, 'GYM_PLANS_UNAVAILABLE'],
  ])('maps database code %s to a safe plan API response', async (dbCode, status, code) => {
    db.rpc.mockResolvedValueOnce({ data: null, error: { code: dbCode, message: 'private-constraint-data' } });
    const result = await send('POST', '/organizations/north/plan-periods', 'platform', planMonth);
    expect(result).toMatchObject({ status, body: { error: { code } } });
    expect(JSON.stringify(result.body)).not.toContain('private-constraint-data');
  });

  it('keeps owner assignment and attendance writes restricted to the verified organization', async () => {
    expect((await send('POST', '/trainers/assignments', 'owner', {
      trainerUserId: 'trainer', memberUserId: 'outside',
    })).status).toBe(403);
    expect((await send('POST', '/attendance/checkin', 'owner', { userId: 'outside' })).status).toBe(403);
    expect(storageWrites).not.toHaveBeenCalled();

    expect((await send('POST', '/trainers/assignments', 'owner', {
      trainerUserId: 'trainer', memberUserId: 'new-member',
    })).status).toBe(201);
    expect((await send('POST', '/attendance/checkin', 'owner', { userId: 'member' })).status).toBe(201);
    expect(storageWrites).toHaveBeenCalledWith('trainer_member_assignments', [expect.objectContaining({
      organization_id: 'north', trainer_user_id: 'trainer', member_user_id: 'new-member',
    })]);
    expect(storageWrites).toHaveBeenCalledWith('attendance_logs', [expect.objectContaining({
      organization_id: 'north', user_id: 'member',
    })]);
  });

  it.each([
    { memberId: 'c93701ef-6650-4013-99bc-abc9e6b4eb91' },
    { memberUserId: 'new-member' },
  ])('routes trainer assignment with %j through the same tenant-scoped transaction', async identifier => {
    const trainerUserId = 'trainer';
    db.rpc.mockResolvedValueOnce({ data: { id: 'assignment', organization_id: 'north', status: 'active' }, error: null });
    expect(await send('POST', '/trainers/assignments', 'owner', { trainerUserId, ...identifier })).toMatchObject({ status: 201 });
    expect(db.rpc).toHaveBeenCalledExactlyOnceWith('assign_gym_member_trainer', {
      p_org: 'north', p_trainer: trainerUserId, p_member: identifier.memberId ?? null, p_user: identifier.memberUserId ?? null,
    });
    expect(storageWrites).not.toHaveBeenCalled();
  });

  it('checks out only an active visit in the verified tenant and detects a concurrent checkout', async () => {
    expect((await send('POST', '/attendance/checkout', 'owner', { attendanceId: 'south-visit' })).status).toBe(404);
    expect(storageWrites).not.toHaveBeenCalled();
    expect(await send('POST', '/attendance/checkout', 'owner', { attendanceId: 'north-visit' })).toMatchObject({
      status: 200, body: { data: { status: 'completed' } },
    });
    expect(storageWrites).toHaveBeenCalledExactlyOnceWith(
      'attendance_logs', expect.objectContaining({ status: 'completed' }),
      { organization_id: 'north', id: 'north-visit', status: 'active' },
    );
    simulateCheckOutRace = true;
    expect((await send('POST', '/attendance/checkout', 'owner', { attendanceId: 'north-visit' })).status).toBe(409);
  });

  it('records a check-in only at a location belonging to the verified gym', async () => {
    expect((await send('POST', '/attendance/checkin', 'owner', {
      userId: 'member', locationId: 'invalid-location',
    })).status).toBe(400);
    expect((await send('POST', '/attendance/checkin', 'owner', {
      userId: 'member', locationId: southLocation,
    })).status).toBe(403);
    expect(storageWrites).not.toHaveBeenCalled();

    expect((await send('POST', '/attendance/checkin', 'owner', {
      userId: 'member', locationId: northLocation,
    })).status).toBe(201);
    expect(storageWrites).toHaveBeenCalledWith('attendance_logs', [expect.objectContaining({
      organization_id: 'north', location_id: northLocation,
    })]);
  });

  it('rejects a duplicate member check-in without falling through to a second write', async () => {
    const memberId = 'c93701ef-6650-4013-99bc-abc9e6b4eb91';
    db.rpc.mockResolvedValueOnce({ data: null, error: { code: '23505' } });
    expect(await send('POST', '/attendance/checkin', 'owner', { memberId })).toMatchObject({ status: 409 });
    expect(db.rpc).toHaveBeenCalledExactlyOnceWith('check_in_gym_member', {
      p_org: 'north', p_member: memberId, p_user: null, p_location: null,
    });
    expect(storageWrites).not.toHaveBeenCalled();
  });

  it('counts all member analytics pages within the verified gym', async () => {
    const memberships = rows.organization_members;
    const originalLength = memberships.length;
    const originalTotal = memberships.filter(row => row.organization_id === 'north' && row.role === 'Member').length;
    memberships.push(...Array.from({ length: 1001 }, (_, index) => membership('bulk-' + index, 'Member')));
    try {
      expect(await send('GET', '/analytics/members', 'owner')).toMatchObject({
        status: 200,
        body: { data: { totalMembers: originalTotal + 1001 } },
      });
    } finally {
      memberships.length = originalLength;
    }
  });

  it.each([
    ['POST', '/ai/chat', 'AI_RETIRED'],
    ['GET', '/ai/conversations', 'AI_RETIRED'],
    ['POST', '/coach/chat', 'AI_RETIRED'],
    ['GET', '/intelligence/context', 'AI_RETIRED'],
    ['POST', '/organizations/current/advisor/chat', 'AI_RETIRED'],
    ['GET', '/identity/me', 'CONSUMER_APP_RETIRED'],
    ['PATCH', '/identity/profile/fitness', 'CONSUMER_APP_RETIRED'],
    ['POST', '/workouts/sets', 'CONSUMER_APP_RETIRED'],
    ['GET', '/exercises', 'CONSUMER_APP_RETIRED'],
    ['POST', '/nutrition/meals', 'CONSUMER_APP_RETIRED'],
    ['GET', '/progress/statistics', 'CONSUMER_APP_RETIRED'],
    ['POST', '/integrations/webhook/fitbit', 'WEARABLE_WEBHOOK_DISABLED'],
  ])('retires %s %s before touching auth or storage', async (method, path, code) => {
    expect(await send(method, path, 'owner')).toMatchObject({ status: 410, body: { error: { code } } });
    expect(db.auth.getUser).not.toHaveBeenCalled();
    expect(db.from).not.toHaveBeenCalled();
    expect(db.rpc).not.toHaveBeenCalled();
  });
});
