// @vitest-environment jsdom
import { getByRole, queryByRole } from '@testing-library/dom';
import userEvent from '@testing-library/user-event';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AttendanceCheckInSearch } from '../features/owner/components/AttendanceCheckInSearch';

const { mutateAsync, results } = vi.hoisted(() => ({
  mutateAsync: vi.fn(),
  results: [
    { id: 'one', name: 'Alex Lee', email: 'first@example.test', status: 'active' },
    { id: 'two', name: 'Alex Lee', email: 'second@example.test', status: 'active' },
  ],
}));

vi.mock('@tanstack/react-query', () => ({
  useQuery: ({ enabled }: { enabled: boolean }) => enabled ? { data: results, isSuccess: true } : {},
}));
vi.mock('../api/attendanceApi', () => ({ attendanceApi: { searchMembers: vi.fn() } }));
vi.mock('../features/owner/hooks/useOwnerAttendance', () => ({
  useCheckInMember: () => ({ isPending: false, mutateAsync }),
}));

let container: HTMLDivElement;
let root: Root;

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  mutateAsync.mockReset().mockResolvedValue({});
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root.render(<AttendanceCheckInSearch />));
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', false);
});

describe('attendance candidate confirmation', () => {
  it.each(['{Enter}', ' '])('opens confirmation with %j and restores focus on Cancel', async key => {
    const user = userEvent.setup();
    const search = getByRole(container, 'searchbox');
    await act(async () => user.tab());
    expect(document.activeElement).toBe(search);
    await act(async () => user.type(search, 'Alex'));
    const first = getByRole(container, 'button', { name: 'Alex Lee, first@example.test, active' });
    const second = getByRole(container, 'button', { name: 'Alex Lee, second@example.test, active' });
    await act(async () => user.tab());
    expect(document.activeElement).toBe(first);
    expect(first.className).toContain('focus-visible:outline-2');
    await act(async () => user.tab());
    expect(document.activeElement).toBe(second);
    await act(async () => user.keyboard(key));
    expect(document.activeElement).toBe(getByRole(container, 'heading', { name: 'Confirm check-in for Alex Lee' }));
    expect(second.getAttribute('aria-expanded')).toBe('true');
    expect(mutateAsync).not.toHaveBeenCalled();

    await act(async () => user.tab());
    expect(document.activeElement).toBe(getByRole(container, 'button', { name: 'Cancel' }));
    await act(async () => user.keyboard('{Enter}'));
    expect(document.activeElement).toBe(second);
    expect(queryByRole(container, 'button', { name: 'Confirm Check-In' })).toBeNull();
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it('requires the same confirmation after pointer selection and submits only the confirmed candidate', async () => {
    const user = userEvent.setup();
    const search = getByRole(container, 'searchbox');
    await act(async () => user.type(search, 'Alex'));
    await act(async () => user.click(getByRole(container, 'button', { name: 'Alex Lee, first@example.test, active' })));
    expect(document.activeElement).toBe(getByRole(container, 'heading', { name: 'Confirm check-in for Alex Lee' }));
    expect(mutateAsync).not.toHaveBeenCalled();

    await act(async () => user.click(getByRole(container, 'button', { name: 'Confirm Check-In' })));
    expect(mutateAsync).toHaveBeenCalledExactlyOnceWith({ memberId: 'one' });
    expect(document.activeElement).toBe(search);
    expect((search as HTMLInputElement).value).toBe('');
  });
});
