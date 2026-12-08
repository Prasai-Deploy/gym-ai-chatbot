import React, { useState } from 'react';
import { Users, LogOut, Clock, Loader2, AlertCircle } from 'lucide-react';
import { TodayAttendanceItem } from '../../../api/attendanceApi';
import { useCheckOutMember } from '../hooks/useOwnerAttendance';

interface ActiveMembersListProps {
  activeSessions: TodayAttendanceItem[];
  timezone: string;
  isLoading: boolean;
  onCheckOutSuccess?: () => void;
}

export const ActiveMembersList: React.FC<ActiveMembersListProps> = ({
  activeSessions,
  timezone,
  isLoading,
  onCheckOutSuccess,
}) => {
  const [checkingOutId, setCheckingOutId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const checkOutMutation = useCheckOutMember();

  const handleCheckOut = async (session: TodayAttendanceItem) => {
    setCheckingOutId(session.id);
    setErrorMsg(null);
    try {
      await checkOutMutation.mutateAsync({
        attendanceId: session.id,
      });
      if (onCheckOutSuccess) onCheckOutSuccess();
    } catch (err: any) {
      const msg = err.response?.data?.message || err.message || 'Failed to check out member.';
      setErrorMsg(msg);
    } finally {
      setCheckingOutId(null);
    }
  };

  const formatTime = (isoString: string) => {
    try {
      return new Date(isoString).toLocaleString(undefined, {
        timeZone: timezone, month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short',
      });
    } catch {
      return 'Recently';
    }
  };

  return (
    <div className="bg-staff-surface border border-staff-line rounded-xl p-5 shadow-sm space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-staff-text tracking-tight flex items-center gap-2">
            <Users className="w-5 h-5 text-staff-positive" />
            Currently Inside Facility
          </h2>
          <p className="text-xs text-staff-muted mt-1">
            Real-time active member sessions with open check-ins.
          </p>
        </div>
        <div className="px-2.5 py-1 bg-staff-positive/10 border border-staff-positive/25 rounded-full text-xs font-semibold text-staff-positive">
          {activeSessions.length} {activeSessions.length === 1 ? 'member' : 'members'} inside
        </div>
      </div>

      {errorMsg && (
        <div role="alert" className="p-3 bg-staff-danger/10 border border-staff-danger/25 text-staff-danger text-xs rounded-lg flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {isLoading ? (
        <div className="flex items-center justify-center py-10 gap-2 text-xs text-staff-muted">
          <Loader2 className="w-4 h-4 text-staff-accent-text animate-spin" />
          Loading active sessions...
        </div>
      ) : activeSessions.length === 0 ? (
        <div className="border border-dashed border-staff-line rounded-lg p-8 text-center">
          <Users className="w-8 h-8 text-staff-muted mx-auto mb-2" />
          <p className="text-sm font-medium text-staff-muted">No active sessions right now</p>
          <p className="text-xs text-staff-muted mt-1">
            Use the search box above to check in arriving members.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-staff-line border border-staff-line rounded-lg overflow-hidden bg-staff-subtle">
          {activeSessions.map((session) => {
            const isProcessing = checkingOutId === session.id;
            return (
              <div
                key={session.id}
                className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-staff-subtle transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-full bg-staff-subtle flex items-center justify-center text-sm font-bold text-staff-accent-text border border-staff-accent-strong shrink-0">
                    {session.name.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-sm font-semibold text-staff-text truncate">{session.name}</h4>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-staff-muted mt-0.5">
                      <span className="flex items-center gap-1">
                        <Clock aria-hidden="true" className="w-3 h-3 shrink-0 text-staff-muted" />
                        <time dateTime={session.checkInTime}>In at {formatTime(session.checkInTime)}</time>
                      </span>
                      {session.locationName && (
                        <>
                          <span className="text-staff-muted">•</span>
                          <span className="truncate text-staff-muted">{session.locationName}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end">
                  <button
                    type="button"
                    onClick={() => handleCheckOut(session)}
                    disabled={isProcessing || checkOutMutation.isPending}
                    className="w-full sm:w-auto min-h-[44px] px-4 py-2 bg-staff-danger/10 hover:bg-staff-danger/10 hover:text-staff-danger border border-staff-danger/25 text-staff-danger text-xs sm:text-sm font-semibold rounded-xl transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-staff-danger"
                  >
                    {isProcessing ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-staff-danger" />
                        <span>Checking out...</span>
                      </>
                    ) : (
                      <>
                        <LogOut className="w-4 h-4 text-staff-danger" />
                        <span>Check Out</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
