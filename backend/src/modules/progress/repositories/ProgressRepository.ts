import { SupabaseClient } from '@supabase/supabase-js';
import { BaseRepository } from '@shared/database/repositories/BaseRepository';
import { Result, ok, fail } from '@shared/core/Result';
import { AppError } from '@errors/AppError';
import { ProgressStatistics } from '../domain/ProgressSchemas';

export class ProgressRepository extends BaseRepository<ProgressStatistics> {
  constructor(supabase: SupabaseClient) {
    super(supabase, 'progress_statistics');
  }

  public async getCompletedWorkouts(userId: string): Promise<Result<any[], AppError>> {
    try {
      const rows: any[] = [];
      for (let offset = 0; ; offset += 500) {
        const { data, error } = await this.supabase.from('v2_workout_sessions').select('*,exercise_sets(*)')
          .eq('user_id', userId).eq('state', 'completed').order('completed_at').order('id').range(offset, offset + 499);
        if (error) throw error;
        rows.push(...(data ?? []));
        if (!data || data.length < 500) break;
      }
      return ok(rows);
    } catch { return fail(new AppError('Unable to load workout source records', 503)); }
  }

  public async getStatsByUserId(userId: string): Promise<Result<ProgressStatistics | null, AppError>> {
    try {
      const { data, error } = await this.supabase
        .from(this.tableName)
        .select('*')
        .eq('user_id', userId)
        .single();
        
      if (error && error.code !== 'PGRST116') throw error; // Ignore not found
      return ok(data as ProgressStatistics | null);
    } catch (err: any) {
      return fail(new AppError(err.message, 500));
    }
  }

  public async upsertStats(userId: string, updates: Partial<ProgressStatistics>): Promise<Result<ProgressStatistics, AppError>> {
    try {
      const payload = { ...updates, user_id: userId };
      const { data, error } = await this.supabase
        .from(this.tableName)
        .upsert(payload, { onConflict: 'user_id' })
        .select()
        .single();
        
      if (error) throw error;
      return ok(data as ProgressStatistics);
    } catch (err: any) {
      return fail(new AppError(err.message, 500));
    }
  }

  public async getSnapshotsByUserId(userId: string): Promise<Result<any[], AppError>> {
    try {
      const { data, error } = await this.supabase
        .from('progress_snapshots')
        .select('*')
        .eq('user_id', userId)
        .order('recorded_at', { ascending: false });

      if (error) throw error;
      return ok(data || []);
    } catch (err: any) {
      return fail(new AppError(err.message, 500));
    }
  }

  public async getHistoryByUserId(userId: string): Promise<Result<any[], AppError>> {
    try {
      const { data, error } = await this.supabase
        .from('progress_snapshots')
        .select('*')
        .eq('user_id', userId)
        .order('recorded_at', { ascending: false });

      if (error) throw error;
      return ok(data || []);
    } catch (err: any) {
      return fail(new AppError(err.message, 500));
    }
  }
}
