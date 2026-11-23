-- Phase 16B: additive only. Review before application to any shared project.
BEGIN;

ALTER TABLE public.v2_workout_sessions ADD COLUMN IF NOT EXISTS exercise_snapshot jsonb NOT NULL DEFAULT '[]'::jsonb;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.v2_workout_sessions'::regclass AND conname = 'workout_snapshot_bounded_array') THEN
    ALTER TABLE public.v2_workout_sessions ADD CONSTRAINT workout_snapshot_bounded_array
      CHECK (jsonb_typeof(exercise_snapshot) = 'array' AND jsonb_array_length(exercise_snapshot) <= 50);
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.ai_consumer_quotas (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id),
  consumed integer NOT NULL CHECK (consumed BETWEEN 1 AND 100),
  resets_at timestamptz NOT NULL
);
ALTER TABLE public.ai_consumer_quotas ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ai_consumer_quotas FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.ai_consumer_quotas TO service_role;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='ai_consumer_quotas' AND policyname='ai_consumer_quotas_service_access') THEN
    CREATE POLICY ai_consumer_quotas_service_access ON public.ai_consumer_quotas TO service_role USING (true) WITH CHECK (true);
  END IF;
END $$;

ALTER TABLE public.v2_fitness_profiles
  ADD COLUMN IF NOT EXISTS calorie_target_kcal integer CHECK (calorie_target_kcal BETWEEN 1 AND 10000),
  ADD COLUMN IF NOT EXISTS protein_target_g numeric CHECK (protein_target_g > 0 AND protein_target_g <= 1000),
  ADD COLUMN IF NOT EXISTS carbs_target_g numeric CHECK (carbs_target_g > 0 AND carbs_target_g <= 2000),
  ADD COLUMN IF NOT EXISTS fat_target_g numeric CHECK (fat_target_g > 0 AND fat_target_g <= 1000),
  ADD COLUMN IF NOT EXISTS water_target_ml integer CHECK (water_target_ml BETWEEN 1 AND 10000),
  ADD COLUMN IF NOT EXISTS age_years integer CHECK (age_years BETWEEN 13 AND 120),
  ADD COLUMN IF NOT EXISTS training_frequency text CHECK (length(training_frequency) <= 100),
  ADD COLUMN IF NOT EXISTS secondary_goal text CHECK (length(secondary_goal) <= 500);

-- Repairs missing personal rows without replacing UUIDs or overwriting existing fields.
CREATE OR REPLACE FUNCTION public.ensure_consumer_profile(p_user_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = p_user_id) THEN RAISE EXCEPTION 'Authenticated user not found'; END IF;
  INSERT INTO public.profiles(id, email, full_name, avatar_url)
    SELECT id, email, raw_user_meta_data->>'full_name', raw_user_meta_data->>'avatar_url' FROM auth.users WHERE id = p_user_id
    ON CONFLICT (id) DO NOTHING;
  INSERT INTO public.v2_fitness_profiles(id) VALUES (p_user_id) ON CONFLICT (id) DO NOTHING;
  INSERT INTO public.user_preferences(id) VALUES (p_user_id) ON CONFLICT (id) DO NOTHING;
  INSERT INTO public.member_settings(id) VALUES (p_user_id) ON CONFLICT (id) DO NOTHING;
END $$;
REVOKE ALL ON FUNCTION public.ensure_consumer_profile(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ensure_consumer_profile(uuid) TO service_role;

-- One row lock per user serializes consumption across every application instance.
-- No caller-supplied limit, time, window or privileged browser invocation.
CREATE OR REPLACE FUNCTION public.consume_consumer_ai_quota(p_user_id uuid)
RETURNS TABLE(allowed boolean, remaining integer, resets_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE v_count integer; v_reset timestamptz; v_now timestamptz := statement_timestamp();
BEGIN
  INSERT INTO public.ai_consumer_quotas AS q(user_id, consumed, resets_at)
  VALUES (p_user_id, 1, v_now + interval '24 hours')
  ON CONFLICT (user_id) DO UPDATE SET
    consumed = CASE WHEN q.resets_at <= v_now THEN 1 ELSE q.consumed + 1 END,
    resets_at = CASE WHEN q.resets_at <= v_now THEN v_now + interval '24 hours' ELSE q.resets_at END
  WHERE q.resets_at <= v_now OR q.consumed < 100
  RETURNING consumed, q.resets_at INTO v_count, v_reset;
  IF FOUND THEN RETURN QUERY SELECT true, 100 - v_count, v_reset;
  ELSE
    SELECT q.resets_at INTO v_reset FROM public.ai_consumer_quotas q WHERE q.user_id = p_user_id;
    RETURN QUERY SELECT false, 0, v_reset;
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.consume_consumer_ai_quota(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_consumer_ai_quota(uuid) TO service_role;

-- Serialize set writes with completion; retrying an exercise/set slot is idempotent.
CREATE OR REPLACE FUNCTION public.log_consumer_workout_set(
  p_user_id uuid, p_session_id uuid, p_exercise_id uuid, p_set_number integer,
  p_reps integer, p_weight_kg numeric, p_rpe numeric DEFAULT NULL
) RETURNS public.exercise_sets
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE s public.v2_workout_sessions; e jsonb; saved public.exercise_sets; slot integer;
BEGIN
  SELECT * INTO s FROM public.v2_workout_sessions WHERE id = p_session_id AND user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Workout not found or access denied' USING ERRCODE = '42501'; END IF;
  IF s.state NOT IN ('started', 'paused') THEN RAISE EXCEPTION 'Workout is closed'; END IF;
  IF jsonb_array_length(s.exercise_snapshot) > 0 THEN
    SELECT value INTO e FROM jsonb_array_elements(s.exercise_snapshot) WHERE value->>'exercise_id' = p_exercise_id::text;
    IF e IS NULL THEN RAISE EXCEPTION 'Exercise is not in the session plan'; END IF;
  END IF;
  slot := p_set_number;
  IF slot IS NULL THEN
    SELECT coalesce(max(set_number), 0) + 1 INTO slot FROM public.exercise_sets
    WHERE session_id = p_session_id AND exercise_id IS NOT DISTINCT FROM p_exercise_id;
  END IF;
  IF slot < 1 OR (e IS NOT NULL AND slot > (e->>'target_sets')::integer) THEN RAISE EXCEPTION 'Invalid set number'; END IF;
  SELECT * INTO saved FROM public.exercise_sets WHERE session_id = p_session_id
    AND exercise_id IS NOT DISTINCT FROM p_exercise_id AND set_number = slot LIMIT 1;
  IF FOUND THEN
    IF saved.reps <> p_reps OR saved.weight_kg <> p_weight_kg OR saved.rpe IS DISTINCT FROM p_rpe THEN
      RAISE EXCEPTION 'Set already saved with different values';
    END IF;
    RETURN saved;
  END IF;
  INSERT INTO public.exercise_sets(session_id, exercise_id, set_number, reps, weight_kg, rpe, status, completed_at)
  VALUES(p_session_id, p_exercise_id, slot, p_reps, p_weight_kg, p_rpe, 'completed', statement_timestamp()) RETURNING * INTO saved;
  RETURN saved;
END $$;
REVOKE ALL ON FUNCTION public.log_consumer_workout_set(uuid,uuid,uuid,integer,integer,numeric,numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.log_consumer_workout_set(uuid,uuid,uuid,integer,integer,numeric,numeric) TO service_role;

CREATE OR REPLACE FUNCTION public.complete_consumer_workout(p_user_id uuid, p_session_id uuid, p_notes text DEFAULT NULL)
RETURNS public.v2_workout_sessions
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE s public.v2_workout_sessions;
BEGIN
  SELECT * INTO s FROM public.v2_workout_sessions WHERE id = p_session_id AND user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Workout not found or access denied' USING ERRCODE = '42501'; END IF;
  IF s.state = 'completed' THEN RETURN s; END IF;
  IF s.state NOT IN ('started','paused') THEN RAISE EXCEPTION 'Workout is closed'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(s.exercise_snapshot) e WHERE (e->>'target_sets')::integer NOT BETWEEN 1 AND 20 OR e->>'target_sets' IS NULL) THEN
    RAISE EXCEPTION 'Invalid exercise set target';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(s.exercise_snapshot) e
    CROSS JOIN LATERAL generate_series(1, (e->>'target_sets')::integer) slot
    WHERE NOT EXISTS (SELECT 1 FROM public.exercise_sets t WHERE t.session_id = s.id
      AND t.exercise_id = (e->>'exercise_id')::uuid AND t.set_number = slot AND t.status = 'completed')
  ) THEN RAISE EXCEPTION 'Complete all planned sets before finishing'; END IF;
  UPDATE public.v2_workout_sessions SET state = 'completed', completed_at = statement_timestamp(),
    updated_at = statement_timestamp(), notes = coalesce(p_notes, notes) WHERE id = s.id RETURNING * INTO s;
  RETURN s;
END $$;
REVOKE ALL ON FUNCTION public.complete_consumer_workout(uuid,uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_consumer_workout(uuid,uuid,text) TO service_role;

CREATE INDEX IF NOT EXISTS idx_water_logs_profile_created ON public.water_logs(profile_id, created_at);
CREATE INDEX IF NOT EXISTS idx_workout_sessions_completed_history ON public.v2_workout_sessions(user_id, completed_at) WHERE state = 'completed';

COMMIT;
