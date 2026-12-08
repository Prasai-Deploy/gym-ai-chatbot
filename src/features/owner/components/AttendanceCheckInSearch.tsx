import React, { useEffect, useId, useRef, useState } from 'react';
import { Search, UserCheck, AlertCircle, Loader2, CheckCircle2 } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { attendanceApi, type AttendanceMember } from '../../../api/attendanceApi';
import { useCheckInMember } from '../hooks/useOwnerAttendance';

interface AttendanceCheckInSearchProps {
  onCheckInSuccess?: () => void;
}

export const AttendanceCheckInSearch: React.FC<AttendanceCheckInSearchProps> = ({ onCheckInSuccess }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedMember, setSelectedMember] = useState<AttendanceMember | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; message: string } | null>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const candidate = useRef<HTMLButtonElement>(null);
  const confirmationHeading = useRef<HTMLHeadingElement>(null);
  const confirmationId = useId();

  useEffect(() => {
    if (selectedMember) confirmationHeading.current?.focus();
  }, [selectedMember]);

  // Search members from canonical attendance API
  const {
    data: memberResults,
    isLoading: isSearching,
    isError: isSearchError,
    isSuccess: isSearchSuccess,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ['owner', 'members', 'search-attendance', searchTerm],
    queryFn: () => attendanceApi.searchMembers(searchTerm, 6),
    enabled: searchTerm.trim().length >= 2,
    staleTime: 30 * 1000,
  });

  const checkInMutation = useCheckInMember();

  const handleSelectMember = (member: AttendanceMember, trigger: HTMLButtonElement) => {
    candidate.current = trigger;
    if (selectedMember?.id === member.id) confirmationHeading.current?.focus();
    setSelectedMember(member);
    setFeedback(null);
  };

  const handlePerformCheckIn = async (memberToLog: AttendanceMember) => {
    setFeedback(null);
    try {
      await checkInMutation.mutateAsync({
        memberId: memberToLog.id,
      });

      setFeedback({
        type: 'success',
        message: `Successfully checked in ${memberToLog.name}.`,
      });
      setSelectedMember(null);
      setSearchTerm('');
      searchInput.current?.focus();
      if (onCheckInSuccess) onCheckInSuccess();
    } catch (err: any) {
      const msg = err.response?.data?.message || err.message || 'Check-in failed. Please verify member status.';
      setFeedback({
        type: 'error',
        message: msg,
      });
    }
  };

  const members = memberResults || [];

  return (
    <div className="bg-staff-surface border border-staff-line rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
      <div>
        <h2 className="text-base font-bold text-staff-text tracking-tight flex items-center gap-2">
          <UserCheck className="w-5 h-5 text-staff-accent-text" />
          Front Desk Member Check-In
        </h2>
        <p className="text-xs text-staff-muted mt-1">
          Search arriving members by name or email to record a check-in visit.
        </p>
      </div>

      {/* Search Input with 48px touch target */}
      <div className="relative">
        <label htmlFor="member-search-input" className="sr-only">
          Search Member by name or email
        </label>
        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-staff-muted">
          {isSearching ? (
            <Loader2 className="w-5 h-5 text-staff-accent-text animate-spin" />
          ) : (
            <Search className="w-5 h-5" />
          )}
        </div>
        <input
          id="member-search-input"
          ref={searchInput}
          type="search"
          placeholder="Search arriving member by name or email..."
          value={searchTerm}
          onChange={(e) => {
            setSearchTerm(e.target.value);
            setSelectedMember(null);
            if (feedback?.type === 'error') setFeedback(null);
          }}
          className="w-full bg-staff-subtle border border-staff-line rounded-xl pl-11 pr-4 min-h-[48px] text-sm text-staff-text placeholder-staff-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-staff-accent-text transition-all font-sans"
          autoComplete="off"
        />
      </div>

      {searchTerm.trim().length >= 2 && (
        <div className="border border-staff-line bg-staff-subtle rounded-xl overflow-hidden divide-y divide-staff-line max-h-72 overflow-y-auto">
          {isSearchError && (
            <div className="flex flex-wrap items-center justify-between gap-2 p-4 text-xs text-staff-danger">
              <p role="alert">Unable to search for members right now.</p>
              <button
                type="button"
                disabled={isFetching}
                onClick={() => void refetch()}
                className="min-h-11 rounded-lg px-3 font-semibold underline focus-visible:outline focus-visible:outline-staff-danger disabled:opacity-50"
              >
                Retry search
              </button>
            </div>
          )}
          {isSearchSuccess && members.length === 0 && (
            <div className="p-4 text-xs text-staff-muted text-center">
              No matching members found in organization.
            </div>
          )}
          {!isSearchError && members.map((m) => {
            const isSelected = selectedMember?.id === m.id;
            return (
              <button
                key={m.id}
                type="button"
                disabled={checkInMutation.isPending}
                aria-label={[m.name, m.email, m.status].filter(Boolean).join(', ')}
                aria-expanded={isSelected}
                aria-controls={isSelected ? confirmationId : undefined}
                onClick={event => handleSelectMember(m, event.currentTarget)}
                className={`w-full min-h-11 p-3.5 flex items-center justify-between gap-3 text-left transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-staff-accent-text disabled:opacity-50 ${
                  isSelected ? 'bg-staff-accent/35' : 'hover:bg-staff-surface'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0 flex-1">
                  <span aria-hidden="true" className="w-9 h-9 rounded-xl bg-staff-subtle border border-staff-line flex items-center justify-center text-xs font-bold text-staff-accent-text shrink-0">
                    {m.name.charAt(0).toUpperCase()}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-staff-text truncate">{m.name}</span>
                    {m.email && <span className="block text-xs text-staff-muted truncate">{m.email}</span>}
                  </span>
                </span>
                <span className={`shrink-0 text-[10px] uppercase font-bold px-2 py-0.5 rounded-md border ${
                  m.status === 'active'
                    ? 'bg-staff-positive/10 text-staff-positive border-staff-positive/25'
                    : m.status === 'trial'
                    ? 'bg-staff-warning/10 text-staff-warning border-staff-warning/25'
                    : 'bg-staff-subtle text-staff-muted border-staff-line'
                }`}>
                  {m.status}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Selected Member Confirmation Card */}
      {selectedMember && (
        <div id={confirmationId} className="bg-staff-subtle border border-staff-accent-strong rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[10px] uppercase font-bold text-staff-accent-text tracking-wider">
              Selected Member
            </span>
            <h3 ref={confirmationHeading} tabIndex={-1} className="text-sm font-bold text-staff-text truncate mt-0.5">Confirm check-in for {selectedMember.name}</h3>
            <p className="text-xs text-staff-muted truncate">{selectedMember.email}</p>
          </div>
          <div className="flex items-center gap-2 self-end sm:self-auto">
            <button
              type="button"
              disabled={checkInMutation.isPending}
              onClick={() => {
                setSelectedMember(null);
                if (candidate.current?.isConnected) candidate.current.focus();
                else searchInput.current?.focus();
              }}
              className="min-h-[44px] px-3.5 py-2 text-xs font-semibold text-staff-muted hover:text-staff-text transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-staff-accent-text"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => handlePerformCheckIn(selectedMember)}
              disabled={checkInMutation.isPending}
              className="min-h-[44px] px-4 py-2 bg-staff-accent hover:bg-staff-accent disabled:opacity-50 text-staff-text text-xs font-bold rounded-xl transition-all flex items-center gap-2 shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-staff-accent-text cursor-pointer"
            >
              {checkInMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Checking In...</span>
                </>
              ) : (
                <>
                  <UserCheck className="w-4 h-4" />
                  <span>Confirm Check-In</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Feedback Messages */}
      {feedback && (
        <div
          role="alert"
          className={`p-3.5 rounded-xl text-xs sm:text-sm font-medium flex items-center gap-2.5 ${
            feedback.type === 'error'
              ? 'bg-staff-danger/10 border border-staff-danger/25 text-staff-danger'
              : 'bg-staff-positive/10 border border-staff-positive/25 text-staff-positive'
          }`}
        >
          {feedback.type === 'error' ? (
            <AlertCircle className="w-4 h-4 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}
    </div>
  );
};
