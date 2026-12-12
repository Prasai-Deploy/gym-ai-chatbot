import type { Request, Router } from 'express';
import { z } from 'zod';
import { supabaseAdmin } from '@database/supabase';
import { requireRoles } from '@middleware/rbac.middleware';
import { ForbiddenError, PublicAppError, ValidationError } from '@errors/AppError';
import { OrganizationStaffService } from './organizationStaff.service';

const staff = new OrganizationStaffService(supabaseAdmin);
const owner = requireRoles(['Organization Owner']);

function ownerContext(req: Request) {
  const actorId = req.user?.id;
  const organizationId = req.organizationContext?.organizationId;
  if (!actorId || !organizationId) throw new ForbiddenError('A verified gym owner is required');
  return { actorId, organizationId };
}

export function registerOrganizationStaff(current: Router, organizations: Router) {
  current.get('/staff/access', owner, async (req, res, next) => {
    try {
      const { organizationId, actorId } = ownerContext(req);
      res.json({ success: true, data: await staff.directory(organizationId, actorId) });
    } catch (error) { next(error); }
  });

  current.post('/staff/invitations', owner, (_req, _res, next) => {
    next(new PublicAppError('TRAINER_INVITATIONS_RETIRED', 'Trainer invitations are no longer available.', 410));
  });

  current.post('/staff/:userId/revoke-access', owner, async (req, res, next) => {
    try {
      const { organizationId, actorId } = ownerContext(req);
      const id = z.guid().safeParse(req.params.userId);
      if (!id.success) throw new ValidationError('Invalid trainer ID');
      res.json({ success: true, data: await staff.revoke(organizationId, actorId, id.data) });
    } catch (error) { next(error); }
  });

  organizations.post('/invitations/accept-trainer', (_req, _res, next) => {
    next(new PublicAppError('TRAINER_INVITATIONS_RETIRED', 'Trainer invitations are no longer available.', 410));
  });
}
