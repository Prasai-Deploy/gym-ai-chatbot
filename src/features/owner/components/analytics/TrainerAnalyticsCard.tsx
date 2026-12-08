import React from 'react';
import { Dumbbell, Users, UserCheck, UserX } from 'lucide-react';
import { TrainerAnalyticsData } from '../../../../api/analyticsApi';

interface Props {
  data?: TrainerAnalyticsData;
}

export const TrainerAnalyticsCard: React.FC<Props> = ({ data }) => {
  if (!data || !data.hasData || data.totalTrainers === 0) {
    return (
      <div className="bg-staff-surface p-6 rounded-2xl border border-staff-line flex flex-col justify-between">
        <div className="flex items-center justify-between pb-4 border-b border-staff-line">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-staff-info/10 text-staff-info">
              <Dumbbell className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-staff-text">Trainer Workload & Caseloads</h2>
              <p className="text-xs text-staff-muted">Client assignments and roster distribution</p>
            </div>
          </div>
        </div>
        <div className="py-12 text-center text-staff-muted text-xs">
          <p className="font-semibold text-staff-muted">No trainer assignments yet.</p>
          <p className="text-[11px] text-staff-muted mt-1">
            Assigning members to trainers on the Trainers page will automatically establish caseload telemetry.
          </p>
        </div>
      </div>
    );
  }

  const {
    totalTrainers,
    assignedMembers,
    unassignedMembers,
    avgMembersPerTrainer,
    rosterDistribution,
  } = data;

  return (
    <section
      aria-labelledby="trainer-analytics-heading"
      className="bg-staff-surface p-5 sm:p-6 rounded-2xl border border-staff-line space-y-6"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-staff-line">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-staff-info/10 text-staff-info border border-staff-info/25">
            <Dumbbell className="w-5 h-5" />
          </div>
          <div>
            <h2 id="trainer-analytics-heading" className="text-base font-bold text-staff-text tracking-tight">
              Trainer Caseloads & Allocation
            </h2>
            <p className="text-xs text-staff-muted">
              Active client distributions from trainer_member_assignments records
            </p>
          </div>
        </div>

        <div className="text-xs font-mono text-staff-muted bg-staff-subtle px-2.5 py-1 rounded-lg border border-staff-line self-start sm:self-auto">
          {totalTrainers} active coaches
        </div>
      </div>

      {/* KPI Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-staff-surface p-4 rounded-xl border border-staff-line">
          <div className="flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-staff-info" />
            <span className="text-[11px] font-semibold text-staff-muted uppercase tracking-wider block">
              Active Coaches
            </span>
          </div>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-bold text-staff-text font-mono">{totalTrainers}</span>
            <span className="text-xs text-staff-muted">trainers</span>
          </div>
        </div>

        <div className="bg-staff-surface p-4 rounded-xl border border-staff-line">
          <div className="flex items-center gap-1.5">
            <UserCheck className="w-3.5 h-3.5 text-staff-positive" />
            <span className="text-[11px] font-semibold text-staff-muted uppercase tracking-wider block">
              Assigned Members
            </span>
          </div>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-bold text-staff-positive font-mono">{assignedMembers}</span>
            <span className="text-xs text-staff-muted">clients</span>
          </div>
        </div>

        <div className="bg-staff-surface p-4 rounded-xl border border-staff-line">
          <div className="flex items-center gap-1.5">
            <UserX className="w-3.5 h-3.5 text-staff-warning" />
            <span className="text-[11px] font-semibold text-staff-muted uppercase tracking-wider block">
              Unassigned Members
            </span>
          </div>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-bold text-staff-warning font-mono">{unassignedMembers}</span>
            <span className="text-xs text-staff-muted">unassigned</span>
          </div>
        </div>

        <div className="bg-staff-surface p-4 rounded-xl border border-staff-line">
          <span className="text-[11px] font-semibold text-staff-muted uppercase tracking-wider block">
            Avg Clients / Coach
          </span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-bold text-staff-info font-mono">{avgMembersPerTrainer}</span>
            <span className="text-xs text-staff-muted">ratio</span>
          </div>
        </div>
      </div>

      {/* Roster Distribution Breakdown */}
      <div className="space-y-3">
        <h3 className="text-xs font-bold text-staff-muted uppercase tracking-wider">
          Coach Caseload Breakdown
        </h3>

        {rosterDistribution.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {rosterDistribution.map((t) => {
              // Calculate proportion against maximum caseload for visual progress
              const pct = assignedMembers > 0 ? Math.round((t.assignedMembersCount / assignedMembers) * 100) : 0;
              return (
                <div
                  key={t.trainerId}
                  className="bg-staff-surface p-3.5 rounded-xl border border-staff-line flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-gradient-to-tr from-staff-subtle to-staff-subtle border border-staff-info/25 flex items-center justify-center font-bold text-staff-info text-xs shrink-0">
                      {t.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-staff-text truncate">{t.name}</p>
                      <p className="text-[11px] text-staff-muted truncate">{t.email || 'Personal Trainer'}</p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="text-sm font-bold text-staff-info font-mono">
                      {t.assignedMembersCount}
                    </span>
                    <span className="text-[11px] text-staff-muted block">clients ({pct}%)</span>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="py-6 text-center text-xs text-staff-muted bg-staff-surface rounded-xl border border-staff-line">
            No trainer assignments recorded yet.
          </div>
        )}
      </div>
    </section>
  );
};
