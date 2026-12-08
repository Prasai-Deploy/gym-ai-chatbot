import type { NextFunction, Request, Response, Router } from 'express';
import { supabaseAdmin } from '@database/supabase';
import { ForbiddenError } from '@errors/AppError';
import { requireRoles } from '@middleware/rbac.middleware';
import { tenantMiddleware } from '@middleware/tenant.middleware';
import { MemberPlansService } from './memberPlans.service';

const plans = new MemberPlansService(supabaseAdmin);
const planStaff = requireRoles(['Organization Owner', 'Trainer']);
const path = '/current/members/:memberId/plans';

function planContext(req: Request) {
  const orgId = req.organizationContext?.organizationId;
  const actorId = req.user?.id;
  if (!orgId || !actorId) throw new ForbiddenError('Verified gym staff access is required.');
  return { orgId, actorId };
}

async function list(req: Request, res: Response, next: NextFunction) {
  try {
    const { orgId, actorId } = planContext(req);
    res.set('Cache-Control', 'private, no-store');
    res.json({ success: true, data: await plans.list(orgId, actorId, req.params.memberId) });
  } catch (error) { next(error); }
}

async function save(req: Request, res: Response, next: NextFunction) {
  try {
    const { orgId, actorId } = planContext(req);
    res.set('Cache-Control', 'private, no-store');
    const data = await plans.save(orgId, actorId, req.params.memberId, req.params.kind, req.body);
    res.json({ success: true, data });
  } catch (error) { next(error); }
}

export function registerMemberPlans(router: Router) {
  router.get(path, tenantMiddleware, planStaff, list);
  router.put(path + '/:kind', tenantMiddleware, planStaff, save);
}
