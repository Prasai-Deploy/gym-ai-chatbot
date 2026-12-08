import { createHash, randomBytes } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ConflictError, DatabaseError, ForbiddenError, NotFoundError, ValidationError } from '@errors/AppError';

export const TRAINER_INVITE_PREFIX = 'trainer-v1:';

function inviteDigest(token: string) {
  return TRAINER_INVITE_PREFIX + createHash('sha256').update(token).digest('hex');
}

export class OrganizationStaffService {
  constructor(private readonly db: SupabaseClient) {}

  directory(organizationId: string, actorId: string) {
    return this.call('read_gym_staff_access', { p_org: organizationId, p_actor: actorId });
  }

  async invite(organizationId: string, actorId: string, email: string) {
    const token = randomBytes(32).toString('hex');
    const data = await this.call('invite_gym_trainer', {
      p_org: organizationId, p_actor: actorId, p_email: email, p_digest: inviteDigest(token),
    });
    return { ...data, token };
  }

  accept(actorId: string, token: string) {
    return this.call('accept_gym_trainer_invite', { p_actor: actorId, p_digest: inviteDigest(token) });
  }

  revoke(organizationId: string, actorId: string, trainerId: string) {
    return this.call('revoke_gym_trainer_access', { p_org: organizationId, p_actor: actorId, p_trainer: trainerId });
  }

  private async call(name: string, params: Record<string, string>) {
    const { data, error } = await this.db.rpc(name, params);
    if (!error && data) return data;
    switch (error?.code) {
      case '42501': throw new ForbiddenError('This account cannot complete the staff access request');
      case '23505': throw new ConflictError('There is already an active membership or pending invitation for this email');
      case 'P0002': throw new NotFoundError('The invitation or trainer could not be found');
      case '22023': throw new ValidationError('The invitation has expired or is no longer pending');
      default: throw new DatabaseError('Unable to update staff access');
    }
  }
}
