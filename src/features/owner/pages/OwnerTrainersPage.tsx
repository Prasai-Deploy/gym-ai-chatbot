import React, { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useOutletContext } from 'react-router-dom';
import { Search, Dumbbell, Users, Eye, AlertCircle, RefreshCw, Loader2, UserPlus, AlertTriangle } from 'lucide-react';
import { isTrainerAccessDenied, TRAINER_QUERY_KEYS, useOwnerTrainers, useTrainerDetail } from '../hooks/useOwnerTrainers';
import { TrainerDetailDrawer } from '../components/TrainerDetailDrawer';
import { AssignMemberForm } from '../components/AssignMemberForm';
import { TrainerListItem } from '../../../api/trainerApi';
import type { StaffWorkspace } from '../hooks/useOwnerAccess';

export const OwnerTrainersPage: React.FC = () => {
  const workspace = useOutletContext<StaffWorkspace>();
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedTrainerUserId, setSelectedTrainerUserId] = useState<string | null>(null);
  const [isDetailDrawerOpen, setIsDetailDrawerOpen] = useState(false);
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const trainerTrigger = useRef<HTMLButtonElement>(null);
  const queryClient = useQueryClient();

  const { data: roster, isLoading, isError, error, refetch, isFetching } = useOwnerTrainers();
  const accessDenied = isTrainerAccessDenied(error);

  // Load selected trainer details when drawer is open
  const { data: trainerDetail, isLoading: isLoadingDetail, isError: isDetailError, error: detailError, refetch: refetchDetail } = useTrainerDetail(
    accessDenied ? null : selectedTrainerUserId
  );

  useEffect(() => {
    if (!accessDenied) return;
    setIsDetailDrawerOpen(false);
    setIsAssignModalOpen(false);
    setSelectedTrainerUserId(null);
    queryClient.removeQueries({ queryKey: TRAINER_QUERY_KEYS.details });
  }, [accessDenied, queryClient]);

  const handleViewTrainer = (trainer: TrainerListItem) => {
    setSelectedTrainerUserId(trainer.userId);
    setIsDetailDrawerOpen(true);
  };

  const detailDenied = isTrainerAccessDenied(detailError);
  const visibleRoster = accessDenied ? undefined : roster;
  const query = searchTerm.trim().toLowerCase();
  const trainerList = (visibleRoster?.data ?? []).filter(trainer =>
    trainer.name.toLowerCase().includes(query) || trainer.email.toLowerCase().includes(query));
  const summary = visibleRoster?.summary;
  const unassignedCount = summary?.unassignedMembers;
  const hasUnassignedMembers = unassignedCount !== undefined && unassignedCount > 0;
  const availableTrainer = trainerList.find(trainer => trainer.status === 'active');

  return (
    <div className="min-w-0">

      {/* 3. Main Trainer Management Container */}
      <main className="staff-page space-y-6">
        {/* Page Title & Refresh Control */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-staff-accent-text bg-staff-accent/35 px-2.5 py-1 rounded border border-staff-accent-strong">
                Staff Roster
              </span>
              <span className="text-xs text-staff-muted">•</span>
              <span className="text-xs text-staff-muted">Personal Trainer Assignments</span>
            </div>
            <h1 className="staff-page-heading">
              Trainer Roster & Client Assignments
            </h1>
            <p className="text-xs text-staff-muted mt-0.5">
              Review trainer caseloads, assign members, and manage coaching coverage.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            {!accessDenied && workspace?.role === 'Organization Owner' && (
              <Link to="/owner/staff#invite-trainer-heading" className="inline-flex min-h-11 items-center rounded-xl border border-staff-line px-4 text-sm font-semibold text-staff-accent-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-staff-accent-text">
                Invite trainer
              </Link>
            )}
            <button
              type="button"
              onClick={() => refetch()}
              disabled={isFetching}
              className="min-h-[44px] px-4 py-2 bg-staff-surface hover:bg-staff-subtle border border-staff-line text-staff-muted text-xs font-semibold rounded-xl transition-colors flex items-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-staff-accent-text cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin text-staff-accent-text' : ''}`} />
              <span>{isFetching ? 'Refreshing...' : 'Refresh Roster'}</span>
            </button>
          </div>
        </div>

        {/* Operational Stat Counters */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-staff-surface border border-staff-info/25 rounded-2xl p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-staff-muted">Trainers on Staff</p>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-3xl font-extrabold text-staff-text">{summary?.activeTrainers ?? '—'}</span>
                <span className="text-xs text-staff-info font-medium">active{summary ? ` of ${summary.registeredTrainers} registered` : ''}</span>
              </div>
            </div>
            <div className="w-12 h-12 rounded-xl bg-staff-info/10 border border-staff-info/25 flex items-center justify-center text-staff-info shrink-0">
              <Dumbbell className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-staff-surface border border-staff-positive/25 rounded-2xl p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-staff-muted">Active Client Assignments</p>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-3xl font-extrabold text-staff-text">{summary?.assignedMembers ?? '—'}</span>
                <span className="text-xs text-staff-positive font-medium">members coached</span>
              </div>
            </div>
            <div className="w-12 h-12 rounded-xl bg-staff-positive/10 border border-staff-positive/25 flex items-center justify-center text-staff-positive shrink-0">
              <Users className="w-6 h-6" />
            </div>
          </div>

          <div className={`bg-staff-surface border rounded-2xl p-5 flex items-center justify-between ${
            hasUnassignedMembers ? 'border-staff-warning/25 bg-staff-warning/10' : 'border-staff-line'
          }`}>
            <div>
              <p className="text-xs font-semibold text-staff-muted">Unassigned Members</p>
              <div className="flex items-baseline gap-2 mt-1">
                <span className={`text-3xl font-extrabold ${hasUnassignedMembers ? 'text-staff-warning' : 'text-staff-text'}`}>
                  {unassignedCount ?? '—'}
                </span>
                <span className="text-xs text-staff-muted font-medium">awaiting trainer</span>
              </div>
            </div>
            <div className={`w-12 h-12 rounded-xl border flex items-center justify-center shrink-0 ${
              hasUnassignedMembers
                ? 'bg-staff-warning/10 border-staff-warning/25 text-staff-warning'
                : 'bg-staff-subtle border-staff-line text-staff-muted'
            }`}>
              <AlertTriangle className="w-6 h-6" />
            </div>
          </div>
        </div>

        {/* Unassigned Warning Banner if applicable */}
        {hasUnassignedMembers && !isError && (
          <div className="p-4 sm:p-5 rounded-2xl bg-staff-warning/10 border border-staff-warning/25 text-staff-warning flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <AlertTriangle className="w-5 h-5 text-staff-warning shrink-0" />
              <div>
                <p className="text-xs sm:text-sm font-bold text-staff-text">
                  {unassignedCount} {unassignedCount === 1 ? 'member is' : 'members are'} currently unassigned
                </p>
                <p className="text-xs text-staff-muted mt-0.5">
                  {availableTrainer ? 'Select a trainer below to assign incoming members.'
                    : summary?.activeTrainers ? 'Clear your search to choose an active trainer.'
                      : 'Add or reactivate a trainer to assign members.'}
                </p>
              </div>
            </div>
            {availableTrainer && (
              <button
                type="button"
                onClick={event => {
                  trainerTrigger.current = event.currentTarget;
                  handleViewTrainer(availableTrainer);
                  setIsAssignModalOpen(true);
                }}
                className="min-h-[44px] px-4 py-2 bg-staff-warning/10 hover:bg-staff-warning/10 text-staff-text text-xs font-bold rounded-xl transition-all flex items-center gap-2 shrink-0 self-start sm:self-auto cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-staff-accent-text"
              >
                <UserPlus className="w-4 h-4" />
                <span>Assign to {availableTrainer.name.split(' ')[0]}</span>
              </button>
            )}
          </div>
        )}

        {/* Search Bar */}
        <div className="bg-staff-surface border border-staff-line rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
          <div className="relative flex-1 max-w-md">
            <label htmlFor="trainer-roster-search" className="sr-only">
              Search trainers by name or email
            </label>
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-staff-muted">
              <Search className="w-4 h-4" />
            </div>
            <input
              id="trainer-roster-search"
              type="search"
              placeholder="Search trainers by name or email..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-staff-subtle border border-staff-line rounded-xl pl-10 pr-4 min-h-[44px] text-xs sm:text-sm text-staff-text placeholder-staff-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-staff-accent-text transition-colors font-sans"
            />
          </div>

          {visibleRoster && <div className="text-xs font-semibold text-staff-muted">
            {trainerList.length} {trainerList.length === 1 ? 'trainer' : 'trainers'} {query ? 'found' : 'registered'}
          </div>}
        </div>

        {/* Error Alert */}
        {isError && (
          <div role="alert" className="p-4 bg-staff-danger/10 border border-staff-danger/25 rounded-2xl text-staff-danger text-sm flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <div>
                <p className="font-semibold text-xs">Failed to load trainer roster</p>
                <p className="text-xs text-staff-danger mt-0.5">
                  {visibleRoster ? 'Showing the last loaded roster and counts.' : accessDenied ? 'Your access to this roster is unavailable.' : 'Try again to load the roster and assignment counts.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => refetch()}
              disabled={isFetching}
              className="min-h-[44px] px-3.5 py-1.5 rounded-xl bg-staff-danger/10 hover:bg-staff-danger/10 text-staff-text text-xs font-bold transition-colors cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {/* Roster Cards Grid */}
        {isLoading ? (
          <div className="py-20 flex flex-col items-center justify-center gap-2 text-staff-muted text-xs">
            <Loader2 className="w-5 h-5 animate-spin text-staff-accent-text" />
            <span>Loading trainer roster...</span>
          </div>
        ) : !visibleRoster ? null : trainerList.length === 0 ? (
          <div className="border border-dashed border-staff-line rounded-2xl p-12 text-center">
            <Dumbbell className="w-10 h-10 text-staff-muted mx-auto mb-2" />
            <h3 className="text-sm font-semibold text-staff-muted">{visibleRoster.data.length ? 'No trainers match your search' : 'No trainers registered in this organization'}</h3>
            <p className="text-xs text-staff-muted mt-1 max-w-sm mx-auto">
              {visibleRoster.data.length ? 'Try a different name or email.' : 'Staff members invited with the Trainer role will appear in this roster.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {trainerList.map((trainer) => (
              <div
                key={trainer.id}
                className="bg-staff-surface border border-staff-line hover:border-staff-line rounded-2xl p-5 transition-all flex flex-col justify-between gap-4 group"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-xl bg-staff-subtle border border-staff-accent-strong flex items-center justify-center text-sm font-bold text-staff-accent-text group-hover:scale-105 transition-transform shrink-0">
                      {trainer.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-staff-text truncate">{trainer.name}</h3>
                      <p className="text-xs text-staff-muted truncate mt-0.5">{trainer.email}</p>
                    </div>
                  </div>
                  <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-staff-accent/35 text-staff-accent-text border border-staff-accent-strong shrink-0">
                    {trainer.status === 'active' ? 'Active' : 'Inactive'}
                  </span>
                </div>

                <div className="pt-3 border-t border-staff-line flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs text-staff-muted font-medium">
                    <Users className="w-4 h-4 text-staff-accent-text" />
                    <span>{trainer.assignedMemberCount} assigned {trainer.assignedMemberCount === 1 ? 'member' : 'members'}</span>
                  </div>

                  <button
                    type="button"
                    onClick={event => { trainerTrigger.current = event.currentTarget; handleViewTrainer(trainer); }}
                    className="min-h-[44px] px-3.5 py-2 bg-staff-subtle hover:bg-staff-accent hover:text-staff-text border border-staff-line hover:border-staff-accent-strong text-staff-text text-xs font-semibold rounded-xl transition-all flex items-center gap-1.5 shadow-sm cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-staff-accent-text"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>View Clients</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {!accessDenied && (
        <TrainerDetailDrawer
          isOpen={isDetailDrawerOpen}
          onClose={() => {
            if (isAssignModalOpen) setIsAssignModalOpen(false);
            else {
              setIsDetailDrawerOpen(false);
              setSelectedTrainerUserId(null);
            }
          }}
          returnFocusRef={trainerTrigger}
          trainer={detailDenied ? null : trainerDetail ?? null}
          isLoading={isLoadingDetail}
          isError={isDetailError}
          onRetry={() => void refetchDetail()}
          onOpenAssignModal={() => setIsAssignModalOpen(true)}
          onAssignmentChange={() => {
            refetch();
            refetchDetail();
          }}
          assignment={isAssignModalOpen && selectedTrainerUserId && trainerDetail?.status === 'active' && !isDetailError && !detailDenied ? (
            <AssignMemberForm key={selectedTrainerUserId}
              onClose={() => setIsAssignModalOpen(false)}
              trainerUserId={selectedTrainerUserId}
              trainerName={trainerDetail?.name || 'Selected trainer'}
              onAssignSuccess={() => { void refetch(); void refetchDetail(); }} />
          ) : undefined}
        />
      )}
    </div>
  );
};
