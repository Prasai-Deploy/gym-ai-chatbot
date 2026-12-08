import { z } from 'zod';

// Base Profile Schema
export const ProfileSchema = z.object({
  id: z.guid(),
  email: z.string().email(),
  full_name: z.string().nullable(),
  avatar_url: z.string().url().nullable(),
  timezone: z.string().default('UTC'),
});
export type Profile = z.infer<typeof ProfileSchema>;

export const UpdateProfileSchema = ProfileSchema.omit({ id: true, email: true }).partial().extend({
  timezone: ProfileSchema.shape.timezone.removeDefault().optional(),
});
export type UpdateProfileDTO = z.infer<typeof UpdateProfileSchema>;

// Fitness Profile Schema
export const FitnessLevelSchema = z.enum(['beginner', 'intermediate', 'advanced', 'elite']);
export const FitnessProfileSchema = z.object({
  id: z.guid(),
  level: FitnessLevelSchema.default('beginner'),
  height_cm: z.number().positive().nullable(),
  target_weight_kg: z.number().positive().nullable(),
  primary_goal: z.string().nullable(),
  medical_conditions: z.array(z.string()).default([]),
  calorie_target_kcal: z.number().int().positive().max(10000).nullable().optional(),
  protein_target_g: z.number().positive().max(1000).nullable().optional(),
  carbs_target_g: z.number().positive().max(2000).nullable().optional(),
  fat_target_g: z.number().positive().max(1000).nullable().optional(),
  water_target_ml: z.number().int().positive().max(10000).nullable().optional(),
  age_years: z.number().int().min(13).max(120).nullable().optional(),
  training_frequency: z.string().max(100).nullable().optional(),
  secondary_goal: z.string().max(500).nullable().optional(),
});
export type FitnessProfile = z.infer<typeof FitnessProfileSchema>;

export const UpdateFitnessProfileSchema = FitnessProfileSchema.omit({ id: true }).partial().extend({
  level: FitnessProfileSchema.shape.level.removeDefault().optional(),
  medical_conditions: FitnessProfileSchema.shape.medical_conditions.removeDefault().optional(),
});
export type UpdateFitnessProfileDTO = z.infer<typeof UpdateFitnessProfileSchema>;

// Preferences Schema
export const PreferredUnitSchema = z.enum(['metric', 'imperial']);
export const UserPreferencesSchema = z.object({
  id: z.guid(),
  unit_system: PreferredUnitSchema.default('metric'),
  push_notifications_enabled: z.boolean().default(true),
  email_notifications_enabled: z.boolean().default(true),
  weekly_reports_enabled: z.boolean().default(true),
});
export type UserPreferences = z.infer<typeof UserPreferencesSchema>;

export const UpdatePreferencesSchema = UserPreferencesSchema.omit({ id: true }).partial().extend({
  unit_system: UserPreferencesSchema.shape.unit_system.removeDefault().optional(),
  push_notifications_enabled: UserPreferencesSchema.shape.push_notifications_enabled.removeDefault().optional(),
  email_notifications_enabled: UserPreferencesSchema.shape.email_notifications_enabled.removeDefault().optional(),
  weekly_reports_enabled: UserPreferencesSchema.shape.weekly_reports_enabled.removeDefault().optional(),
});
export type UpdatePreferencesDTO = z.infer<typeof UpdatePreferencesSchema>;

// Member Settings Schema
export const MemberSettingsSchema = z.object({
  id: z.guid(),
  theme: z.string().default('system'),
  start_of_week: z.number().min(0).max(6).default(1),
});
export type MemberSettings = z.infer<typeof MemberSettingsSchema>;

export const UpdateMemberSettingsSchema = MemberSettingsSchema.omit({ id: true }).partial().extend({
  theme: MemberSettingsSchema.shape.theme.removeDefault().optional(),
  start_of_week: MemberSettingsSchema.shape.start_of_week.removeDefault().optional(),
});
export type UpdateMemberSettingsDTO = z.infer<typeof UpdateMemberSettingsSchema>;
