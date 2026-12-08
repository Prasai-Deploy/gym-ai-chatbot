import { Router } from 'express';
import { env } from '@config/env';
import { PublicAppError } from '@errors/AppError';
import { readSupabasePublicConfig } from '@shared/supabasePublicConfig';

export const publicConfigRouter = Router();

publicConfigRouter.get('/', (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  const config = readSupabasePublicConfig(env.SUPABASE_URL, env.SUPABASE_ANON_KEY);
  if (!config || config.supabasePublishableKey === env.SUPABASE_SERVICE_ROLE_KEY.trim()) {
    return next(new PublicAppError(
      'PUBLIC_CONFIG_UNAVAILABLE', 'Public sign-in configuration is unavailable.', 503, true,
    ));
  }
  res.json(config);
});
