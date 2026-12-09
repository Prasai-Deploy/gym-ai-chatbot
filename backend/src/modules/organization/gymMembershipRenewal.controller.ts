import type { Router } from 'express';
import { env } from '@config/env';
import { supabaseAdmin } from '@database/supabase';
import { ForbiddenError } from '@errors/AppError';
import { requireRoles } from '@middleware/rbac.middleware';
import { GymMembershipRenewalService } from './gymMembershipRenewal.service';

export const gymMembershipRenewal = new GymMembershipRenewalService(supabaseAdmin, env.STRIVA_AUTOMATIC_MEMBERSHIP_RENEWAL === 'true');

export function registerGymMembershipRenewal(router: Router) {
  const owner = requireRoles(['Organization Owner']);
  router.get('/members/:memberId/automatic-renewal', owner, async (req, res, next) => {
    try {
      const orgId = req.organizationContext?.organizationId;
      if (!orgId) throw new ForbiddenError('Verified gym required.');
      res.set('Cache-Control', 'private, no-store').json({
        success: true,
        data: await gymMembershipRenewal.read(orgId, req.params.memberId),
      });
    } catch (error) { next(error); }
  });
  router.put('/members/:memberId/automatic-renewal', owner, async (req, res, next) => {
    try {
      const orgId = req.organizationContext?.organizationId;
      if (!orgId || !req.user?.id) throw new ForbiddenError('Verified gym required.');
      res.set('Cache-Control', 'private, no-store').json({
        success: true,
        data: await gymMembershipRenewal.configure(orgId, req.user.id, req.params.memberId, req.body),
      });
    } catch (error) { next(error); }
  });
}
