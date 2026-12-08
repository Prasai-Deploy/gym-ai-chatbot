import { getRole } from '@middleware/rbac.middleware';
import { supabaseAdmin } from '@database/supabase';
import { Request, Response, NextFunction } from 'express';
import { TrainerRepository } from './trainer.repository';
import { TrainerService } from './trainer.service';
import { ForbiddenError, ValidationError } from '@errors/AppError';

const service = new TrainerService(new TrainerRepository(supabaseAdmin));

export const getTrainers = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = req.organizationContext?.organizationId;
    const user = (req as any).user;
    if (!orgId || !user) {
      throw new ForbiddenError('Organization tenant context and authentication required');
    }

    const callerRole = getRole(req);
    const search = req.query.search;
    if (search !== undefined && (typeof search !== 'string' || search.length > 100)) {
      throw new ValidationError('Trainer search must be at most 100 characters.');
    }

    const { trainers, summary } = await service.getTrainers(callerRole, orgId, search);

    res.set('Cache-Control', 'private, no-store');
    res.json({ success: true, data: trainers, summary });
  } catch (error) {
    next(error);
  }
};

export const getTrainerDetail = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = req.organizationContext?.organizationId;
    const user = (req as any).user;
    if (!orgId || !user) {
      throw new ForbiddenError('Organization tenant context and authentication required');
    }

    const trainerUserId = req.params.trainerUserId;
    if (!trainerUserId) {
      throw new ValidationError('trainerUserId route parameter is required');
    }

    const callerRole = getRole(req);
    res.set('Cache-Control', 'private, no-store');
    const detail = await service.getTrainerDetail(user.id, callerRole, orgId, trainerUserId);

    res.json({ success: true, data: detail });
  } catch (error) {
    next(error);
  }
};

export const assignMember = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = req.organizationContext?.organizationId;
    const user = (req as any).user;
    if (!orgId || !user) {
      throw new ForbiddenError('Organization tenant context and authentication required');
    }

    const callerRole = getRole(req);
    const assignment = await service.assignMember(user.id, callerRole, orgId, req.body);

    res.status(201).json({ success: true, data: assignment });
  } catch (error) {
    next(error);
  }
};

export const removeAssignment = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = req.organizationContext?.organizationId;
    const user = (req as any).user;
    if (!orgId || !user) {
      throw new ForbiddenError('Organization tenant context and authentication required');
    }

    const assignmentId = req.params.assignmentId;
    if (!assignmentId) {
      throw new ValidationError('assignmentId parameter is required');
    }

    const callerRole = getRole(req);
    const success = await service.removeAssignment(user.id, callerRole, orgId, assignmentId);

    res.json({ success, message: 'Assignment removed successfully' });
  } catch (error) {
    next(error);
  }
};
