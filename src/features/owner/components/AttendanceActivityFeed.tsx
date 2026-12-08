import React from 'react';
import { History, ArrowDownRight, ArrowUpRight, Clock, MapPin } from 'lucide-react';
import type { TodayAttendanceActivity } from '../../../api/attendanceApi';

interface AttendanceActivityFeedProps {
  activity: TodayAttendanceActivity[];
  timezone: string;
  isLoading: boolean;
}

export const AttendanceActivityFeed: React.FC<AttendanceActivityFeedProps> = ({
  activity,
  timezone,
  isLoading,
}) => {
  const formatTime = (isoString: string) => {
    try {
      return new Date(isoString).toLocaleTimeString(undefined, { timeZone: timezone, hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  };

  return (
    <div className="bg-staff-surface border border-staff-line rounded-xl p-5 shadow-sm space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-staff-text tracking-tight flex items-center gap-2">
            <History className="w-5 h-5 text-staff-info" />
            Today's Attendance Activity
          </h2>
          <p className="text-xs text-staff-muted mt-1">
            Recent check-ins and checkouts · {timezone}
          </p>
        </div>
        <span className="text-xs text-staff-muted font-mono">
          {activity.length} records
        </span>
      </div>

      {isLoading ? (
        <div className="text-center py-8 text-xs text-staff-muted">Loading activity feed...</div>
      ) : activity.length === 0 ? (
        <div className="border border-dashed border-staff-line rounded-lg p-8 text-center text-xs text-staff-muted">
          No attendance recorded today.
        </div>
      ) : (
        <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
          {activity.map((item) => {
            const isCompleted = item.status === 'completed';
            return (
              <div
                key={item.id}
                className="p-3 bg-staff-subtle border border-staff-line rounded-lg flex items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 ${
                      isCompleted
                        ? 'bg-staff-subtle text-staff-muted border border-staff-line'
                        : 'bg-staff-positive/10 text-staff-positive border border-staff-positive/25'
                    }`}
                  >
                    {isCompleted ? (
                      <ArrowUpRight className="w-4 h-4 text-staff-muted" />
                    ) : (
                      <ArrowDownRight className="w-4 h-4 text-staff-positive" />
                    )}
                  </div>
                  <div className="min-w-0 truncate">
                    <p className="text-staff-text font-medium truncate">{item.name}</p>
                    <div className="flex items-center gap-2 text-[11px] text-staff-muted mt-0.5">
                      {item.checkedInToday && <time dateTime={item.checkInTime}>In {formatTime(item.checkInTime)}</time>}
                      {item.checkedOutToday && item.checkOutTime && (
                        <>
                          {item.checkedInToday && <span aria-hidden="true">•</span>}
                          <time dateTime={item.checkOutTime}>Out {formatTime(item.checkOutTime)}</time>
                          {item.durationMinutes !== null && (
                            <span className="text-staff-muted">({item.durationMinutes}m)</span>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {item.locationName && (
                    <span className="hidden md:inline-flex items-center gap-1 text-[11px] text-staff-muted bg-staff-subtle px-2 py-0.5 rounded">
                      <MapPin className="w-3 h-3 text-staff-muted" />
                      {item.locationName}
                    </span>
                  )}
                  <span
                    className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded ${
                      isCompleted
                        ? 'bg-staff-subtle text-staff-muted border border-staff-line'
                        : 'bg-staff-positive/10 text-staff-positive border border-staff-positive/25'
                    }`}
                  >
                    {item.status === 'active' ? 'Active Inside' : item.status === 'no_show' ? 'No show' : item.status}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
