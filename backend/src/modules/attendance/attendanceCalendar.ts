import { calendarDate } from '../../shared/time/calendarDay';
import type { AttendanceReportingDay } from './attendance.types';

export function resolveAttendanceDay(
  locations: { id: string; is_primary: boolean; timezone?: string | null }[],
  brandingTimezone: string | null | undefined,
  now = new Date(),
): AttendanceReportingDay | null {
  const candidates = locations.filter(location => location.is_primary)
    .sort((first, second) => first.id.localeCompare(second.id))
    .map(location => location.timezone);
  for (const candidate of [...candidates, brandingTimezone]) {
    const timezone = candidate?.trim();
    if (!timezone) continue;
    try {
      return { date: calendarDate(timezone, now), timezone };
    } catch {
      // Allow the organization setting to supply the calendar for legacy locations.
    }
  }
  return null;
}
