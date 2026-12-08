import { useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { AssignedMembersList } from '../components/AssignedMembersList';
import { StaffSignOut } from '../components/StaffSignOut';
import type { StaffWorkspace } from '../hooks/useOwnerAccess';
import { useTrainerDetail } from '../hooks/useOwnerTrainers';
import { Button } from '../../../design-system/components/Button';
import { Drawer } from '../../../design-system/components/Drawer';
import { MemberPlans } from '../../../design-system/members/MemberPlans';

export function AssignedMembersPage() {
  const workspace = useOutletContext<StaffWorkspace>();
  const { data, isLoading, isError, refetch } = useTrainerDetail(workspace.userId);
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const selected = isError ? undefined : data?.assignedMembers.find(member => member.memberId === selectedMemberId);

  return (
    <main className="min-h-screen bg-slate-950 px-5 py-7 text-slate-100">
      <div className="mx-auto max-w-3xl space-y-6">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <h1 className="text-2xl font-bold">Assigned members</h1>
          <StaffSignOut />
        </header>
        {isLoading && <p role="status" className="text-slate-400">Loading assignments…</p>}
        {isError && (
          <div>
            <p role="alert">Unable to load assigned members.</p>
            <button type="button" className="min-h-11 underline" onClick={() => void refetch()}>Retry</button>
          </div>
        )}
        {data && !isError && <AssignedMembersList members={data.assignedMembers} renderAction={member => {
          const id = member.memberId;
          return id ? (
            <Button type="button" variant="outline" aria-label={'Plans for ' + member.name}
              onClick={() => setSelectedMemberId(id)}>Plans</Button>
          ) : null;
        }} />}
      </div>
      <Drawer isOpen={Boolean(selected)} title={selected ? selected.name + ' · Plans' : 'Member plans'}
        onClose={() => setSelectedMemberId(null)}>
        {selected?.memberId && <MemberPlans key={selected.memberId} memberId={selected.memberId}
          actorId={workspace.userId} organizationId={workspace.organizationId} />}
      </Drawer>
    </main>
  );
}
