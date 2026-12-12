import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const fixture = vi.hoisted(() => ({
  user: { id: 'staff-fixture' } as { id: string } | null,
  access: vi.fn(),
}));

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: fixture.user, loading: false, logout: vi.fn() }),
}));
vi.mock('../lib/supabase', () => ({ supabase: { auth: {} } }));
vi.mock('../features/owner/hooks/useOwnerAccess', () => ({ useOwnerAccess: fixture.access }));
vi.mock('react-router-dom', async importActual => {
  const router = await importActual<typeof import('react-router-dom')>();
  return { ...router, Navigate: ({ to }: { to: string }) => <span data-destination={to} /> };
});

import { Login } from '../components/Login';
import { OwnerLayout } from '../features/owner/layout/OwnerLayout';
import { OwnerMetricsSection } from '../features/owner/components/OwnerMetricsSection';
import { Drawer } from '../design-system/components/Drawer';

const workspace = (role: string, organizationId: string | null = 'gym-fixture') => ({
  userId: fixture.user?.id, role, organizationId,
});

function render(ui: ReactNode, path = '/') {
  const client = new QueryClient();
  return renderToStaticMarkup(<QueryClientProvider client={client}>
    <MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>
  </QueryClientProvider>);
}

function renderWorkspace(path: string) {
  return render(
    <Routes>
      <Route element={<OwnerLayout />}>
        <Route path="/owner/members" element={<p>Gym-wide member management</p>} />
        <Route path="/owner/staff" element={<p>Owner staff access controls</p>} />
      </Route>
    </Routes>,
    path,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  fixture.user = { id: 'staff-fixture' };
});

describe('staff screens', () => {
  it('explains the empty location state without offering an unavailable settings workflow', () => {
    const screen = render(<OwnerMetricsSection locations={[]} />);
    expect(screen).toContain('No physical locations configured');
    expect(screen).toContain('Attendance uses the gym-wide workspace');
    expect(screen).not.toMatch(/\/owner\/settings|Add physical locations in Settings/);
  });

  it('names the member drawer from its visible heading', () => {
    const screen = render(<Drawer isOpen onClose={vi.fn()} title="Member Profile">Details</Drawer>);
    const titleId = screen.match(/aria-labelledby="([^"]+)"/)?.[1];
    expect(titleId).toBeTruthy();
    expect(screen).toContain(`id="${titleId}"`);
    expect(screen).toContain('Member Profile</h3>');
    expect(screen).toContain('aria-label="Close drawer"');
  });

  it('provides email and password sign-in and password recovery', () => {
    fixture.user = null;
    const screen = render(<Login />, '/login');
    expect(screen).toContain('Gym Owner sign-in');
    expect(screen).toContain('type="password"');
    expect(screen).toContain('type="email"');
    expect(screen).toContain('Forgot password?');
    expect(screen).not.toMatch(/google|create an account|sign up|try demo|coach|subscribe/i);
  });

  it('displays the new password form when following a recovery link', () => {
    const screen = render(<Login />, '/login?recovery=1');
    expect(screen).toContain('Set a new password');
    expect(screen).toMatch(/autocomplete="new-password"/i);
    expect(screen).not.toContain('type="email"');
  });

  it('lists the owner destinations, mobile menu, and account sign-out in the shared workspace', () => {
    fixture.access.mockReturnValue({ data: workspace('Organization Owner') });
    const screen = renderWorkspace('/owner/members');
    for (const name of ['Overview', 'Fees', 'Attendance', 'Trainers', 'Staff', 'Analytics', 'Sign out', 'Open workspace menu']) {
      expect(screen).toContain(name);
    }
    expect(screen).toContain('href="/owner/members"');
    expect(screen).toContain('aria-current="page"');
    expect(screen).not.toMatch(/\/owner\/(billing|advisor)|\/v3\//);
  });

  it('denies trainer-only accounts access to gym-wide pages', () => {
    fixture.access.mockReturnValue({ error: { status: 403 } });
    const screen = renderWorkspace('/owner/members');
    expect(screen).toContain('Gym Owner access required');
    expect(screen).not.toContain('Gym-wide member management');
  });

  it('shows staff access controls only in a verified organization owner workspace', () => {
    fixture.access.mockReturnValue({ data: workspace('Organization Owner') });
    expect(renderWorkspace('/owner/staff')).toContain('Owner staff access controls');
    fixture.access.mockReturnValue({ error: { status: 403 } });
    expect(renderWorkspace('/owner/staff')).toContain('Gym Owner access required');
    fixture.access.mockReturnValue({ data: workspace('Platform Super Admin') });
    expect(renderWorkspace('/owner/staff')).toContain('data-destination="/owner/dashboard"');
  });

  it('offers members activation and password recovery at their own sign-in', () => {
    fixture.user = null;
    const screen = render(<Login portal="member" />, '/member/login');
    expect(screen).toContain('Member sign-in');
    expect(screen).toContain('Forgot password?');
    expect(screen).toContain('href="/member/activate"');
  });

  it('allows verified owners and clears access on 403 even with cached workspace data', () => {
    fixture.access.mockReturnValue({ data: workspace('Organization Owner') });
    expect(renderWorkspace('/owner/members')).toContain('Gym-wide member management');
    fixture.access.mockReturnValue({ data: workspace('Organization Owner'), error: { status: 403 } });
    const screen = renderWorkspace('/owner/members');
    expect(screen).toContain('Sign out');
    expect(screen).not.toContain('Gym-wide member management');
  });

  it('provides a platform entry without falling into a gym workspace without scope', () => {
    fixture.access.mockReturnValue({ data: workspace('Platform Super Admin', null) });
    const screen = renderWorkspace('/owner/members');
    expect(screen).toContain('data-destination="/platform"');
    expect(screen).not.toContain('Gym-wide member management');
  });

  it('shows the verified gym choices in the owner workspace', () => {
    fixture.access.mockReturnValue({ data: {
      ...workspace('Organization Owner', 'west'),
      gyms: [{ id: 'east', name: 'East Gym', role: 'Organization Owner' }, { id: 'west', name: 'West Gym', role: 'Organization Owner' }],
    } });
    const screen = renderWorkspace('/owner/members');
    expect(screen).toContain('Gym workspace');
    expect(screen).toContain('aria-label="Gym switcher"');
    expect(screen).toContain('<option value="east">East Gym</option>');
    expect(screen).toContain('<option value="west" selected="">West Gym</option>');
  });
});
