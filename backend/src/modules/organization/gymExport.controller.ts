import type { NextFunction, Request, Response } from 'express';
import { supabaseAdmin } from '@database/supabase';
import { ForbiddenError } from '@errors/AppError';
import { GymExportService } from './gymExport.service';

const gymExports = new GymExportService(supabaseAdmin);

export async function downloadGymExport(req: Request, res: Response, next: NextFunction) {
  try {
    const orgId = req.organizationContext?.organizationId;
    if (!orgId || !req.user?.id) throw new ForbiddenError('Verified gym access required.');
    const result = await gymExports.download(orgId, req.params.dataset, req.query);
    res.set('Cache-Control', 'private, no-store').attachment(result.filename).type(result.contentType).send(result.body);
  } catch (error) {
    next(error);
  }
}
