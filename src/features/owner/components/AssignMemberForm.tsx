import { useLayoutEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { organizationApi, type MemberListItem } from '../../../api/organizationApi';
import { Button } from '../../../design-system/components/Button';
import { Input } from '../../../design-system/components/Input';
import { useAssignMember } from '../hooks/useOwnerTrainers';

interface AssignMemberFormProps {
  onClose: () => void;
  trainerUserId: string;
  trainerName: string;
  onAssignSuccess: () => void;
}

export function AssignMemberForm({ onClose, trainerUserId, trainerName, onAssignSuccess }: AssignMemberFormProps) {
  const searchInput = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<MemberListItem | null>(null);
  const term = search.trim();
  const pick = useQuery({
    queryKey: ['owner', 'members', 'search-assign', term],
    queryFn: () => organizationApi.getCurrentMembers({ search: term, limit: 8, status: 'all', role: 'Member' }),
    enabled: term.length >= 2,
    staleTime: 30_000,
  });
  const assign = useAssignMember();

  useLayoutEffect(() => { searchInput.current?.focus(); }, []);

  return (
    <div className="grid gap-4">
      <p className="break-words text-sm">Assigning to <strong>{trainerName}</strong></p>
      <Input ref={searchInput} id="member-assign-search" type="search" label="Search member"
        autoComplete="off" value={search} disabled={assign.isPending}
        placeholder="Type member name or email..." onChange={event => {
          setSearch(event.target.value);
          setSelected(null);
          assign.reset();
        }} />
      {term.length >= 2 && (
        <div className="grid gap-2">
          {pick.isLoading && <p role="status">Searching members…</p>}
          {pick.isError && <div className="grid justify-items-start gap-2">
            <p role="alert">Unable to find members.</p>
            <Button type="button" variant="outline" onClick={() => void pick.refetch()}>Retry search</Button>
          </div>}
          {pick.isSuccess && (pick.data.data.length
            ? <ul className="grid gap-2">
              {pick.data.data.map(member => (
                <li key={member.id}>
                  <button type="button" aria-pressed={selected?.id === member.id} disabled={assign.isPending}
                    className="flex min-h-11 w-full min-w-0 items-center justify-between gap-2 rounded-lg border border-staff-line px-3 py-2 text-left hover:bg-staff-subtle aria-pressed:border-staff-accent-strong"
                    onClick={() => { setSelected(member); assign.reset(); }}>
                    <span className="min-w-0 break-words">
                      <strong className="block text-sm">{member.name}</strong>
                      <span className="text-xs text-staff-muted">{member.email}</span>
                    </span>
                    <span className="text-xs capitalize">{member.status}</span>
                  </button>
                </li>
              ))}
            </ul>
            : <p className="text-sm text-staff-muted">No matching members.</p>)}
        </div>
      )}
      {assign.isError && <p role="alert" className="text-sm text-staff-danger">{assign.error.message}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
        <Button type="button" disabled={!selected || pick.isError} isLoading={assign.isPending}
          onClick={() => {
            if (!selected) return;
            assign.mutate({ trainerUserId, memberId: selected.id }, {
              onSuccess: () => { onAssignSuccess(); onClose(); },
            });
          }}>
          Confirm Assignment
        </Button>
      </div>
    </div>
  );
}
