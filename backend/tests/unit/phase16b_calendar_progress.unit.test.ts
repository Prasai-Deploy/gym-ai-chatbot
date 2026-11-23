import { describe, expect, it } from 'vitest';
import { calendarDayWindow } from '../../src/shared/time/calendarDay';
import { calculateWorkoutProgress } from '../../src/modules/progress/services/ProgressAnalyticsService';

describe('Phase 16B calendar and source metrics', () => {
  it('uses an inclusive start and exclusive end for the requested Indian calendar day', () => {
    expect(calendarDayWindow('2026-11-18', 'Asia/Kolkata')).toEqual({
      start: '2026-11-17T18:30:00.000Z',
      end: '2026-11-18T18:30:00.000Z',
    });
  });
  it('rejects impossible dates, invalid zones and a skipped civil date', () => {
    expect(() => calendarDayWindow('2026-02-30')).toThrow();
    expect(() => calendarDayWindow('2026-11-18', 'invalid/timezone')).toThrow();
    expect(() => calendarDayWindow('2011-12-30', 'Pacific/Apia')).toThrow();
  });
  it('handles daylight-saving days without assuming 24 hours', () => {
    const spring = calendarDayWindow('2026-03-08', 'America/New_York');
    const fall = calendarDayWindow('2026-11-01', 'America/New_York');
    expect(Date.parse(spring.end) - Date.parse(spring.start)).toBe(23 * 3600000);
    expect(Date.parse(fall.end) - Date.parse(fall.start)).toBe(25 * 3600000);
  });
  it('reports a genuine empty week and zero totals when source history is empty', () => {
    const result = calculateWorkoutProgress([], 'UTC', new Date('2026-11-18T10:00:00Z'));
    expect(result.workout_count).toBe(0);
    expect(result.lifetime_volume_kg).toBe(0);
    expect(result.current_streak).toBe(0);
    expect(result.last_workout_date).toBeNull();
    expect(result.weekly_series).toHaveLength(7);
    expect(result.weekly_series.every((day) => day.volume_kg === 0 && day.workout_count === 0)).toBe(true);
  });
  it('groups by completion in the requested timezone and excludes unfinished workouts and skipped sets', () => {
    const source = [
      {
        state: 'completed',
        started_at: '2026-11-17T18:00:00Z',
        completed_at: '2026-11-17T19:00:00Z',
        exercise_sets: [
          { status: 'completed', weight_kg: '12.5', reps: 8 },
          { status: 'skipped', weight_kg: 500, reps: 8 },
        ],
      },
      {
        state: 'started',
        started_at: '2026-11-18T08:00:00Z',
        exercise_sets: [{ status: 'completed', weight_kg: 100, reps: 8 }],
      },
    ];
    const result = calculateWorkoutProgress(source, 'Asia/Kolkata', new Date('2026-11-18T10:00Z'));
    expect(result.workout_count).toBe(1);
    expect(result.lifetime_volume_kg).toBe(100);
    expect(result.total_training_time_seconds).toBe(3600);
    expect(result.weekly_series.at(-1)).toEqual({ date: '2026-11-18', volume_kg: 100, workout_count: 1 });
  });
});
