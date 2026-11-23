import { z } from 'zod';

export const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(val: unknown): val is string {
  return typeof val === 'string' && UUID_REGEX.test(val.trim());
}

/**
 * Normalizes an optional exercise ID.
 * If provided value is a valid UUID, preserves it.
 * If provided value is null, undefined, or a non-UUID placeholder (e.g. 'ex-1', 'placeholder', 'none'),
 * normalizes to null since exercise association is optional in exercise_sets.
 */
export function normalizeOptionalExerciseId(val: unknown): string | null {
  if (!val) return null;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (UUID_REGEX.test(trimmed)) {
      return trimmed;
    }
    return null;
  }
  return null;
}

export const WorkoutStateSchema = z.enum([
  'planned', 'ready', 'started', 'paused', 'completed', 'abandoned', 'cancelled'
]);
export type WorkoutState = z.infer<typeof WorkoutStateSchema>;

export const SetStatusSchema = z.enum(['planned', 'completed', 'skipped']);

// -- PLANNING --
export const CreateProgramSchema = z.object({
  title: z.string().min(3),
  description: z.string().optional(),
});
export type CreateProgramDTO = z.infer<typeof CreateProgramSchema>;

export const PublishProgramSchema = z.object({
  programId: z.string().uuid(),
  versionId: z.string().uuid(),
});

export const PlanExerciseSchema = z.object({
  exercise_id: z.string().uuid(),
  target_sets: z.number().int().min(1).max(20),
  target_reps: z.number().int().min(1).max(100),
});
export const PlanScheduleSchema = z.object({ exercises: z.array(PlanExerciseSchema).min(1).max(50) })
  .refine(value => new Set(value.exercises.map(e => e.exercise_id)).size === value.exercises.length, 'Exercises must be unique');
export const StartSessionSchema = z.object({ planId: z.string().uuid().optional(), title: z.string().trim().min(1).max(255).optional() });
export const LogSetSchema = z.object({
  sessionId: z.string().min(1), exercise_id: z.string().uuid().nullable().optional(),
  set_number: z.number().int().min(1).max(100).optional(),
  weight_kg: z.number().min(0).max(1000), reps: z.number().int().min(0).max(1000),
  rpe: z.number().min(1).max(10).nullable().optional(),
});

export const MemberPlanSchema = z.object({
  title: z.string().trim().min(1).max(255).optional(),
  description: z.string().max(2000).nullable().optional(),
  schedule: PlanScheduleSchema.optional(),
  is_active: z.boolean().optional(),
});

// -- EXECUTION --
export const StateTransitionSchema = z.object({
  state: WorkoutStateSchema,
  notes: z.string().optional(),
});
export type StateTransitionDTO = z.infer<typeof StateTransitionSchema>;

export const CompleteSetSchema = z.object({
  weight_kg: z.number().min(0).max(1000).optional(),
  reps: z.number().min(0).max(1000).optional(),
  rpe: z.number().min(0).max(10).optional(),
  tempo: z.string().optional(),
  rest_time_seconds: z.number().min(0).optional(),
});
export type CompleteSetDTO = z.infer<typeof CompleteSetSchema>;

// Core Types
export interface WorkoutSession {
  id: string;
  user_id: string;
  day_id: string | null;
  state: WorkoutState;
  started_at: Date | null;
  completed_at: Date | null;
}

export interface ExerciseSet {
  id: string;
  exercise_session_id: string;
  set_number: number;
  weight_kg?: number;
  reps?: number;
  rpe?: number;
  tempo?: string;
  rest_time_seconds?: number;
  status: 'planned' | 'completed' | 'skipped';
  completed_at?: Date;
}
