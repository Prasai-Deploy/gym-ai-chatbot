import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { DatabaseError, NotFoundError, PublicAppError, ValidationError } from '@errors/AppError';

const authId = z.string().uuid().toLowerCase();
const label = z.string().trim().min(1).max(100);
const directoryQuery = z.object({
  page: z.string().regex(/^\d+$/).default('1').transform(Number).pipe(z.number().int().min(1).max(10000)),
  search: z.string().trim().max(100).default(''),
});
const initialOwner = z.object({ ownerId: authId }).strict();
const newGym = initialOwner.extend({
  name: label,
  locationName: label,
  slug: z.string().trim().toLowerCase().min(3).max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
});
const directoryResponse = z.object({
  total: z.number().int().nonnegative(),
  items: z.array(z.object({ id: authId, name: z.string(), slug: z.string(), status: z.string(), ownerId: authId.nullable() })).max(20),
});
const gymResponse = z.object({ id: authId });

function gymError(code: string): never {
  if (code === 'P0002') throw new NotFoundError('Gym not found.');
  if (code === '23505') {
    throw new PublicAppError('PLATFORM_GYM_CONFLICT', 'The gym slug or ownership is already in use. Refresh the directory and review the existing setup.', 409);
  }
  if (code === '23503') throw new PublicAppError('PLATFORM_OWNER_UNAVAILABLE', 'The selected owner is no longer available.', 409);
  if (code === '22023') throw new ValidationError('Check the gym setup details.');
  if (['PGRST202', '42883', '40001', '40P01'].includes(code)) {
    throw new PublicAppError('PLATFORM_GYMS_UNAVAILABLE', 'Platform gym setup is temporarily unavailable. Try again shortly.', 503, true);
  }
  throw new DatabaseError('Unable to complete the platform gym operation.');
}

export class PlatformGymsService {
  constructor(private readonly database: SupabaseClient) {}

  private async verifyOwner(ownerId: string) {
    const { data, error } = await this.database.auth.admin.getUserById(ownerId);
    if (error && error.status !== 404 && error.code !== 'user_not_found') throw new DatabaseError('Unable to verify the owner account.');
    const owner = data?.user;
    if (!owner || owner.id !== ownerId || !owner.email_confirmed_at || !owner.email || owner.is_anonymous
      || owner.email.toLowerCase() === 'demo@sweatfix.com' || owner.app_metadata?.role === 'Demo User'
      || (owner.banned_until && Date.parse(owner.banned_until) > Date.now())) {
      throw new NotFoundError('No eligible owner was found. Use the Auth user ID of an active, confirmed email account.');
    }
  }

  async list(query: unknown) {
    const input = directoryQuery.safeParse(query);
    if (!input.success) throw new ValidationError('Check the gym search and page number.');
    const { page, search } = input.data;
    const { data, error } = await this.database.rpc('read_platform_gyms', { p_page: page, p_search: search });
    if (error) gymError(error.code);
    const parsed = directoryResponse.safeParse(data);
    if (!parsed.success) throw new DatabaseError('Unexpected gym directory response.');
    return { ...parsed.data, page };
  }

  async create(actorId: string, body: unknown) {
    const input = newGym.safeParse(body);
    if (!input.success) throw new ValidationError('Check the gym name, slug, first location, and owner’s Auth user ID.');
    const { ownerId, name, slug, locationName } = input.data;
    await this.verifyOwner(ownerId);
    const { data, error } = await this.database.rpc('create_platform_gym', {
      p_name: name, p_slug: slug, p_location: locationName, p_owner: ownerId, p_actor: actorId,
    });
    if (error) gymError(error.code);
    const parsed = gymResponse.extend({ created: z.boolean() }).safeParse(data);
    if (!parsed.success) throw new DatabaseError('Unexpected gym creation response.');
    return parsed.data;
  }

  async assignOwner(actorId: string, gymId: string, body: unknown) {
    const input = initialOwner.safeParse(body);
    if (!authId.safeParse(gymId).success || !input.success) throw new ValidationError('Check the gym and owner’s Auth user ID.');
    await this.verifyOwner(input.data.ownerId);
    const { data, error } = await this.database.rpc('assign_platform_gym_owner', {
      p_gym: gymId, p_owner: input.data.ownerId, p_actor: actorId,
    });
    if (error) gymError(error.code);
    const parsed = gymResponse.safeParse(data);
    if (!parsed.success) throw new DatabaseError('Unexpected owner assignment response.');
    return parsed.data;
  }
}
