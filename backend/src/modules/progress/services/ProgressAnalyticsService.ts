import { calendarDate } from '../../../shared/time/calendarDay';
import { ProgressRepository } from '../repositories/ProgressRepository';
import { Result, ok, fail } from '@shared/core/Result';
import { AppError } from '@errors/AppError';
import { ProgressStatistics } from '../domain/ProgressSchemas';
import { logger } from '@logger/index';

export class ProgressAnalyticsService {
  constructor(private readonly repository: ProgressRepository) {}

  public async getStatistics(userId: string, timezone = 'UTC'): Promise<Result<any, AppError>> {
    const records = await this.repository.getCompletedWorkouts(userId);
    if (records.isFailure()) return fail(records.error);
    return ok(calculateWorkoutProgress(records.value, timezone));
  }

  public async getSnapshots(userId: string): Promise<Result<any[], AppError>> {
    return this.repository.getSnapshotsByUserId(userId);
  }

  public async getHistory(userId: string): Promise<Result<any[], AppError>> {
    return this.repository.getHistoryByUserId(userId);
  }

  public async incrementWorkoutCount(userId: string): Promise<Result<ProgressStatistics, AppError>> {
    const source = await this.getStatistics(userId);
    if (source.isFailure()) return fail(source.error);
    const { workout_count, lifetime_volume_kg, total_training_time_seconds, current_streak, longest_streak, last_workout_date } = source.value;
    return this.repository.upsertStats(userId, { workout_count, lifetime_volume_kg, total_training_time_seconds, current_streak, longest_streak,
      last_workout_date: last_workout_date ? new Date(last_workout_date) : null });
  }
}

/** Recompute from immutable completed source records, never increment an event counter. */
export function calculateWorkoutProgress(records: any[], timezone = 'UTC', now = new Date()) {
  const today = calendarDate(timezone, now);
  const previousDay = (day: string, amount = 1) => new Date(Date.parse(day) - amount * 86_400_000).toISOString().slice(0, 10);
  const days = new Map<string, { volume_kg: number; workout_count: number }>();
  let volume = 0, duration = 0, count = 0;
  for (const record of records) {
    if (record.state !== 'completed' || !record.completed_at || !Number.isFinite(Date.parse(record.completed_at))) continue;
    const date = calendarDate(timezone, new Date(record.completed_at));
    const sets = (record.exercise_sets ?? []).filter((set: any) => set.status === 'completed');
    const lifted = sets.reduce((sum: number, set: any) => sum + Number(set.weight_kg) * Number(set.reps), 0);
    const seconds = Math.max(0, (Date.parse(record.completed_at) - Date.parse(record.started_at)) / 1000);
    volume += lifted; duration += Number.isFinite(seconds) ? seconds : 0; count++;
    const day = days.get(date) ?? { volume_kg: 0, workout_count: 0 };
    days.set(date, { volume_kg: day.volume_kg + lifted, workout_count: day.workout_count + 1 });
  }
  const dates = [...days.keys()].sort();
  let longest = 0, streak = 0;
  dates.forEach((date, index) => { streak = index && dates[index - 1] === previousDay(date) ? streak + 1 : 1; longest = Math.max(longest, streak); });
  let current = 0, cursor = days.has(today) ? today : previousDay(today);
  while (days.has(cursor)) { current++; cursor = previousDay(cursor); }
  const weekly_series = Array.from({ length: 7 }, (_, index) => {
    const date = previousDay(today, 6 - index);
    return { date, ...(days.get(date) ?? { volume_kg: 0, workout_count: 0 }) };
  });
  return { workout_count: count, lifetime_volume_kg: Math.round(volume * 100) / 100,
    total_training_time_seconds: Math.round(duration), current_streak: current, longest_streak: longest,
    last_workout_date: dates.at(-1) ?? null, weekly_series, timezone,
    weekly_workout_count: weekly_series.reduce((sum, day) => sum + day.workout_count, 0) };
}
