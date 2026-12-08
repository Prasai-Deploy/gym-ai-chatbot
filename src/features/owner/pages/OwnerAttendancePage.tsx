import React from 'react';
import { UserCheck, Users, Clock, AlertTriangle, RefreshCw } from 'lucide-react';
import { useTodayAttendance } from '../hooks/useOwnerAttendance';
import { AttendanceCheckInSearch } from '../components/AttendanceCheckInSearch';
import { ActiveMembersList } from '../components/ActiveMembersList';
import { AttendanceActivityFeed } from '../components/AttendanceActivityFeed';

export const OwnerAttendancePage: React.FC = () => {
  const { data: attendanceData, isLoading, error, refetch, isFetching } = useTodayAttendance();

  const activeSessions = attendanceData?.activeSessions || [];
  const recentActivity = attendanceData?.recentActivity || [];
  const reportingDay = attendanceData?.reportingDay;
  const totalCheckInsToday = attendanceData?.totalCheckInsToday;
  const currentlyInsideCount = attendanceData?.currentlyInsideCount ?? 0;
  const completedVisits = attendanceData?.completedVisitsToday;

  return (
    <div className="min-w-0">

      {/* 3. Main Attendance Desk Container */}
      <main className="staff-page space-y-6">
        {/* Page Title & Refresh Control */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="staff-page-heading">
              Attendance & Front Desk
            </h1>
            <p className="mt-2 text-sm text-staff-muted">
              Attendance updates after check-in and checkout. Use Refresh Activity to reload the desk.
            </p>
            {reportingDay && <p className="mt-1 text-sm text-staff-muted">Reporting timezone · {reportingDay.timezone}</p>}
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => refetch()}
              disabled={isFetching}
              className="min-h-[44px] px-4 py-2 bg-staff-surface hover:bg-staff-subtle border border-staff-line text-staff-muted text-xs font-semibold rounded-xl transition-colors flex items-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-staff-accent-text cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin text-staff-accent-text' : ''}`} />
              <span>{isFetching ? 'Refreshing...' : 'Refresh Activity'}</span>
            </button>
          </div>
        </div>

        {isLoading && <p role="status" className="text-sm text-staff-muted">Loading attendance activity…</p>}
        {attendanceData && !reportingDay && <p role="status" className="text-sm text-staff-muted">
          Daily attendance is unavailable until a gym reporting timezone is set. Open sessions are still available for checkout.
        </p>}
        {attendanceData && <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="bg-staff-surface border border-staff-positive/25 rounded-2xl p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-staff-muted">Currently Inside Gym</p>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-3xl font-extrabold text-staff-text">{currentlyInsideCount}</span>
                <span className="text-xs text-staff-positive font-medium">active sessions</span>
              </div>
            </div>
            <div className="w-12 h-12 rounded-xl bg-staff-positive/10 border border-staff-positive/25 flex items-center justify-center text-staff-positive shrink-0">
              <Users className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-staff-surface border border-staff-accent-strong rounded-2xl p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-staff-muted">Total Check-Ins Today</p>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-3xl font-extrabold text-staff-text">{totalCheckInsToday ?? '—'}</span>
                <span className="text-xs text-staff-accent-text font-medium">visits logged</span>
              </div>
            </div>
            <div className="w-12 h-12 rounded-xl bg-staff-accent/35 border border-staff-accent-strong flex items-center justify-center text-staff-accent-text shrink-0">
              <UserCheck className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-staff-surface border border-staff-info/25 rounded-2xl p-5 flex items-center justify-between sm:col-span-2 lg:col-span-1">
            <div>
              <p className="text-xs font-semibold text-staff-muted">Completed Visits Today</p>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-3xl font-extrabold text-staff-text">{completedVisits ?? '—'}</span>
                <span className="text-xs text-staff-info font-medium">checked out</span>
              </div>
            </div>
            <div className="w-12 h-12 rounded-xl bg-staff-info/10 border border-staff-info/25 flex items-center justify-center text-staff-info shrink-0">
              <Clock className="w-6 h-6" />
            </div>
          </div>
        </div>}

        {/* Error Notification */}
        {error && (
          <div role="alert" className="p-4 bg-staff-danger/10 border border-staff-danger/25 rounded-2xl text-staff-danger text-sm flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <div>
                <p className="font-semibold text-xs">Failed to load attendance operations</p>
              <p className="text-xs text-staff-danger mt-0.5">{attendanceData
                ? 'Showing the last loaded activity. Refresh before relying on these counts.'
                : 'Try again to load today’s attendance.'}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => refetch()}
              className="min-h-[44px] px-3.5 py-1.5 rounded-xl bg-staff-danger/10 hover:bg-staff-danger/10 text-staff-text text-xs font-bold transition-colors cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {/* Core Front Desk Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Member Check-In & Search */}
          <div className="lg:col-span-5 space-y-6">
            <AttendanceCheckInSearch onCheckInSuccess={() => refetch()} />
          </div>

          {/* Right Column: Currently Inside & Recent Activity */}
          {attendanceData && <div className="lg:col-span-7 space-y-6">
            <ActiveMembersList
              activeSessions={activeSessions}
              timezone={reportingDay?.timezone ?? 'UTC'}
              isLoading={isLoading}
              onCheckOutSuccess={() => refetch()}
            />

            {reportingDay && <AttendanceActivityFeed
              activity={recentActivity}
              timezone={reportingDay.timezone}
              isLoading={isLoading}
            />}
          </div>}
        </div>
      </main>
    </div>
  );
};
