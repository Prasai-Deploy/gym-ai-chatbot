import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OwnerDashboardPage } from '../features/owner/pages/OwnerDashboardPage';

vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'owner-fixture' } }) }));
vi.mock('../lib/supabase', () => ({ supabase: { auth: {} } }));

const range = ['2026-12-02', '2026-12-08'];
const membersKey = ['owner', 'analytics', 'members', ...range];
const attendanceKey = ['owner', 'analytics', 'attendance', ...range];
const overviewKey = ['owner', 'overview', 'owner-fixture'];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-08T23:59:00Z'));
});
afterEach(() => vi.useRealTimers());

function renderDashboard(client: QueryClient) {
  return renderToStaticMarkup(<QueryClientProvider client={client}>
    <MemoryRouter initialEntries={['/owner/dashboard']}><OwnerDashboardPage /></MemoryRouter>
  </QueryClientProvider>);
}

function seedDashboard({ empty = false, fees = true, members = true, attendanceHistory = true, overview = true } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retryOnMount: false } } });
  const total = empty ? 0 : 12;
  if (overview) client.setQueryData(overviewKey, {
    organization: { id: 'gym-fixture', name: 'Gym fixture' },
    metrics: { totalMembers: total }, locations: [], staff: [], attentionItems: [],
  });
  if (members) client.setQueryData(membersKey, {
    activeMembers: empty ? 0 : 9, statusDistribution: { active: empty ? 0 : 9, inactive: empty ? 0 : 3 },
  });
  if (attendanceHistory) client.setQueryData(attendanceKey, {
    totalVisits: empty ? 0 : 23, trendSeries: [{ date: '2026-12-08', visits: empty ? 0 : 5 }],
  });
  client.setQueryData(['owner', 'attendance', 'today'], {
    totalCheckInsToday: empty ? 0 : 5,
    recentActivity: empty ? [] : [{
      id: 'visit', name: 'Test Member', checkInTime: '2026-12-08T10:00:00Z', checkOutTime: '2026-12-08T10:30:00Z',
    }],
  });
  if (fees) client.setQueryData(['owner', 'fees', 'overview', 1, ''], {
    outstandingMinor: empty ? 0 : 120000,
    overdueMinor: empty ? 0 : 50000,
    members: empty ? [] : [
      { memberId: 'member-zero', name: 'Paid Member', outstandingMinor: 0, overdueMinor: 0 },
      { memberId: 'member-owing', name: 'Member with balance', outstandingMinor: 120000, overdueMinor: 50000 },
    ],
  });
  return client;
}

function failQuery(client: QueryClient, queryKey: string[]) {
  client.getQueryCache().build(client, { queryKey }).setState({ status: 'error', error: new Error('Fixture service unavailable') });
}

describe('owner dashboard', () => {
  it('shows the gym’s returned data and uses existing staff destinations', () => {
    const view = renderDashboard(seedDashboard());
    expect(view).toMatch(/Total members<\/span><\/div><div[^>]+><span[^>]+>12<\/span>/);
    expect(view).toContain('9 active');
    expect(view).toContain('3 inactive');
    expect(view).toContain('23 check-ins');
    expect(view).toContain('Test Member');
    expect(view).toContain('Checked out');
    expect(view).toContain('href="/owner/fees?member=member-owing"');
    expect(view).not.toContain('Paid Member');
    for (const route of ['attendance', 'members', 'trainers', 'fees']) expect(view).toContain(`href="/owner/${route}"`);
    expect(view).not.toContain('/owner/settings');
  });

  it('renders actual zero totals and successful empty panels', () => {
    const view = renderDashboard(seedDashboard({ empty: true }));
    expect(view).toMatch(/Total members<\/span><\/div><div[^>]+><span[^>]+>0<\/span>/);
    expect(view).toContain('0 active');
    expect(view).toContain('0 check-ins');
    expect(view).toContain('No attendance recorded today.');
    expect(view).toContain('No outstanding member fees.');
    expect(view).not.toContain('Unable to load');
  });

  it('keeps successful data visible and separates pending and failed requests', () => {
    const client = seedDashboard({ fees: false });
    expect(renderDashboard(client)).toContain('Loading payment overview');

    client.getQueryCache().build(client, { queryKey: ['owner', 'fees', 'overview', 1, ''] })
      .setState({ status: 'error', error: new Error('Fixture service unavailable') });
    const view = renderDashboard(client);
    expect(view).toContain('Unable to load payment overview.');
    expect(view).toContain('aria-label="Retry payment overview"');
    expect(view).toContain('23 check-ins');
    expect(view).not.toContain('No outstanding member fees.');
  });

  it('makes the member count retryable when the overview fails', () => {
    const client = seedDashboard({ overview: false });
    failQuery(client, overviewKey);
    const view = renderDashboard(client);
    expect(view).toMatch(/Total members<\/span><\/div><div[^>]+><span[^>]+>—<\/span>/);
    expect(view).toContain('aria-label="Retry total members"');
    expect(view).toContain('9 active');
  });

  it('keeps the attendance chart when membership analytics fail', () => {
    const client = seedDashboard({ members: false });
    failQuery(client, membersKey);
    const view = renderDashboard(client);
    expect(view).toContain('23 check-ins');
    expect(view).toContain('aria-label="Retry membership status"');
    expect(view).not.toContain('aria-label="Retry attendance history"');
  });

  it('keeps membership totals when the attendance chart fails', () => {
    const client = seedDashboard({ attendanceHistory: false });
    failQuery(client, attendanceKey);
    const view = renderDashboard(client);
    expect(view).toContain('9 active');
    expect(view).toContain('aria-label="Retry attendance history"');
    expect(view).not.toContain('aria-label="Retry membership status"');
  });
});
