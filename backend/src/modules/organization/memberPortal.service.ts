import { createHash, randomBytes } from 'node:crypto';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { z } from 'zod';
import { ConflictError, DatabaseError, ForbiddenError, NotFoundError, PublicAppError, ValidationError } from '@errors/AppError';

const id = z.guid();
const page = z.string().regex(/^\d{1,5}$/).default('1').transform(Number).pipe(z.number().int().min(1).max(10000));
const pages = z.object({ page, historyPage: page }).strict();
const activation = z.object({
  memberId: id,
  code: z.string().trim().max(28).transform(value => value.toLowerCase().replaceAll('-', '')).pipe(z.string().regex(/^[a-f0-9]{24}$/)),
}).strict();
const access = z.object({ status: z.enum(['inactive', 'pending', 'active']), expiresAt: z.iso.datetime({ offset: true }).nullish() });
const activationResult = z.discriminatedUnion('status', [
  z.object({ status: z.literal('active'), gymId: id }),
  z.object({ status: z.enum(['invalid', 'limited']) }),
]);

function portalError(code: string): never {
  if (code === '42501') throw new ForbiddenError('This gym workspace is unavailable to your account.');
  if (code === 'P0002') throw new NotFoundError('Member record unavailable in this gym.');
  if (code === '22023') throw new ValidationError('Save a valid email on the member record before issuing a code.');
  if (code === '23505') throw new ConflictError('Revoke existing portal access before issuing a new code.');
  if (['PGRST202', '42883', '40001', '40P01'].includes(code)) {
    throw new PublicAppError('MEMBER_PORTAL_UNAVAILABLE', 'Member access is temporarily unavailable. Try again shortly.', 503, true);
  }
  throw new DatabaseError('Unable to complete the member portal request.');
}

function digest(code: string) {
  return createHash('sha256').update(code).digest('hex');
}

export type MemberPortalSection = 'summary' | 'fees' | 'attendance' | 'plans';

export class MemberPortalService {
  constructor(private readonly database: SupabaseClient) {}

  async manage(organizationId: string, memberId: string, actorId: string, action: 'status' | 'issue' | 'revoke') {
    if (!id.safeParse(memberId).success) throw new ValidationError('Choose a valid member record.');
    const code = action === 'issue' ? randomBytes(12).toString('hex') : undefined;
    const { data, error } = await this.database.rpc('manage_gym_member_portal', {
      p_org: organizationId, p_member: memberId, p_actor: actorId, p_action: action, p_digest: code ? digest(code) : null,
    });
    if (error) portalError(error.code);
    const outcome = access.safeParse(data);
    if (!outcome.success || (code && (outcome.data.status !== 'pending' || !outcome.data.expiresAt))) {
      throw new DatabaseError('Unexpected member access response.');
    }
    return {
      ...outcome.data,
      ...(code && { memberId, code: code.match(/.{6}/g)!.join('-').toUpperCase() }),
    };
  }

  async activate(user: User, payload: unknown) {
    const input = activation.safeParse(payload);
    if (!input.success) throw new ValidationError('Enter the member ID and activation code provided by your gym.');
    const email = user.email?.trim().toLowerCase();
    if (!email || !user.email_confirmed_at || user.is_anonymous) {
      throw new ForbiddenError('Verify your email before activating your membership.');
    }
    const { data, error } = await this.database.rpc('activate_gym_member_portal', {
      p_member: input.data.memberId, p_actor: user.id, p_email: email, p_digest: digest(input.data.code),
    });
    if (error) portalError(error.code);
    const outcome = activationResult.safeParse(data);
    if (!outcome.success) throw new DatabaseError('Unexpected activation response.');
    if (outcome.data.status === 'limited') {
      throw new PublicAppError('MEMBER_ACTIVATION_LIMIT', 'Too many attempts. Try again in 15 minutes.', 429);
    }
    if (outcome.data.status !== 'active') {
      throw new PublicAppError('MEMBER_ACTIVATION_INVALID', 'Activation failed. Check your email, member ID and code with your gym.', 403);
    }
    return { gymId: outcome.data.gymId };
  }

  async gyms(actorId: string) {
    const { data, error } = await this.database.rpc('list_member_portal_gyms', { p_actor: actorId });
    if (error) portalError(error.code);
    const gyms = z.array(z.object({ id, name: z.string() })).safeParse(data);
    if (!gyms.success) throw new DatabaseError('Unexpected member gyms response.');
    return gyms.data;
  }

  async read(actorId: string, gymId: string, section: MemberPortalSection, query: unknown) {
    const input = pages.safeParse(query);
    if (!id.safeParse(gymId).success || !input.success) throw new ValidationError('Check the gym and page numbers.');
    const { data, error } = await this.database.rpc('read_member_portal_gym', {
      p_actor: actorId, p_gym: gymId, p_section: section, p_page: input.data.page, p_history_page: input.data.historyPage,
    });
    if (error) portalError(error.code);
    if (data == null) throw new DatabaseError('Unexpected member workspace response.');
    return data;
  }
}
