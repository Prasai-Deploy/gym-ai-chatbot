import { supabase as defaultSupabase } from '@database/supabase';
import { SupabaseClient } from '@supabase/supabase-js';
import { ConflictError, DatabaseError, ForbiddenError, PublicAppError } from '@errors/AppError';
import {
  TrainerListItem,
  TrainerDetailView,
  TrainerAssignedMember,
  TrainerMemberAssignmentRecord,
} from './trainer.types';

export class TrainerRepository {
  constructor(private readonly supabase: SupabaseClient = defaultSupabase) {}

  private async readPages<Row>(
    read: (from: number, to: number) => PromiseLike<{ data: Row[] | null; error: unknown }>,
    message: string,
  ): Promise<Row[]> {
    const rows: Row[] = [];
    const pageSize = 500;
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await read(offset, offset + pageSize - 1);
      if (error || !data) throw new DatabaseError(message);
      rows.push(...data);
      if (data.length < pageSize) return rows;
    }
  }

  async assignGymMember(orgId: string, trainerId: string, memberId?: string, legacyUserId?: string) {
    const { data, error } = await this.supabase.rpc('assign_gym_member_trainer', {
      p_org: orgId, p_trainer: trainerId, p_member: memberId ?? null, p_user: legacyUserId ?? null,
    });
    if (error?.code === 'PGRST202' && !memberId) return null;
    if (error?.code === 'PGRST202') {
      throw new PublicAppError('GYM_ONBOARDING_UPGRADE_REQUIRED', 'Trainer assignments are unavailable while the database is upgraded.', 503, true);
    }
    if (error?.code === '23505') throw new ConflictError('Member is already actively assigned to this trainer');
    if (error?.code === 'P0002' || error?.code === '42501') throw new ForbiddenError('Member or trainer is unavailable in this gym.');
    if (error || !data) throw new DatabaseError('Unable to assign the trainer.');
    return data as TrainerMemberAssignmentRecord;
  }

  /**
   * Retrieves all trainers for an organization with their active assigned member counts
   */
  async getRoster(orgId: string) {
    const [trainers, members] = await Promise.all([
      this.readPages((from, to) => this.supabase.from('organization_members')
        .select('id, user_id, role, status, created_at, location_id, location:organization_locations(name)')
        .eq('organization_id', orgId).eq('role', 'Trainer').order('id').range(from, to), 'Unable to load trainers'),
      this.readPages((from, to) => this.supabase.from('organization_members').select('id, user_id')
        .eq('organization_id', orgId).eq('role', 'Member').eq('status', 'active').order('id').range(from, to),
      'Unable to load active gym members'),
    ]);
    const activeTrainers = new Set(trainers.filter(trainer => trainer.status === 'active').map(trainer => trainer.user_id));
    const assignments = activeTrainers.size ? await this.readPages((from, to) => this.supabase.from('trainer_member_assignments')
      .select('id, trainer_user_id, member_id, member_user_id').eq('organization_id', orgId)
      .eq('status', 'active').order('id').range(from, to), 'Unable to load trainer assignment counts') : [];

    const memberIds = new Set(members.map(member => member.id));
    const linkedIds = new Map(members.filter(member => member.user_id).map(member => [member.user_id, member.id]));
    const assignedMembers = new Set<string>();
    const assignmentsByTrainer = new Map<string, Set<string>>();
    for (const assignment of assignments) {
      const memberId = assignment.member_id ?? linkedIds.get(assignment.member_user_id);
      if (!memberId || !memberIds.has(memberId) || !activeTrainers.has(assignment.trainer_user_id)) continue;
      let assigned = assignmentsByTrainer.get(assignment.trainer_user_id);
      if (!assigned) assignmentsByTrainer.set(assignment.trainer_user_id, assigned = new Set());
      assigned.add(memberId);
      assignedMembers.add(memberId);
    }

    const profileMap = new Map<string, { full_name: string | null; email: string | null; avatar_url: string | null }>();
    const userIds = trainers.map(trainer => trainer.user_id);
    for (let offset = 0; offset < userIds.length; offset += 100) {
      const { data, error } = await this.supabase.from('profiles').select('id, full_name, email, avatar_url')
        .in('id', userIds.slice(offset, offset + 100));
      if (error || !data) throw new DatabaseError('Unable to load trainer profiles');
      data.forEach(profile => profileMap.set(profile.id, profile));
    }

    const list = trainers.map((m): TrainerListItem => {
      const profile = profileMap.get(m.user_id);
      return {
        id: m.id,
        userId: m.user_id,
        name: profile?.full_name || 'Personal Trainer',
        email: profile?.email || '',
        avatarUrl: profile?.avatar_url || null,
        role: m.role,
        status: m.status || 'inactive',
        joinedAt: m.created_at,
        assignedMemberCount: assignmentsByTrainer.get(m.user_id)?.size ?? 0,
        locationId: m.location_id || null,
        locationName: (m as any).location?.name || null,
      };
    });
    return { trainers: list, activeTrainers: activeTrainers.size,
      assignedMembers: assignedMembers.size, unassignedMembers: memberIds.size - assignedMembers.size };
  }

  /**
   * Retrieves single trainer details along with assigned active members
   */
  async getTrainerDetail(orgId: string, trainerUserId: string): Promise<TrainerDetailView | null> {
    const { data: member, error } = await this.supabase
      .from('organization_members')
      .select('id, user_id, organization_id, role, status, created_at, location_id, location:organization_locations(name)')
      .eq('organization_id', orgId)
      .eq('user_id', trainerUserId)
      .eq('role', 'Trainer')
      .maybeSingle();

    if (error) throw new DatabaseError('Unable to load trainer details');
    if (!member) return null;

    // Fetch trainer profile
    const { data: profile, error: profileError } = await this.supabase
      .from('profiles')
      .select('id, full_name, email, avatar_url')
      .eq('id', trainerUserId)
      .maybeSingle();
    if (profileError) throw new DatabaseError('Unable to load the trainer profile');

    const roster = await this.supabase.rpc('read_gym_trainer_roster', { p_org: orgId, p_trainer: trainerUserId });
    if ((roster.error && roster.error.code !== 'PGRST202') || (!roster.error && !Array.isArray(roster.data))) {
      throw new DatabaseError('Unable to load trainer assignments');
    }
    const assignedMembers = roster.error ? await this.readLegacyRoster(orgId, trainerUserId) : roster.data as TrainerAssignedMember[];

    return {
      id: member.id,
      userId: member.user_id,
      organizationId: member.organization_id,
      name: profile?.full_name || 'Personal Trainer',
      email: profile?.email || '',
      avatarUrl: profile?.avatar_url || null,
      role: member.role,
      status: member.status || 'inactive',
      joinedAt: member.created_at,
      assignedMemberCount: assignedMembers.length,
      locationId: member.location_id || null,
      locationName: (member as any).location?.name || null,
      assignedMembers,
    };
  }

  private async readLegacyRoster(orgId: string, trainerUserId: string): Promise<TrainerAssignedMember[]> {
    const { data: assignments, error: assignmentError } = await this.supabase
      .from('trainer_member_assignments')
      .select('id, member_user_id, status, assigned_at')
      .eq('organization_id', orgId)
      .eq('trainer_user_id', trainerUserId)
      .eq('status', 'active')
      .order('assigned_at', { ascending: false });
    if (assignmentError) throw new DatabaseError('Unable to load trainer assignments');

    const assignedMembers: TrainerAssignedMember[] = [];

    if (assignments && assignments.length > 0) {
      const memberUserIds = assignments.map((a: any) => a.member_user_id);
      const { data: linkedMembers, error: membershipError } = await this.supabase
        .from('organization_members')
        .select('user_id')
        .eq('organization_id', orgId)
        .eq('role', 'Member')
        .in('user_id', memberUserIds);
      if (membershipError) throw new DatabaseError('Unable to load assigned members');
      const verifiedIds = new Set((linkedMembers ?? []).map(member => member.user_id));

      const { data: memberProfiles, error: profileError } = verifiedIds.size ? await this.supabase
        .from('profiles')
        .select('id, full_name, email, avatar_url')
        .in('id', [...verifiedIds]) : { data: [], error: null };
      if (profileError) throw new DatabaseError('Unable to load assigned member profiles');

      const memberProfileMap = new Map<string, any>();
      if (memberProfiles) {
        memberProfiles.forEach((mp: any) => memberProfileMap.set(mp.id, mp));
      }

      for (const a of assignments) {
        if (!verifiedIds.has(a.member_user_id)) continue;
        const mp = memberProfileMap.get(a.member_user_id);
        assignedMembers.push({
          assignmentId: a.id,
          memberUserId: a.member_user_id,
          name: mp?.full_name || 'Member',
          email: mp?.email || '',
          avatarUrl: mp?.avatar_url || null,
          status: a.status,
          assignedAt: a.assigned_at,
        });
      }
    }

    return assignedMembers;
  }

  /**
   * Verifies if a user is an active trainer in this organization
   */
  async isTrainerInOrg(orgId: string, userId: string): Promise<boolean> {
    const { data } = await this.supabase
      .from('organization_members')
      .select('id')
      .eq('organization_id', orgId)
      .eq('user_id', userId)
      .eq('role', 'Trainer')
      .eq('status', 'active')
      .single();

    return !!data;
  }

  /**
   * Verifies if a user is an eligible member in this organization
   */
  async isMemberInOrg(orgId: string, userId: string): Promise<boolean> {
    const { data } = await this.supabase
      .from('organization_members')
      .select('id')
      .eq('organization_id', orgId)
      .eq('user_id', userId)
      .eq('role', 'Member')
      .single();

    return !!data;
  }

  /**
   * Finds any active assignment for a member in this organization
   */
  async findActiveAssignmentForMember(
    orgId: string,
    memberUserId: string
  ): Promise<TrainerMemberAssignmentRecord | null> {
    const { data, error } = await this.supabase
      .from('trainer_member_assignments')
      .select('*')
      .eq('organization_id', orgId)
      .eq('member_user_id', memberUserId)
      .eq('status', 'active')
      .maybeSingle();

    if (error || !data) return null;
    return data as TrainerMemberAssignmentRecord;
  }

  /**
   * Finds an assignment by ID within the organization
   */
  async findAssignmentById(
    orgId: string,
    assignmentId: string
  ): Promise<TrainerMemberAssignmentRecord | null> {
    const { data, error } = await this.supabase
      .from('trainer_member_assignments')
      .select('*')
      .eq('organization_id', orgId)
      .eq('id', assignmentId)
      .maybeSingle();

    if (error) throw new DatabaseError('Unable to load the trainer assignment');
    if (!data) return null;
    return data as TrainerMemberAssignmentRecord;
  }

  /**
   * Creates or activates an assignment
   */
  async createAssignment(record: {
    organization_id: string;
    trainer_user_id: string;
    member_user_id: string;
    status: 'active';
  }): Promise<TrainerMemberAssignmentRecord | null> {
    const now = new Date().toISOString();
    const { data, error } = await this.supabase
      .from('trainer_member_assignments')
      .insert([
        {
          ...record,
          assigned_at: now,
          created_at: now,
          updated_at: now,
        },
      ])
      .select()
      .single();

    if (error || !data) return null;
    return data as TrainerMemberAssignmentRecord;
  }

  /**
   * Deactivates an active assignment (reassign / remove)
   */
  async removeAssignment(orgId: string, assignmentId: string): Promise<boolean> {
    const { data, error } = await this.supabase
      .from('trainer_member_assignments')
      .update({
        status: 'inactive',
        updated_at: new Date().toISOString(),
      })
      .eq('organization_id', orgId)
      .eq('id', assignmentId)
      .eq('status', 'active')
      .select();

    if (error || !data) throw new DatabaseError('Unable to remove the trainer assignment');
    return data.length > 0;
  }
}
