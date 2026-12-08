import type { NextFunction, Request, Response, Router } from 'express';
import { supabaseAdmin } from '@database/supabase';
import { ForbiddenError } from '@errors/AppError';
import { MemberFeesService } from './memberFees.service';

const fees = new MemberFeesService(supabaseAdmin);

function feeContext(req: Request) {
  const id = req.organizationContext?.organizationId;
  if (!id || !req.user?.id) throw new ForbiddenError('Verified gym access required.');
  return { id, actorId: req.user.id };
}

async function overview(req: Request, res: Response, next: NextFunction) {
  try {
    res.set('Cache-Control', 'private, no-store');
    res.json({ success: true, data: await fees.overview(feeContext(req).id, req.query) });
  } catch (error) { next(error); }
}

async function ledger(req: Request, res: Response, next: NextFunction) {
  try {
    res.set('Cache-Control', 'private, no-store');
    res.json({ success: true, data: await fees.ledger(feeContext(req).id, req.params.memberId, req.query) });
  } catch (error) { next(error); }
}

async function record(req: Request, res: Response, next: NextFunction) {
  try {
    const context = feeContext(req);
    const data = await fees.record(context.id, req.params.memberId, context.actorId, req.body);
    res.status(201).json({ success: true, data });
  } catch (error) { next(error); }
}

export function registerMemberFees(router: Router) {
  router.get('/fees', overview);
  router.get('/members/:memberId/fees', ledger);
  router.post('/members/:memberId/fees', record);
}
