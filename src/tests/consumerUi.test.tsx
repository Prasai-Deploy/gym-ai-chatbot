import React from 'react';
import { Writable } from 'node:stream';
import { renderToStaticMarkup, renderToPipeableStream } from 'react-dom/server';
import { MemoryRouter, Outlet } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  user: { id: 'alice', name: 'Athlete', email: 'alice@example.test' } as any,
  get: vi.fn(),
  progress: {} as any,
  dashboard: {} as any,
  coach: {} as any,
  logout: vi.fn(),
}));
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: state.user, loading: false, logout: state.logout }) }));
vi.mock('../lib/supabase', () => ({ supabase: { auth: { resetPasswordForEmail: vi.fn() } } }));
vi.mock('../api/httpClient', () => ({ httpClient: { get: state.get } }));
vi.mock('../hooks/useEntitlement', () => ({ useEntitlement: () => { throw new Error('Consumer UI must not fetch billing status'); } }));
vi.mock('../hooks/useStrivaApi', () => ({
  useProgressData: () => state.progress,
  useMemberHomeData: () => state.dashboard,
  trackingDayQuery: () => '?date=2026-11-20&timezone=UTC',
}));
vi.mock('../features/coach/hooks/useTrinetraCoach', () => ({ useTrinetraCoach: () => state.coach }));
vi.mock('../design-system/dashboard/DashboardGrid', () => ({ DashboardGrid: () => <div>Fitness overview</div> }));
vi.mock('../design-system/onboarding/OnboardingPrompt', () => ({ OnboardingPrompt: () => <div>Complete your profile</div> }));
vi.mock('../design-system/components/Dropdown', () => ({ Dropdown: ({ items }: any) => <div>{items.map((item: any) => <span key={item.id}>{item.label}</span>)}</div> }));
vi.mock('../design-system/coach', () => ({
  TrinetraCoachLayout: ({ children }: any) => <section><h1>TRINETRA Coach</h1>{children}</section>,
  TrinetraConversationList: () => null, TrinetraEmptyState: () => <div>Start a conversation</div>,
  TrinetraMessageList: () => null, TrinetraComposer: () => null, DeleteConversationModal: () => null,
}));
vi.mock('../layouts/MemberLayout', () => ({ MemberLayout: () => <Outlet /> }));
vi.mock('../features/owner/layout/OwnerLayout', () => ({ OwnerLayout: () => <Outlet /> }));
vi.mock('../features/owner/pages/OwnerDashboardPage', () => ({ OwnerDashboardPage: () => <div>Organization overview</div> }));
vi.mock('react-router-dom', async (original) => ({
  ...await original<typeof import('react-router-dom')>(),
  Navigate: ({ to }: any) => <span data-destination={to} />,
}));

import { AppRouter } from '../router';
import { PastPayments } from '../design-system/billing/PastPayments';
import { Sidebar } from '../design-system/shell/Sidebar';
import { ProfileMenu } from '../design-system/shell/ProfileMenu';
import { CommandPalette } from '../design-system/shell/CommandPalette';
import { AccountSettingsSection } from '../design-system/profile/AccountSettingsSection';
import { V3DashboardPage } from '../v3/pages/V3DashboardPage';
import { V3WorkoutPage } from '../v3/pages/V3WorkoutPage';
import { V3NutritionPage } from '../v3/pages/V3NutritionPage';
import { V3ProgressPage } from '../v3/pages/V3ProgressPage';
import { V3CoachPage } from '../v3/pages/V3CoachPage';

function tree(node: React.ReactNode, client = new QueryClient(), path = '/v3/dashboard') {
  return <QueryClientProvider client={client}><MemoryRouter initialEntries={[path]}>{node}</MemoryRouter></QueryClientProvider>;
}
function render(node: React.ReactNode, client?: QueryClient, path?: string) {
  return renderToStaticMarkup(tree(node, client, path));
}
async function route(path: string, client = new QueryClient()) {
  return new Promise<string>((resolve, reject) => {
    const chunks: string[] = [];
    const output = new Writable({ write(chunk, _encoding, done) { chunks.push(String(chunk)); done(); } });
    const timeout = setTimeout(() => { stream.abort(); reject(new Error('Route render timed out')); }, 5000);
    output.on('finish', () => { clearTimeout(timeout); resolve(chunks.join('')); });
    const stream = renderToPipeableStream(tree(<AppRouter />, client, path), {
      onAllReady() { stream.pipe(output); },
      onError(error) { clearTimeout(timeout); reject(error); },
    });
  });
}
beforeEach(() => {
  state.user = { id: 'alice', name: 'Athlete', email: 'alice@example.test' };
  state.get.mockReset();
  state.progress = { isLoading: false, isError: true, error: new Error('Progress unavailable'), refetch: vi.fn() };
  state.dashboard = { isLoading: false, isError: true, error: new Error('Fitness service unavailable'),
    userData: { fitness: { primary_goal: 'Strength' } }, refetchAll: vi.fn() };
  state.coach = { conversations: [], messages: [], errorMessage: 'AI usage limit reached', refreshConversations: vi.fn() };
});

describe('consumer pages use their domain state without billing', () => {
  it('renders dashboard service errors and available fitness content', () => {
    const html = render(<V3DashboardPage />);
    expect(html).toContain('Fitness service unavailable');
    expect(html).toContain('Fitness overview');
  });
  it('renders workout and nutrition loading directly', () => {
    expect(render(<V3WorkoutPage />)).toContain('Loading your workouts');
    expect(render(<V3NutritionPage />)).toContain('Loading meals and hydration');
  });
  it('shows progress service errors with retry instead of purchase controls', () => {
    const html = render(<V3ProgressPage />);
    expect(html).toContain('Progress unavailable');
    expect(html).toContain('Retry');
    expect(html).not.toMatch(/subscription|trial|pricing/i);
  });
  it('keeps coach quota errors visible without hiding conversation content', () => {
    const html = render(<V3CoachPage />);
    expect(html).toContain('AI usage limit reached');
    expect(html).toContain('Start a conversation');
    expect(html).not.toMatch(/trial|upgrade|payment/i);
  });
  it('removes billing navigation from consumer and owner views', () => {
    const navigation = { collapsed: false, onToggleCollapse: () => {}, onNavigate: () => {} };
    expect(render(<Sidebar {...navigation} currentPath="/v3/dashboard" />)).not.toContain('Billing');
    expect(render(<Sidebar {...navigation} currentPath="/owner/dashboard" userRole="Organization Owner" />)).not.toContain('Billing');
    expect(render(<ProfileMenu />)).not.toMatch(/Membership|Billing/);
    expect(render(<ProfileMenu />)).toContain('System Settings');
    expect(render(<CommandPalette isOpen onClose={() => {}} onNavigate={() => {}} />)).not.toContain('Membership');
    const account = render(<AccountSettingsSection onLogout={state.logout} />);
    expect(account).not.toContain('Past Payments');
    expect(account).toContain('Reset password');
    expect(account).toContain('Sign Out');
    expect(account).not.toContain('Subscription');
    expect(state.get).not.toHaveBeenCalled();
  });
});

describe('past payments are authenticated, scoped and read-only', () => {
  it('renders real history without commercial controls or INR assumptions', () => {
    const client = new QueryClient();
    client.setQueryData(['past-payments', 'alice'], [{ id: 'receipt', amount_paid: 12.5, currency: 'USD', status: 'paid', created_at: '2026-11-01T10:00:00Z' }]);
    const html = render(<PastPayments />, client);
    expect(html).toContain('$12.50');
    expect(html).toContain('paid');
    expect(html).not.toMatch(/View plans|checkout|upgrade|No charges were made|cancelled/i);
    expect(html).toContain('do not confirm');
  });
  it('distinguishes loading, empty history and errors', () => {
    expect(render(<PastPayments />)).toContain('Loading past payments');
    const client = new QueryClient();
    client.setQueryData(['past-payments', 'alice'], []);
    expect(render(<PastPayments />, client)).toContain('No past payments recorded');
    client.getQueryCache().find({ queryKey: ['past-payments', 'alice'] })!.setState({ status: 'error', error: new Error('Invoices unavailable') });
    const html = render(<PastPayments />, client);
    expect(html).toContain('Invoices unavailable');
    expect(html).not.toContain('No past payments recorded');
  });
  it('never renders another account cache or signed-out receipts', () => {
    const client = new QueryClient();
    client.setQueryData(['past-payments', 'alice'], [{ id: 'receipt', amount_paid: 123.45, currency: 'USD', status: 'paid', created_at: '2026-11-01T10:00:00Z' }]);
    state.user = { id: 'bob' };
    expect(render(<PastPayments />, client)).not.toContain('123.45');
    state.user = null;
    expect(render(<PastPayments />, client)).toContain('Sign in');
    expect(state.get).not.toHaveBeenCalled();
  });
});

describe('actual application route boundaries', () => {
  it.each(['/pricing?interval=yearly', '/membership-required'])('retires %s to fitness', async (path) => {
    expect(await route(path)).toContain('data-destination="/v3/dashboard"');
  });
  it.each(['/past-payments', '/v3/billing', '/checkout', '/checkout/success', '/checkout/cancel'])('retires %s to profile', async (path) => {
    expect(await route(path)).toContain('data-destination="/v3/profile"');
  });
  it('requires authentication after retired payment routes', async () => {
    state.user = null;
    for (const path of ['/past-payments', '/pricing', '/checkout/success']) {
      expect(await route(path)).toContain('data-destination="/login"');
    }
    expect(state.get).not.toHaveBeenCalled();
  });
  it('redirects owner billing bookmarks and keeps organization routing', async () => {
    expect(await route('/owner/billing')).toContain('data-destination="/owner/dashboard"');
    expect(await route('/owner/billing/invoices')).toContain('data-destination="/owner/dashboard"');
    expect(await route('/admin/billing')).toContain('data-destination="/owner/dashboard"');
    expect(await route('/owner/dashboard')).toContain('Organization overview');
    expect(await route('/settings')).toContain('data-destination="/v3/profile"');
  });
});
