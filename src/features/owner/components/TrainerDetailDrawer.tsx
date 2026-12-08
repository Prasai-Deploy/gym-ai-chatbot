import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import type { TrainerDetailView } from '../../../api/trainerApi';
import { Button } from '../../../design-system/components/Button';
import { Drawer } from '../../../design-system/components/Drawer';
import { AssignedMembersList } from './AssignedMembersList';
import { useRemoveAssignment } from '../hooks/useOwnerTrainers';

interface TrainerDetailDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  trainer: TrainerDetailView | null;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  assignment?: ReactNode;
  returnFocusRef: RefObject<HTMLButtonElement | null>;
  onOpenAssignModal: () => void;
  onAssignmentChange: () => void;
}

export function TrainerDetailDrawer({
  isOpen, onClose, trainer, isLoading, isError, onRetry, assignment, returnFocusRef,
  onOpenAssignModal, onAssignmentChange,
}: TrainerDetailDrawerProps) {
  const [removingId, setRemovingId] = useState<string | null>(null);
  const assignButton = useRef<HTMLButtonElement>(null);
  const wasAssigning = useRef(false);
  const assigning = Boolean(assignment);
  const remove = useRemoveAssignment(trainer?.userId);

  useLayoutEffect(() => {
    if (isOpen && wasAssigning.current && !assigning) assignButton.current?.focus();
    wasAssigning.current = isOpen && assigning;
  }, [assigning, isOpen]);

  return (
    <Drawer isOpen={isOpen} onClose={onClose} closeLabel={assigning ? 'Back to trainer details' : 'Close panel'}
      title={assigning ? 'Assign member to trainer' : 'Trainer details and clients'} returnFocusRef={returnFocusRef}>
      {assignment ?? (
        <div className="grid gap-4">
          {isLoading && <p role="status">Loading trainer information…</p>}
          {isError && <div className="grid justify-items-start gap-2">
            <p role="alert">{trainer ? 'Unable to refresh trainer details. Showing the last loaded assignments.' : 'Unable to load trainer details.'}</p>
            <Button type="button" variant="outline" onClick={onRetry}>Retry</Button>
          </div>}
          {trainer && (
            <>
              <div>
                <h4 className="break-words font-semibold">{trainer.name}</h4>
                {trainer.email && <p className="break-all text-sm text-staff-muted">{trainer.email}</p>}
                <p className="text-sm text-staff-muted">{trainer.role}</p>
                <p className="text-sm text-staff-muted">Joined {new Date(trainer.joinedAt).toLocaleDateString(undefined, {
                  year: 'numeric', month: 'short', day: 'numeric',
                })}</p>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-semibold">Assigned Members ({trainer.assignedMemberCount})</h4>
                {trainer.status === 'active' && !isError && <Button ref={assignButton} type="button" onClick={onOpenAssignModal}>Assign Member</Button>}
              </div>
              {remove.isError && <p role="alert" className="text-sm text-staff-danger">Unable to unassign this member. Try again.</p>}
              <AssignedMembersList members={trainer.assignedMembers} renderAction={isError ? undefined : member => (
                <Button type="button" variant="outline" disabled={remove.isPending}
                  onClick={() => {
                    setRemovingId(member.assignmentId);
                    remove.mutate(member.assignmentId, { onSuccess: onAssignmentChange });
                  }}>
                  {remove.isPending && removingId === member.assignmentId ? 'Unassigning…' : 'Unassign'}
                </Button>
              )} />
            </>
          )}
        </div>
      )}
    </Drawer>
  );
}
