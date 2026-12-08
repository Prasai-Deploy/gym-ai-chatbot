import type { NextFunction, Request, Response } from 'express';
import { supabaseAdmin } from '@database/supabase';
import { ForbiddenError, ValidationError } from '@errors/AppError';
import { gymPlanMonthInput, GymPlanService } from './gymPlan.service';

const gymPlans = new GymPlanService(supabaseAdmin);

export async function getCurrentGymPlan(req: Request, res: Response, next: NextFunction) {
  try {
    const organizationId = req.organizationContext?.organizationId;
    if (!organizationId) throw new ForbiddenError('Verified gym organization is required.');
    res.json({ success: true, data: await gymPlans.getCurrentPlan(organizationId) });
  } catch (error) {
    next(error);
  }
}

export async function recordGymPlanMonth(req: Request, res: Response, next: NextFunction) {
  try {
    const organizationId = req.organizationContext?.organizationId;
    if (!organizationId) throw new ForbiddenError('Verified gym organization is required.');
    const input = gymPlanMonthInput.safeParse(req.body);
    if (!input.success) throw new ValidationError('Provide a plan, version, first day of the month, and UUID request key.');
    await gymPlans.recordMonth(organizationId, req.user.id, input.data);
    res.json({ success: true });
  } catch (error) {
    next(error);
  }
}
