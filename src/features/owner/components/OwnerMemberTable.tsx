import React from 'react';
import { MemberListItem } from '../../../api/organizationApi';
import { Badge } from '../../../design-system/components/Badge';
import { LoadingSkeleton } from '../../../design-system/components/LoadingSkeleton';
import { ChevronRight } from '../../../design-system/icons';
import { MemberRenewal } from '../../../design-system/owner/MemberOnboarding';

interface OwnerMemberTableProps {
  members: MemberListItem[];
  onSelectMember: (memberId: string, trigger: HTMLElement) => void;
  isLoading: boolean;
}

export const OwnerMemberTable: React.FC<OwnerMemberTableProps> = ({
  members,
  onSelectMember,
  isLoading,
}) => {
  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  if (isLoading) {
    return (
      <div className="w-full flex flex-col gap-2.5">
        {Array.from({ length: 5 }).map((_, idx) => (
          <div
            key={idx}
            className="p-4 rounded-2xl bg-staff-surface border border-staff-line flex items-center justify-between"
          >
            <div className="flex items-center gap-3">
              <LoadingSkeleton variant="circular" width={40} height={40} />
              <div className="flex flex-col gap-1.5">
                <LoadingSkeleton variant="text" width={140} />
                <LoadingSkeleton variant="text" width={100} />
              </div>
            </div>
            <LoadingSkeleton variant="rectangular" width={80} height={24} />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="w-full">
      {/* Use the table when the workspace has room for all columns and row actions. */}
      <div className="hidden xl:block w-full overflow-x-auto rounded-xl border border-staff-line bg-staff-surface">
        <table className="w-full text-left border-collapse font-sans">
          <thead>
            <tr className="border-b border-staff-line bg-staff-subtle text-[10px] font-bold text-staff-muted uppercase tracking-wider">
              <th scope="col" className="py-3 px-4">Member</th>
              <th scope="col" className="py-3 px-4">Role</th>
              <th scope="col" className="py-3 px-4">Membership State</th>
              <th scope="col" className="py-3 px-4">Joined</th>
              <th scope="col" className="py-3 px-4">Last Facility Visit</th>
              <th scope="col" className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-staff-line text-xs">
            {members.map((member) => {
              return (
                <tr
                  key={member.id}
                  onClick={(event) => {
                    const trigger = event.currentTarget.querySelector('button');
                    if (trigger) onSelectMember(member.id, trigger);
                  }}
                  className="hover:bg-staff-subtle transition-colors cursor-pointer group"
                >
                  {/* Member identity */}
                  <td className="py-3.5 px-4">
                    <div className="flex items-center gap-3">
                      {member.avatarUrl ? (
                        <img
                          src={member.avatarUrl}
                          alt={member.name}
                          className="w-9 h-9 rounded-xl object-cover border border-staff-line"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-xl bg-staff-subtle border border-staff-line flex items-center justify-center font-bold text-staff-muted text-xs">
                          {getInitials(member.name)}
                        </div>
                      )}
                      <div className="flex flex-col min-w-0">
                        <span className="font-semibold text-staff-text group-hover:text-staff-accent-text transition-colors truncate">
                          {member.name}
                        </span>
                        <span className="text-[11px] text-staff-muted truncate">
                          {member.email}
                        </span>
                      </div>
                    </div>
                  </td>

                  {/* Role */}
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <Badge
                      variant={
                        member.role === 'Organization Owner'
                          ? 'primary'
                          : member.role === 'Gym Manager'
                          ? 'warning'
                          : member.role === 'Trainer'
                          ? 'ai'
                          : 'neutral'
                      }
                      size="sm"
                    >
                      {member.role}
                    </Badge>
                  </td>

                  {/* Status */}
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <div className="flex items-center gap-2">
                      <Badge
                        variant={
                          member.status === 'active'
                            ? 'success'
                            : 'neutral'
                        }
                        size="sm"
                      >
                        {member.status === 'active' ? 'Active' : 'Inactive'}
                      </Badge>
                      <MemberRenewal date={member.renewalDate} />
                    </div>
                  </td>

                  {/* Joined Date */}
                  <td className="py-3.5 px-4 whitespace-nowrap text-staff-muted">
                    {new Date(member.joinedAt).toLocaleDateString(undefined, {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric',
                    })}
                  </td>

                  {/* Last Activity */}
                  <td className="py-3.5 px-4 whitespace-nowrap text-staff-muted">
                    {member.lastActivityAt ? (
                      new Date(member.lastActivityAt).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                      })
                    ) : (
                      <span className="text-staff-muted italic">No visits yet</span>
                    )}
                  </td>

                  {/* Actions */}
                  <td className="py-3.5 px-4 whitespace-nowrap text-right">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectMember(member.id, e.currentTarget);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-xl bg-staff-subtle hover:bg-staff-accent/35 hover:text-staff-accent-text text-staff-text border border-staff-line hover:border-staff-accent-strong transition-all text-xs sm:text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-staff-accent-text cursor-pointer"
                    >
                      <span>Inspect Profile</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* MOBILE CARDS VIEW (< 768px) */}
      <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:hidden">
        {members.map((member) => {
          return (
            <div
              key={member.id}
              role="button"
              tabIndex={0}
              onClick={(event) => onSelectMember(member.id, event.currentTarget)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectMember(member.id, e.currentTarget);
                }
              }}
              className="p-4 rounded-2xl bg-staff-surface border border-staff-line flex flex-col gap-3.5 active:scale-[0.99] transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-staff-accent-text"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3 min-w-0">
                  {member.avatarUrl ? (
                    <img
                      src={member.avatarUrl}
                      alt={member.name}
                      className="w-11 h-11 rounded-xl object-cover border border-staff-line"
                    />
                  ) : (
                    <div className="w-11 h-11 rounded-xl bg-staff-subtle border border-staff-line flex items-center justify-center font-bold text-staff-text text-sm shrink-0">
                      {getInitials(member.name)}
                    </div>
                  )}
                  <div className="flex flex-col min-w-0">
                    <span className="text-sm sm:text-base font-bold text-staff-text truncate">
                      {member.name}
                    </span>
                    <span className="text-xs text-staff-muted truncate mt-0.5">
                      {member.email}
                    </span>
                  </div>
                </div>

                <div className="min-w-[44px] min-h-[44px] flex items-center justify-center text-staff-muted">
                  <ChevronRight className="w-5 h-5 shrink-0" />
                </div>
              </div>

              <div className="flex items-center justify-between pt-2.5 border-t border-staff-line text-xs text-staff-muted">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <Badge variant={member.role === 'Member' ? 'neutral' : 'primary'} size="sm">
                    {member.role}
                  </Badge>
                  <Badge
                    variant={
                      member.status === 'active'
                        ? 'success'
                        : 'neutral'
                    }
                    size="sm"
                  >
                    {member.status === 'active' ? 'Active' : 'Inactive'}
                  </Badge>
                  <MemberRenewal date={member.renewalDate} />
                </div>

                <span className="text-xs text-staff-muted whitespace-nowrap">
                  {member.lastActivityAt
                    ? `Visited ${new Date(member.lastActivityAt).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                      })}`
                    : 'No visits'}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
