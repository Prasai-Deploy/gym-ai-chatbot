import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { DatabaseError, ForbiddenError, NotFoundError, PublicAppError, ValidationError } from '@errors/AppError';

const memberIdInput = z.guid();
const ruleInput = z.object({ durationMonths: z.number().int().min(1).max(36).nullable() }).strict();

export class GymMembershipRenewalService {
  constructor(private readonly database: SupabaseClient, private readonly enabled: boolean) {}

  async read(orgId: string, memberId: string) {
    if (!memberIdInput.safeParse(memberId).success) throw new ValidationError('Provide a valid gym member ID.');
    if (!this.enabled) return { available: false, durationMonths: null, lastRenewal: null };
    const [rule, recent] = await Promise.all([
      this.database.from('gym_member_renewal_rules').select('duration_months')
        .eq('organization_id', orgId).eq('member_id', memberId).maybeSingle(),
      this.database.from('gym_member_renewal_events').select('previous_renewal_date,renewed_through,recorded_at')
        .eq('organization_id', orgId).eq('member_id', memberId)
        .order('recorded_at', { ascending: false }).limit(1).maybeSingle(),
    ]);
    if (rule.error || recent.error) throw new DatabaseError('Unable to read automatic renewal.');
    return {
      available: true,
      durationMonths: rule.data?.duration_months ?? null,
      lastRenewal: recent.data ? {
        previousDate: recent.data.previous_renewal_date,
        renewedThrough: recent.data.renewed_through,
        recordedAt: recent.data.recorded_at,
      } : null,
    };
  }

  async configure(orgId: string, actor: string, memberId: string, payload: unknown) {
    if (!this.enabled) throw new PublicAppError('AUTOMATIC_RENEWAL_DISABLED', 'Automatic renewal is unavailable.', 503);
    const input = ruleInput.safeParse(payload);
    if (!memberIdInput.safeParse(memberId).success || !input.success) {
      throw new ValidationError('Choose a renewal duration from 1 to 36 months or turn automatic renewal off.');
    }
    const { error } = await this.database.rpc('set_gym_member_renewal_rule', {
      p_org: orgId, p_member: memberId, p_actor: actor, p_months: input.data.durationMonths,
    });
    if (error?.code === 'P0002') throw new NotFoundError('Member not found in this gym.');
    if (error?.code === '42501') throw new ForbiddenError('Only an active gym owner can change automatic renewal.');
    if (error?.code === '22023') throw new ValidationError('Automatic renewal needs an active member, a current renewal date and a gym timezone.');
    if (error) throw new DatabaseError('Unable to save automatic renewal.');
    return this.read(orgId, memberId);
  }

  async applyDue(): Promise<number> {
    const { data, error } = await this.database.rpc('apply_due_gym_member_renewals');
    if (error || typeof data !== 'number') throw new DatabaseError('Unable to apply automatic gym renewals.');
    return data;
  }
}
