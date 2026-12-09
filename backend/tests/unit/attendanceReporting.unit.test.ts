import { createClient } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AttendanceRepository } from '../../src/modules/attendance/attendance.repository';
import { AttendanceService } from '../../src/modules/attendance/attendance.service';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../src/errors/AppError';

vi.mock('../../src/database/supabase', () => ({ supabaseAdmin: {} }));

const gym = 'test-gym';
const anotherGym = 'another-gym';
const overnight = '2026-03-08T04:59:59.999Z';
const midnight = '2026-03-08T05:00:00.000Z';
const nextMidnight = '2026-03-09T04:00:00.000Z';
const now = '2026-03-09T03:59:59.999Z';

interface Visit {
  id: string;
  organization_id: string;
  user_id: string | null;
  check_in_time: string;
  check_out_time: string | null;
  status: 'active' | 'completed';
}

function visit(id: string, checkIn: string, checkOut: string | null = null, organization = gym): Visit {
  return {
    id, organization_id: organization, user_id: null, check_in_time: checkIn, check_out_time: checkOut,
    status: checkOut ? 'completed' : 'active',
  };
}

// Exercise the real Supabase query builder against an in-memory PostgREST transport.
function fixture(visits: Visit[], timezone: string | null = 'America/New_York', brandingTimezone?: string) {
  const tables: Record<string, object[]> = {
    attendance_logs: visits,
    organization_locations: [{ id: 'primary', organization_id: gym, is_primary: true, timezone }],
    organization_branding: brandingTimezone ? [{ organization_id: gym, timezone: brandingTimezone }] : [],
  };
  const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    const table = url.pathname.split('/').pop()!;
    const source = tables[table] ?? [];
    const update = request.method === 'PATCH' ? await request.json() as object : null;
    const rows = source.filter(row => {
      for (const [column, filter] of url.searchParams) {
        if (['select', 'order', 'limit'].includes(column)) continue;
        const separator = filter.indexOf('.');
        const operator = filter.slice(0, separator);
        const expected = filter.slice(separator + 1);
        const value = (row as Record<string, unknown>)[column];
        if (operator === 'eq' && String(value) !== expected) return false;
        if (operator === 'gt' && String(value) <= expected) return false;
        if (operator === 'gte' && !(Date.parse(String(value)) >= Date.parse(expected))) return false;
        if (operator === 'lt' && !(Date.parse(String(value)) < Date.parse(expected))) return false;
      }
      return true;
    });
    if (update) rows.forEach(row => Object.assign(row, update));

    const order = url.searchParams.get('order')?.split(',') ?? [];
    rows.sort((first, second) => {
      for (const entry of order) {
        const [column, direction] = entry.split('.');
        const value = (row: object) => String((row as Record<string, unknown>)[column]);
        const result = value(first).localeCompare(value(second));
        if (result) return direction === 'desc' ? -result : result;
      }
      return 0;
    });
    if (request.method === 'HEAD') {
      return new Response(null, { headers: { 'Content-Range': `*/${rows.length}` } });
    }
    const limit = url.searchParams.get('limit');
    const data = limit === '500' ? rows.slice(0, 2) : limit ? rows.slice(0, Number(limit)) : rows;
    return Response.json(data);
  });
  const client = createClient('https://attendance.example.test', 'fixture-key', {
    global: { fetch }, auth: { persistSession: false, autoRefreshToken: false },
  });
  const repository = new AttendanceRepository(client);
  return { repository, service: new AttendanceService(repository), fetch };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(now));
});

afterEach(() => vi.useRealTimers());

describe('gym attendance day and open sessions', () => {
  it('paginates open sessions across days and counts only events inside the DST-short reporting day', async () => {
    const { repository } = fixture([
      visit('a-overnight', overnight), visit('b-midnight', midnight), visit('c-last', now),
      visit('d-checkout-at-start', overnight, midnight),
      visit('e-checkout-before', overnight, overnight),
      visit('f-next-day', nextMidnight, nextMidnight),
      visit('g-foreign', midnight, null, anotherGym),
    ]);
    const result = await repository.getTodayOverview(gym);
    expect(result.reportingDay).toEqual({ date: '2026-03-08', timezone: 'America/New_York' });
    expect(result.currentlyInsideCount).toBe(3);
    expect(result.activeSessions.map(record => record.id)).toEqual(['c-last', 'b-midnight', 'a-overnight']);
    expect(result.totalCheckInsToday).toBe(2);
    expect(result.completedVisitsToday).toBe(1);
    expect(result.recentActivity.map(record => [record.id, record.checkedInToday, record.checkedOutToday])).toEqual([
      ['c-last', true, false], ['b-midnight', true, false], ['d-checkout-at-start', false, true],
    ]);
    const trend = await repository.getCheckInTrend(gym);
    expect(trend.days).toHaveLength(7);
    expect(trend.days.at(-1)).toEqual({ date: '2026-03-08', checkIns: 2 });
    expect(trend.days.at(-2)).toEqual({ date: '2026-03-07', checkIns: 3 });

    vi.setSystemTime(new Date(nextMidnight));
    const nextDay = await repository.getTodayOverview(gym);
    expect(nextDay.reportingDay?.date).toBe('2026-03-09');
    expect(nextDay.totalCheckInsToday).toBe(1);
    expect(nextDay.completedVisitsToday).toBe(1);
    expect(nextDay.currentlyInsideCount).toBe(3);
  });

  it('allows an authorized overnight checkout once, including concurrent attempts', async () => {
    const { service } = fixture([visit('overnight', overnight), visit('foreign', overnight, null, anotherGym)]);
    expect((await service.getTodayOverview(gym)).activeSessions[0].id).toBe('overnight');
    await expect(service.checkOut('owner', 'Organization Owner', gym, 'foreign')).rejects.toBeInstanceOf(NotFoundError);
    await expect(service.checkOut('member', 'Member', gym, 'overnight')).rejects.toBeInstanceOf(ForbiddenError);

    const attempts = await Promise.allSettled([
      service.checkOut('owner', 'Organization Owner', gym, 'overnight'),
      service.checkOut('owner', 'Organization Owner', gym, 'overnight'),
    ]);
    expect(attempts.filter(result => result.status === 'fulfilled')).toHaveLength(1);
    expect(attempts.find(result => result.status === 'rejected')?.reason).toBeInstanceOf(ConflictError);
    await expect(service.checkOut('owner', 'Organization Owner', gym, 'overnight')).rejects.toBeInstanceOf(ValidationError);
    const report = await service.getTodayOverview(gym);
    expect(report.activeSessions).toEqual([]);
    expect(report.currentlyInsideCount).toBe(0);
    expect(report.totalCheckInsToday).toBe(0);
    expect(report.completedVisitsToday).toBe(1);
    expect(report.recentActivity[0]).toMatchObject({ id: 'overnight', checkedInToday: false, checkedOutToday: true });
  });

  it('counts both occurrences of the repeated hour and stops at midnight on the 25-hour day', async () => {
    const fallBackStart = '2026-11-01T04:00:00.000Z';
    const fallBackEnd = '2026-11-02T05:00:00.000Z';
    const lastMinute = '2026-11-02T04:59:59.999Z';
    vi.setSystemTime(new Date(lastMinute));
    const { repository } = fixture([
      visit('previous-day', '2026-11-01T03:59:59.999Z', fallBackStart),
      visit('first-0130', '2026-11-01T05:30:00.000Z', '2026-11-01T06:00:00.000Z'),
      visit('second-0130', '2026-11-01T06:30:00.000Z', fallBackEnd),
      visit('last-minute', lastMinute),
      visit('next-day', fallBackEnd, fallBackEnd),
    ]);

    const reporting = await repository.getTodayOverview(gym);
    expect(reporting.reportingDay).toEqual({ date: '2026-11-01', timezone: 'America/New_York' });
    expect(reporting.totalCheckInsToday).toBe(3);
    expect(reporting.completedVisitsToday).toBe(2);
    expect((await repository.getCheckInTrend(gym)).days.at(-1)).toEqual({ date: '2026-11-01', checkIns: 3 });

    vi.setSystemTime(new Date(fallBackEnd));
    const nextDay = await repository.getTodayOverview(gym);
    expect(nextDay.reportingDay?.date).toBe('2026-11-02');
    expect(nextDay.totalCheckInsToday).toBe(1);
    expect(nextDay.completedVisitsToday).toBe(2);
    expect(nextDay.activeSessions.map(record => record.id)).toEqual(['last-minute']);
  });

  it('uses a persisted branding timezone when the primary location has no valid setting', async () => {
    vi.setSystemTime(new Date('2026-03-08T18:30:00Z'));
    const { repository } = fixture([
      visit('before', '2026-03-08T18:29:59.999Z'), visit('at', '2026-03-08T18:30:00.000Z'),
    ], 'Invalid/Zone', 'Asia/Kolkata');
    const result = await repository.getTodayOverview(gym);
    expect(result.reportingDay).toEqual({ date: '2026-03-09', timezone: 'Asia/Kolkata' });
    expect(result.totalCheckInsToday).toBe(1);
    expect(result.currentlyInsideCount).toBe(2);
  });

  it('keeps open sessions when there is no gym timezone and leaves daily counts unavailable', async () => {
    const { repository, fetch } = fixture([visit('overnight', overnight)], null);
    const result = await repository.getTodayOverview(gym);
    expect(result).toMatchObject({ reportingDay: null, totalCheckInsToday: null, completedVisitsToday: null, currentlyInsideCount: 1 });
    expect(result.activeSessions[0].id).toBe('overnight');
    expect(result.recentActivity).toEqual([]);
    expect(await repository.getCheckInTrend(gym)).toEqual({ reportingDay: null, days: [] });
    expect(fetch.mock.calls.every(([, init]) => init?.method !== 'HEAD')).toBe(true);
  });
});
