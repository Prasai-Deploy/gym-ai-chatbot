import { describe, expect, it } from 'vitest';
import { UpdateExerciseSchema } from '../../src/modules/exercise/domain/ExerciseSchemas';
import {
  UpdateFitnessProfileSchema,
  UpdateMemberSettingsSchema,
  UpdatePreferencesSchema,
  UpdateProfileSchema,
} from '../../src/modules/identity/domain/IdentitySchemas';
import { UpdateNutritionLogSchema } from '../../src/modules/nutrition/domain/NutritionSchemas';
import { memberFeeAction } from '../../src/modules/organization/memberFees.service';

describe('Zod 4 request compatibility', () => {
  it('does not assign create defaults to fields omitted from an update', () => {
    for (const schema of [
      UpdateExerciseSchema, UpdateFitnessProfileSchema, UpdateMemberSettingsSchema,
      UpdateNutritionLogSchema, UpdatePreferencesSchema, UpdateProfileSchema,
    ]) {
      expect(schema.parse({})).toEqual({});
    }
    expect(UpdatePreferencesSchema.parse({ email_notifications_enabled: false }))
      .toEqual({ email_notifications_enabled: false });
  });

  it('preserves PostgreSQL UUID input and rejects non-UUID fee identifiers', () => {
    const fee = {
      kind: 'due',
      requestKey: '11111111-1111-1111-1111-111111111111',
      amountMinor: 10000,
      dueOn: '2026-12-15',
      label: 'Membership',
    };
    expect(memberFeeAction.safeParse(fee).success).toBe(true);
    expect(memberFeeAction.safeParse({ ...fee, requestKey: 'invalid' }).success).toBe(false);
  });
});
