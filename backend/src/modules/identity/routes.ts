import { Router } from 'express';
import { requireAuth } from '@middleware/auth';
import { getRole, requireRoles, STAFF_WORKSPACE_ROLES } from '@middleware/rbac.middleware';
import { resolveTenant } from '@middleware/tenant.middleware';

export const identityRouter = Router();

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
