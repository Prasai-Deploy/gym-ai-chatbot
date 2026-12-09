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
import { TRAINER_QUERY_KEYS } from '../features/owner/hooks/useOwnerTrainers';
import { authReturnPath } from '../lib/authReturn';

const fixture = vi.hoisted(() => ({
  user: { id: 'fixture-owner' } as { id: string } | null,
  login: vi.fn(), overview: vi.fn(), ledger: vi.fn(), recordFee: vi.fn(), member: vi.fn(), members: vi.fn(), roster: vi.fn(), trainer: vi.fn(),
  plans: vi.fn(), savePlan: vi.fn(),
}));

vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: fixture.user, loading: false, rehydrate: async () => true }) }));
vi.mock('../lib/supabase', () => ({ supabase: { auth: { signInWithPassword: fixture.login } } }));
vi.mock('../api/memberFeesApi', () => ({ memberFeesApi: { overview: fixture.overview, ledger: fixture.ledger, record: fixture.recordFee } }));
vi.mock('../api/organizationApi', () => ({ organizationApi: { getMemberDetail: fixture.member, getCurrentMembers: fixture.members } }));
vi.mock('../api/trainerApi', () => ({ trainerApi: { getTrainers: fixture.roster, getTrainerDetail: fixture.trainer } }));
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
  fixture.recordFee.mockReset();
  fixture.member.mockReset().mockResolvedValue({ data: { name: 'Synthetic enrolled member', role: 'Member' } });
  fixture.members.mockReset().mockImplementation(async ({ role }: { role: string }) => {
    const people = role === 'all' ? [{ id: 'owner', name: 'Synthetic owner', email: '', role: 'Organization Owner', status: 'active', joinedAt: '2026-12-01' }] : [];
    return { data: people, pagination: { total: people.length, page: 1, limit: 10, totalPages: 1 } };
  });
  fixture.roster.mockReset();
  fixture.trainer.mockReset();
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

  it('preserves an open payment draft and retries it with the same request key', async () => {
    const due = { id: 'synthetic-due', label: 'Monthly fee', dueOn: '2026-12-01', amountMinor: 100000,
      paidMinor: 0, openMinor: 100000, voided: false };
    const ledger = { outstandingMinor: 100000, paidMinor: 0, dueCount: 21, historyCount: 21, dues: [due], history: [] };
    fixture.ledger.mockResolvedValue({ data: ledger });
    fixture.recordFee.mockRejectedValueOnce(new Error('Connection dropped. Try again.')).mockImplementationOnce(async () => {
      fixture.ledger.mockResolvedValue({ data: { ...ledger, outstandingMinor: 70000, paidMinor: 30000,
        historyCount: 22, dues: [{ ...due, paidMinor: 30000, openMinor: 70000 }] } });
      return { data: { id: 'payment' } };
    });

    const previousScroll = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView');
    Object.defineProperty(Element.prototype, 'scrollIntoView', { configurable: true, value: vi.fn() });
    try {
      const user = userEvent.setup();
      await renderRoutes([feesLink]);
      await act(async () => user.click(await screen.findByRole('button', { name: 'Record payment' })));
      const form = screen.getByRole('form', { name: 'Record payment' });
      const amount = screen.getByLabelText('Amount in rupees') as HTMLInputElement;
      await act(async () => { await user.clear(amount); await user.type(amount, '300'); });

      for (const label of ['Dues pages', 'Fee history pages']) {
        const next = getByRole(screen.getByRole('navigation', { name: label }), 'button', { name: 'Next' }) as HTMLButtonElement;
        expect(next.disabled).toBe(true);
        await act(async () => user.click(next));
      }
      expect(amount.value).toBe('300');
      expect(fixture.ledger).toHaveBeenLastCalledWith(memberId, 1, 1);

      const submit = getByRole(form, 'button', { name: 'Record payment' });
      await act(async () => user.click(submit));
      await act(async () => { await screen.findByText('Connection dropped. Try again.'); });
      await act(async () => user.click(submit));
      await act(async () => { await screen.findByText('₹700.00 outstanding', { exact: false }); });
      expect(fixture.recordFee).toHaveBeenCalledTimes(2);
      const [, action, key] = fixture.recordFee.mock.calls[0];
      expect(action).toMatchObject({ kind: 'payment', dueId: due.id, amountMinor: 30000, method: 'cash' });
      expect(key).toEqual(expect.any(String));
      expect(fixture.recordFee).toHaveBeenLastCalledWith(memberId, action, key);
      expect(screen.queryByRole('form', { name: 'Record payment' })).toBeNull();
      const historyNext = getByRole(screen.getByRole('navigation', { name: 'Fee history pages' }), 'button', { name: 'Next' }) as HTMLButtonElement;
      expect(historyNext.disabled).toBe(false);
    } finally {
      if (previousScroll) Object.defineProperty(Element.prototype, 'scrollIntoView', previousScroll);
      else Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
    }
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

  it('keeps directory counts and pagination in the selected scope and resets to enrolled members', async () => {
    const enrolled = Array.from({ length: 11 }, (_, index) => ({
      id: `member-${index}`, name: `Enrolled member ${index + 1}`, role: 'Member', status: 'active',
    }));
    const staff = { id: 'trainer', name: 'Synthetic trainer', role: 'Trainer', status: 'active' };
    fixture.members.mockImplementation(async ({ page, limit, role, search, status }) => {
      const people = role === 'all' ? [...enrolled, staff] : enrolled;
      const matches = people.filter(person => (status === 'all' || person.status === status)
        && person.name.toLowerCase().includes(search.toLowerCase()));
      return {
        data: matches.slice((page - 1) * limit, page * limit),
        pagination: { total: matches.length, page, limit, totalPages: Math.ceil(matches.length / limit) },
      };
    });

    const user = userEvent.setup();
    await renderRoutes(['/owner/members']);
    await act(async () => { await screen.findByText('11 members'); });
    const pages = screen.getByRole('navigation', { name: 'Member directory pages' });
    await act(async () => user.click(getByRole(pages, 'button', { name: 'Next page' })));
    await act(async () => { await screen.findByRole('button', { name: /Enrolled member 11/ }); });
    expect(screen.getByText('Page 2 of 2')).toBeDefined();
    expect(fixture.members).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2, limit: 10, role: 'Member' }));

    const role = screen.getByRole('combobox', { name: 'Filter by role' }) as HTMLSelectElement;
    await act(async () => user.selectOptions(role, 'all'));
    await act(async () => { await screen.findByText('12 people'); });
    expect(screen.getByText('Page 1 of 2')).toBeDefined();
    expect(fixture.members).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, role: 'all' }));

    await act(async () => user.click(screen.getByRole('button', { name: 'Inactive' })));
    expect(screen.getByRole('button', { name: 'Inactive' }).getAttribute('aria-pressed')).toBe('true');
    const search = screen.getByRole('textbox', { name: 'Search by name, email or phone' }) as HTMLInputElement;
    await act(async () => user.type(search, 'missing sample'));
    await act(async () => user.click(await screen.findByRole('button', { name: 'Clear Filters' })));
    expect(role.value).toBe('Member');
    expect(search.value).toBe('');
    expect(screen.getByRole('button', { name: 'All Status' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('11 members')).toBeDefined();
    expect(screen.getByText('Page 1 of 2')).toBeDefined();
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
    expect(screen.getByText('Clear your search to choose an active trainer.')).toBeDefined();
    await act(async () => user.clear(screen.getByRole('searchbox')));
    fixture.roster.mockRejectedValue(new Error('offline'));
    await act(async () => user.click(getByRole(container, 'button', { name: 'Refresh Roster' })));
    await waitFor(async () => {
      await act(async () => {});
      expect(screen.getByRole('alert').textContent).toMatch(/last loaded/);
    });
    expect(screen.getByRole('heading', { name: 'Trainer Fixture' })).toBeDefined();
  });

  it('shows unassigned members when the gym has no trainers', async () => {
    fixture.roster.mockResolvedValue({ data: [], summary: {
      activeTrainers: 0, registeredTrainers: 0, assignedMembers: 0, unassignedMembers: 2,
    } });
    await renderRoutes(['/owner/trainers']);
    await act(async () => { await screen.findByText('No trainers registered in this organization'); });
    expect(screen.getByText('2 members are currently unassigned')).toBeDefined();
    expect(screen.getByText('Add or reactivate a trainer to assign members.')).toBeDefined();
  });

  it('discards open trainer details on roster denial and reads new assignments after access returns', async () => {
    const trainer = { id: 'staff-row', userId: 'trainer', name: 'Trainer Fixture', email: '', role: 'Trainer',
      status: 'active', assignedMemberCount: 1, joinedAt: '2026-12-01' };
    const roster = { data: [trainer], summary: { activeTrainers: 1, registeredTrainers: 1, assignedMembers: 1, unassignedMembers: 0 } };
    fixture.roster.mockResolvedValue(roster);
    fixture.trainer.mockResolvedValue({ ...trainer, assignedMembers: [{ assignmentId: 'old-assignment',
      name: 'Previously assigned fixture', email: '', assignedAt: '2026-12-01', status: 'active' }] });

    const user = userEvent.setup();
    await renderRoutes(['/owner/trainers']);
    await act(async () => user.click(await screen.findByRole('button', { name: 'View Clients' })));
    await act(async () => { await screen.findByText('Previously assigned fixture'); });

    fixture.roster.mockRejectedValue(Object.assign(new Error('Denied'), { status: 403 }));
    await act(async () => { await client.invalidateQueries({ queryKey: TRAINER_QUERY_KEYS.list() }); });
    await act(async () => { await screen.findByText('Your access to this roster is unavailable.'); });
    expect(screen.queryByText('Previously assigned fixture')).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(client.getQueryData(TRAINER_QUERY_KEYS.detail(trainer.userId))).toBeUndefined();

    fixture.roster.mockResolvedValue(roster);
    fixture.trainer.mockResolvedValue({ ...trainer, assignedMemberCount: 0, assignedMembers: [] });
    await act(async () => user.click(screen.getByRole('button', { name: 'Retry' })));
    await act(async () => { await screen.findByRole('heading', { name: trainer.name }); });
    expect(screen.queryByRole('dialog')).toBeNull();
    await act(async () => user.click(screen.getByRole('button', { name: 'View Clients' })));
    await act(async () => { await screen.findByRole('heading', { name: 'Assigned Members (0)' }); });
    expect(fixture.trainer).toHaveBeenCalledTimes(2);
    expect(screen.queryByText('Previously assigned fixture')).toBeNull();
  });
});

it('preserves a conflicted plan draft through a failed refresh and removes it on access denial', async () => {
  const oldPlan = { kind: 'workout', revision: 1, title: 'Original plan', instructions: 'Original content', updatedAt: '2026-12-08T00:00:00Z' };
  fixture.plans.mockResolvedValue({ data: [oldPlan] });
  const user = userEvent.setup();
  await renderRoutes(['/owner/assigned']);
  await act(async () => user.click(await screen.findByRole('button', { name: 'Edit workout plan' })));
  const instructions = screen.getByLabelText('Instructions') as HTMLTextAreaElement;
  await act(async () => { await user.clear(instructions); await user.type(instructions, 'Keep my unsaved work'); });
  fixture.plans.mockRejectedValueOnce(Object.assign(new Error('Refresh failed'), { status: 503 }));
  fixture.savePlan.mockRejectedValueOnce(Object.assign(new Error('Conflict'), { status: 409 }));
  await act(async () => user.click(screen.getByRole('button', { name: 'Save plan' })));
  await act(async () => { await screen.findByRole('button', { name: 'Retry' }); });
  expect(screen.getByLabelText('Instructions')).toBe(instructions);
  expect(instructions.value).toBe('Keep my unsaved work');
  expect((screen.getByRole('button', { name: 'Save plan' }) as HTMLButtonElement).disabled).toBe(true);
  expect(screen.queryByText('Original content')).toBeNull();

  fixture.plans.mockResolvedValue({ data: [{ ...oldPlan, revision: 2, title: 'Concurrent plan', instructions: 'Concurrent content' }] });
  await act(async () => user.click(screen.getByRole('button', { name: 'Retry' })));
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
