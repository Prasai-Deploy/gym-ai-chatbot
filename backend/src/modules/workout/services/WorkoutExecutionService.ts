import { V2WorkoutSessionRepository, V2WorkoutSessionRecord } from '../repositories/V2WorkoutSessionRepository';
import { WorkoutPlanRepository, WorkoutPlanRecord } from '../repositories/WorkoutPlanRepository';
import { Result, ok, fail } from '@shared/core/Result';
import { AppError, ValidationError, NotFoundError } from '@errors/AppError';
import { StateTransitionDTO, normalizeOptionalExerciseId, PlanScheduleSchema } from '../domain/WorkoutSchemas';
import { eventBus } from '@shared/core/EventBus';

export class WorkoutExecutionService {
  constructor(
    private readonly sessionRepository: V2WorkoutSessionRepository,
    private readonly planRepository: WorkoutPlanRepository
  ) {}

  public async getExerciseLibrary() { return this.planRepository.getExerciseLibrary(); }

  // -- PLANS --
  public async getUserPlans(userId: string): Promise<Result<WorkoutPlanRecord[], AppError>> {
    return this.planRepository.getPlansForUser(userId);
  }

  public async getPlanById(planId: string, userId: string): Promise<Result<WorkoutPlanRecord, AppError>> {
    const res = await this.planRepository.getPlanById(planId, userId);
    if (res.isFailure()) return res as Result<any, AppError>;
    if (!res.value) return fail(new NotFoundError('Workout plan not found'));
    return ok(res.value);
  }

  public async createPlan(userId: string, data: Partial<WorkoutPlanRecord>): Promise<Result<WorkoutPlanRecord, AppError>> {
    if (data.schedule) {
      const parsed = PlanScheduleSchema.safeParse(data.schedule);
      if (!parsed.success) return fail(new ValidationError('A plan needs valid library exercises and set targets'));
      data = { ...data, schedule: parsed.data };
    }
    return this.planRepository.createPlan(userId, data);
  }

  public async updatePlan(planId: string, userId: string, data: Partial<WorkoutPlanRecord>): Promise<Result<WorkoutPlanRecord, AppError>> {
    if (data.schedule) {
      const parsed = PlanScheduleSchema.safeParse(data.schedule);
      if (!parsed.success) return fail(new ValidationError('A plan needs valid library exercises and set targets'));
      data = { ...data, schedule: parsed.data };
    }
    return this.planRepository.updatePlan(planId, userId, data);
  }

  // -- SESSIONS --
  public async getTodayWorkout(userId: string): Promise<Result<{ activeSession: V2WorkoutSessionRecord | null; latestPlan: WorkoutPlanRecord | null }, AppError>> {
    const activeRes = await this.sessionRepository.getActiveSession(userId);
    const plansRes = await this.planRepository.getPlansForUser(userId);

    if (activeRes.isFailure()) return fail(activeRes.error);
    if (plansRes.isFailure()) return fail(plansRes.error);
    const detailed = activeRes.value ? await this.getSession(activeRes.value.id) : ok<any, AppError>(null);
    if (detailed.isFailure()) return fail(detailed.error);
    const activeSession = detailed.value;
    const latestPlan = (plansRes.isSuccess() && plansRes.value.length > 0) ? plansRes.value[0] : null;

    return ok({ activeSession, latestPlan });
  }

  public async startSession(userId: string, planId?: string, title?: string): Promise<Result<V2WorkoutSessionRecord, AppError>> {
    // Validate supplied ownership even when another active session can be resumed.
    if (planId) { const owned = await this.getPlanById(planId, userId); if (owned.isFailure()) return fail(owned.error); }
    const activeRes = await this.sessionRepository.getActiveSession(userId);
    if (activeRes.isFailure()) return fail(activeRes.error);
    if (activeRes.value) return this.getSession(activeRes.value.id);
    let exercises: V2WorkoutSessionRecord['exercise_snapshot'] = [];
    if (planId) {
      const plan = await this.getPlanById(planId, userId);
      if (plan.isFailure()) return fail(plan.error);
      const schedule = PlanScheduleSchema.safeParse(plan.value.schedule);
      if (!schedule.success) return fail(new ValidationError('This plan has no executable exercises. Edit the plan first.'));
      const catalog = await this.planRepository.getCatalogExercises(schedule.data.exercises.map(e => e.exercise_id));
      if (catalog.isFailure()) return fail(catalog.error);
      if (catalog.value.length !== schedule.data.exercises.length) return fail(new ValidationError('A plan exercise is missing from the library'));
      exercises = schedule.data.exercises.map(e => ({ ...e, name: catalog.value.find((item: { id: string; name: string }) => item.id === e.exercise_id)!.name }));
      title = plan.value.title;
    }
    const started = await this.sessionRepository.startSession(userId, planId, title, exercises);
    if (started.isFailure()) {
      // A concurrent start can win the existing single-active-session unique index.
      const concurrent = await this.sessionRepository.getActiveSession(userId);
      if (concurrent.isSuccess() && concurrent.value) return this.getSession(concurrent.value.id);
      return fail(started.error);
    }
    return ok({ ...started.value, sets: [] });
  }

  public async getActiveSession(userId: string): Promise<Result<V2WorkoutSessionRecord | null, AppError>> {
    return this.sessionRepository.getActiveSession(userId);
  }

  public async getSession(sessionId: string, userId?: string): Promise<Result<any, AppError>> {
    const res = await this.sessionRepository.findById(sessionId);
    if (res.isFailure()) return res;
    if (!res.value) return fail(new NotFoundError('Session not found'));
    if (userId && res.value.user_id !== userId) return fail(new AppError('Access denied: You cannot view another member workout session', 403));
    const sets = await this.sessionRepository.getSets(sessionId);
    if (sets.isFailure()) return fail(sets.error);
    return ok({ ...res.value, sets: sets.value });
  }

  public async transitionSessionState(
    sessionId: string, 
    userId: string, 
    dto: StateTransitionDTO
  ): Promise<Result<V2WorkoutSessionRecord, AppError>> {
    const sessionRes = await this.sessionRepository.findById(sessionId);
    if (sessionRes.isFailure()) return sessionRes as Result<any, AppError>;
    
    const session = sessionRes.value;
    if (!session) return fail(new NotFoundError('Session not found'));

    if (session.user_id !== userId) {
      return fail(new AppError('Forbidden: Access denied to another member session', 403));
    }

    if (session.state === 'completed' && dto.state === 'completed') return ok(session as unknown as V2WorkoutSessionRecord);
    if (session.state === 'completed' || session.state === 'abandoned' || session.state === 'cancelled') {
      return fail(new ValidationError('Cannot transition a closed session', {}));
    }

    const result = dto.state === 'completed'
      ? await this.sessionRepository.finishSession(userId, sessionId, dto.notes)
      : await this.sessionRepository.transitionState(sessionId, userId, dto.state, dto.notes);
    
    if (result.isSuccess()) {
      eventBus.publish(`Workout.${dto.state.toUpperCase()}`, {
        sessionId,
        userId,
        notes: dto.notes
      });
    }

    return result;
  }

  public async completeSession(sessionId: string, userId: string, notes?: string): Promise<Result<V2WorkoutSessionRecord, AppError>> {
    return this.transitionSessionState(sessionId, userId, { state: 'completed', notes });
  }

  public async logSet(sessionId: string, userId: string, data: { exercise_id?: string | null; weight_kg?: number; reps?: number; rpe?: number | null; set_number?: number }): Promise<Result<any, AppError>> {
    const sessionRes = await this.sessionRepository.findById(sessionId);
    if (sessionRes.isFailure() || !sessionRes.value) return fail(new NotFoundError('Session not found'));
    if (sessionRes.value.user_id !== userId) return fail(new AppError('Forbidden', 403));

    if (sessionRes.value.state === 'completed' || sessionRes.value.state === 'abandoned' || sessionRes.value.state === 'cancelled') {
      return fail(new ValidationError('Cannot log sets for a closed workout session', { state: sessionRes.value.state }));
    }

    const normalizedExerciseId = normalizeOptionalExerciseId(data.exercise_id);
    return this.sessionRepository.logPlannedSet(userId, sessionId, {
      ...data,
      exercise_id: normalizedExerciseId,
    });
  }

  public async getHistory(userId: string, limit = 20, offset = 0): Promise<Result<V2WorkoutSessionRecord[], AppError>> {
    return this.sessionRepository.getHistory(userId, limit, offset);
  }
}
