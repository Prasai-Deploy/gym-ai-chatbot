import { Router } from 'express';
import { requireAuth } from '@middleware/auth';
import { getRole, requireRoles, STAFF_WORKSPACE_ROLES } from '@middleware/rbac.middleware';
import { resolveTenant } from '@middleware/tenant.middleware';
import { env } from '@config/env';
import { supabaseAdmin } from '@database/supabase';
import { GymSetupService } from './gymSetup.service';

export const identityRouter = Router();
const setupAvailable = env.STRIVA_SELF_SERVICE_GYM_SETUP === 'true';
const setup = new GymSetupService(supabaseAdmin, setupAvailable);

identityRouter.get('/gym-setup', (_req, res) => {
  res.set('Cache-Control', 'no-store').json({ success: true, data: { available: setupAvailable } });
});

identityRouter.post('/gym-setup', requireAuth, async (req, res, next) => {
  try {
    const data = await setup.create(req.user, req.body);
    res.set('Cache-Control', 'private, no-store').status(data.created ? 201 : 200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

identityRouter.get('/workspace', requireAuth, resolveTenant({ allowPlatformScope: true, preferTenant: true, includeGymChoices: true }),
  requireRoles(STAFF_WORKSPACE_ROLES), (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    res.json({ success: true, data: {
      userId: req.user.id,
      role: getRole(req),
      organizationId: req.organizationContext?.organizationId ?? null,
      gyms: (req.workspaceGyms ?? []).map(gym => ({ id: gym.organizationId, name: gym.name, role: gym.roleKey })),
    } });
  });
