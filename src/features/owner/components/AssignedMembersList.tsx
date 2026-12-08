import type { ReactNode } from 'react';
import { Users } from 'lucide-react';
import type { TrainerDetailView } from '../../../api/trainerApi';

type Assignment = TrainerDetailView['assignedMembers'][number];

export function AssignedMembersList({ members, renderAction }: {
  members: readonly Assignment[];
  renderAction?: (assignment: Assignment) => ReactNode;
}) {
  if (members.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-staff-line p-5 text-center text-sm text-staff-muted">
        <Users className="mx-auto mb-2 h-5 w-5" aria-hidden="true" />
        No members currently assigned.
      </div>
    );
  }

  return (
    <ul className="space-y-2.5">
      {members.map(assignment => (
        <li key={assignment.assignmentId} className="flex items-center justify-between gap-3 rounded-xl border border-staff-line bg-staff-surface p-3.5">
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-staff-text">{assignment.name}</p>
            {assignment.email && <p className="truncate text-xs text-staff-muted">{assignment.email}</p>}
            <p className="text-xs text-staff-muted">Assigned {new Date(assignment.assignedAt).toLocaleDateString()}</p>
          </div>
          {renderAction?.(assignment)}
        </li>
      ))}
    </ul>
  );
}
