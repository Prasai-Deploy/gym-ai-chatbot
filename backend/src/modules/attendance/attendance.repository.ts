import { supabaseAdmin } from '@database/supabase';
import { SupabaseClient } from '@supabase/supabase-js';
import { ConflictError, DatabaseError, ForbiddenError, PublicAppError } from '@errors/AppError';
import { AttendanceRecord, TodayAttendanceOverview, TodayAttendanceItem } from './attendance.types';

type AttendanceLog = AttendanceRecord & { location?: { name: string } | null };

export class AttendanceRepository {
  constructor(private readonly supabase: SupabaseClient = supabaseAdmin) {}

  async checkInMember(orgId: string, memberId: string | null, userId: string | null, locationId: string | null) {
    const { data, error } = await this.supabase.rpc('check_in_gym_member', {
      p_org: orgId, p_member: memberId, p_user: userId, p_location: locationId,
    });
    if (error?.code === 'PGRST202' && memberId) {
      throw new PublicAppError('GYM_ONBOARDING_UPGRADE_REQUIRED', 'Member check-in is unavailable while the database is upgraded.', 503, true);
    }
    if (error?.code === 'P0002' || error?.code === 'PGRST202') return null;
    if (error?.code === '23505') throw new ConflictError('Member already has an active check-in.');
    if (error?.code === '42501') throw new ForbiddenError('Attendance location does not belong to this organization');
    if (error || !data) throw new DatabaseError('Unable to record attendance check-in');
    return data as AttendanceRecord;
  }

  async createCheckIn(record: {
    organization_id: string;
    user_id: string;
    location_id?: string;
    check_in_time: string;
    status: 'active' | 'completed';
  }): Promise<AttendanceRecord | null> {
    const { data, error } = await this.supabase
      .from('attendance_logs')
      .insert([record])
      .select()
      .single();

    if (error || !data) return null;
    return data as AttendanceRecord;
  }

  async findActiveCheckIn(orgId: string, userId: string): Promise<AttendanceRecord | null> {
    const { data, error } = await this.supabase
      .from('attendance_logs')
      .select('*')
      .eq('organization_id', orgId)
      .eq('user_id', userId)
      .eq('status', 'active')
      .order('check_in_time', { ascending: false })
      .limit(1)
      .single();

    if (error || !data) return null;
    return data as AttendanceRecord;
  }

  async findById(orgId: string, attendanceId: string): Promise<AttendanceRecord | null> {
    const { data, error } = await this.supabase
      .from('attendance_logs')
      .select('*')
      .eq('organization_id', orgId)
      .eq('id', attendanceId)
      .maybeSingle();

    if (error || !data) return null;
    return data as AttendanceRecord;
  }

  async checkOut(orgId: string, attendanceId: string, checkOutTime: string, durationMinutes?: number): Promise<AttendanceRecord | null> {
    const { data, error } = await this.supabase
      .from('attendance_logs')
      .update({
        status: 'completed',
        check_out_time: checkOutTime,
        duration_minutes: durationMinutes,
      })
      .eq('organization_id', orgId)
      .eq('id', attendanceId)
      .eq('status', 'active')
      .select()
      .maybeSingle();

    if (error) throw new DatabaseError('Unable to record attendance check-out');
    return data as AttendanceRecord | null;
  }

  async getTodayOverview(orgId: string): Promise<TodayAttendanceOverview> {
    const todayStart = new Date().toISOString().split('T')[0] + 'T00:00:00.000Z';

    const [total, recent, active] = await Promise.all([
      this.supabase.from('attendance_logs').select('id', { count: 'exact', head: true })
        .eq('organization_id', orgId).gte('check_in_time', todayStart),
      this.todayVisits(orgId, todayStart).limit(30),
      this.readActiveVisits(orgId, todayStart),
    ]);
    if (total.error || total.count === null || recent.error) throw new DatabaseError('Unable to load today’s attendance');
    const latest = (recent.data ?? []) as AttendanceLog[];
    const unique = new Map([...latest, ...active].map(visit => [visit.id, visit]));
    const mapped = new Map((await this.mapLogs(orgId, [...unique.values()])).map(visit => [visit.id, visit]));

    return {
      totalCheckInsToday: total.count,
      currentlyInsideCount: active.length,
      activeSessions: active.flatMap(visit => mapped.get(visit.id) ?? []),
      recentActivity: latest.flatMap(visit => mapped.get(visit.id) ?? []),
    };
  }

  private todayVisits(orgId: string, todayStart: string) {
    return this.supabase.from('attendance_logs').select('*, location:organization_locations(name)')
      .eq('organization_id', orgId).gte('check_in_time', todayStart)
      .order('check_in_time', { ascending: false }).order('id', { ascending: false });
  }

  private async readActiveVisits(orgId: string, todayStart: string) {
    const active: AttendanceLog[] = [];
    const pageSize = 500;
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await this.todayVisits(orgId, todayStart)
        .eq('status', 'active').range(offset, offset + pageSize - 1);
      if (error || !data) throw new DatabaseError('Unable to load active attendance sessions');
      active.push(...data as AttendanceLog[]);
      if (data.length < pageSize) return active;
    }
  }

  async getOrganizationHistory(orgId: string, limit = 50): Promise<TodayAttendanceItem[]> {
    const { data: logs, error } = await this.supabase
      .from('attendance_logs')
      .select('*, location:organization_locations(name)')
      .eq('organization_id', orgId)
      .order('check_in_time', { ascending: false })
      .limit(limit);

    if (error) throw new DatabaseError('Unable to load gym attendance history');
    return this.mapLogs(orgId, (logs ?? []) as AttendanceLog[]);
  }

  private async mapLogs(orgId: string, logs: AttendanceLog[]): Promise<TodayAttendanceItem[]> {
    const userIds = [...new Set(logs.flatMap(log => log.user_id ? [log.user_id] : []))];
    const memberIds = [...new Set(logs.flatMap(log => log.member_id ? [log.member_id] : []))];
    const profiles = new Map<string, { full_name: string | null; email: string | null; avatar_url: string | null }>();
    const members = new Map<string, { name: string; email: string | null }>();
    for (let i = 0; i < userIds.length; i += 100) {
      const rows = await this.supabase.from('profiles').select('id,email,full_name,avatar_url').in('id', userIds.slice(i, i + 100));
      if (rows.error) throw new DatabaseError('Unable to load attendance profiles');
      rows.data.forEach(profile => profiles.set(profile.id, profile));
    }
    for (let i = 0; i < memberIds.length; i += 100) {
      const rows = await this.supabase.from('gym_member_details').select('member_id,name,email')
        .eq('organization_id', orgId).in('member_id', memberIds.slice(i, i + 100));
      if (rows.error) throw new DatabaseError('Unable to load attendance member names');
      rows.data.forEach(member => members.set(member.member_id, member));
    }
    return logs.map(log => {
      const profile = log.user_id ? profiles.get(log.user_id) : undefined;
      const member = log.member_id ? members.get(log.member_id) : undefined;
      return {
        id: log.id,
        userId: log.user_id,
        memberId: log.member_id ?? null,
        name: member?.name || profile?.full_name || 'Member',
        email: (member ? member.email : profile?.email) || '',
        avatarUrl: profile?.avatar_url || null,
        checkInTime: log.check_in_time,
        checkOutTime: log.check_out_time || null,
        status: log.status,
        durationMinutes: log.duration_minutes ?? null,
        locationId: log.location_id || null,
        locationName: log.location?.name || null,
      };
    });
  }

  async getHistory(orgId: string, userId: string, limit = 50): Promise<AttendanceRecord[]> {
    const { data, error } = await this.supabase
      .from('attendance_logs')
      .select('*')
      .eq('organization_id', orgId)
      .eq('user_id', userId)
      .order('check_in_time', { ascending: false })
      .limit(limit);

    if (error) throw new DatabaseError('Unable to load attendance history');
    if (!data) return [];
    return data as AttendanceRecord[];
  }

  async getMemberHistory(orgId: string, memberId: string, limit: number): Promise<TodayAttendanceItem[]> {
    const { data, error } = await this.supabase.from('attendance_logs')
      .select('*, location:organization_locations(name)')
      .eq('organization_id', orgId).eq('member_id', memberId)
      .order('check_in_time', { ascending: false }).limit(limit);
    if (error) throw new DatabaseError('Unable to load member attendance history');
    return this.mapLogs(orgId, (data ?? []) as AttendanceLog[]);
  }

  async isUserInOrg(orgId: string, userId: string): Promise<boolean> {
    const { data: member } = await this.supabase
      .from('organization_members')
      .select('id')
      .eq('organization_id', orgId)
      .eq('user_id', userId)
      .single();

    if (member) return true;

    // Check profiles.organization_id fallback
    const { data: profile } = await this.supabase
      .from('profiles')
      .select('id')
      .eq('organization_id', orgId)
      .eq('id', userId)
      .single();

    return !!profile;
  }

  async isLocationInOrg(orgId: string, locationId: string): Promise<boolean> {
    const { data, error } = await this.supabase
      .from('organization_locations')
      .select('id')
      .eq('organization_id', orgId)
      .eq('id', locationId)
      .maybeSingle();

    if (error) throw new DatabaseError('Unable to verify attendance location');
    return data !== null;
  }

  async searchMembers(orgId: string, query: string, limit = 10): Promise<{ id: string; userId: string | null; name: string; email: string; avatarUrl: string | null; status: string }[]> {
    const directory = await this.supabase.rpc('read_gym_member_directory', {
      p_organization_id: orgId, p_page: 1, p_limit: limit, p_search: query || null, p_status: 'all', p_role: 'Member',
    });
    if (!directory.error) return directory.data.items;
    if (directory.error.code !== 'PGRST202') throw new DatabaseError('Unable to search gym members');
    const { data: members, error } = await this.supabase
      .from('organization_members')
      .select('id, user_id, status, role')
      .eq('organization_id', orgId)
      .limit(limit * 2);

    if (error || !members || members.length === 0) return [];

    const userIds = members.map((m: any) => m.user_id);
    const { data: profiles } = await this.supabase
      .from('profiles')
      .select('id, full_name, email, avatar_url')
      .in('id', userIds);

    const profileMap = new Map<string, any>();
    if (profiles) {
      profiles.forEach((p: any) => profileMap.set(p.id, p));
    }

    const q = query.toLowerCase();
    const results: any[] = [];

    for (const m of members) {
      const p = profileMap.get(m.user_id);
      const name = p?.full_name || 'Member';
      const email = p?.email || '';

      if (name.toLowerCase().includes(q) || email.toLowerCase().includes(q)) {
        results.push({
          id: m.id,
          userId: m.user_id,
          name,
          email,
          avatarUrl: p?.avatar_url || null,
          status: m.status || 'active',
        });
        if (results.length >= limit) break;
      }
    }

    return results;
  }
}
