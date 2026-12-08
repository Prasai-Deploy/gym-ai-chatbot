// @vitest-environment jsdom
import { getByRole, queryByText, screen, waitFor } from '@testing-library/dom';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Login } from '../components/Login';
import { ProtectedRoute } from '../components/ProtectedRoute';
import { MemberPlans } from '../design-system/members/MemberPlans';
import { OwnerFeesPage } from '../features/owner/pages/OwnerFeesPage';
import { OwnerMembersPage } from '../features/owner/pages/OwnerMembersPage';
import { OwnerTrainersPage } from '../features/owner/pages/OwnerTrainersPage';
import { authReturnPath } from '../lib/authReturn';

const fixture = vi.hoisted(() => ({
  user: { id: 'fixture-owner' } as { id: string } | null,
  login: vi.fn(), overview: vi.fn(), ledger: vi.fn(), member: vi.fn(), members: vi.fn(), roster: vi.fn(),
  plans: vi.fn(), savePlan: vi.fn(),
}));

vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: fixture.user, loading: false, rehydrate: async () => true }) }));
vi.mock('../lib/supabase', () => ({ supabase: { auth: { signInWithPassword: fixture.login } } }));
vi.mock('../api/memberFeesApi', () => ({ memberFeesApi: { overview: fixture.overview, ledger: fixture.ledger } }));
vi.mock('../api/organizationApi', () => ({ organizationApi: { getMemberDetail: fixture.member, getCurrentMembers: fixture.members } }));
vi.mock('../api/trainerApi', () => ({ trainerApi: { getTrainers: fixture.roster } }));
vi.mock('../api/memberPlansApi', () => ({ memberPlansApi: { list: fixture.plans, save: fixture.savePlan } }));

const memberId = 'c93701ef-6650-4013-99bc-abc9e6b4eb91';
const feesLink = '/owner/fees?member=' + memberId;
let container: HTMLDivElement;
let root: Root;
let client: QueryClient;

function RouteControls() {
  const location = useLocation();
  const navigate = useNavigate();
  return <>
    <output aria-label="Current route">{location.pathname + location.search}</output>
    <button type="button" onClick={() => navigate(-1)}>Browser Back</button>
  </>;
}

async function renderRoutes(entries: string[]) {
  await act(async () => root.render(<QueryClientProvider client={client}><MemoryRouter initialEntries={entries}>
    <RouteControls />
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/owner/fees" element={<ProtectedRoute><OwnerFeesPage /></ProtectedRoute>} />
      <Route path="/owner/members" element={<OwnerMembersPage />} />
      <Route path="/owner/trainers" element={<OwnerTrainersPage />} />
      <Route path="/owner/assigned" element={<MemberPlans memberId={memberId} organizationId="fixture-gym" actorId="fixture-trainer" />} />
      <Route path="/owner" element={<p>Workspace home</p>} />
    </Routes>
  </MemoryRouter></QueryClientProvider>));
}

function route() {
  return screen.getByLabelText('Current route').textContent;
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  fixture.user = { id: 'fixture-owner' };
  fixture.login.mockReset().mockImplementation(async () => {
    fixture.user = { id: 'fixture-owner' };
    return { data: { session: {} }, error: null };
  });
  fixture.overview.mockReset().mockResolvedValue({ data: { outstandingMinor: 0, overdueMinor: 0, renewalsSoon: 0, total: 1,
    members: [{ memberId, name: 'Synthetic enrolled member', renewalOn: null, outstandingMinor: 0 }],
  } });
  fixture.ledger.mockReset().mockResolvedValue({ data: {
    outstandingMinor: 0, paidMinor: 0, dueCount: 0, historyCount: 0, dues: [], history: [],
  } });
  fixture.member.mockReset().mockResolvedValue({ data: { name: 'Synthetic enrolled member', role: 'Member' } });
  fixture.members.mockReset().mockImplementation(async ({ role }: { role: string }) => {
    const people = role === 'all' ? [{ id: 'owner', name: 'Synthetic owner', email: '', role: 'Organization Owner', status: 'active', joinedAt: '2026-12-01' }] : [];
    return { data: people, pagination: { total: people.length, page: 1, limit: 10, totalPages: 1 } };
  });
  fixture.roster.mockReset();
  fixture.plans.mockReset();
  fixture.savePlan.mockReset();
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0, gcTime: Infinity } } });
});

afterEach(async () => {
  await act(async () => root.unmount());
  client.clear();
  container.remove();
  vi.unstubAllGlobals();
});

describe('authorized Fees navigation', () => {
  it('allows one canonical member and discards unsupported destinations and query parameters', () => {
    expect(authReturnPath('/owner/fees', `?member=${memberId.toUpperCase()}&next=example.test`)).toBe(feesLink);
    expect(authReturnPath('/owner/fees', `?member=${memberId}&member=${memberId}`)).toBe('/owner/fees');
    expect(authReturnPath('/owner/fees', '?member=invalid')).toBe('/owner/fees');
    expect(authReturnPath('/owner/members', `?member=${memberId}`)).toBe('/owner/members');
    expect(authReturnPath('//example.test/owner/fees', `?member=${memberId}`)).toBe('/owner');
  });

  it('restores the selected ledger after sign-in and replaces a direct ledger on close', async () => {
    fixture.user = null;
    const user = userEvent.setup();
    await renderRoutes(['/owner', `${feesLink}&extra=unused`]);
    expect(route()).toBe('/login');
    expect(fixture.ledger).not.toHaveBeenCalled();
    await act(async () => {
      await user.type(screen.getByLabelText('Email'), 'owner@example.test');
      await user.type(screen.getByLabelText('Password'), 'fixture-password');
      await user.click(screen.getByRole('button', { name: 'Sign in' }));
    });
    expect(route()).toBe(feesLink);
    await act(async () => { await screen.findByRole('heading', { name: 'Synthetic enrolled member' }); });
    await act(async () => user.click(screen.getByRole('button', { name: 'Close drawer' })));
    expect(route()).toBe('/owner/fees');
    await act(async () => user.click(screen.getByRole('button', { name: 'Browser Back' })));
    expect(route()).toBe('/owner');
  });

  it('restores the selected ledger after a full-page redirect for an expired session', async () => {
    fixture.user = null;
    const user = userEvent.setup();
    const returnTo = '/owner/fees?member=' + memberId.toUpperCase() + '&extra=unused';
    await renderRoutes(['/login?' + new URLSearchParams({ returnTo })]);
    expect(fixture.ledger).not.toHaveBeenCalled();

    await act(async () => {
      await user.type(screen.getByLabelText('Email'), 'owner@example.test');
      await user.type(screen.getByLabelText('Password'), 'fixture-password');
      await user.click(screen.getByRole('button', { name: 'Sign in' }));
    });

    expect(route()).toBe(feesLink);
    await act(async () => { await screen.findByRole('heading', { name: 'Synthetic enrolled member' }); });
  });

  it('ignores an external sign-in return URL', async () => {
    const returnTo = '//example.test/owner/fees?member=' + memberId;
    await renderRoutes(['/login?' + new URLSearchParams({ returnTo })]);
    expect(route()).toBe('/owner');
    expect(fixture.ledger).not.toHaveBeenCalled();
  });

  it('does not request an invalid member ledger and hides cached data after an access denial', async () => {
    await renderRoutes(['/owner/fees?member=invalid']);
    expect(fixture.ledger).not.toHaveBeenCalled();
    fixture.ledger.mockRejectedValueOnce(Object.assign(new Error('fixture private failure'), { status: 404 }));
    client.setQueryData(['owner', 'fees', 'ledger', memberId, 1, 1], { outstandingMinor: 123456 });
    const user = userEvent.setup();
    await act(async () => user.click(await screen.findByRole('button', { name: /Synthetic enrolled member/ })));
    await act(async () => { await screen.findByText('Member fee ledger unavailable.'); });
    expect(queryByText(container, 'fixture private failure')).toBeNull();
    expect(fixture.member).not.toHaveBeenCalled();
    await act(async () => user.click(screen.getByRole('button', { name: 'Close drawer' })));
    expect(route()).toBe('/owner/fees?member=invalid');
  });

  it('offers a new ledger read after a temporary failure', async () => {
    fixture.ledger.mockRejectedValue(new Error('Synthetic read failure'));
    const user = userEvent.setup();
    await renderRoutes([feesLink]);
    await waitFor(async () => {
      await act(async () => {});
      expect(screen.getByText('Unable to load the member fee ledger.')).toBeDefined();
    });
    fixture.ledger.mockResolvedValue({ data: { outstandingMinor: 0, paidMinor: 0, dueCount: 0, historyCount: 0, dues: [], history: [] } });
    await act(async () => user.click(screen.getByRole('button', { name: 'Retry' })));
    await act(async () => { await screen.findByRole('heading', { name: 'Synthetic enrolled member' }); });
  });
});

describe('directory and trainer roster', () => {
  it('defaults to enrolled members and describes an all-role count as people', async () => {
    const user = userEvent.setup();
    await renderRoutes(['/owner/members']);
    await act(async () => { await screen.findByText('No Members Yet'); });
    expect(fixture.members).toHaveBeenCalledWith(expect.objectContaining({ role: 'Member' }));
    expect(screen.getByRole('textbox', { name: 'Search by name, email or phone' })).toBeDefined();
    await act(async () => user.selectOptions(screen.getByRole('combobox', { name: 'Filter by role' }), 'all'));
    await act(async () => { await screen.findByText('1 person'); });
    expect(fixture.members).toHaveBeenCalledWith(expect.objectContaining({ role: 'all' }));
  });

  it('distinguishes failed loads, no matches, and stale trainer data', async () => {
    fixture.roster.mockRejectedValue(new Error('failed'));
    const user = userEvent.setup();
    await renderRoutes(['/owner/trainers']);
    await waitFor(async () => {
      await act(async () => {});
      expect(screen.getByRole('alert')).toBeDefined();
    });
    expect(screen.queryByText('No trainers registered in this organization')).toBeNull();
    const roster = { data: [{ id: 'one', userId: 'trainer', name: 'Trainer Fixture', email: '', status: 'active', assignedMemberCount: 1 }],
      summary: { activeTrainers: 1, registeredTrainers: 1, assignedMembers: 1, unassignedMembers: 2 } };
    fixture.roster.mockResolvedValue(roster);
    await act(async () => user.click(screen.getByRole('button', { name: 'Retry' })));
    await act(async () => { await screen.findByRole('heading', { name: 'Trainer Fixture' }); });
    await act(async () => user.type(screen.getByRole('searchbox'), 'nomatch'));
    expect(screen.getByText('No trainers match your search')).toBeDefined();
    expect(screen.getByText('2 members are currently unassigned')).toBeDefined();
    await act(async () => user.clear(screen.getByRole('searchbox')));
    fixture.roster.mockRejectedValue(new Error('offline'));
    await act(async () => user.click(getByRole(container, 'button', { name: 'Refresh Roster' })));
    await waitFor(async () => {
      await act(async () => {});
      expect(screen.getByRole('alert').textContent).toMatch(/last loaded/);
    });
    expect(screen.getByRole('heading', { name: 'Trainer Fixture' })).toBeDefined();
  });
});

it('preserves an unsaved plan draft during a revision conflict and hides a revoked plan', async () => {
  const oldPlan = { kind: 'workout', revision: 1, title: 'Original plan', instructions: 'Original content', updatedAt: '2026-12-08T00:00:00Z' };
  fixture.plans.mockResolvedValue({ data: [oldPlan] });
  const user = userEvent.setup();
  await renderRoutes(['/owner/assigned']);
  await act(async () => user.click(await screen.findByRole('button', { name: 'Edit workout plan' })));
  const instructions = screen.getByLabelText('Instructions') as HTMLTextAreaElement;
  await act(async () => { await user.clear(instructions); await user.type(instructions, 'Keep my unsaved work'); });
  fixture.plans.mockResolvedValue({ data: [{ ...oldPlan, revision: 2, title: 'Concurrent plan', instructions: 'Concurrent content' }] });
  fixture.savePlan.mockRejectedValueOnce(Object.assign(new Error('Conflict'), { status: 409 }));
  await act(async () => user.click(screen.getByRole('button', { name: 'Save plan' })));
  await act(async () => { await screen.findByText(/A newer version has been saved/); });
  expect(instructions.value).toBe('Keep my unsaved work');
  expect((screen.getByRole('button', { name: 'Save plan' }) as HTMLButtonElement).disabled).toBe(true);
  await act(async () => user.click(screen.getByRole('button', { name: 'Close draft and review saved plan' })));
  expect(screen.getByText('Concurrent content')).toBeDefined();
  await act(async () => user.click(screen.getByRole('button', { name: 'Edit workout plan' })));
  const denied = Object.assign(new Error('Member plans are unavailable for this member.'), { status: 404 });
  fixture.plans.mockRejectedValue(denied);
  fixture.savePlan.mockRejectedValueOnce(denied);
  await act(async () => user.click(screen.getByRole('button', { name: 'Save plan' })));
  await act(async () => { await screen.findByRole('alert'); });
  expect(screen.queryByText('Concurrent content')).toBeNull();
  expect(screen.queryByLabelText('Instructions')).toBeNull();
});

it('clears only the affected cached plan when a save confirms permission was revoked', async () => {
  const plan = { kind: 'diet', revision: 1, title: 'Cached plan', instructions: 'Previously authorized content', updatedAt: '2026-12-08T00:00:00Z' };
  const affected = ['staff', 'member-plans', 'fixture-trainer', 'fixture-gym', memberId];
  const unrelated = ['staff', 'member-plans', 'fixture-trainer', 'other-gym', memberId];
  fixture.plans.mockResolvedValue({ data: [plan] });
  fixture.savePlan.mockRejectedValue(Object.assign(new Error('Synthetic access denial'), { status: 403 }));
  client.setQueryData(unrelated, [plan]);
  const user = userEvent.setup();
  await renderRoutes(['/owner/assigned']);
  await act(async () => user.click(await screen.findByRole('button', { name: 'Edit diet plan' })));
  await act(async () => user.click(screen.getByRole('button', { name: 'Save plan' })));

  await act(async () => { await screen.findByText('Member plans are unavailable.'); });
  expect(screen.queryByLabelText('Instructions')).toBeNull();
  expect(screen.queryByText('Previously authorized content')).toBeNull();
  expect(client.getQueryData(affected)).toBeNull();
  expect(client.getQueryData(unrelated)).toEqual([plan]);
});
