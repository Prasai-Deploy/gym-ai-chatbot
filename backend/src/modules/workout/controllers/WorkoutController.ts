import { Request, Response, NextFunction } from 'express';
import { WorkoutExecutionService } from '../services/WorkoutExecutionService';
import { StateTransitionSchema, MemberPlanSchema, StartSessionSchema, LogSetSchema } from '../domain/WorkoutSchemas';
import { ValidationError, ForbiddenError, PublicAppError } from '@errors/AppError';
import { z } from 'zod';

function parseMemberPlan(body: unknown) {
  if (body && typeof body === 'object' && 'organization_id' in body && body.organization_id != null) {
    throw new ForbiddenError('Personal workout plans cannot be assigned to an organization');
  }
  const parsed = MemberPlanSchema.safeParse(body);
  if (!parsed.success) {
    throw new ValidationError('Invalid workout plan data', parsed.error.format());
  }
  return parsed.data;
}

export class WorkoutController {
  constructor(private readonly executionService: WorkoutExecutionService) {}

  public getExerciseLibrary = async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.executionService.getExerciseLibrary();
      if (result.isFailure()) throw result.error;
      return res.json({ success: true, data: result.value });
    } catch (error) { next(error); }
  };

  // -- PLANS --
  public getPlans = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = (req as any).user.id;
      const result = await this.executionService.getUserPlans(userId);
      if (result.isFailure()) throw result.error;
      return res.status(200).json({ success: true, data: result.value });
    } catch (err) {
      next(err);
    }
  };

  public getPlanById = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = (req as any).user.id;
      const result = await this.executionService.getPlanById(req.params.id, userId);
      if (result.isFailure()) throw result.error;
      return res.status(200).json({ success: true, data: result.value });
    } catch (err) {
      next(err);
    }
  };

  public createPlan = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = (req as any).user.id;
      const result = await this.executionService.createPlan(userId, parseMemberPlan(req.body));
      if (result.isFailure()) throw result.error;
      return res.status(201).json({ success: true, data: result.value });
    } catch (err) {
      next(err);
    }
  };

  public updatePlan = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = (req as any).user.id;
      const result = await this.executionService.updatePlan(req.params.id, userId, parseMemberPlan(req.body));
      if (result.isFailure()) throw result.error;
      return res.status(200).json({ success: true, data: result.value });
    } catch (err) {
      next(err);
    }
  };

  // -- SESSIONS --
  public getToday = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = (req as any).user.id;
      const result = await this.executionService.getTodayWorkout(userId);
      if (result.isFailure()) throw result.error;
      return res.status(200).json({ success: true, data: result.value });
    } catch (err) {
      next(err);
    }
  };

  public startSession = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = (req as any).user.id;
      const parsed = StartSessionSchema.safeParse(req.body || {});
      if (!parsed.success) throw new ValidationError('Invalid workout session data', parsed.error.format());
      const { planId, title } = parsed.data;
      const result = await this.executionService.startSession(userId, planId, title);
      if (result.isFailure()) throw result.error;
      return res.status(201).json({ success: true, data: result.value });
    } catch (err) {
      next(err);
    }
  };

  public getActiveSession = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = (req as any).user.id;
      const result = await this.executionService.getActiveSession(userId);
      if (result.isFailure()) throw result.error;
      return res.status(200).json({ success: true, data: result.value });
    } catch (err) {
      next(err);
    }
  };

  public getSession = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = (req as any).user.id;
      const result = await this.executionService.getSession(req.params.id, userId);
      if (result.isFailure()) throw result.error;

      // Privacy check
      if (result.value && result.value.user_id !== userId) {
        throw new ForbiddenError('Access denied: You cannot view another member workout session');
      }

      return res.status(200).json({ success: true, data: result.value });
    } catch (err) {
      next(err);
    }
  };

  public transitionState = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = StateTransitionSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new ValidationError('Invalid state transition data', parsed.error.format());
      }
      
      const userId = (req as any).user.id;
      const result = await this.executionService.transitionSessionState(req.params.id, userId, parsed.data);
      if (result.isFailure()) throw result.error;
      
      return res.status(200).json({ success: true, data: result.value });
    } catch (err) {
      next(err);
    }
  };

  public completeSession = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = (req as any).user.id;
      const { notes } = req.body || {};
      const result = await this.executionService.completeSession(req.params.id, userId, notes);
      if (result.isFailure()) throw result.error;
      return res.status(200).json({ success: true, data: result.value });
    } catch (err) {
      next(err);
    }
  };

  public completeSet = (_req: Request, _res: Response, next: NextFunction) => {
    next(new PublicAppError(
      'WORKOUT_SET_UPDATE_UNAVAILABLE',
      'Editing a saved workout set is temporarily unavailable.',
      503,
      true,
    ));
  };

  public logSet = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = (req as any).user.id;
      const parsed = LogSetSchema.safeParse(req.body);
      if (!parsed.success) throw new ValidationError('Invalid set data', parsed.error.format());
      const { sessionId, ...data } = parsed.data;
      const result = await this.executionService.logSet(sessionId, userId, data);
      if (result.isFailure()) throw result.error;
      return res.status(201).json({ success: true, data: result.value });
    } catch (err) {
      next(err);
    }
  };

  public getHistory = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = (req as any).user.id;
      const page = z.object({ limit: z.coerce.number().int().min(1).max(100).default(20), offset: z.coerce.number().int().min(0).max(1000000).default(0) }).safeParse(req.query);
      if (!page.success) throw new ValidationError('Invalid workout history pagination');
      const result = await this.executionService.getHistory(userId, page.data.limit, page.data.offset);
      if (result.isFailure()) throw result.error;
      return res.status(200).json({ success: true, data: result.value });
    } catch (err) {
      next(err);
    }
  };
}
