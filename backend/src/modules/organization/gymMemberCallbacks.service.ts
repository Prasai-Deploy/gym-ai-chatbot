import { createHash, randomBytes } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { ConflictError, DatabaseError, ForbiddenError, NotFoundError, PublicAppError, ValidationError } from '@errors/AppError';

const requestId = z.guid();
const callbackToken = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/) }).strict();
const queue = z.array(z.object({
  id: requestId, member_id: requestId, member_name: z.string(), requested_at: z.iso.datetime({ offset: true }),
})).max(25);
const hash = (token: string) => createHash('sha256').update(token).digest('hex');

export class GymMemberCallbacksService {
  constructor(private readonly database: SupabaseClient, private readonly enabled: boolean) {}

  private checkError(error: { code: string } | null) {
    if (error?.code === '42501') throw new ForbiddenError('Only an active gym owner can manage callback requests.');
    if (error?.code === 'P0002') throw new NotFoundError('Member not found in this gym.');
    if (error?.code === '23505') throw new ConflictError('This member already has an open callback request.');
    if (error?.code === 'PGRST202') throw new PublicAppError('CALLBACKS_UNAVAILABLE', 'Callback requests are temporarily unavailable.', 503, true);
    if (error) throw new DatabaseError('Unable to process the callback request.');
  }

  async create(org: string, actor: string, member: string) {
    if (!this.enabled) throw new PublicAppError('CALLBACKS_DISABLED', 'Callback links are unavailable.', 503);
    if (!requestId.safeParse(member).success) throw new ValidationError('Provide a valid member ID.');
    const token = randomBytes(32).toString('base64url');
    const { data, error } = await this.database.rpc('create_gym_member_callback', {
      p_org: org, p_member: member, p_actor: actor, p_token_hash: hash(token),
    });
    this.checkError(error);
    const expiry = z.iso.datetime({ offset: true }).safeParse(data);
    if (!expiry.success) throw new DatabaseError('Unable to read the callback link expiry.');
    return { token, expiresAt: expiry.data };
  }

  async request(payload: unknown) {
    const input = callbackToken.safeParse(payload);
    if (!this.enabled || !input.success) throw new NotFoundError('This callback link is unavailable.');
    const { data, error } = await this.database.rpc('request_gym_member_callback', { p_token_hash: hash(input.data.token) });
    this.checkError(error);
    if (data !== true) throw new NotFoundError('This callback link is unavailable.');
  }

  async read(org: string, actor: string) {
    if (!this.enabled) return { available: false, requests: [] };
    const { data, error } = await this.database.rpc('read_gym_member_callbacks', { p_org: org, p_actor: actor });
    this.checkError(error);
    const parsed = queue.safeParse(data);
    if (!parsed.success) throw new DatabaseError('Unable to read the callback requests.');
    return {
      available: true,
      requests: parsed.data.map(item => ({
        id: item.id, memberId: item.member_id, memberName: item.member_name, requestedAt: item.requested_at,
      })),
    };
  }

  async resolve(org: string, actor: string, callback: string) {
    if (!this.enabled || !requestId.safeParse(callback).success) throw new NotFoundError('Callback request not found.');
    const { data, error } = await this.database.rpc('resolve_gym_member_callback', {
      p_org: org, p_callback: callback, p_actor: actor,
    });
    this.checkError(error);
    if (data !== true) throw new NotFoundError('Callback request not found.');
  }
}
