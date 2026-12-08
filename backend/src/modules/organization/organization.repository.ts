import { supabase as defaultSupabase } from '@database/supabase';
import { workspaceMembershipRole } from '@middleware/rbac.middleware';
import { DatabaseError, ForbiddenError, PublicAppError } from '@errors/AppError';
import { SupabaseClient } from '@supabase/supabase-js';
import {
  Organization,
  OrganizationLocation,
  OrganizationBranding,
  OrganizationStaff,
  OrganizationMember,
  OrganizationInvitation,
  OrganizationAuditLog,
  OrganizationOverview,
  OrganizationAttentionItem,
  MemberQueryOptions,
  MemberListItem,
  PaginatedMembersResult,
  MemberDetailView,
} from './organization.types';

const WORKSPACE_PAGE_SIZE = 100;

async function readAuthorizationRows<Row>(page: (from: number, to: number) =>
  PromiseLike<{ data: Row[] | null; error: unknown }>): Promise<Row[]> {
  const rows: Row[] = [];
  for (let from = 0; ; from += WORKSPACE_PAGE_SIZE) {
    const { data, error } = await page(from, from + WORKSPACE_PAGE_SIZE - 1);
    if (error || !data) throw new ForbiddenError('Unable to verify organization membership');
    rows.push(...data);
    if (data.length < WORKSPACE_PAGE_SIZE) return rows;
  }
}

export class OrganizationRepository {
  constructor(private readonly supabase: SupabaseClient = defaultSupabase) {}

  async getAuthorizationMemberships(userId: string) {
    const [memberships, ownedOrganizations] = await Promise.all([
      readAuthorizationRows<{ organization_id: string; user_id: string; role: string; status: string }>((from, to) =>
        this.supabase.from('organization_members').select('organization_id, user_id, role, status')
          .eq('user_id', userId).order('organization_id').range(from, to)),
      readAuthorizationRows<{ id: string; owner_id: string }>((from, to) =>
        this.supabase.from('organizations').select('id, owner_id')
          .eq('owner_id', userId).order('id').range(from, to)),
    ]);

    return {
      memberships: memberships.filter(member => member.user_id === userId),
      ownedOrganizations: ownedOrganizations.filter(org => org.owner_id === userId),
    };
  }

  async getWorkspaceGymNames(ids: string[]): Promise<Array<Pick<Organization, 'id' | 'name'>>> {
    const gyms: Array<Pick<Organization, 'id' | 'name'>> = [];
    // Keep the filtered request URL within the Data API's limits.
    for (let start = 0; start < ids.length; start += WORKSPACE_PAGE_SIZE) {
      const batch = ids.slice(start, start + WORKSPACE_PAGE_SIZE);
      const { data, error } = await this.supabase.from('organizations').select('id, name').in('id', batch);
      if (error || !data) throw new DatabaseError('Unable to load available gym names');
      gyms.push(...data.filter(gym => batch.includes(gym.id)));
    }
    return gyms;
  }

  async findById(orgId: string): Promise<Organization | null> {
    const { data, error } = await this.supabase
      .from('organizations')
      .select('*')
      .eq('id', orgId)
      .single();

    if (error || !data) return null;
    return data as Organization;
  }

  async getLocations(orgId: string): Promise<OrganizationLocation[]> {
    const { data, error } = await this.supabase
      .from('organization_locations')
      .select('*')
      .eq('organization_id', orgId);

    if (error || !data) return [];
    return data as OrganizationLocation[];
  }

  async getLocationById(orgId: string, locationId: string): Promise<OrganizationLocation | null> {
    const { data, error } = await this.supabase
      .from('organization_locations')
      .select('*')
      .eq('organization_id', orgId)
      .eq('id', locationId)
      .single();

    if (error || !data) return null;
    return data as OrganizationLocation;
  }

  async getBranding(orgId: string): Promise<OrganizationBranding | null> {
    const { data, error } = await this.supabase
      .from('organization_branding')
      .select('*')
      .eq('organization_id', orgId)
      .single();

    if (error || !data) return null;
    return data as OrganizationBranding;
  }

  /**
   * Fetches staff roster from canonical organization_members (where role != 'Member'),
   * falling back to legacy organization_staff if no members are returned.
   */
  async getStaff(orgId: string): Promise<any[]> {
    const { data: memberStaff, error } = await this.supabase
      .from('organization_members')
      .select('*, profiles(id, email, full_name, avatar_url)')
      .eq('organization_id', orgId)
      .neq('role', 'Member');

    if (!error && memberStaff && memberStaff.length > 0) {
      return memberStaff;
    }

    const { data: legacyStaff } = await this.supabase
      .from('organization_staff')
      .select('*')
      .eq('organization_id', orgId);

    return legacyStaff || [];
  }

  async getUserOrganizations(userId: string): Promise<Organization[]> {
    const { data: memberOrgs, error: memberErr } = await this.supabase
      .from('organization_members')
      .select('organization_id, status, role, organizations(*)')
      .eq('user_id', userId);

    const { data: ownedOrgs, error: ownerErr } = await this.supabase
      .from('organizations')
      .select('*')
      .eq('owner_id', userId);

    const orgs: Organization[] = [];
    if (!memberErr && memberOrgs) {
      memberOrgs.forEach((mo: any) => {
        if (mo.status === 'active' && workspaceMembershipRole(mo.role) === 'Organization Owner' && mo.organizations) orgs.push(mo.organizations as Organization);
      });
    }
    if (!ownerErr && ownedOrgs) {
      ownedOrgs.forEach((o: any) => {
        if (!orgs.some((existing) => existing.id === o.id)) {
          orgs.push(o as Organization);
        }
      });
    }
    return orgs;
  }

  async isMember(orgId: string, userId: string): Promise<boolean> {
    const { data: org } = await this.supabase
      .from('organizations')
      .select('owner_id')
      .eq('id', orgId)
      .single();

    if (org?.owner_id === userId) return true;

    const { data: member } = await this.supabase
      .from('organization_members')
      .select('id')
      .eq('organization_id', orgId)
      .eq('user_id', userId)
      .single();

    return !!member;
  }

  async getMember(orgId: string, userId: string): Promise<OrganizationMember | null> {
    const { data, error } = await this.supabase
      .from('organization_members')
      .select('*, profiles(id, email, full_name, avatar_url)')
      .eq('organization_id', orgId)
      .eq('user_id', userId)
      .single();

    if (error || !data) return null;
    return data as OrganizationMember;
  }

  async getMembers(orgId: string): Promise<any[]> {
    const { data, error } = await this.supabase
      .from('organization_members')
      .select('*, profiles(*)')
      .eq('organization_id', orgId);

    if (error || !data) return [];
    return data;
  }

  /**
   * Fetches paginated, searchable, filterable organization members strictly scoped to orgId.
   */
  async getPaginatedMembers(
    orgId: string,
    options: MemberQueryOptions = {}
  ): Promise<PaginatedMembersResult> {
    const page = Math.max(1, Number(options.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(options.limit) || 10));
    const { data, error } = await this.supabase.rpc('read_gym_member_directory', {
      p_organization_id: orgId,
      p_page: page,
      p_limit: limit,
      p_search: options.search?.trim() || null,
      p_status: options.status ?? 'all',
      p_role: options.role?.trim() || null,
    });
    if (error?.code === 'PGRST202') return this.getLegacyMemberPage(orgId, options, page, limit);
    if (error || !data || !Array.isArray(data.items) || data.items.length > limit
        || !Number.isSafeInteger(data.total) || data.total < data.items.length) {
      throw new DatabaseError('Unable to read the member directory');
    }
    return { items: data.items, pagination: { total: data.total, page, limit, totalPages: Math.ceil(data.total / limit) } };
  }

  private async getLegacyMemberPage(
    orgId: string, options: MemberQueryOptions, page: number, limit: number,
  ): Promise<PaginatedMembersResult> {
    const search = options.search?.trim();
    const statusFilter = options.status;
    const roleFilter = options.role?.trim();

    // Fetch candidate memberships before reading any profile data.
    let query = this.supabase
      .from('organization_members')
      .select('*, profiles(id, email, full_name, avatar_url, timezone), location:organization_locations(id, name, organization_id)', { count: 'exact' })
      .eq('organization_id', orgId);

    if (roleFilter && roleFilter !== 'all') {
      query = query.eq('role', roleFilter);
    }

    query = query.order('created_at', { ascending: false }).order('id', { ascending: true });

    const { data: rawMembers, count, error: membersError } = await query.limit(1000);
    if (membersError || !rawMembers || count === null) throw new DatabaseError('Unable to read the member directory');
    if (count > rawMembers.length) {
      throw new PublicAppError('GYM_DIRECTORY_UPGRADE_REQUIRED', 'The full member directory is temporarily unavailable.', 503, true);
    }
    if (rawMembers.length === 0) {
      return {
        items: [],
        pagination: { total: 0, page, limit, totalPages: 0 },
      };
    }

    const userIds = rawMembers.map((m: any) => m.user_id);

    // 3. Batch fetch profiles if not embedded by PostgREST
    const profileMap = new Map<string, any>();
    if (rawMembers.some((member) => !member.profiles) && userIds.length > 0) {
      const { data: profilesData, error: profileError } = await this.supabase
        .from('profiles')
        .select('id, email, full_name, avatar_url, timezone')
        .in('id', userIds);
      if (profileError) throw new DatabaseError('Unable to read gym member profiles');
      if (profilesData) {
        profilesData.forEach((p: any) => profileMap.set(p.id, p));
      }
    }

    // Batch fetch latest attendance check-in for last activity.
    const activityMap = new Map<string, string>();
    if (userIds.length > 0) {
      const { data: attendanceData, error: attendanceError } = await this.supabase
        .from('attendance_logs')
        .select('user_id, check_in_time')
        .eq('organization_id', orgId)
        .in('user_id', userIds)
        .order('check_in_time', { ascending: false });
      if (attendanceError) throw new DatabaseError('Unable to read member attendance');
      if (attendanceData) {
        attendanceData.forEach((a: any) => {
          if (!activityMap.has(a.user_id)) {
            activityMap.set(a.user_id, a.check_in_time);
          }
        });
      }
    }

    // Preserve the existing status buckets using the organization membership row.
    const mappedItems: MemberListItem[] = rawMembers.map((m: any) => {
      const profile = m.profiles ?? profileMap.get(m.user_id);
      const location = m.location?.organization_id === orgId ? m.location : null;

      return {
        id: m.id,
        userId: m.user_id,
        name: profile?.full_name || 'Member',
        email: profile?.email || '',
        avatarUrl: profile?.avatar_url || null,
        role: m.role || 'Member',
        status: m.status === 'active' ? 'active' : 'inactive',
        membershipTier: null,
        isTrial: false,
        trialEndsAt: null,
        joinedAt: m.created_at,
        lastActivityAt: activityMap.get(m.user_id) || null,
        locationId: location?.id || null,
        locationName: location?.name || null,
      };
    });

    const searchText = search?.toLowerCase();
    const filteredItems = mappedItems.filter((item) => {
      const matchesSearch = !searchText ||
        item.name.toLowerCase().includes(searchText) ||
        item.email.toLowerCase().includes(searchText);
      const matchesStatus = !statusFilter || statusFilter === 'all' || item.status === statusFilter;
      return matchesSearch && matchesStatus;
    });

    // 8. Paginate stably
    const total = filteredItems.length;
    const totalPages = Math.ceil(total / limit) || 0;
    const offset = (page - 1) * limit;
    const pagedItems = filteredItems.slice(offset, offset + limit);

    return {
      items: pagedItems,
      pagination: {
        total,
        page,
        limit,
        totalPages,
      },
    };
  }

  /**
   * Fetches detailed, authorized member view strictly scoped to orgId.
   * Never exposes auth secrets, AI memory, or billing secrets.
   */
  async getMemberDetails(orgId: string, memberId: string): Promise<MemberDetailView | null> {
    const { data: member, error } = await this.supabase
      .from('organization_members')
      .select('*, location:organization_locations(id, name)')
      .eq('organization_id', orgId)
      .or(`id.eq.${memberId},user_id.eq.${memberId}`)
      .maybeSingle();

    if (error) throw new DatabaseError('Unable to load member details');
    if (!member) return null;

    const { data: details, error: detailsError } = member.role === 'Member' ? await this.supabase
      .from('gym_member_details').select('name,email,phone,renewal_date')
      .eq('organization_id', orgId).eq('member_id', member.id).maybeSingle() : { data: null, error: null };
    if (detailsError && !['PGRST205', '42P01'].includes(detailsError.code)) {
      throw new DatabaseError('Unable to load member contact details');
    }
    const { data: profile } = member.user_id ? await this.supabase
        .from('profiles')
        .select('id, email, full_name, avatar_url, timezone')
        .eq('id', member.user_id)
        .maybeSingle() : { data: null };

    let fitnessSummary: { level: string | null; primaryGoal: string | null } | null = null;
    const { data: fitnessData } = member.user_id ? await this.supabase
      .from('v2_fitness_profiles')
      .select('level, primary_goal')
      .eq('id', member.user_id)
      .maybeSingle() : { data: null };

    if (fitnessData) {
      fitnessSummary = {
        level: fitnessData.level || null,
        primaryGoal: fitnessData.primary_goal || null,
      };
    } else if (member.user_id) {
      const { data: legacyFitness } = await this.supabase
        .from('fitness_profiles')
        .select('level, primary_goal')
        .eq('id', member.user_id)
        .maybeSingle();
      if (legacyFitness) {
        fitnessSummary = {
          level: legacyFitness.level || null,
          primaryGoal: legacyFitness.primary_goal || null,
        };
      }
    }

    const attendance = this.supabase
      .from('attendance_logs')
      .select('check_in_time', { count: 'exact' })
      .eq('organization_id', orgId);
    if (member.user_id) attendance.eq('user_id', member.user_id);
    else attendance.eq('member_id', member.id);
    const { data: attendances, count: totalCheckIns, error: attendanceError } = await attendance
      .order('check_in_time', { ascending: false }).limit(1);
    if (attendanceError) throw new DatabaseError('Unable to load member attendance');

    const lastCheckInAt = attendances?.[0]?.check_in_time || null;

    const status = member.status === 'active' ? 'active' : 'inactive';

    return {
      id: member.id,
      userId: member.user_id,
      organizationId: member.organization_id,
      name: details?.name || profile?.full_name || 'Member',
      email: (details ? details.email : profile?.email) || '',
      phone: details?.phone ?? null,
      renewalDate: details?.renewal_date ?? null,
      avatarUrl: profile?.avatar_url || null,
      timezone: profile?.timezone || 'UTC',
      role: member.role || 'Member',
      status,
      joinedAt: member.created_at,
      locationId: member.location_id || null,
      locationName: member.location?.name || null,
      membership: {
        status,
        tier: null,
        isTrial: false,
        trialStartedAt: null,
        trialEndsAt: null,
        currentPeriodEnd: null,
      },
      fitnessSummary,
      activitySummary: {
        lastCheckInAt,
        totalCheckIns: totalCheckIns || (attendances ? attendances.length : 0),
      },
    };
  }


  async upsertMember(member: {
    organization_id: string;
    user_id: string;
    role: string;
    location_id?: string;
    status?: string;
  }): Promise<OrganizationMember | null> {
    const { data, error } = await this.supabase
      .from('organization_members')
      .upsert(
        {
          organization_id: member.organization_id,
          user_id: member.user_id,
          role: member.role,
          location_id: member.location_id,
          status: member.status || 'active',
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'organization_id,user_id' }
      )
      .select()
      .single();

    if (error || !data) return null;
    return data as OrganizationMember;
  }

  async updateMemberRole(orgId: string, userId: string, role: string, locationId?: string): Promise<void> {
    const updatePayload: any = { role, updated_at: new Date().toISOString() };
    if (locationId !== undefined) {
      updatePayload.location_id = locationId;
    }

    const { error } = await this.supabase
      .from('organization_members')
      .update(updatePayload)
      .eq('organization_id', orgId)
      .eq('user_id', userId);

    if (error) throw error;
  }

  async createInvitation(invitation: {
    organization_id: string;
    email: string;
    role_key: string;
    token: string;
    location_id?: string;
    invited_by: string;
    expires_at: string;
  }): Promise<OrganizationInvitation | null> {
    const { data, error } = await this.supabase
      .from('organization_invitations')
      .insert({
        organization_id: invitation.organization_id,
        email: invitation.email.toLowerCase().trim(),
        role_key: invitation.role_key,
        token: invitation.token,
        location_id: invitation.location_id,
        invited_by: invitation.invited_by,
        expires_at: invitation.expires_at,
        status: 'pending',
      })
      .select()
      .single();

    if (error || !data) return null;
    return data as OrganizationInvitation;
  }

  async findInvitationByToken(token: string): Promise<OrganizationInvitation | null> {
    const { data, error } = await this.supabase
      .from('organization_invitations')
      .select('*')
      .eq('token', token)
      .single();

    if (error || !data) return null;
    return data as OrganizationInvitation;
  }

  async updateInvitationStatus(
    id: string,
    status: 'pending' | 'accepted' | 'expired' | 'revoked'
  ): Promise<void> {
    const { error } = await this.supabase
      .from('organization_invitations')
      .update({ status })
      .eq('id', id);

    if (error) throw error;
  }

  async logAudit(log: Partial<OrganizationAuditLog>): Promise<void> {
    await this.supabase.from('organization_audit_logs').insert([log]);
  }

  /**
   * Computes a canonical, real-time overview for the organization without mock data.
   */
  async getOverview(orgId: string): Promise<OrganizationOverview | null> {
    const organization = await this.findById(orgId);
    if (!organization) return null;

    const todayStart = new Date().toISOString().split('T')[0] + 'T00:00:00.000Z';

    const [locations, branding, staff, membersRes, todayAttendanceRes, activeAttendanceRes] = await Promise.all([
      this.getLocations(orgId),
      this.getBranding(orgId),
      this.getStaff(orgId),
      this.supabase.from('organization_members').select('id', { count: 'exact', head: true }).eq('organization_id', orgId).eq('role', 'Member'),
      this.supabase.from('attendance_logs').select('id', { count: 'exact', head: true }).eq('organization_id', orgId).gte('check_in_time', todayStart),
      this.supabase.from('attendance_logs').select('id', { count: 'exact', head: true }).eq('organization_id', orgId).eq('status', 'active'),
    ]);

    if (membersRes.error || typeof membersRes.count !== 'number') {
      throw new DatabaseError('Unable to count gym members');
    }
    const totalMembers = membersRes.count;
    const todayCheckIns = todayAttendanceRes.count ?? 0;
    const currentlyInFacility = activeAttendanceRes.count ?? 0;

    const attentionItems: OrganizationAttentionItem[] = [];

    if (locations.length === 0) {
      attentionItems.push({
        id: 'no-locations',
        level: 'warning',
        title: 'No Gym Locations Configured',
        description: 'Attendance uses the gym-wide workspace until a physical location is configured.',
      });
    }

    if (staff.length === 0) {
      attentionItems.push({
        id: 'no-staff',
        level: 'info',
        title: 'Staff Roster Empty',
        description: 'Invite gym managers, trainers, and front desk operators to help run the facility.',
        actionLabel: 'Invite Staff',
        actionPath: '/owner/staff',
      });
    }

    if (totalMembers === 0) {
      attentionItems.push({
        id: 'no-members',
        level: 'info',
        title: 'No Enrolled Members Yet',
        description: 'New members who join your organization will be tracked in real-time here.',
      });
    }

    return {
      organization,
      locations,
      branding,
      staff,
      metrics: {
        totalMembers,
        activeStaffCount: staff.length,
        totalLocations: locations.length,
        todayCheckIns,
        currentlyInFacility,
      },
      attentionItems,
    };
  }
}

