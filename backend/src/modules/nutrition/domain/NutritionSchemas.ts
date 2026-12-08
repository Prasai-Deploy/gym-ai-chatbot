import { z } from 'zod';

export const MealTypeSchema = z.enum(['breakfast', 'lunch', 'dinner', 'snack']);
export type MealType = z.infer<typeof MealTypeSchema>;

export const CreateNutritionLogSchema = z.object({
  date: z.string().date().optional(),
  meal_type: MealTypeSchema.default('snack'),
  food_name: z.string().trim().min(1).max(1000),
  calories: z.number().int().min(0).max(20000),
  protein_g: z.number().min(0).max(1000).optional().default(0),
  carbs_g: z.number().min(0).max(1000).optional().default(0),
  fats_g: z.number().min(0).max(1000).optional().default(0),
});
export type CreateNutritionLogDTO = z.infer<typeof CreateNutritionLogSchema>;

export const UpdateNutritionLogSchema = CreateNutritionLogSchema.partial().extend({
  meal_type: CreateNutritionLogSchema.shape.meal_type.removeDefault().optional(),
  protein_g: CreateNutritionLogSchema.shape.protein_g.removeDefault().optional(),
  carbs_g: CreateNutritionLogSchema.shape.carbs_g.removeDefault().optional(),
  fats_g: CreateNutritionLogSchema.shape.fats_g.removeDefault().optional(),
});
export type UpdateNutritionLogDTO = z.infer<typeof UpdateNutritionLogSchema>;

export const AddWaterLogSchema = z.object({
  amount_ml: z.number().int().positive().max(10000),
  timezone: z.string().max(100).optional(),
  date: z.string().date().optional(),
});
export type AddWaterLogDTO = z.infer<typeof AddWaterLogSchema>;

export interface NutritionLogRecord {
  id: string;
  user_id: string;
  date: string;
  meal_type: MealType;
  food_name: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fats_g: number;
  created_at?: string;
}

export interface WaterLogRecord {
  id: string;
  user_id: string;
  amount_ml: number;
  logged_at?: string;
  created_at?: string;
}
