import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const fixture = vi.hoisted(() => ({
  user: { id: 'staff-fixture' } as { id: string } | null,
  access: vi.fn(),
  trainer: vi.fn(),
}));

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: fixture.user, loading: false, logout: vi.fn() }),
}));
vi.mock('../lib/supabase', () => ({ supabase: { auth: {} } }));
vi.mock('../features/owner/hooks/useOwnerAccess', () => ({ useOwnerAccess: fixture.access }));
vi.mock('../features/owner/hooks/useOwnerTrainers', () => ({ useTrainerDetail: fixture.trainer }));
vi.mock('react-router-dom', async importActual => {
  const router = await importActual<typeof import('react-router-dom')>();
  return { ...router, Navigate: ({ to }: { to: string }) => <span data-destination={to} /> };
});

import { Login } from '../components/Login';
import { OwnerNav } from '../features/owner/components/OwnerNav';
import { OwnerLayout } from '../features/owner/layout/OwnerLayout';
import { AssignedMembersPage } from '../features/owner/pages/AssignedMembersPage';

const workspace = (role: string, organizationId: string | null = 'gym-fixture') => ({
  userId: fixture.user?.id, role, organizationId,
});

function render(ui: ReactNode, path = '/') {
  return renderToStaticMarkup(<MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>);
}

function renderWorkspace(path: string) {
  return render(
    <Routes>
      <Route element={<OwnerLayout />}>
        <Route path="/owner/members" element={<p>Gym-wide member management</p>} />
        <Route path="/owner/assigned" element={<AssignedMembersPage />} />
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
  it('provides email and password sign-in and password recovery', () => {
    fixture.user = null;
    const screen = render(<Login />, '/login');
    expect(screen).toContain('Staff sign-in');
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

  it('lists the retained owner tools and sign-out', () => {
    const screen = render(<OwnerNav />, '/owner/members');
    for (const name of ['Overview', 'Members', 'Attendance', 'Trainers', 'Analytics', 'Sign out']) {
      expect(screen).toContain(name);
    }
    expect(screen).not.toMatch(/\/owner\/(billing|advisor)|\/v3\//);
  });

  it('sends trainers to their own roster instead of rendering gym-wide pages', () => {
    fixture.access.mockReturnValue({ data: workspace('Trainer') });
    const screen = renderWorkspace('/owner/members');
    expect(screen).toContain('data-destination="/owner/assigned"');
    expect(screen).not.toContain('Gym-wide member management');
    expect(fixture.trainer).not.toHaveBeenCalled();
  });

  it('shows only the returned roster and no assignment controls to trainers', () => {
    fixture.access.mockReturnValue({ data: workspace('Trainer') });
    fixture.trainer.mockReturnValue({ data: { assignedMembers: [{
      assignmentId: 'assignment', name: 'Assigned Fixture', assignedAt: '2026-11-01',
    }] } });
    const screen = renderWorkspace('/owner/assigned');
    expect(fixture.trainer).toHaveBeenCalledExactlyOnceWith(fixture.user?.id);
    expect(screen).toContain('Assigned Fixture');
    expect(screen).toContain('Sign out');
    expect(screen).not.toMatch(/Unassign|Assign member|Edit member/i);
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

  it('shows gym choices with their roles on the trainer workspace', () => {
    fixture.access.mockReturnValue({ data: {
      ...workspace('Trainer', 'west'),
      gyms: [{ id: 'east', name: 'East Gym', role: 'Organization Owner' }, { id: 'west', name: 'West Gym', role: 'Trainer' }],
    } });
    fixture.trainer.mockReturnValue({ data: { assignedMembers: [] } });
    const screen = renderWorkspace('/owner/assigned');
    expect(screen).toContain('Gym workspace');
    expect(screen).toContain('East Gym · Organization Owner');
    expect(screen).toContain('West Gym · Trainer');
    expect(screen).toContain('Switch gym');
  });
});
