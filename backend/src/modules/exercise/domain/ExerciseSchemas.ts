import { z } from 'zod';

export const ExerciseDifficultySchema = z.enum(['beginner', 'intermediate', 'advanced']);

export const BaseExerciseSchema = z.object({
  id: z.guid(),
  name: z.string().min(2),
  slug: z.string().min(2),
  description: z.string().nullable(),
  instructions: z.array(z.string()).default([]),
  difficulty: ExerciseDifficultySchema.default('beginner'),
  category_id: z.guid().nullable(),
  movement_pattern_id: z.guid().nullable(),
  exercise_type_id: z.guid().nullable(),
  estimated_calories: z.number().nullable(),
  estimated_met: z.number().nullable(),
  image_url: z.string().url().nullable(),
  video_url: z.string().url().nullable(),
  thumbnail_url: z.string().url().nullable(),
});

export type Exercise = z.infer<typeof BaseExerciseSchema>;

export const CreateExerciseSchema = BaseExerciseSchema.omit({ id: true }).extend({
  primary_muscle_ids: z.array(z.guid()).optional(),
  secondary_muscle_ids: z.array(z.guid()).optional(),
  equipment_ids: z.array(z.guid()).optional(),
  tag_ids: z.array(z.guid()).optional(),
});
export type CreateExerciseDTO = z.infer<typeof CreateExerciseSchema>;

export const UpdateExerciseSchema = CreateExerciseSchema.partial().extend({
  instructions: CreateExerciseSchema.shape.instructions.removeDefault().optional(),
  difficulty: CreateExerciseSchema.shape.difficulty.removeDefault().optional(),
});
export type UpdateExerciseDTO = z.infer<typeof UpdateExerciseSchema>;

export const SearchExerciseQuerySchema = z.object({
  search: z.string().optional(),
  category: z.guid().optional(),
  muscle: z.guid().optional(),
  equipment: z.guid().optional(),
  difficulty: ExerciseDifficultySchema.optional(),
  type: z.guid().optional(),
  pattern: z.guid().optional(),
});
export type SearchExerciseQuery = z.infer<typeof SearchExerciseQuerySchema>;
