import React, { useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { Drawer } from '../../../design-system/components/Drawer';
import { Badge } from '../../../design-system/components/Badge';
import { LoadingSkeleton } from '../../../design-system/components/LoadingSkeleton';
import { useOwnerMemberDetail } from '../hooks/useOwnerMembers';
import { Shield, Calendar, User, Dumbbell, Activity } from '../../../design-system/icons';
import { Button } from '../../../design-system/components/Button';
import { MemberOnboardingForm, MemberRenewal } from '../../../design-system/owner/MemberOnboarding';
import { MemberPlans } from '../../../design-system/members/MemberPlans';
import type { StaffWorkspace } from '../hooks/useOwnerAccess';

interface OwnerMemberDetailDrawerProps {
  memberId: string | null;
  isOpen: boolean;
  onClose: () => void;
  returnFocusRef: React.RefObject<HTMLElement | null>;
}

export const OwnerMemberDetailDrawer: React.FC<OwnerMemberDetailDrawerProps> = ({
  memberId,
  isOpen,
  onClose,
  returnFocusRef,
}) => {
  const { data: member, isLoading, error } = useOwnerMemberDetail(isOpen ? memberId : null);
  const workspace = useOutletContext<StaffWorkspace>();
  const [editing, setEditing] = useState(false);
  const [plansMemberId, setPlansMemberId] = useState<string | null>(null);
  const viewingPlans = plansMemberId !== null && plansMemberId === memberId && workspace?.role === 'Organization Owner';

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  return (
    <Drawer
      isOpen={isOpen}
      returnFocusRef={returnFocusRef}
      onClose={() => { setEditing(false); setPlansMemberId(null); onClose(); }}
      title={editing ? 'Edit member' : viewingPlans && member ? member.name + ' · Plans' : 'Member Profile'}
      className="bg-staff-surface border-staff-line"
    >
      {isLoading ? (
        <div className="flex flex-col gap-5 pt-2">
          <div className="flex items-center gap-4">
            <LoadingSkeleton variant="circular" width={56} height={56} />
            <div className="flex flex-col gap-2 flex-1">
              <LoadingSkeleton variant="text" width="60%" />
              <LoadingSkeleton variant="text" width="40%" />
            </div>
          </div>
          <LoadingSkeleton variant="card" height={100} />
          <LoadingSkeleton variant="card" height={100} />
        </div>
      ) : error || !member ? (
        <div className="flex flex-col items-center justify-center p-8 text-center text-staff-muted gap-3">
          <p className="text-sm font-semibold text-staff-text">Member information not available</p>
          <p className="text-xs">
            {error ? 'Failed to retrieve member details. Please verify your permissions.' : 'Member record could not be found.'}
          </p>
        </div>
      ) : editing ? (
        <>
          <MemberOnboardingForm key={member.id} member={member} onSaved={() => setEditing(false)} />
          <Button type="button" variant="outline" className="mt-3" onClick={() => setEditing(false)}>Cancel editing</Button>
        </>
      ) : viewingPlans ? (
        <div className="space-y-4">
          <Button type="button" variant="outline" onClick={() => setPlansMemberId(null)}>Back to member</Button>
          <MemberPlans key={member.id} memberId={member.id} actorId={workspace.userId}
            organizationId={workspace.organizationId} />
        </div>
      ) : (
        <div className="flex flex-col gap-6 font-sans">
          {/* Identity Header */}
          <div className="flex items-start gap-4 pb-5 border-b border-staff-line">
            {member.avatarUrl ? (
              <img
                src={member.avatarUrl}
                alt={member.name}
                className="w-14 h-14 rounded-2xl object-cover border border-staff-line"
              />
            ) : (
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-staff-subtle to-staff-subtle border border-staff-line flex items-center justify-center text-base font-bold text-staff-text">
                {getInitials(member.name)}
              </div>
            )}
            <div className="flex flex-col gap-1 min-w-0 flex-1">
              <h2 className="text-base font-bold text-staff-text tracking-tight truncate">
                {member.name}
              </h2>
              <p className="text-xs text-staff-muted truncate">{member.email}</p>
              {member.phone && <p className="text-xs text-staff-muted">{member.phone}</p>}
              <MemberRenewal date={member.renewalDate} />
              <div className="flex items-center gap-2 mt-1 flex-wrap">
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
              </div>
            </div>
          </div>
          {member.role === 'Member' && (
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" onClick={() => setEditing(true)}>Edit member</Button>
              <Link to={`/owner/fees?member=${encodeURIComponent(member.id)}`}
                className="inline-flex min-h-11 items-center rounded-lg border border-staff-line px-3 text-sm text-staff-text hover:bg-staff-subtle">View fees</Link>
              {workspace?.role === 'Organization Owner' && (
                <Button type="button" variant="outline" onClick={() => setPlansMemberId(member.id)}>Workout and diet plans</Button>
              )}
            </div>
          )}

          {/* Section 1: Membership & Access */}
          <div className="flex flex-col gap-3">
            <span className="text-[11px] font-bold uppercase tracking-wider text-staff-muted">
              Membership State
            </span>
            <div className="p-4 rounded-2xl bg-staff-subtle border border-staff-line flex flex-col gap-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-staff-muted">Member Since</span>
                <span className="font-semibold text-staff-text">
                  {new Date(member.joinedAt).toLocaleDateString(undefined, {
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric',
                  })}
                </span>
              </div>
              {member.locationName && (
                <div className="flex items-center justify-between">
                  <span className="text-staff-muted">Assigned Branch</span>
                  <span className="font-semibold text-staff-text">{member.locationName}</span>
                </div>
              )}
            </div>
          </div>

          {/* Section 2: Fitness Summary */}
          {member.fitnessSummary && (
            <div className="flex flex-col gap-3">
              <span className="text-[11px] font-bold uppercase tracking-wider text-staff-muted flex items-center gap-1.5">
                <Dumbbell className="w-3.5 h-3.5 text-staff-accent-text" />
                Fitness Overview
              </span>
              <div className="p-4 rounded-2xl bg-staff-subtle border border-staff-line flex flex-col gap-3 text-xs">
                {member.fitnessSummary.level && (
                  <div className="flex items-center justify-between">
                    <span className="text-staff-muted">Experience Level</span>
                    <span className="font-semibold text-staff-text capitalize">
                      {member.fitnessSummary.level}
                    </span>
                  </div>
                )}
                {member.fitnessSummary.primaryGoal && (
                  <div className="flex items-center justify-between">
                    <span className="text-staff-muted">Primary Goal</span>
                    <span className="font-semibold text-staff-text capitalize">
                      {member.fitnessSummary.primaryGoal}
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Section 3: Facility Attendance Activity */}
          <div className="flex flex-col gap-3">
            <span className="text-[11px] font-bold uppercase tracking-wider text-staff-muted flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-staff-info" />
              Facility Activity
            </span>
            <div className="p-4 rounded-2xl bg-staff-subtle border border-staff-line flex flex-col gap-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-staff-muted">Total Check-ins Logged</span>
                <span className="font-semibold text-staff-text">
                  {member.activitySummary.totalCheckIns} {member.activitySummary.totalCheckIns === 1 ? 'visit' : 'visits'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-staff-muted">Last Facility Visit</span>
                <span className="font-semibold text-staff-text">
                  {member.activitySummary.lastCheckInAt
                    ? new Date(member.activitySummary.lastCheckInAt).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : 'No recorded visits yet'}
                </span>
              </div>
            </div>
          </div>

          {/* Section 4: Privacy Boundary Reassurance */}
          <div className="p-3.5 rounded-2xl bg-staff-subtle border border-staff-line flex items-start gap-2.5 text-[11px] text-staff-muted leading-relaxed">
            <Shield className="w-4 h-4 text-staff-positive shrink-0 mt-0.5" />
            <span>
              <strong>Member privacy.</strong> This workspace shows gym records for this organization.
            </span>
          </div>
        </div>
      )}
    </Drawer>
  );
};
