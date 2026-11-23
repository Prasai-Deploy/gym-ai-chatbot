import { SupabaseClient } from '@supabase/supabase-js';
import { BaseRepository } from '@shared/database/repositories/BaseRepository';
import { Result, ok, fail } from '@shared/core/Result';
import { AppError, NotFoundError, PublicAppError } from '@errors/AppError';
import { WorkoutSession, WorkoutState } from '../domain/WorkoutSchemas';

export interface V2WorkoutSessionRecord {
  id: string;
  user_id: string;
  plan_id?: string | null;
  day_id?: string | null;
  state: WorkoutState;
  title?: string;
  started_at?: string | null;
  completed_at?: string | null;
  notes?: string | null;
  created_at?: string;
  updated_at?: string;
  exercise_snapshot?: Array<{ exercise_id: string; name: string; target_sets: number; target_reps: number }>;
  sets?: any[];
}

export class V2WorkoutSessionRepository extends BaseRepository<WorkoutSession> {
  constructor(supabase: SupabaseClient) {
    super(supabase, 'v2_workout_sessions');
  }

  public async startSession(userId: string, planId?: string, title?: string, exercises: V2WorkoutSessionRecord['exercise_snapshot'] = []): Promise<Result<V2WorkoutSessionRecord, AppError>> {
    try {
      const { data, error } = await this.supabase
        .from('v2_workout_sessions')
        .insert({
          user_id: userId,
          plan_id: planId || null,
          title: title || 'Workout Session',
          state: 'started',
          started_at: new Date().toISOString(),
          exercise_snapshot: exercises,
        })
        .select()
        .single();

      if (error) throw error;
      return ok(data as V2WorkoutSessionRecord);
    } catch (err: any) {
      return fail(new AppError(err.message, 500));
    }
  }

  public async getActiveSession(userId: string): Promise<Result<V2WorkoutSessionRecord | null, AppError>> {
    try {
      const { data, error } = await this.supabase
        .from('v2_workout_sessions')
        .select('*')
        .eq('user_id', userId)
        .in('state', ['started', 'paused'])
        .order('started_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) throw error;
      return ok(data as V2WorkoutSessionRecord | null);
    } catch (err: any) {
      return fail(new AppError(err.message, 500));
    }
  }

  public async transitionState(
    sessionId: string,
    userId: string,
    newState: WorkoutState,
    notes?: string
  ): Promise<Result<V2WorkoutSessionRecord, AppError>> {
    try {
      const { data: session, error: updateError } = await this.supabase
        .from('v2_workout_sessions')
        .update({
          state: newState,
          ...(notes !== undefined ? { notes } : {}),
          ...(newState === 'completed' || newState === 'abandoned' ? { completed_at: new Date().toISOString() } : {})
        })
        .eq('id', sessionId)
        .eq('user_id', userId)
        .select()
        .single();

      if (updateError) throw updateError;
      if (!session) return fail(new NotFoundError('Session not found or access denied'));

      return ok(session as V2WorkoutSessionRecord);
    } catch (err: any) {
      return fail(new AppError(err.message, 500));
    }
  }

  public async getHistory(userId: string, limit: number = 20, offset = 0): Promise<Result<V2WorkoutSessionRecord[], AppError>> {
    try {
      let query = this.supabase
        .from('v2_workout_sessions')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false }).order('id', { ascending: false });
      query = offset ? query.range(offset, offset + limit - 1) : query.limit(limit);
      const { data, error } = await query;

      if (error) throw error;
      return ok((data || []) as V2WorkoutSessionRecord[]);
    } catch (err: any) {
      return fail(new AppError(err.message, 500));
    }
  }

  public async getSets(sessionId: string): Promise<Result<any[], AppError>> {
    const { data, error } = await this.supabase.from('exercise_sets').select('*').eq('session_id', sessionId)
      .order('set_number', { ascending: true });
    return error ? fail(new AppError('Unable to load saved sets', 500)) : ok(data ?? []);
  }

  public async logPlannedSet(userId: string, sessionId: string, data: any): Promise<Result<any, AppError>> {
    const { data: saved, error } = await this.supabase.rpc('log_consumer_workout_set', {
      p_user_id: userId, p_session_id: sessionId, p_exercise_id: data.exercise_id ?? null,
      p_set_number: data.set_number ?? null, p_reps: data.reps, p_weight_kg: data.weight_kg, p_rpe: data.rpe ?? null,
    });
    if (error?.code === 'P0001') {
      return fail(new PublicAppError('APP_ERROR', 'This set could not be saved. Reload your workout and check the exercise and set number.', 409));
    }
    return error ? fail(new AppError(error.message, error.code === '42501' ? 403 : 500)) : ok(Array.isArray(saved) ? saved[0] : saved);
  }

  public async finishSession(userId: string, sessionId: string, notes?: string): Promise<Result<V2WorkoutSessionRecord, AppError>> {
    const { data, error } = await this.supabase.rpc('complete_consumer_workout', {
      p_user_id: userId, p_session_id: sessionId, p_notes: notes ?? null,
    });
    if (error?.code === 'P0001') {
      return fail(new PublicAppError('APP_ERROR', 'Unable to finish this workout. Confirm it is open and all planned sets are complete.', 409));
    }
    return error ? fail(new AppError(error.message, error.code === '42501' ? 403 : 500)) : ok(Array.isArray(data) ? data[0] : data);
  }
}
