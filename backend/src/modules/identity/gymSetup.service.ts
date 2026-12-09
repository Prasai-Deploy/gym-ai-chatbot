import type { SupabaseClient, User } from '@supabase/supabase-js';
import { z } from 'zod';
import { ConflictError, DatabaseError, ForbiddenError, PublicAppError, ValidationError } from '@errors/AppError';

const label = z.string().trim().min(1).max(100);
const gymSetupInput = z.object({
  name: label,
  locationName: label,
  slug: z.string().trim().toLowerCase().min(3).max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  timezone: label,
}).strict();
const gymResult = z.object({ id: z.guid(), created: z.boolean() });

export class GymSetupService {
  constructor(private readonly database: SupabaseClient, private readonly enabled: boolean) {}

  async create(user: User, body: unknown) {
    if (!this.enabled) throw new PublicAppError('GYM_SETUP_DISABLED', 'Online gym setup is unavailable.', 503);
    if (!user.email || !user.email_confirmed_at || user.is_anonymous
      || ['Demo User', 'Platform Super Admin'].includes(user.app_metadata?.role)
      || user.email.toLowerCase() === 'demo@sweatfix.com'
      || (user.banned_until && Date.parse(user.banned_until) > Date.now())) {
      throw new ForbiddenError('Verify your email and sign in with your own account to set up a gym.');
    }
    const result = gymSetupInput.safeParse(body);
    if (!result.success) throw new ValidationError('Check the gym name, slug, location and timezone.', result.error.flatten());
    const { name, slug, locationName, timezone } = result.data;
    const { data, error } = await this.database.rpc('setup_first_gym', {
      p_actor: user.id, p_name: name, p_slug: slug, p_location: locationName, p_timezone: timezone,
    });
    if (error?.code === 'P0001') throw new ConflictError('This account has staff access history. Open your workspace or contact your gym operator.');
    if (error?.code === '23505') throw new ConflictError('That gym slug is already in use.');
    if (error?.code === '22023') throw new ValidationError('Check the gym name, slug, location and timezone.');
    if (error?.code === 'PGRST202') throw new PublicAppError('GYM_SETUP_UNAVAILABLE', 'Online gym setup is temporarily unavailable.', 503, true);
    if (error) throw new DatabaseError('Unable to create the gym workspace.');
    const gym = gymResult.safeParse(data);
    if (!gym.success) throw new DatabaseError('Unable to read the gym setup result.');
    return gym.data;
  }
}
