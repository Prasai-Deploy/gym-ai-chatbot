import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const fixture = vi.hoisted(() => ({ term: 'Alex', search: vi.fn() }));

vi.mock('react', async (importOriginal) => {
  const react = await importOriginal<typeof import('react')>();
  return {
    ...react,
    useState: <T,>(initial: T) => react.useState(initial === '' ? fixture.term as T : initial),
  };
});
vi.mock('@tanstack/react-query', () => ({ useQuery: fixture.search }));
vi.mock('../api/attendanceApi', () => ({ attendanceApi: { searchMembers: vi.fn() } }));
vi.mock('../features/owner/hooks/useOwnerAttendance', () => ({ useCheckInMember: vi.fn(() => ({ isPending: false })) }));

import { AttendanceCheckInSearch } from '../features/owner/components/AttendanceCheckInSearch';

beforeEach(() => {
  fixture.term = 'Alex';
  fixture.search.mockReset();
});

describe('attendance member lookup', () => {
  it('shows an alert and a retry control for a failed lookup without showing no matches', () => {
    fixture.search.mockReturnValue({ isError: true, refetch: vi.fn() });
    const screen = renderToStaticMarkup(<AttendanceCheckInSearch />);
    expect(screen).toContain('role="alert"');
    expect(screen).toContain('Unable to search for members right now.');
    expect(screen).toContain('Retry search');
    expect(screen).not.toContain('No matching members');
  });

  it('keeps the no matches message for a successful empty lookup', () => {
    fixture.search.mockReturnValue({ isSuccess: true, data: [] });
    const screen = renderToStaticMarkup(<AttendanceCheckInSearch />);
    expect(screen).toContain('No matching members found in organization.');
    expect(screen).not.toContain('Retry search');
  });

  it('does not show an empty or error message during the initial search', () => {
    fixture.search.mockReturnValue({ isLoading: true, isFetching: true });
    const screen = renderToStaticMarkup(<AttendanceCheckInSearch />);
    expect(screen).not.toMatch(/No matching members|Unable to search|Retry search/);
  });

  it('keeps lookup disabled below the existing search length threshold', () => {
    fixture.term = ' A ';
    fixture.search.mockReturnValue({});
    renderToStaticMarkup(<AttendanceCheckInSearch />);
    expect(fixture.search).toHaveBeenCalledWith(expect.objectContaining({ enabled: false }));
  });
});
