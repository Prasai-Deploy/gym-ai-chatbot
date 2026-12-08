import { text, type NextFunction, type Request, type Response, type Router } from 'express';
import { supabaseAdmin } from '@database/supabase';
import { ForbiddenError, PublicAppError } from '@errors/AppError';
import { MAX_CSV_BYTES, MemberOnboardingService } from './memberOnboarding.service';

const service = new MemberOnboardingService(supabaseAdmin);
const csvBody = text({ type: 'text/csv', limit: MAX_CSV_BYTES });

function tenant(req: Request) {
  if (!req.organizationContext?.organizationId || !req.user?.id) throw new ForbiddenError('Verified gym required.');
  return { orgId: req.organizationContext.organizationId, actorId: req.user.id };
}

async function save(req: Request, res: Response, next: NextFunction) {
  try {
    const { orgId, actorId } = tenant(req);
    const data = await service.save(orgId, actorId, req.body, req.params.memberId);
    res.status(req.params.memberId ? 200 : 201).json({ success: true, data });
  } catch (error) { next(error); }
}

function importMembers(commit: boolean) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { orgId, actorId } = tenant(req);
      const data = await service.import(orgId, actorId, req.is('text/csv') ? req.body : null, commit);
      res.json({ success: true, data });
    } catch (error) { next(error); }
  };
}

function parseCsvBody(req: Request, res: Response, next: NextFunction) {
  csvBody(req, res, (error?: { type?: string }) => {
    next(error?.type === 'entity.too.large' ? new PublicAppError('CSV_TOO_LARGE', 'CSV must be 1 MiB or smaller.', 413) : error);
  });
}

export function registerMemberOnboarding(router: Router) {
  router.post('/members', save);
  router.patch('/members/:memberId', save);
  router.post('/members/import/preview', parseCsvBody, importMembers(false));
  router.post('/members/import/confirm', parseCsvBody, importMembers(true));
}
