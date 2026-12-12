import { Router, type RequestHandler } from 'express';
import { supabaseAdmin } from '@database/supabase';
import { ForbiddenError } from '@errors/AppError';
import { requireAuth } from '@middleware/auth';
import { requireRoles } from '@middleware/rbac.middleware';
import { MemberPortalService, type MemberPortalSection } from './memberPortal.service';

const portal = new MemberPortalService(supabaseAdmin);
const owner = requireRoles(['Organization Owner']);

function manage(action: 'status' | 'issue' | 'revoke'): RequestHandler {
  return async (req, res, next) => {
    try {
      const organizationId = req.organizationContext?.organizationId;
      if (!organizationId) throw new ForbiddenError('A verified gym owner is required.');
      const data = await portal.manage(organizationId, req.params.memberId, req.user.id, action);
      res.set('Cache-Control', 'private, no-store').status(action === 'issue' ? 201 : 200).json({ success: true, data });
    } catch (error) { next(error); }
  };
}

export function registerMemberPortalOwnerRoutes(router: Router) {
  const path = '/members/:memberId/portal-access';
  router.get(path, owner, manage('status'));
  router.post(path, owner, manage('issue'));
  router.delete(path, owner, manage('revoke'));
}

export const memberPortalRouter = Router();
memberPortalRouter.use(requireAuth, (req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  if (!req.user.email_confirmed_at || req.user.is_anonymous) return next(new ForbiddenError('Verify your email to use the member portal.'));
  next();
});

memberPortalRouter.post('/activate', async (req, res, next) => {
  try {
    const data = await portal.activate(req.user, req.body);
    res.json({ success: true, data });
  } catch (error) { next(error); }
});

memberPortalRouter.get('/gyms', async (req, res, next) => {
  try {
    res.json({ success: true, data: await portal.gyms(req.user.id) });
  } catch (error) { next(error); }
});

const sections: MemberPortalSection[] = ['summary', 'fees', 'attendance', 'plans'];
for (const section of sections) {
  memberPortalRouter.get('/gyms/:gymId/' + section, async (req, res, next) => {
    try {
      const data = await portal.read(req.user.id, req.params.gymId, section, req.query);
      res.json({ success: true, data });
    } catch (error) { next(error); }
  });
}
