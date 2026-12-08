import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { GYM_PLAN_CODES } from '@config/gymPlanCatalog';
import { DatabaseError, NotFoundError, PublicAppError, ValidationError } from '@errors/AppError';
import { calendarDate } from '@shared/time/calendarDay';

export const gymPlanMonthInput = z.object({
  plan: z.enum(GYM_PLAN_CODES),
  version: z.number().int().min(1).max(2_147_483_647),
  startsOn: z.string().date().regex(/^\d{4}-\d{2}-01$/),
  requestKey: z.string().uuid(),
}).strict();

const planRecord = z.object({
  plan_code: z.enum(GYM_PLAN_CODES),
  plan_version: z.number().int().positive(),
  starts_on: z.string().date(),
  ends_on: z.string().date(),
  terms: z.object({
    monthly_price_minor: z.number().int().positive(),
    currency: z.literal('INR'),
    active_member_limit: z.number().int().positive(),
    trainer_limit: z.number().int().positive(),
  }),
});

export class GymPlanService {
  constructor(private readonly database: SupabaseClient) {}

  async getCurrentPlan(organizationId: string) {
    const month = calendarDate('Asia/Kolkata').slice(0, 7) + '-01';
    const { data, error } = await this.database.from('gym_plan_periods')
      .select('plan_code, plan_version, starts_on, ends_on, terms:gym_plan_versions(monthly_price_minor, currency, active_member_limit, trainer_limit)')
      .eq('organization_id', organizationId)
      .eq('starts_on', month)
      .maybeSingle();

    if (error?.code === 'PGRST205' || error?.code === '42P01') {
      throw new PublicAppError('GYM_PLANS_UNAVAILABLE', 'Gym plans are temporarily unavailable.', 503, true);
    }
    if (error) throw new DatabaseError('Unable to read the gym plan');
    if (data === null) return null;
    const record = planRecord.safeParse(data);
    if (!record.success) throw new DatabaseError('Unexpected gym plan data');
    const plan = record.data;
    return {
      plan: plan.plan_code, version: plan.plan_version, startsOn: plan.starts_on, endsOn: plan.ends_on,
      monthlyPriceMinor: plan.terms.monthly_price_minor, currency: plan.terms.currency,
      activeMemberLimit: plan.terms.active_member_limit, trainerLimit: plan.terms.trainer_limit,
    };
  }

  async recordMonth(organizationId: string, actorId: string, input: z.infer<typeof gymPlanMonthInput>) {
    const { error } = await this.database.rpc('record_gym_plan_month', {
      p_organization_id: organizationId,
      p_plan_code: input.plan,
      p_plan_version: input.version,
      p_starts_on: input.startsOn,
      p_request_key: input.requestKey,
      p_recorded_by: actorId,
    });
    if (!error) return;
    if (error.code === '23505') {
      throw new PublicAppError('GYM_PLAN_MONTH_CONFLICT', 'A plan month or request key is already in use.', 409);
    }
    if (error.code === '22023') throw new ValidationError('Use an available plan version and the first day of a month.');
    if (error.code === '23503') throw new NotFoundError('Gym organization is unavailable.');
    if (['PGRST202', '42883', '40001', '40P01'].includes(error.code)) {
      throw new PublicAppError('GYM_PLANS_UNAVAILABLE', 'Gym plans are temporarily unavailable.', 503, true);
    }
    throw new DatabaseError('Unable to record the gym plan');
  }
}
