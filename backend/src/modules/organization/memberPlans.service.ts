import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { DatabaseError, NotFoundError, PublicAppError, ValidationError } from '@errors/AppError';

const memberIdSchema = z.string().uuid();
const kindSchema = z.enum(['workout', 'diet']);
const titleSchema = z.string().trim().min(1).max(100);
const instructionsSchema = z.string().trim().min(1).max(6000);
const inputSchema = z.object({
  title: titleSchema,
  instructions: instructionsSchema,
  expectedRevision: z.number().int().min(0).max(2_147_483_646),
}).strict();

const planSchema = z.object({
  kind: kindSchema,
  title: titleSchema,
  instructions: instructionsSchema,
  revision: z.number().int().positive(),
  updatedAt: z.string().datetime({ offset: true }),
});

function planError(code: string): never {
  if (code === 'P0002') throw new NotFoundError('Member plans are unavailable for this member.');
  if (code === '23505') {
    throw new PublicAppError('MEMBER_PLAN_CONFLICT', 'This plan changed since you opened it. Review the latest version before saving.', 409);
  }
  if (['22023', '23514'].includes(code)) throw new ValidationError('Check the plan title and instructions.');
  if (['PGRST202', '42883', '40001', '40P01'].includes(code)) {
    throw new PublicAppError('MEMBER_PLANS_UNAVAILABLE', 'Member plans are temporarily unavailable. Try again shortly.', 503, true);
  }
  throw new DatabaseError('Unable to access member plans.');
}

export class MemberPlansService {
  constructor(private readonly database: SupabaseClient) {}

  async list(orgId: string, actorId: string, memberId: string) {
    if (!memberIdSchema.safeParse(memberId).success) throw new ValidationError('Choose a valid gym member.');
    const { data, error } = await this.database.rpc('read_gym_member_plans', {
      p_org: orgId, p_actor: actorId, p_member: memberId,
    });
    if (error) planError(error.code);
    const parsed = z.array(planSchema).max(2).safeParse(data);
    if (!parsed.success) throw new DatabaseError('Unexpected member plans response.');
    return parsed.data;
  }

  async save(orgId: string, actorId: string, memberId: string, kind: string, body: unknown) {
    const input = inputSchema.safeParse(body);
    const planKind = kindSchema.safeParse(kind);
    if (!memberIdSchema.safeParse(memberId).success || !planKind.success || !input.success) {
      throw new ValidationError('Check the member, plan type, title and instructions.');
    }
    const { title, instructions, expectedRevision } = input.data;
    const { data, error } = await this.database.rpc('save_gym_member_plan', {
      p_org: orgId, p_actor: actorId, p_member: memberId, p_kind: planKind.data,
      p_title: title, p_instructions: instructions, p_expected_revision: expectedRevision,
    });
    if (error) planError(error.code);
    const parsed = planSchema.safeParse(data);
    if (!parsed.success) throw new DatabaseError('Unexpected saved plan response.');
    return parsed.data;
  }
}
