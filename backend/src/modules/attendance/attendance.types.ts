export interface AttendanceRecord {
  id: string;
  organization_id: string;
  user_id: string | null;
  member_id?: string | null;
  location_id?: string;
  check_in_time: string;
  check_out_time?: string;
  duration_minutes?: number;
  status: 'active' | 'completed' | 'no_show' | 'cancelled';
  created_at: string;
}

export interface CheckInDTO {
  userId?: string;
  memberId?: string;
  locationId?: string;
}

export interface CheckOutDTO {
  attendanceId: string;
}

export interface TodayAttendanceItem {
  id: string;
  userId: string | null;
  memberId?: string | null;
  name: string;
  email: string;
  avatarUrl: string | null;
  checkInTime: string;
  checkOutTime: string | null;
  status: 'active' | 'completed' | 'no_show' | 'cancelled';
  durationMinutes: number | null;
  locationId: string | null;
  locationName: string | null;
}

export interface AttendanceReportingDay {
  date: string;
  timezone: string;
}

export interface TodayAttendanceActivity extends TodayAttendanceItem {
  checkedInToday: boolean;
  checkedOutToday: boolean;
}

export interface TodayAttendanceOverview {
  reportingDay: AttendanceReportingDay | null;
  totalCheckInsToday: number | null;
  completedVisitsToday: number | null;
  currentlyInsideCount: number;
  activeSessions: TodayAttendanceItem[];
  recentActivity: TodayAttendanceActivity[];
}

export interface AttendanceCheckInTrend {
  reportingDay: AttendanceReportingDay | null;
  days: { date: string; checkIns: number }[];
}
