-- STRIVA staff staging checkpoint through the Phase 3 gym release.
-- Schema only. Apply to empty native Supabase after reviewing the source catalog.
BEGIN;
DO $$
BEGIN
  IF to_regclass('public.organizations') IS NOT NULL OR to_regclass('public.profiles') IS NOT NULL
     OR to_regnamespace('private') IS NOT NULL OR to_regclass('auth.users') IS NULL
  THEN RAISE EXCEPTION 'Expected an empty native Supabase application schema'; END IF;
  IF EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid='auth.users'::regclass
             AND tgname='on_auth_user_created' AND NOT tgisinternal)
  THEN RAISE EXCEPTION 'An Auth application trigger already exists'; END IF;
END
$$;
--
-- PostgreSQL database dump
--


-- Dumped from database version 17.12
-- Dumped by pg_dump version 17.12

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: private; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA private;


--
-- Name: public; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA IF NOT EXISTS public;


--
-- Name: SCHEMA public; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON SCHEMA public IS 'standard public schema';


--
-- Name: billing_interval; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.billing_interval AS ENUM (
    'monthly',
    'yearly'
);


--
-- Name: exercise_difficulty; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.exercise_difficulty AS ENUM (
    'beginner',
    'intermediate',
    'advanced'
);


--
-- Name: fitness_level; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.fitness_level AS ENUM (
    'beginner',
    'intermediate',
    'advanced',
    'elite'
);


--
-- Name: invoice_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.invoice_status AS ENUM (
    'paid',
    'open',
    'void',
    'uncollectible'
);


--
-- Name: preferred_unit; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.preferred_unit AS ENUM (
    'metric',
    'imperial'
);


--
-- Name: snapshot_type; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.snapshot_type AS ENUM (
    'daily',
    'weekly',
    'monthly'
);


--
-- Name: subscription_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.subscription_status AS ENUM (
    'active',
    'past_due',
    'canceled',
    'trialing',
    'incomplete'
);


--
-- Name: subscription_tier; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.subscription_tier AS ENUM (
    'free',
    'pro',
    'elite'
);


--
-- Name: can_read_assigned_gym_member(uuid, uuid); Type: FUNCTION; Schema: private; Owner: -
--

CREATE FUNCTION private.can_read_assigned_gym_member(gym uuid, member uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.trainer_member_assignments a
    JOIN public.organization_members staff ON staff.organization_id=a.organization_id AND staff.user_id=a.trainer_user_id
    JOIN public.organization_members m ON m.organization_id=a.organization_id AND m.id=a.member_id
    WHERE a.organization_id=gym AND a.member_id=member AND a.status='active' AND m.role='Member'
      AND staff.user_id=(SELECT auth.uid()) AND staff.status='active' AND lower(btrim(staff.role))='trainer'
  );
$$;


--
-- Name: can_read_gym_member(uuid, uuid); Type: FUNCTION; Schema: private; Owner: -
--

CREATE FUNCTION private.can_read_gym_member(gym_id uuid, member_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
    SELECT public.is_org_manager(gym_id) OR EXISTS (
        SELECT 1
        FROM public.organization_members AS staff
        JOIN public.trainer_member_assignments AS assignment
          ON assignment.organization_id = staff.organization_id
         AND assignment.trainer_user_id = staff.user_id
        JOIN public.organization_members AS member
          ON member.organization_id = assignment.organization_id
         AND member.user_id = assignment.member_user_id
        WHERE staff.organization_id = gym_id
          AND staff.user_id = (SELECT auth.uid()) AND staff.status = 'active'
          AND lower(btrim(staff.role)) = 'trainer'
          AND assignment.member_user_id = member_id AND assignment.status = 'active'
          AND lower(btrim(member.role)) = 'member'
    );
$$;


--
-- Name: gym_fee_balances(uuid, uuid); Type: FUNCTION; Schema: private; Owner: -
--

CREATE FUNCTION private.gym_fee_balances(gym uuid, member uuid) RETURNS TABLE(id uuid, member_id uuid, label text, due_on date, amount_minor integer, paid_minor bigint, voided boolean)
    LANGUAGE sql STABLE
    SET search_path TO ''
    AS $$
  SELECT due.id,due.member_id,due.label,due.entry_on,due.amount_minor,
    coalesce(sum(p.amount_minor),0),EXISTS (
      SELECT 1 FROM public.gym_member_fee_entries v
      WHERE v.organization_id=gym AND v.target_entry_id=due.id AND v.kind='void'
    )
  FROM public.gym_member_fee_entries due
  LEFT JOIN public.gym_member_fee_entries p
    ON p.organization_id=gym AND p.due_id=due.id AND p.kind IN ('payment','correction')
    AND NOT EXISTS (
      SELECT 1 FROM public.gym_member_fee_entries replacement
      WHERE replacement.organization_id=gym AND replacement.target_entry_id=p.id
    )
  WHERE due.organization_id=gym AND due.kind='due' AND (member IS NULL OR due.member_id=member)
  GROUP BY due.id;
$$;


--
-- Name: gym_member_duplicate(uuid, uuid, jsonb, boolean); Type: FUNCTION; Schema: private; Owner: -
--

CREATE FUNCTION private.gym_member_duplicate(gym uuid, member uuid, candidate jsonb, flag_namesakes boolean) RETURNS boolean
    LANGUAGE sql STABLE
    SET search_path TO ''
    AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.organization_members m
    LEFT JOIN public.gym_member_details d ON d.organization_id=m.organization_id AND d.member_id=m.id
    LEFT JOIN public.profiles p ON p.id=m.user_id AND d.member_id IS NULL
    WHERE m.organization_id=gym AND m.id IS DISTINCT FROM member AND m.role='Member'
      AND private.member_name_key(coalesce(d.name,nullif(p.full_name,''),'Member'))=private.member_name_key(candidate->>'name')
      AND (coalesce(d.email,lower(p.email))=candidate->>'email' OR d.phone=candidate->>'phone'
           OR (flag_namesakes AND candidate->>'email' IS NULL AND candidate->>'phone' IS NULL))
  );
$$;


--
-- Name: is_gym_platform_admin(); Type: FUNCTION; Schema: private; Owner: -
--

CREATE FUNCTION private.is_gym_platform_admin() RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
    SELECT EXISTS (
        SELECT 1 FROM auth.users AS u
        WHERE u.id = (SELECT auth.uid())
          AND u.raw_app_meta_data->>'role' = 'Platform Super Admin'
          AND lower(coalesce(u.email, '')) <> 'demo@sweatfix.com'
    );
$$;


--
-- Name: link_gym_member(); Type: FUNCTION; Schema: private; Owner: -
--

CREATE FUNCTION private.link_gym_member() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
DECLARE
  legacy_column text := TG_ARGV[0];
  legacy_user uuid := (to_jsonb(NEW)->>legacy_column)::uuid;
  member public.organization_members%ROWTYPE;
BEGIN
  IF NEW.member_id IS NULL AND legacy_user IS NULL THEN RETURN NEW; END IF;
  SELECT m.* INTO member FROM public.organization_members AS m
  WHERE m.organization_id=NEW.organization_id AND m.role='Member'
    AND (m.id=NEW.member_id OR (NEW.member_id IS NULL AND m.user_id=legacy_user));
  IF NOT FOUND THEN
    IF NEW.member_id IS NOT NULL OR legacy_column='member_user_id' THEN
      RAISE EXCEPTION USING ERRCODE='23503', MESSAGE='Member unavailable in this gym';
    END IF;
    RETURN NEW;
  END IF;
  IF legacy_user IS NOT NULL AND legacy_user IS DISTINCT FROM member.user_id THEN
    RAISE EXCEPTION USING ERRCODE='23503', MESSAGE='Conflicting member identities';
  END IF;
  NEW.member_id := member.id;
  RETURN jsonb_populate_record(NEW, jsonb_build_object(legacy_column,member.user_id));
END;
$$;


--
-- Name: member_name_key(text); Type: FUNCTION; Schema: private; Owner: -
--

CREATE FUNCTION private.member_name_key(value text) RETURNS text
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$ SELECT lower(regexp_replace(btrim(value),'[[:space:]]+',' ','g')); $$;


--
-- Name: assign_gym_member_trainer(uuid, uuid, uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.assign_gym_member_trainer(p_org uuid, p_trainer uuid, p_member uuid, p_user uuid) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
DECLARE
  member public.organization_members%ROWTYPE;
  assignment public.trainer_member_assignments%ROWTYPE;
BEGIN
  SELECT * INTO member FROM public.organization_members
  WHERE organization_id=p_org AND role='Member' AND (id=p_member OR (p_member IS NULL AND user_id=p_user))
  FOR UPDATE;
  IF NOT FOUND THEN RAISE no_data_found; END IF;
  PERFORM 1 FROM public.organization_members WHERE organization_id=p_org AND user_id=p_trainer
    AND role='Trainer' AND status='active' FOR SHARE;
  IF NOT FOUND OR member.user_id=p_trainer THEN RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Trainer unavailable in this gym'; END IF;
  IF EXISTS (SELECT 1 FROM public.trainer_member_assignments
    WHERE organization_id=p_org AND (member_id=member.id OR member_user_id=member.user_id)
      AND status='active' AND trainer_user_id=p_trainer) THEN RAISE unique_violation; END IF;
  UPDATE public.trainer_member_assignments SET status='inactive',updated_at=now()
    WHERE organization_id=p_org AND (member_id=member.id OR member_user_id=member.user_id) AND status='active';
  INSERT INTO public.trainer_member_assignments(organization_id,trainer_user_id,member_id,member_user_id,status)
    VALUES(p_org,p_trainer,member.id,member.user_id,'active') RETURNING * INTO assignment;
  RETURN to_jsonb(assignment);
END;
$$;


--
-- Name: check_in_gym_member(uuid, uuid, uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.check_in_gym_member(p_org uuid, p_member uuid, p_user uuid, p_location uuid) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
DECLARE
  member public.organization_members%ROWTYPE;
  visit public.attendance_logs%ROWTYPE;
BEGIN
  SELECT * INTO member FROM public.organization_members
  WHERE organization_id=p_org AND role='Member' AND (id=p_member OR (p_member IS NULL AND user_id=p_user))
  FOR UPDATE;
  IF NOT FOUND THEN RAISE no_data_found; END IF;
  IF p_location IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.organization_locations WHERE organization_id=p_org AND id=p_location) THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Invalid attendance location';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.attendance_logs WHERE organization_id=p_org
      AND (member_id=member.id OR user_id=member.user_id)
      AND status='active' AND check_in_time>now()-interval '12 hours'
  ) THEN RAISE unique_violation; END IF;
  INSERT INTO public.attendance_logs(organization_id,member_id,user_id,location_id,status)
    VALUES(p_org,member.id,member.user_id,p_location,'active') RETURNING * INTO visit;
  RETURN to_jsonb(visit);
END;
$$;


--
-- Name: enforce_workout_session_state_transition(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.enforce_workout_session_state_transition() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog', 'pg_temp'
    AS $$
BEGIN
    IF OLD.state IN ('completed', 'abandoned', 'cancelled') AND NEW.state <> OLD.state THEN
        RAISE EXCEPTION 'Invalid workout session transition: terminal state "%" cannot be transitioned to "%".', OLD.state, NEW.state;
    END IF;
    RETURN NEW;
END;
$$;


--
-- Name: export_gym_pilot_rows(uuid, text, date, date); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.export_gym_pilot_rows(p_org uuid, p_dataset text, p_from date, p_to date) RETURNS jsonb
    LANGUAGE plpgsql STABLE
    SET search_path TO ''
    AS $$
DECLARE
  result jsonb;
  start_at timestamptz;
  end_at timestamptz;
BEGIN
  IF p_org IS NULL OR p_dataset IS NULL OR p_dataset NOT IN ('members','attendance','trainer-assignments','fees') THEN
    RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Invalid gym export';
  END IF;
  IF p_dataset IN ('attendance','fees') THEN
    IF p_from IS NULL OR p_to IS NULL OR NOT isfinite(p_from) OR NOT isfinite(p_to) OR p_to-p_from NOT BETWEEN 0 AND 89 THEN
      RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Invalid gym export date range';
    END IF;
    start_at := p_from::timestamp AT TIME ZONE 'Asia/Kolkata';
    end_at := (p_to+1)::timestamp AT TIME ZONE 'Asia/Kolkata';
  END IF;

  IF p_dataset='members' THEN
    SELECT jsonb_agg(exported.cells ORDER BY exported.id) INTO result
    FROM (
      SELECT m.id,jsonb_build_array(m.id,coalesce(d.name,nullif(p.full_name,''),'Member'),
        CASE WHEN d.member_id IS NULL THEN p.email ELSE d.email END,d.phone,m.status,d.renewal_date,m.created_at) AS cells
      FROM public.organization_members m
      LEFT JOIN public.gym_member_details d ON d.organization_id=m.organization_id AND d.member_id=m.id
      LEFT JOIN public.profiles p ON p.id=m.user_id
      WHERE m.organization_id=p_org AND m.role='Member'
      ORDER BY m.id LIMIT 20001
    ) AS exported;
  ELSIF p_dataset='attendance' THEN
    SELECT jsonb_agg(exported.cells ORDER BY exported.instant,exported.id) INTO result
    FROM (
      SELECT a.id,a.check_in_time AS instant,jsonb_build_array(a.id,a.member_id,coalesce(d.name,nullif(p.full_name,''),'Member'),
        a.check_in_time,a.check_out_time,a.duration_minutes,a.status,l.name) AS cells
      FROM public.attendance_logs a
      LEFT JOIN public.gym_member_details d ON d.organization_id=a.organization_id AND d.member_id=a.member_id
      LEFT JOIN public.profiles p ON p.id=a.user_id
      LEFT JOIN public.organization_locations l ON l.organization_id=a.organization_id AND l.id=a.location_id
      WHERE a.organization_id=p_org AND a.check_in_time>=start_at AND a.check_in_time<end_at
      ORDER BY a.check_in_time,a.id LIMIT 20001
    ) AS exported;
  ELSIF p_dataset='trainer-assignments' THEN
    SELECT jsonb_agg(exported.cells ORDER BY exported.id) INTO result
    FROM (
      SELECT a.id,jsonb_build_array(a.id,m.id,coalesce(d.name,nullif(p.full_name,''),'Member'),a.trainer_user_id,
        coalesce(nullif(t.full_name,''),'Trainer'),a.assigned_at) AS cells
      FROM public.trainer_member_assignments a
      JOIN public.organization_members m ON m.organization_id=a.organization_id AND m.role='Member'
        AND (m.id=a.member_id OR (a.member_id IS NULL AND m.user_id=a.member_user_id))
      JOIN public.organization_members staff ON staff.organization_id=a.organization_id AND staff.user_id=a.trainer_user_id
        AND staff.role='Trainer' AND staff.status='active'
      LEFT JOIN public.gym_member_details d ON d.organization_id=m.organization_id AND d.member_id=m.id
      LEFT JOIN public.profiles p ON p.id=m.user_id
      LEFT JOIN public.profiles t ON t.id=a.trainer_user_id
      WHERE a.organization_id=p_org AND a.status='active'
      ORDER BY a.id LIMIT 20001
    ) AS exported;
  ELSE
    SELECT jsonb_agg(exported.cells ORDER BY exported.instant,exported.id) INTO result
    FROM (
      SELECT e.id,e.recorded_at AS instant,jsonb_build_array(e.id,e.member_id,coalesce(d.name,nullif(p.full_name,''),'Member'),
        e.kind,coalesce(e.label,due.label),e.due_id,e.target_entry_id,e.amount_minor,'INR',e.entry_on,e.method,e.reference,
        e.reason,e.recorded_at,e.recorded_by,EXISTS(SELECT 1 FROM public.gym_member_fee_entries replacement
          WHERE replacement.organization_id=p_org AND replacement.target_entry_id=e.id)) AS cells
      FROM public.gym_member_fee_entries e
      JOIN public.organization_members m ON m.organization_id=e.organization_id AND m.id=e.member_id
      LEFT JOIN public.gym_member_details d ON d.organization_id=m.organization_id AND d.member_id=m.id
      LEFT JOIN public.profiles p ON p.id=m.user_id
      LEFT JOIN public.gym_member_fee_entries due ON due.organization_id=e.organization_id AND due.member_id=e.member_id AND due.id=e.due_id
      WHERE e.organization_id=p_org AND e.recorded_at>=start_at AND e.recorded_at<end_at
      ORDER BY e.recorded_at,e.id LIMIT 20001
    ) AS exported;
  END IF;
  RETURN coalesce(result,'[]'::jsonb);
END;
$$;


--
-- Name: get_admin_role(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.get_admin_role() RETURNS character varying
    LANGUAGE sql STABLE
    SET search_path TO 'pg_catalog', 'pg_temp'
    AS $$
  SELECT role FROM public.admins 
  WHERE email = auth.jwt() ->> 'email'
  LIMIT 1;
$$;


--
-- Name: handle_new_user(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.handle_new_user() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'pg_temp'
    AS $$
BEGIN
    -- 1. Identity, fitness profile, preferences, and settings provisioning
    -- All table references fully schema-qualified to public.*
    INSERT INTO public.profiles (id, email, full_name, avatar_url)
    VALUES (
        NEW.id,
        NEW.email,
        NEW.raw_user_meta_data->>'full_name',
        NEW.raw_user_meta_data->>'avatar_url'
    ) ON CONFLICT (id) DO NOTHING;
    
    INSERT INTO public.v2_fitness_profiles (id) VALUES (NEW.id) ON CONFLICT (id) DO NOTHING;
    INSERT INTO public.user_preferences (id) VALUES (NEW.id) ON CONFLICT (id) DO NOTHING;
    INSERT INTO public.member_settings (id) VALUES (NEW.id) ON CONFLICT (id) DO NOTHING;

    -- 2. Subscription & Trial Provisioning
    IF NEW.email = 'demo@sweatfix.com' THEN
        INSERT INTO public.subscriptions (
            user_id, tier, interval, status, provider,
            trial_started_at, trial_ends_at, current_period_start, current_period_end, cancel_at_period_end
        ) VALUES (
            NEW.id, 'free', 'monthly', 'active', 'razorpay',
            NULL, NULL, NOW(), NOW() + INTERVAL '100 years', FALSE
        ) ON CONFLICT (user_id) DO NOTHING;
    ELSE
        INSERT INTO public.subscriptions (
            user_id, tier, interval, status, provider,
            trial_started_at, trial_ends_at, current_period_start, current_period_end, cancel_at_period_end
        ) VALUES (
            NEW.id, 'pro', 'monthly', 'trialing', 'razorpay',
            NOW(), NOW() + INTERVAL '14 days', NOW(), NOW() + INTERVAL '14 days', FALSE
        ) ON CONFLICT (user_id) DO NOTHING;
    END IF;

    RETURN NEW;
END;
$$;


--
-- Name: import_gym_members(uuid, uuid, jsonb, boolean, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.import_gym_members(p_org uuid, p_actor uuid, p_rows jsonb, p_commit boolean, p_checksum text) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $_$
DECLARE
  candidate jsonb;
  accepted jsonb := '[]';
  results jsonb := '[]';
  outcome jsonb;
  base jsonb;
  existing uuid;
  eligible integer := 0;
  duplicate_count integer := 0;
  invalid_count integer := 0;
BEGIN
  IF jsonb_array_length(p_rows) NOT BETWEEN 1 AND 2000 OR p_checksum !~ '^[a-f0-9]{64}$' THEN
    RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Invalid member import';
  END IF;
  IF p_commit THEN
    PERFORM pg_advisory_xact_lock(hashtextextended('striva-member:' || p_org::text,0));
    SELECT i.outcome INTO outcome FROM public.gym_member_imports i WHERE organization_id=p_org AND checksum=p_checksum;
    IF FOUND THEN RETURN outcome; END IF;
  END IF;
  FOR candidate IN SELECT value FROM jsonb_array_elements(p_rows) LOOP
    base := jsonb_build_object('rowNumber',candidate->'rowNumber');
    IF candidate ? 'reason' THEN
      invalid_count := invalid_count+1;
      results := results || (base || jsonb_build_object('status','invalid','reason',candidate->>'reason'));
    ELSIF private.gym_member_duplicate(p_org,NULL,candidate,true) OR EXISTS (
      SELECT 1 FROM jsonb_array_elements(accepted) a
      WHERE private.member_name_key(a->>'name')=private.member_name_key(candidate->>'name')
        AND (a->>'email'=candidate->>'email' OR a->>'phone'=candidate->>'phone'
             OR (candidate->>'email' IS NULL AND candidate->>'phone' IS NULL)
             OR (a->>'email' IS NULL AND a->>'phone' IS NULL))
    ) THEN
      duplicate_count := duplicate_count+1;
      results := results || (base || jsonb_build_object('status','duplicate','reason','Matching member or namesake requires review.'));
    ELSE
      eligible := eligible+1;
      accepted := accepted || candidate;
      IF p_commit THEN
        existing := (public.save_gym_member(p_org,p_actor,NULL,candidate)->>'id')::uuid;
        results := results || (base || jsonb_build_object('status','created','memberId',existing));
      ELSE
        results := results || (base || jsonb_build_object('status','ready','name',candidate->>'name'));
      END IF;
    END IF;
  END LOOP;
  outcome := jsonb_build_object('rows',results,'ready',CASE WHEN p_commit THEN 0 ELSE eligible END,
    'created',CASE WHEN p_commit THEN eligible ELSE 0 END,'duplicates',duplicate_count,'invalid',invalid_count);
  IF p_commit THEN
    INSERT INTO public.gym_member_imports VALUES(p_org,p_checksum,p_actor,now(),outcome);
    INSERT INTO public.organization_audit_logs(organization_id,user_id,action,entity_type,metadata)
      VALUES(p_org,p_actor,'member.imported','organization_member',outcome-'rows');
  END IF;
  RETURN outcome;
END;
$_$;


--
-- Name: is_admin(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.is_admin() RETURNS boolean
    LANGUAGE sql STABLE
    SET search_path TO 'pg_catalog', 'pg_temp'
    AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.admins 
    WHERE email = auth.jwt() ->> 'email'
  );
$$;


--
-- Name: is_org_manager(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.is_org_manager(target_org_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.organizations AS o
        WHERE o.id = target_org_id AND o.owner_id = (SELECT auth.uid())
    ) OR EXISTS (
        SELECT 1 FROM public.organization_members AS m
        WHERE m.organization_id = target_org_id
          AND m.user_id = (SELECT auth.uid()) AND m.status = 'active'
          AND lower(btrim(m.role)) IN (
              'organization owner', 'gym owner', 'owner', 'gym manager', 'platform super admin'
          )
    );
$$;


--
-- Name: is_org_member(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.is_org_member(target_org_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.organizations AS o
        WHERE o.id = target_org_id AND o.owner_id = (SELECT auth.uid())
    ) OR EXISTS (
        SELECT 1 FROM public.organization_members AS m
        WHERE m.organization_id = target_org_id
          AND m.user_id = (SELECT auth.uid()) AND m.status = 'active'
    );
$$;


--
-- Name: read_gym_fee_overview(uuid, integer, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.read_gym_fee_overview(p_org uuid, p_page integer, p_search text) RETURNS jsonb
    LANGUAGE plpgsql STABLE
    SET search_path TO ''
    AS $$
DECLARE
  result jsonb;
  today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
BEGIN
  IF p_page IS NULL OR p_page NOT BETWEEN 1 AND 10000 OR char_length(coalesce(p_search,''))>100 THEN
    RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Invalid fees overview page';
  END IF;
  WITH balances AS MATERIALIZED (
    SELECT b.member_id,sum(b.amount_minor-b.paid_minor) outstanding,
           sum(b.amount_minor-b.paid_minor) FILTER (WHERE b.due_on<today) overdue
    FROM private.gym_fee_balances(p_org,NULL) b WHERE NOT b.voided GROUP BY b.member_id
  ), roster AS MATERIALIZED (
    SELECT m.id,coalesce(d.name,nullif(p.full_name,''),'Member') name,m.status,d.renewal_date,
      coalesce(b.outstanding,0) outstanding,coalesce(b.overdue,0) overdue
    FROM public.organization_members m
    LEFT JOIN public.gym_member_details d ON d.organization_id=m.organization_id AND d.member_id=m.id
    LEFT JOIN public.profiles p ON p.id=m.user_id
    LEFT JOIN balances b ON b.member_id=m.id
    WHERE m.organization_id=p_org AND m.role='Member'
      AND (coalesce(p_search,'')='' OR strpos(lower(coalesce(d.name,nullif(p.full_name,''),'Member')),lower(p_search))>0)
  ), visible AS (
    SELECT * FROM roster ORDER BY overdue DESC,outstanding DESC,renewal_date NULLS LAST,name,id
    LIMIT 20 OFFSET (p_page-1)*20
  )
  SELECT jsonb_build_object('currency','INR','total',(SELECT count(*) FROM roster),
    'outstandingMinor',coalesce((SELECT sum(outstanding) FROM roster),0),
    'overdueMinor',coalesce((SELECT sum(overdue) FROM roster),0),
    'renewalsSoon',(SELECT count(*) FROM roster WHERE status='active' AND renewal_date BETWEEN today AND today+30),
    'members',coalesce((SELECT jsonb_agg(jsonb_build_object(
      'memberId',id,'name',name,'status',status,'renewalOn',renewal_date,'outstandingMinor',outstanding,'overdueMinor',overdue)
      ORDER BY overdue DESC,outstanding DESC,renewal_date NULLS LAST,name,id) FROM visible),'[]'::jsonb))
  INTO result;
  RETURN result;
END;
$$;


--
-- Name: read_gym_member_directory(uuid, integer, integer, text, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.read_gym_member_directory(p_organization_id uuid, p_page integer, p_limit integer, p_search text, p_status text, p_role text) RETURNS jsonb
    LANGUAGE plpgsql STABLE
    SET search_path TO ''
    AS $$
DECLARE result jsonb;
BEGIN
  IF p_organization_id IS NULL OR p_page IS NULL OR p_page NOT BETWEEN 1 AND 10000
     OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100 OR p_status IS NULL
     OR p_status NOT IN ('all','active','inactive','trial')
     OR char_length(coalesce(p_search,''))>100 OR char_length(coalesce(p_role,''))>50 THEN
    RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Invalid member directory parameters';
  END IF;
  WITH eligible AS NOT MATERIALIZED (
    SELECT m.id,m.user_id,m.role,m.status,m.created_at,m.location_id,
      coalesce(d.name,nullif(p.full_name,''),'Member') name,
      CASE WHEN d.member_id IS NULL THEN coalesce(p.email,'') ELSE coalesce(d.email,'') END email,
      p.avatar_url,d.phone,d.renewal_date
    FROM public.organization_members m
    LEFT JOIN public.gym_member_details d ON d.organization_id=m.organization_id AND d.member_id=m.id AND m.role='Member'
    LEFT JOIN public.profiles p ON p.id=m.user_id
    WHERE m.organization_id=p_organization_id
      AND (p_role IS NULL OR p_role='all' OR m.role=p_role)
      AND (p_status='all' OR (p_status='active' AND m.status='active') OR (p_status='inactive' AND m.status IS DISTINCT FROM 'active'))
      AND (nullif(p_search,'') IS NULL
        OR strpos(lower(coalesce(d.name,nullif(p.full_name,''),'Member')),lower(p_search))>0
        OR strpos(lower(CASE WHEN d.member_id IS NULL THEN coalesce(p.email,'') ELSE coalesce(d.email,'') END),lower(p_search))>0
        OR strpos(coalesce(d.phone,''),p_search)>0)
  ), page AS (
    SELECT * FROM eligible ORDER BY created_at DESC,id ASC LIMIT p_limit OFFSET (p_page-1)*p_limit
  )
  SELECT jsonb_build_object('total',(SELECT count(*) FROM eligible),'items',coalesce(jsonb_agg(
    jsonb_build_object('id',page.id,'userId',page.user_id,'name',page.name,'email',page.email,'avatarUrl',page.avatar_url,
      'role',coalesce(nullif(page.role,''),'Member'),'status',CASE WHEN page.status='active' THEN 'active' ELSE 'inactive' END,
      'membershipTier',NULL,'isTrial',false,'trialEndsAt',NULL,'joinedAt',page.created_at,
      'lastActivityAt',greatest(by_member.check_in_time,by_user.check_in_time),'locationId',location.id,'locationName',location.name,
      'phone',page.phone,'renewalDate',page.renewal_date) ORDER BY page.created_at DESC,page.id ASC),'[]'::jsonb))
  INTO result FROM page
  LEFT JOIN public.organization_locations location ON location.id=page.location_id AND location.organization_id=p_organization_id
  LEFT JOIN LATERAL (
    SELECT check_in_time FROM public.attendance_logs WHERE organization_id=p_organization_id AND member_id=page.id
    ORDER BY check_in_time DESC LIMIT 1
  ) by_member ON true
  LEFT JOIN LATERAL (
    SELECT check_in_time FROM public.attendance_logs WHERE organization_id=p_organization_id AND user_id=page.user_id
    ORDER BY check_in_time DESC LIMIT 1
  ) by_user ON true;
  RETURN result;
END;
$$;


--
-- Name: read_gym_member_fees(uuid, uuid, integer, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.read_gym_member_fees(p_org uuid, p_member uuid, p_due_page integer, p_history_page integer) RETURNS jsonb
    LANGUAGE plpgsql STABLE
    SET search_path TO ''
    AS $$
DECLARE result jsonb;
BEGIN
  IF p_due_page IS NULL OR p_history_page IS NULL OR p_due_page NOT BETWEEN 1 AND 10000 OR p_history_page NOT BETWEEN 1 AND 10000 THEN
    RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Invalid fee ledger page';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.organization_members WHERE organization_id=p_org AND id=p_member AND role='Member') THEN
    RAISE no_data_found;
  END IF;
  WITH dues AS MATERIALIZED (
    SELECT b.*,CASE WHEN b.voided THEN 0 ELSE b.amount_minor-b.paid_minor END outstanding
    FROM private.gym_fee_balances(p_org,p_member) b
  ), due_page AS (
    SELECT * FROM dues ORDER BY (outstanding>0) DESC,due_on,id LIMIT 20 OFFSET (p_due_page-1)*20
  ), history_page AS (
    SELECT e.id,e.kind,e.due_id,e.target_entry_id,e.amount_minor,e.entry_on,e.method,e.reference,e.label,e.reason,
      e.recorded_by,e.recorded_at,coalesce(nullif(p.full_name,''),p.email) actor_name, due.label due_label,
      EXISTS(SELECT 1 FROM public.gym_member_fee_entries r
             WHERE r.organization_id=p_org AND r.target_entry_id=e.id) replaced
    FROM public.gym_member_fee_entries e
    LEFT JOIN public.profiles p ON p.id=e.recorded_by
    LEFT JOIN public.gym_member_fee_entries due ON due.organization_id=e.organization_id AND due.id=e.due_id
    WHERE e.organization_id=p_org AND e.member_id=p_member
    ORDER BY e.recorded_at DESC,e.id DESC LIMIT 20 OFFSET (p_history_page-1)*20
  )
  SELECT jsonb_build_object(
    'currency','INR','outstandingMinor',coalesce((SELECT sum(outstanding) FROM dues),0),
    'paidMinor',coalesce((SELECT sum(paid_minor) FROM dues),0),
    'overdueMinor',coalesce((SELECT sum(outstanding) FROM dues WHERE due_on<(now() AT TIME ZONE 'Asia/Kolkata')::date),0),
    'dueCount',(SELECT count(*) FROM dues),
    'historyCount',(SELECT count(*) FROM public.gym_member_fee_entries WHERE organization_id=p_org AND member_id=p_member),
    'dues',coalesce((SELECT jsonb_agg(jsonb_build_object(
      'id',id,'label',label,'dueOn',due_on,'amountMinor',amount_minor,'paidMinor',paid_minor,'openMinor',outstanding,'voided',voided)
      ORDER BY (outstanding>0) DESC,due_on,id) FROM due_page),'[]'::jsonb),
    'history',coalesce((SELECT jsonb_agg(jsonb_build_object(
      'id',id,'kind',kind,'dueId',due_id,'targetId',target_entry_id,'amountMinor',amount_minor,'date',entry_on,'method',method,
      'reference',reference,'label',coalesce(label,due_label),'reason',reason,'actorId',recorded_by,'actorName',actor_name,
      'recordedAt',recorded_at,'replaced',replaced) ORDER BY recorded_at DESC,id DESC) FROM history_page),'[]'::jsonb)
  ) INTO result;
  RETURN result;
END;
$$;


--
-- Name: read_gym_trainer_roster(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.read_gym_trainer_roster(p_org uuid, p_trainer uuid) RETURNS jsonb
    LANGUAGE sql STABLE
    SET search_path TO ''
    AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'assignmentId',a.id,'memberId',m.id,'memberUserId',m.user_id,
    'name',coalesce(d.name,nullif(p.full_name,''),'Member'),
    'email',CASE WHEN d.member_id IS NULL THEN coalesce(p.email,'') ELSE coalesce(d.email,'') END,
    'avatarUrl',p.avatar_url,'status',a.status,'assignedAt',a.assigned_at
  ) ORDER BY a.assigned_at DESC,a.id),'[]'::jsonb)
  FROM public.trainer_member_assignments a
  JOIN public.organization_members m ON m.organization_id=a.organization_id AND m.role='Member'
    AND (m.id=a.member_id OR (a.member_id IS NULL AND m.user_id=a.member_user_id))
  LEFT JOIN public.gym_member_details d ON d.organization_id=m.organization_id AND d.member_id=m.id
  LEFT JOIN public.profiles p ON p.id=m.user_id
  WHERE a.organization_id=p_org AND a.trainer_user_id=p_trainer AND a.status='active';
$$;


--
-- Name: record_gym_member_fee(uuid, uuid, uuid, uuid, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.record_gym_member_fee(p_org uuid, p_member uuid, p_actor uuid, p_request uuid, p_action jsonb) RETURNS uuid
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
DECLARE
  action text := p_action->>'kind';
  amount integer := (p_action->>'amountMinor')::integer;
  action_date date := coalesce(p_action->>'dueOn',p_action->>'receivedOn')::date;
  method text := p_action->>'method';
  target uuid := (p_action->>'targetId')::uuid;
  due_id uuid := (p_action->>'dueId')::uuid;
  previous public.gym_member_fee_entries%ROWTYPE;
  balance record;
  inserted uuid;
BEGIN
  IF p_actor IS NULL OR p_request IS NULL OR action IS NULL OR action NOT IN ('due','payment','correction','void') THEN
    RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Invalid fee action';
  END IF;
  -- Serializes allocations and corrections for this gym member.
  PERFORM 1 FROM public.organization_members WHERE organization_id=p_org AND id=p_member AND role='Member' FOR UPDATE;
  IF NOT FOUND THEN RAISE no_data_found; END IF;
  SELECT * INTO previous FROM public.gym_member_fee_entries WHERE organization_id=p_org AND request_key=p_request;
  IF FOUND THEN
    IF previous.member_id=p_member AND previous.request_payload=p_action THEN RETURN previous.id; END IF;
    RAISE unique_violation;
  END IF;

  IF action IN ('correction','void') THEN
    SELECT * INTO previous FROM public.gym_member_fee_entries
      WHERE organization_id=p_org AND member_id=p_member AND id=target;
    IF NOT FOUND THEN RAISE no_data_found; END IF;
    IF previous.kind='void' OR (action='correction' AND previous.kind NOT IN ('payment','correction'))
       OR EXISTS (SELECT 1 FROM public.gym_member_fee_entries WHERE organization_id=p_org AND target_entry_id=target) THEN
      RAISE unique_violation;
    END IF;
    due_id := coalesce(previous.due_id,previous.id);
  END IF;

  IF action IN ('payment','correction') AND (action_date IS NULL OR action_date>(now() AT TIME ZONE 'Asia/Kolkata')::date) THEN
    RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Invalid payment date';
  END IF;
  IF action <> 'due' THEN
    SELECT * INTO balance FROM private.gym_fee_balances(p_org,p_member) WHERE id=due_id;
    IF NOT FOUND THEN RAISE no_data_found; END IF;
    IF balance.voided OR (action='void' AND previous.kind='due' AND balance.paid_minor>0) THEN
      RAISE unique_violation;
    END IF;
    IF action IN ('payment','correction') AND amount >
       (balance.amount_minor-balance.paid_minor+(CASE WHEN action='correction' THEN previous.amount_minor ELSE 0 END)) THEN
      RAISE unique_violation;
    END IF;
  END IF;

  INSERT INTO public.gym_member_fee_entries(
    organization_id,member_id,kind,due_id,target_entry_id,amount_minor,entry_on,method,reference,label,reason,
    recorded_by,request_key,request_payload
  ) VALUES (
    p_org,p_member,action,due_id,target,amount,action_date,method,p_action->>'reference',p_action->>'label',
    p_action->>'reason',p_actor,p_request,p_action
  ) RETURNING id INTO inserted;
  RETURN inserted;
END;
$$;


--
-- Name: record_gym_plan_month(uuid, text, integer, date, uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.record_gym_plan_month(p_organization_id uuid, p_plan_code text, p_plan_version integer, p_starts_on date, p_request_key uuid, p_recorded_by uuid) RETURNS void
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
DECLARE
  existing public.gym_plan_periods%ROWTYPE;
BEGIN
  IF p_organization_id IS NULL OR p_request_key IS NULL OR p_recorded_by IS NULL
     OR p_starts_on IS NULL OR NOT isfinite(p_starts_on) OR extract(day FROM p_starts_on) <> 1 THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Invalid plan month parameters';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.gym_plan_versions
    WHERE code = p_plan_code AND version = p_plan_version
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Plan version does not exist';
  END IF;

  INSERT INTO public.gym_plan_periods
    (organization_id, starts_on, plan_code, plan_version, request_key, recorded_by)
  VALUES (p_organization_id, p_starts_on, p_plan_code, p_plan_version, p_request_key, p_recorded_by)
  ON CONFLICT DO NOTHING;
  IF FOUND THEN RETURN; END IF;

  SELECT * INTO existing
  FROM public.gym_plan_periods
  WHERE organization_id = p_organization_id AND request_key = p_request_key;
  IF FOUND AND existing.starts_on = p_starts_on AND existing.plan_code = p_plan_code
     AND existing.plan_version = p_plan_version THEN
    RETURN;
  END IF;

  RAISE EXCEPTION USING ERRCODE = '23505', MESSAGE = 'Plan month or idempotency key already recorded';
END;
$$;


--
-- Name: reset_demo_account(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.reset_demo_account(target_user_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'pg_temp'
    AS $$
DECLARE
    v_demo_email TEXT;
    v_mapping_count INT;
    v_legacy_user_id INT;
BEGIN
    -- A. Input Validation & Fail-Closed Guard
    IF target_user_id IS NULL THEN
        RAISE EXCEPTION 'Target user ID must not be null';
    END IF;

    -- B. Verify Target Account Belongs Strictly to a Demo Account
    SELECT email INTO v_demo_email 
    FROM public.profiles 
    WHERE id = target_user_id;

    IF v_demo_email IS NULL THEN
        RAISE EXCEPTION 'Target user profile not found: %', target_user_id;
    END IF;

    IF LOWER(v_demo_email) <> 'demo@sweatfix.com' THEN
        RAISE EXCEPTION 'Security violation: reset_demo_account is restricted strictly to verified demo accounts (demo@sweatfix.com). Target email: %', v_demo_email;
    END IF;

    -- C. Dependency-Safe Atomic Deletion Sequence
    -- Step 1: Child exercise sets (must precede parent workout sessions)
    DELETE FROM public.exercise_sets 
    WHERE session_id IN (
        SELECT id FROM public.v2_workout_sessions WHERE user_id = target_user_id
    );

    -- Step 2: Modern V2 domain records (UUID-based predicates)
    DELETE FROM public.v2_workout_sessions WHERE user_id = target_user_id;
    DELETE FROM public.v2_workout_plans WHERE user_id = target_user_id;
    DELETE FROM public.v2_nutrition_logs WHERE user_id = target_user_id;

    -- Step 3: Resolve legacy integer identity via public.legacy_user_id_map
    -- Strict 1:1 integrity check: ensure at most one legacy ID maps to this profile
    SELECT COUNT(*), MAX(legacy_integer_id)
    INTO v_mapping_count, v_legacy_user_id
    FROM public.legacy_user_id_map
    WHERE profile_id = target_user_id;

    IF v_mapping_count > 1 THEN
        RAISE EXCEPTION 'Integrity violation: multiple legacy mappings found for target user %', target_user_id;
    END IF;

    -- Hydration cleanup: handles V2 profile_id and mapped legacy user_id
    DELETE FROM public.water_logs 
    WHERE profile_id = target_user_id 
       OR (v_legacy_user_id IS NOT NULL AND user_id = v_legacy_user_id);

    -- Step 4: Quarantined legacy tables strictly scoped to resolved legacy integer ID
    -- If no legacy mapping exists, skip legacy table deletions (preserves safe V2-only reset)
    IF v_legacy_user_id IS NOT NULL THEN
        DELETE FROM public.user_fitness_plans WHERE user_id = v_legacy_user_id;
        DELETE FROM public.chatbot_generated_plans WHERE user_id = v_legacy_user_id;
        DELETE FROM public.chatbot_generated_workouts WHERE user_id = v_legacy_user_id;
        DELETE FROM public.chatbot_generated_diets WHERE user_id = v_legacy_user_id;
        DELETE FROM public.workout_logs WHERE user_id = v_legacy_user_id;
        DELETE FROM public.workout_sessions WHERE user_id = v_legacy_user_id;
        DELETE FROM public.workout_plans WHERE user_id = v_legacy_user_id;
        DELETE FROM public.progress_logs WHERE user_id = v_legacy_user_id;
        DELETE FROM public.user_progress WHERE user_id = v_legacy_user_id;
        DELETE FROM public.user_meal_tracking WHERE user_id = v_legacy_user_id;
        DELETE FROM public.daily_plans WHERE user_id = v_legacy_user_id;
        DELETE FROM public.progress WHERE user_id = v_legacy_user_id;
    END IF;

    -- Intentionally Excluded:
    -- - public.profiles (preserves core demo identity record)
    -- - public.subscriptions (preserves permanent demo sandbox entitlement)
    -- - public.member_settings (preserves demo UI preferences)
    -- - Shared catalogs (exercises, equipment) & audit tables
END;
$$;


--
-- Name: save_gym_member(uuid, uuid, uuid, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.save_gym_member(p_org uuid, p_actor uuid, p_member uuid, p_values jsonb) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
DECLARE
  member public.organization_members%ROWTYPE;
  previous jsonb := '{}'::jsonb;
  details jsonb;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('striva-member:' || p_org::text,0));
  IF p_member IS NOT NULL THEN
    SELECT * INTO member FROM public.organization_members
      WHERE organization_id=p_org AND id=p_member AND role='Member' FOR UPDATE;
    IF NOT FOUND THEN RAISE no_data_found; END IF;
    SELECT jsonb_build_object('name',name,'email',email,'phone',phone,'renewalDate',renewal_date)
      INTO previous FROM public.gym_member_details WHERE organization_id=p_org AND member_id=p_member;
    IF NOT FOUND THEN
      SELECT jsonb_build_object('name',coalesce(nullif(full_name,''),'Member'),'email',nullif(lower(email),''))
        INTO previous FROM public.profiles WHERE id=member.user_id;
    END IF;
  END IF;
  details := jsonb_build_object('name','Member') || coalesce(previous,'{}'::jsonb) || p_values;
  IF coalesce(btrim(details->>'name'),'')='' OR (p_values ? 'status' AND p_values->>'status' NOT IN ('active','inactive')) THEN
    RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Invalid member details';
  END IF;
  IF (p_member IS NULL OR details->>'name' IS DISTINCT FROM previous->>'name'
       OR details->>'email' IS DISTINCT FROM previous->>'email'
       OR details->>'phone' IS DISTINCT FROM previous->>'phone')
     AND private.gym_member_duplicate(p_org,p_member,details,false) THEN
    RAISE unique_violation;
  END IF;

  IF p_member IS NULL THEN
    INSERT INTO public.organization_members(organization_id,role,status)
      VALUES(p_org,'Member',coalesce(p_values->>'status','active')) RETURNING * INTO member;
  ELSE
    UPDATE public.organization_members SET status=coalesce(p_values->>'status',status),updated_at=now()
      WHERE organization_id=p_org AND id=p_member RETURNING * INTO member;
  END IF;
  INSERT INTO public.gym_member_details(organization_id,member_id,name,email,phone,renewal_date)
    VALUES(p_org,member.id,details->>'name',details->>'email',details->>'phone',(details->>'renewalDate')::date)
    ON CONFLICT (organization_id,member_id) DO UPDATE
    SET name=excluded.name,email=excluded.email,phone=excluded.phone,renewal_date=excluded.renewal_date;
  INSERT INTO public.organization_audit_logs(organization_id,user_id,action,entity_type,entity_id)
    VALUES(p_org,p_actor,CASE WHEN p_member IS NULL THEN 'member.created' ELSE 'member.updated' END,'organization_member',member.id::text);
  RETURN jsonb_build_object('id',member.id,'status',member.status,'userId',member.user_id)
    || jsonb_build_object('name',details->>'name','email',details->>'email','phone',details->>'phone','renewalDate',details->>'renewalDate');
END;
$$;


--
-- Name: sync_water_logs_compatibility(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.sync_water_logs_compatibility() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'pg_temp'
    AS $$
DECLARE
    v_mapped_profile_id UUID;
    v_mapped_legacy_id INT;
    v_amount_changed BOOLEAN;
    v_intake_changed BOOLEAN;
BEGIN
    -- A. Input Validation
    IF TG_OP = 'INSERT' THEN
        IF NEW.amount_ml IS NULL AND NEW.intake_amount IS NULL THEN
            RAISE EXCEPTION 'Invalid hydration log: either amount_ml or intake_amount must be provided.';
        END IF;
    END IF;

    -- B. Volume Synchronization Logic
    IF TG_OP = 'INSERT' THEN
        IF NEW.amount_ml IS NOT NULL AND NEW.intake_amount IS NOT NULL THEN
            -- Both supplied: amount_ml (V2 canonical) takes precedence if conflicting
            IF NEW.amount_ml != NEW.intake_amount THEN
                NEW.intake_amount := NEW.amount_ml;
            END IF;
        ELSIF NEW.amount_ml IS NOT NULL THEN
            NEW.intake_amount := NEW.amount_ml;
        ELSIF NEW.intake_amount IS NOT NULL THEN
            NEW.amount_ml := NEW.intake_amount;
        END IF;
    ELSIF TG_OP = 'UPDATE' THEN
        v_amount_changed := (NEW.amount_ml IS DISTINCT FROM OLD.amount_ml);
        v_intake_changed := (NEW.intake_amount IS DISTINCT FROM OLD.intake_amount);

        IF v_amount_changed AND v_intake_changed THEN
            -- Both columns updated: amount_ml takes precedence if conflicting
            IF NEW.amount_ml IS NOT NULL AND (NEW.intake_amount IS NULL OR NEW.amount_ml != NEW.intake_amount) THEN
                NEW.intake_amount := NEW.amount_ml;
            ELSIF NEW.amount_ml IS NULL AND NEW.intake_amount IS NOT NULL THEN
                NEW.amount_ml := NEW.intake_amount;
            END IF;
        ELSIF v_amount_changed THEN
            -- Only amount_ml updated: mirror to intake_amount, preventing stale intake_amount from prevailing
            IF NEW.amount_ml IS NOT NULL THEN
                NEW.intake_amount := NEW.amount_ml;
            END IF;
        ELSIF v_intake_changed THEN
            -- Only intake_amount updated: mirror to amount_ml
            IF NEW.intake_amount IS NOT NULL THEN
                NEW.amount_ml := NEW.intake_amount;
            END IF;
        END IF;
    END IF;

    -- Volume Boundary Check (Must be strictly positive)
    IF COALESCE(NEW.amount_ml, NEW.intake_amount, 0) <= 0 THEN
        RAISE EXCEPTION 'Invalid hydration volume: volume must be strictly positive (> 0 ml). Received amount_ml=%, intake_amount=%',
            NEW.amount_ml, NEW.intake_amount;
    END IF;

    -- C. Identity Translation
    -- When profile_id is provided but user_id is missing: lookup legacy mapping
    IF NEW.profile_id IS NOT NULL AND NEW.user_id IS NULL THEN
        SELECT legacy_integer_id INTO v_mapped_legacy_id
        FROM public.legacy_user_id_map
        WHERE profile_id = NEW.profile_id;

        IF v_mapped_legacy_id IS NOT NULL THEN
            NEW.user_id := v_mapped_legacy_id;
        END IF;
    -- When user_id is provided but profile_id is missing: lookup profile mapping
    ELSIF NEW.user_id IS NOT NULL AND NEW.profile_id IS NULL THEN
        SELECT profile_id INTO v_mapped_profile_id
        FROM public.legacy_user_id_map
        WHERE legacy_integer_id = NEW.user_id;

        IF v_mapped_profile_id IS NOT NULL THEN
            NEW.profile_id := v_mapped_profile_id;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;


--
-- Name: update_membership_statuses(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.update_membership_statuses() RETURNS void
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog', 'pg_temp'
    AS $$
BEGIN
  -- Mark expired
  UPDATE public.memberships
  SET status = 'expired'
  WHERE expiry_date < CURRENT_DATE
    AND status != 'expired';

  -- Mark due soon (expiring within 7 days)
  UPDATE public.memberships
  SET status = 'due_soon'
  WHERE expiry_date BETWEEN CURRENT_DATE AND CURRENT_DATE + INTERVAL '7 days'
    AND status = 'active';

  -- When expired: deactivate workout and diet assignments for non-PT members
  UPDATE public.user_workout_assignments
  SET active = false
  WHERE user_id IN (
    SELECT m.user_id FROM public.memberships m
    JOIN public.membership_plans mp ON m.plan_id = mp.id
    WHERE m.status = 'expired'
      AND mp.name NOT ILIKE '%personal%'
  );

  UPDATE public.user_diet_assignments
  SET active = false
  WHERE user_id IN (
    SELECT m.user_id FROM public.memberships m
    JOIN public.membership_plans mp ON m.plan_id = mp.id
    WHERE m.status = 'expired'
      AND mp.name NOT ILIKE '%personal%'
  );
END;
$$;


--
-- Name: update_modified_column(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.update_modified_column() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog', 'pg_temp'
    AS $$
BEGIN
    NEW.updated_at = pg_catalog.now();
    RETURN NEW;
END;
$$;


--
-- Name: update_updated_at_column(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.update_updated_at_column() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog', 'pg_temp'
    AS $$
BEGIN
    NEW.updated_at = pg_catalog.now();
    RETURN NEW;
END;
$$;


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: _migrations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public._migrations (
    name character varying(255) NOT NULL,
    run_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: achievements; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.achievements (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    key text NOT NULL,
    name text NOT NULL,
    description text,
    icon_url text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: activity_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.activity_logs (
    id integer NOT NULL,
    user_id integer NOT NULL,
    activity_type character varying(50) NOT NULL,
    activity_title character varying(255) NOT NULL,
    activity_description text,
    metadata_json jsonb,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: activity_logs_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.activity_logs_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: activity_logs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.activity_logs_id_seq OWNED BY public.activity_logs.id;


--
-- Name: activity_tracking_state; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.activity_tracking_state (
    user_id integer NOT NULL,
    latest_activity_id integer DEFAULT 0,
    unread_activity_count integer DEFAULT 0
);


--
-- Name: admins; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.admins (
    id integer NOT NULL,
    email character varying(255) NOT NULL,
    name character varying(255),
    role character varying(50) NOT NULL,
    added_at timestamp with time zone DEFAULT now(),
    CONSTRAINT admins_role_check CHECK (((role)::text = ANY (ARRAY[('super_admin'::character varying)::text, ('admin'::character varying)::text, ('trainer'::character varying)::text])))
);


--
-- Name: admins_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.admins_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: admins_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.admins_id_seq OWNED BY public.admins.id;


--
-- Name: ai_agent_memories; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.ai_agent_memories (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    organization_id uuid NOT NULL,
    agent_id text NOT NULL,
    memory_key text NOT NULL,
    memory_value text NOT NULL,
    expires_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: ai_chat_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.ai_chat_logs (
    id integer NOT NULL,
    user_id integer NOT NULL,
    date date NOT NULL,
    data_type character varying(50) NOT NULL,
    data_key character varying(255) DEFAULT NULL::character varying,
    data_json jsonb NOT NULL,
    source character varying(50) DEFAULT 'chat'::character varying,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: ai_chat_logs_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.ai_chat_logs_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: ai_chat_logs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.ai_chat_logs_id_seq OWNED BY public.ai_chat_logs.id;


--
-- Name: ai_conversations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.ai_conversations (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid,
    title text,
    started_at timestamp with time zone DEFAULT now() NOT NULL,
    ended_at timestamp with time zone,
    status text DEFAULT 'ACTIVE'::text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    organization_id uuid,
    scope text DEFAULT 'consumer'::text,
    CONSTRAINT ai_conversations_scope_check CHECK ((scope = ANY (ARRAY['consumer'::text, 'organization_advisor'::text])))
);


--
-- Name: ai_memory; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.ai_memory (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid,
    category text NOT NULL,
    key text NOT NULL,
    value jsonb NOT NULL,
    is_active boolean DEFAULT true,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: ai_messages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.ai_messages (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    conversation_id uuid,
    role text NOT NULL,
    content text,
    tool_calls jsonb,
    tool_call_id text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: ai_tool_executions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.ai_tool_executions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    conversation_id uuid,
    user_id uuid,
    tool_name text NOT NULL,
    input_payload jsonb,
    output_payload jsonb,
    status text NOT NULL,
    error_message text,
    latency_ms integer,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: ai_usage_analytics; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.ai_usage_analytics (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    organization_id uuid,
    agent_id text NOT NULL,
    session_id text,
    provider text NOT NULL,
    model text NOT NULL,
    request_timestamp timestamp with time zone DEFAULT now() NOT NULL,
    duration_ms integer DEFAULT 0 NOT NULL,
    prompt_tokens integer,
    completion_tokens integer,
    total_tokens integer,
    tool_calls_count integer DEFAULT 0 NOT NULL,
    tools_called jsonb DEFAULT '[]'::jsonb,
    success boolean DEFAULT true NOT NULL,
    error_category text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: allowed_users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.allowed_users (
    id integer NOT NULL,
    email text NOT NULL,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: allowed_users_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.allowed_users_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: allowed_users_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.allowed_users_id_seq OWNED BY public.allowed_users.id;


--
-- Name: attendance_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.attendance_logs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    user_id uuid,
    location_id uuid,
    check_in_time timestamp with time zone DEFAULT now() NOT NULL,
    check_out_time timestamp with time zone,
    duration_minutes integer,
    status character varying(50) DEFAULT 'completed'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    member_id uuid,
    CONSTRAINT attendance_person_required CHECK (((user_id IS NOT NULL) OR (member_id IS NOT NULL)))
);


--
-- Name: chatbot_generated_diets; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.chatbot_generated_diets (
    id integer NOT NULL,
    user_id integer NOT NULL,
    plan_id character varying(50) DEFAULT NULL::character varying,
    generated_by_ai smallint DEFAULT 1,
    title character varying(255) DEFAULT 'AI Diet Plan'::character varying,
    meals jsonb NOT NULL,
    calories_target integer DEFAULT 0,
    protein integer DEFAULT 0,
    carbs integer DEFAULT 0,
    fats integer DEFAULT 0,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: chatbot_generated_diets_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.chatbot_generated_diets_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: chatbot_generated_diets_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.chatbot_generated_diets_id_seq OWNED BY public.chatbot_generated_diets.id;


--
-- Name: chatbot_generated_plans; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.chatbot_generated_plans (
    id integer NOT NULL,
    user_id integer NOT NULL,
    raw_json text NOT NULL,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: chatbot_generated_plans_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.chatbot_generated_plans_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: chatbot_generated_plans_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.chatbot_generated_plans_id_seq OWNED BY public.chatbot_generated_plans.id;


--
-- Name: chatbot_generated_workouts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.chatbot_generated_workouts (
    id integer NOT NULL,
    user_id integer NOT NULL,
    plan_id character varying(50) DEFAULT NULL::character varying,
    generated_by_ai smallint DEFAULT 1,
    title character varying(255) DEFAULT 'AI Workout Plan'::character varying,
    exercises jsonb NOT NULL,
    duration character varying(50) DEFAULT NULL::character varying,
    difficulty character varying(50) DEFAULT 'Moderate'::character varying,
    calories_estimate integer DEFAULT 0,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: chatbot_generated_workouts_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.chatbot_generated_workouts_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: chatbot_generated_workouts_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.chatbot_generated_workouts_id_seq OWNED BY public.chatbot_generated_workouts.id;


--
-- Name: daily_fitness_stats; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.daily_fitness_stats (
    user_id integer NOT NULL,
    daily_progress_percentage integer DEFAULT 0,
    active_minutes integer DEFAULT 0,
    completed_goals integer DEFAULT 0,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: daily_hydration_progress; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.daily_hydration_progress (
    user_id integer NOT NULL,
    date date NOT NULL,
    total_consumed integer DEFAULT 0,
    daily_goal integer DEFAULT 2000,
    completion_percentage integer DEFAULT 0,
    last_updated timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: daily_plans; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.daily_plans (
    id integer NOT NULL,
    user_id integer,
    date date,
    workout_plan text,
    diet_plan text,
    completed smallint DEFAULT 0
);


--
-- Name: daily_plans_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.daily_plans_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: daily_plans_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.daily_plans_id_seq OWNED BY public.daily_plans.id;


--
-- Name: equipment; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.equipment (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    description text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: exercise_alternatives; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.exercise_alternatives (
    exercise_id uuid NOT NULL,
    alternative_id uuid NOT NULL
);


--
-- Name: exercise_categories; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.exercise_categories (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    description text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: exercise_equipment; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.exercise_equipment (
    exercise_id uuid NOT NULL,
    equipment_id uuid NOT NULL
);


--
-- Name: exercise_muscles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.exercise_muscles (
    exercise_id uuid NOT NULL,
    muscle_group_id uuid NOT NULL,
    is_primary boolean DEFAULT false
);


--
-- Name: exercise_sets; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.exercise_sets (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    session_id uuid NOT NULL,
    exercise_id uuid,
    set_number integer DEFAULT 1 NOT NULL,
    weight_kg numeric(6,2) DEFAULT 0.00 NOT NULL,
    reps integer DEFAULT 0 NOT NULL,
    rpe numeric(3,1),
    tempo character varying(32),
    rest_time_seconds integer,
    status character varying(32) DEFAULT 'completed'::character varying NOT NULL,
    completed_at timestamp with time zone DEFAULT now(),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT exercise_sets_reps_check CHECK (((reps >= 0) AND (reps <= 1000))),
    CONSTRAINT exercise_sets_rest_time_seconds_check CHECK (((rest_time_seconds IS NULL) OR (rest_time_seconds >= 0))),
    CONSTRAINT exercise_sets_rpe_check CHECK (((rpe IS NULL) OR ((rpe >= 1.0) AND (rpe <= 10.0)))),
    CONSTRAINT exercise_sets_set_number_check CHECK ((set_number >= 1)),
    CONSTRAINT exercise_sets_status_check CHECK (((status)::text = ANY (ARRAY[('planned'::character varying)::text, ('completed'::character varying)::text, ('skipped'::character varying)::text]))),
    CONSTRAINT exercise_sets_weight_kg_check CHECK (((weight_kg >= 0.00) AND (weight_kg <= 1000.00)))
);


--
-- Name: exercise_tags; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.exercise_tags (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: exercise_tags_map; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.exercise_tags_map (
    exercise_id uuid NOT NULL,
    tag_id uuid NOT NULL
);


--
-- Name: exercise_types; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.exercise_types (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    description text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: exercise_variations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.exercise_variations (
    exercise_id uuid NOT NULL,
    variation_id uuid NOT NULL
);


--
-- Name: exercises; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.exercises (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    slug text NOT NULL,
    description text,
    instructions text[],
    difficulty public.exercise_difficulty DEFAULT 'beginner'::public.exercise_difficulty,
    category_id uuid,
    movement_pattern_id uuid,
    exercise_type_id uuid,
    video_url text,
    thumbnail_url text,
    is_verified boolean DEFAULT false,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: feature_usage; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.feature_usage (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    feature_key text NOT NULL,
    usage_count integer DEFAULT 0 NOT NULL,
    reset_at timestamp with time zone DEFAULT (now() + '1 day'::interval) NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: fitness_profiles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.fitness_profiles (
    id integer NOT NULL,
    user_id integer NOT NULL,
    goal character varying(100) DEFAULT NULL::character varying,
    weight_kg numeric(5,2) DEFAULT NULL::numeric,
    height_cm numeric(5,2) DEFAULT NULL::numeric,
    age smallint,
    diet_type character varying(100) DEFAULT NULL::character varying,
    activity_level character varying(100) DEFAULT NULL::character varying,
    workout_days smallint,
    notes text,
    updated_at timestamp with time zone DEFAULT now()
);


--
-- Name: fitness_profiles_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.fitness_profiles_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: fitness_profiles_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.fitness_profiles_id_seq OWNED BY public.fitness_profiles.id;


--
-- Name: gym_member_details; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.gym_member_details (
    organization_id uuid NOT NULL,
    member_id uuid NOT NULL,
    name text NOT NULL,
    email text,
    phone text,
    renewal_date date,
    CONSTRAINT gym_member_details_name_check CHECK ((btrim(name) <> ''::text))
);


--
-- Name: gym_member_fee_entries; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.gym_member_fee_entries (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    member_id uuid NOT NULL,
    kind text NOT NULL,
    due_id uuid,
    target_entry_id uuid,
    amount_minor integer,
    entry_on date,
    method text,
    reference text,
    label text,
    reason text,
    recorded_by uuid NOT NULL,
    recorded_at timestamp with time zone DEFAULT now() NOT NULL,
    request_key uuid NOT NULL,
    request_payload jsonb NOT NULL,
    CONSTRAINT gym_member_fee_entries_amount_minor_check CHECK (((amount_minor >= 1) AND (amount_minor <= 99999999))),
    CONSTRAINT gym_member_fee_entries_check CHECK ((((kind = 'due'::text) AND (due_id IS NULL) AND (target_entry_id IS NULL) AND (amount_minor IS NOT NULL) AND (entry_on IS NOT NULL) AND (label IS NOT NULL) AND (method IS NULL) AND (reference IS NULL) AND (reason IS NULL)) OR ((kind = ANY (ARRAY['payment'::text, 'correction'::text])) AND (due_id IS NOT NULL) AND (amount_minor IS NOT NULL) AND (entry_on IS NOT NULL) AND (method IS NOT NULL) AND (label IS NULL) AND (((kind = 'payment'::text) AND (target_entry_id IS NULL) AND (reason IS NULL)) OR ((kind = 'correction'::text) AND (target_entry_id IS NOT NULL) AND (reason IS NOT NULL)))) OR ((kind = 'void'::text) AND (due_id IS NOT NULL) AND (target_entry_id IS NOT NULL) AND (amount_minor IS NULL) AND (entry_on IS NULL) AND (method IS NULL) AND (reference IS NULL) AND (label IS NULL) AND (reason IS NOT NULL)))),
    CONSTRAINT gym_member_fee_entries_entry_on_check CHECK (isfinite(entry_on)),
    CONSTRAINT gym_member_fee_entries_kind_check CHECK ((kind = ANY (ARRAY['due'::text, 'payment'::text, 'correction'::text, 'void'::text]))),
    CONSTRAINT gym_member_fee_entries_label_check CHECK (((char_length(label) >= 1) AND (char_length(label) <= 120))),
    CONSTRAINT gym_member_fee_entries_method_check CHECK ((method = ANY (ARRAY['cash'::text, 'upi'::text, 'bank_transfer'::text]))),
    CONSTRAINT gym_member_fee_entries_reason_check CHECK (((char_length(reason) >= 1) AND (char_length(reason) <= 250))),
    CONSTRAINT gym_member_fee_entries_reference_check CHECK (((char_length(reference) >= 1) AND (char_length(reference) <= 80)))
);


--
-- Name: gym_member_imports; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.gym_member_imports (
    organization_id uuid NOT NULL,
    checksum text NOT NULL,
    actor_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    outcome jsonb NOT NULL,
    CONSTRAINT gym_member_imports_checksum_check CHECK ((checksum ~ '^[a-f0-9]{64}$'::text))
);


--
-- Name: gym_plan_periods; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.gym_plan_periods (
    organization_id uuid NOT NULL,
    starts_on date NOT NULL,
    ends_on date GENERATED ALWAYS AS (((starts_on + '1 mon'::interval))::date) STORED NOT NULL,
    plan_code text NOT NULL,
    plan_version integer NOT NULL,
    request_key uuid NOT NULL,
    recorded_by uuid NOT NULL,
    recorded_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT gym_plan_periods_starts_on_check CHECK ((isfinite(starts_on) AND (EXTRACT(day FROM starts_on) = (1)::numeric)))
);


--
-- Name: gym_plan_versions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.gym_plan_versions (
    code text NOT NULL,
    version integer NOT NULL,
    monthly_price_minor integer NOT NULL,
    currency text NOT NULL,
    active_member_limit integer NOT NULL,
    trainer_limit integer NOT NULL,
    CONSTRAINT gym_plan_versions_active_member_limit_check CHECK ((active_member_limit > 0)),
    CONSTRAINT gym_plan_versions_code_check CHECK ((code = ANY (ARRAY['starter'::text, 'growth'::text, 'pro'::text]))),
    CONSTRAINT gym_plan_versions_currency_check CHECK ((currency = 'INR'::text)),
    CONSTRAINT gym_plan_versions_monthly_price_minor_check CHECK ((monthly_price_minor > 0)),
    CONSTRAINT gym_plan_versions_trainer_limit_check CHECK ((trainer_limit > 0)),
    CONSTRAINT gym_plan_versions_version_check CHECK ((version > 0))
);


--
-- Name: invoices; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.invoices (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    subscription_id uuid,
    stripe_invoice_id text,
    amount_paid numeric(10,2) DEFAULT 0 NOT NULL,
    currency text DEFAULT 'usd'::text NOT NULL,
    status public.invoice_status DEFAULT 'paid'::public.invoice_status NOT NULL,
    invoice_pdf text,
    paid_at timestamp with time zone DEFAULT now(),
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: legacy_user_id_map; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.legacy_user_id_map (
    legacy_integer_id integer NOT NULL,
    profile_id uuid NOT NULL,
    email text NOT NULL,
    verification_method text DEFAULT 'oauth_sub_and_email'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: meal_plans; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.meal_plans (
    id integer NOT NULL,
    user_id integer NOT NULL,
    date date NOT NULL,
    calories_target integer DEFAULT 0,
    meals jsonb,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: meal_plans_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.meal_plans_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: meal_plans_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.meal_plans_id_seq OWNED BY public.meal_plans.id;


--
-- Name: member_settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.member_settings (
    id uuid NOT NULL,
    theme text DEFAULT 'system'::text,
    start_of_week integer DEFAULT 1,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: membership_plans; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.membership_plans (
    id integer NOT NULL,
    name character varying(255) NOT NULL,
    price numeric(10,2) DEFAULT 0,
    duration_days integer NOT NULL,
    features jsonb DEFAULT '[]'::jsonb,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: membership_plans_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.membership_plans_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: membership_plans_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.membership_plans_id_seq OWNED BY public.membership_plans.id;


--
-- Name: memberships; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.memberships (
    id integer NOT NULL,
    user_id integer NOT NULL,
    plan_id integer NOT NULL,
    admission_date date NOT NULL,
    expiry_date date NOT NULL,
    status character varying(50) NOT NULL,
    assigned_by integer,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    CONSTRAINT memberships_status_check CHECK (((status)::text = ANY (ARRAY[('active'::character varying)::text, ('expired'::character varying)::text, ('due_soon'::character varying)::text])))
);


--
-- Name: memberships_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.memberships_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: memberships_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.memberships_id_seq OWNED BY public.memberships.id;


--
-- Name: movement_patterns; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.movement_patterns (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    description text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: muscle_groups; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.muscle_groups (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    description text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: nutrition_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.nutrition_logs (
    id integer NOT NULL,
    user_id integer NOT NULL,
    date date NOT NULL,
    food_item character varying(500) DEFAULT NULL::character varying,
    calories integer DEFAULT 0,
    protein integer DEFAULT 0,
    protein_g numeric(6,1) DEFAULT 0,
    carbs integer DEFAULT 0,
    carbs_g numeric(6,1) DEFAULT 0,
    fats integer DEFAULT 0,
    fat_g numeric(6,1) DEFAULT 0,
    logged_at timestamp with time zone DEFAULT now()
);


--
-- Name: nutrition_logs_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.nutrition_logs_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: nutrition_logs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.nutrition_logs_id_seq OWNED BY public.nutrition_logs.id;


--
-- Name: organization_audit_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.organization_audit_logs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    user_id uuid,
    action character varying(100) NOT NULL,
    entity_type character varying(100) NOT NULL,
    entity_id character varying(255),
    metadata jsonb DEFAULT '{}'::jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: organization_billing_accounts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.organization_billing_accounts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    billing_name character varying(255),
    billing_email character varying(255),
    tax_id character varying(50),
    billing_address jsonb DEFAULT '{}'::jsonb NOT NULL,
    currency character varying(10) DEFAULT 'INR'::character varying NOT NULL,
    status character varying(50) DEFAULT 'pending_setup'::character varying NOT NULL,
    tax_status character varying(50) DEFAULT 'unconfigured'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: organization_branding; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.organization_branding (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    logo_url text,
    primary_color character varying(50) DEFAULT '#F97316'::character varying,
    secondary_color character varying(50) DEFAULT '#6366F1'::character varying,
    business_name character varying(255) NOT NULL,
    theme_mode character varying(20) DEFAULT 'dark'::character varying,
    timezone character varying(100) DEFAULT 'UTC'::character varying,
    currency character varying(10) DEFAULT 'USD'::character varying,
    country character varying(100) DEFAULT 'USA'::character varying,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: organization_invitations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.organization_invitations (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    email character varying(255) NOT NULL,
    role_key character varying(50) DEFAULT 'Member'::character varying NOT NULL,
    token character varying(255) NOT NULL,
    status character varying(50) DEFAULT 'pending'::character varying NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    invited_by uuid,
    location_id uuid
);


--
-- Name: organization_invoices; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.organization_invoices (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    subscription_id uuid,
    invoice_number character varying(100) NOT NULL,
    amount_paise integer DEFAULT 0 NOT NULL,
    subtotal_paise integer DEFAULT 0 NOT NULL,
    discount_paise integer DEFAULT 0 NOT NULL,
    tax_paise integer DEFAULT 0 NOT NULL,
    tax_details jsonb DEFAULT '{}'::jsonb NOT NULL,
    currency character varying(10) DEFAULT 'INR'::character varying NOT NULL,
    status character varying(50) DEFAULT 'unpaid'::character varying NOT NULL,
    type character varying(50) DEFAULT 'receipt'::character varying NOT NULL,
    line_items jsonb DEFAULT '[]'::jsonb NOT NULL,
    razorpay_payment_id character varying(255),
    razorpay_order_id character varying(255),
    razorpay_invoice_id character varying(255),
    issued_at timestamp with time zone DEFAULT now() NOT NULL,
    paid_at timestamp with time zone,
    due_at timestamp with time zone,
    notes text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT chk_org_invoice_status CHECK (((status)::text = ANY (ARRAY[('unpaid'::character varying)::text, ('paid'::character varying)::text, ('void'::character varying)::text, ('failed'::character varying)::text]))),
    CONSTRAINT chk_org_invoice_type CHECK (((type)::text = ANY (ARRAY[('receipt'::character varying)::text, ('tax_invoice'::character varying)::text])))
);


--
-- Name: organization_locations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.organization_locations (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    name character varying(255) NOT NULL,
    address text,
    city character varying(100),
    state character varying(100),
    country character varying(100) DEFAULT 'USA'::character varying,
    timezone character varying(100) DEFAULT 'America/New_York'::character varying,
    is_primary boolean DEFAULT false,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: organization_members; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.organization_members (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    user_id uuid,
    role character varying(50) DEFAULT 'Member'::character varying NOT NULL,
    location_id uuid,
    status character varying(50) DEFAULT 'active'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT organization_staff_requires_auth CHECK (((user_id IS NOT NULL) OR ((role)::text = 'Member'::text)))
);


--
-- Name: organization_notification_reads; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.organization_notification_reads (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    notification_id uuid NOT NULL,
    organization_id uuid NOT NULL,
    user_id uuid NOT NULL,
    read_at timestamp with time zone DEFAULT now() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: organization_notifications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.organization_notifications (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    recipient_user_id uuid,
    recipient_role character varying(50) DEFAULT 'Organization Owner'::character varying,
    type character varying(100) NOT NULL,
    severity character varying(20) DEFAULT 'info'::character varying NOT NULL,
    title character varying(255) NOT NULL,
    message text NOT NULL,
    resource_type character varying(100),
    resource_id character varying(255),
    action_path character varying(255),
    action_label character varying(100),
    is_read boolean DEFAULT false NOT NULL,
    read_at timestamp with time zone,
    deduplication_key character varying(255),
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT chk_org_notification_severity CHECK (((severity)::text = ANY (ARRAY[('info'::character varying)::text, ('warning'::character varying)::text, ('critical'::character varying)::text])))
);


--
-- Name: organization_payment_events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.organization_payment_events (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid,
    event_id character varying(255) NOT NULL,
    event_type character varying(100) NOT NULL,
    provider character varying(50) DEFAULT 'razorpay'::character varying NOT NULL,
    payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    status character varying(50) DEFAULT 'pending'::character varying NOT NULL,
    error_message text,
    processed_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT chk_org_payment_event_status CHECK (((status)::text = ANY (ARRAY[('pending'::character varying)::text, ('processed'::character varying)::text, ('ignored'::character varying)::text, ('failed'::character varying)::text])))
);


--
-- Name: organization_permissions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.organization_permissions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    role_key character varying(50) NOT NULL,
    permission_key character varying(100) NOT NULL
);


--
-- Name: organization_roles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.organization_roles (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid,
    role_key character varying(50) NOT NULL,
    name character varying(100) NOT NULL,
    description text,
    is_custom boolean DEFAULT false,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: organization_settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.organization_settings (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    max_locations integer DEFAULT 5,
    allow_guest_passes boolean DEFAULT true,
    require_2fa boolean DEFAULT false,
    auto_dunning_enabled boolean DEFAULT true,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: organization_staff; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.organization_staff (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    location_id uuid,
    user_id uuid NOT NULL,
    role_key character varying(50) DEFAULT 'Trainer'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: organization_subscription_plans; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.organization_subscription_plans (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    plan_code character varying(100) NOT NULL,
    name character varying(255) NOT NULL,
    description text,
    "interval" character varying(20) DEFAULT 'monthly'::character varying NOT NULL,
    amount_paise integer,
    currency character varying(10) DEFAULT 'INR'::character varying NOT NULL,
    is_configured boolean DEFAULT false NOT NULL,
    is_active boolean DEFAULT false NOT NULL,
    max_locations integer DEFAULT 1 NOT NULL,
    max_staff integer DEFAULT 5 NOT NULL,
    max_members integer DEFAULT 200 NOT NULL,
    features jsonb DEFAULT '{}'::jsonb NOT NULL,
    razorpay_plan_id character varying(255) DEFAULT NULL::character varying,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: organization_subscriptions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.organization_subscriptions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    plan_id uuid,
    status character varying(50) DEFAULT 'none'::character varying NOT NULL,
    billing_interval character varying(20) DEFAULT 'monthly'::character varying NOT NULL,
    currency character varying(10) DEFAULT 'INR'::character varying NOT NULL,
    amount_paise integer DEFAULT 0 NOT NULL,
    current_period_start timestamp with time zone,
    current_period_end timestamp with time zone,
    cancel_at_period_end boolean DEFAULT false NOT NULL,
    cancelled_at timestamp with time zone,
    grace_period_ends_at timestamp with time zone,
    razorpay_customer_id character varying(255),
    razorpay_subscription_id character varying(255),
    razorpay_order_id character varying(255),
    razorpay_payment_id character varying(255),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT chk_org_sub_status CHECK (((status)::text = ANY (ARRAY[('none'::character varying)::text, ('pending_checkout'::character varying)::text, ('active'::character varying)::text, ('past_due'::character varying)::text, ('grace_period'::character varying)::text, ('cancelled'::character varying)::text, ('expired'::character varying)::text])))
);


--
-- Name: organizations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.organizations (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name character varying(255) NOT NULL,
    slug character varying(255) NOT NULL,
    status character varying(50) DEFAULT 'active'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    owner_id uuid
);


--
-- Name: payment_events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.payment_events (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    event_id text NOT NULL,
    event_type text NOT NULL,
    payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    status text DEFAULT 'PENDING'::text NOT NULL,
    error_message text,
    processed_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: profiles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.profiles (
    id uuid NOT NULL,
    email text NOT NULL,
    full_name text,
    avatar_url text,
    timezone text DEFAULT 'UTC'::text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    organization_id uuid
);


--
-- Name: progress; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.progress (
    id integer NOT NULL,
    user_id integer,
    date date,
    workout_name character varying(255),
    calories integer DEFAULT 0,
    protein integer DEFAULT 0,
    water integer DEFAULT 0,
    carbs integer DEFAULT 0,
    fats integer DEFAULT 0
);


--
-- Name: progress_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.progress_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: progress_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.progress_id_seq OWNED BY public.progress.id;


--
-- Name: progress_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.progress_logs (
    id integer NOT NULL,
    user_id integer NOT NULL,
    date date NOT NULL,
    weight_kg numeric(5,2) DEFAULT NULL::numeric,
    body_fat_pct numeric(4,1) DEFAULT NULL::numeric,
    chest_cm numeric(5,1) DEFAULT NULL::numeric,
    waist_cm numeric(5,1) DEFAULT NULL::numeric,
    hips_cm numeric(5,1) DEFAULT NULL::numeric,
    notes text,
    logged_at timestamp with time zone DEFAULT now()
);


--
-- Name: progress_logs_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.progress_logs_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: progress_logs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.progress_logs_id_seq OWNED BY public.progress_logs.id;


--
-- Name: progress_snapshots; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.progress_snapshots (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid,
    type public.snapshot_type NOT NULL,
    snapshot_date date NOT NULL,
    data jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: progress_statistics; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.progress_statistics (
    user_id uuid NOT NULL,
    workout_count integer DEFAULT 0,
    lifetime_volume_kg numeric(12,2) DEFAULT 0,
    total_training_time_seconds integer DEFAULT 0,
    current_streak integer DEFAULT 0,
    longest_streak integer DEFAULT 0,
    last_workout_date timestamp with time zone,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: pt_assignments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.pt_assignments (
    id integer NOT NULL,
    client_id integer NOT NULL,
    trainer_id integer NOT NULL,
    assigned_by integer NOT NULL,
    assigned_at timestamp with time zone DEFAULT now()
);


--
-- Name: pt_assignments_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.pt_assignments_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: pt_assignments_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.pt_assignments_id_seq OWNED BY public.pt_assignments.id;


--
-- Name: push_subscriptions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.push_subscriptions (
    id integer NOT NULL,
    user_id integer NOT NULL,
    endpoint text NOT NULL,
    p256dh text NOT NULL,
    auth text NOT NULL
);


--
-- Name: push_subscriptions_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.push_subscriptions_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: push_subscriptions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.push_subscriptions_id_seq OWNED BY public.push_subscriptions.id;


--
-- Name: recommendations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.recommendations (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid,
    type text NOT NULL,
    message text NOT NULL,
    is_read boolean DEFAULT false,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: recovery_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.recovery_logs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid,
    date date NOT NULL,
    sleep_hours numeric(4,2),
    stress_level integer,
    soreness_level integer,
    energy_level integer,
    readiness_score integer,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT recovery_logs_energy_level_check CHECK (((energy_level >= 1) AND (energy_level <= 10))),
    CONSTRAINT recovery_logs_readiness_score_check CHECK (((readiness_score >= 0) AND (readiness_score <= 100))),
    CONSTRAINT recovery_logs_soreness_level_check CHECK (((soreness_level >= 1) AND (soreness_level <= 10))),
    CONSTRAINT recovery_logs_stress_level_check CHECK (((stress_level >= 1) AND (stress_level <= 10)))
);


--
-- Name: session; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.session (
    sid character varying NOT NULL,
    sess json NOT NULL,
    expire timestamp(6) without time zone NOT NULL
);


--
-- Name: subscriptions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.subscriptions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    tier public.subscription_tier DEFAULT 'free'::public.subscription_tier NOT NULL,
    "interval" public.billing_interval DEFAULT 'monthly'::public.billing_interval NOT NULL,
    status public.subscription_status DEFAULT 'active'::public.subscription_status NOT NULL,
    stripe_customer_id text,
    stripe_subscription_id text,
    current_period_start timestamp with time zone DEFAULT now() NOT NULL,
    current_period_end timestamp with time zone DEFAULT (now() + '1 mon'::interval) NOT NULL,
    cancel_at_period_end boolean DEFAULT false NOT NULL,
    canceled_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    trial_started_at timestamp with time zone,
    trial_ends_at timestamp with time zone,
    provider text DEFAULT 'razorpay'::text NOT NULL,
    razorpay_customer_id text,
    razorpay_subscription_id text,
    razorpay_payment_id text,
    CONSTRAINT chk_subscriptions_trial_dates CHECK (((trial_ends_at IS NULL) OR (trial_started_at IS NULL) OR (trial_ends_at >= trial_started_at)))
);


--
-- Name: template_diet_plans; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.template_diet_plans (
    id integer NOT NULL,
    name character varying(255) NOT NULL,
    description text,
    created_by integer NOT NULL,
    tier character varying(50) NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT template_diet_plans_tier_check CHECK (((tier)::text = ANY (ARRAY[('premium'::character varying)::text, ('pt_only'::character varying)::text])))
);


--
-- Name: template_diet_plans_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.template_diet_plans_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: template_diet_plans_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.template_diet_plans_id_seq OWNED BY public.template_diet_plans.id;


--
-- Name: template_workout_plans; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.template_workout_plans (
    id integer NOT NULL,
    name character varying(255) NOT NULL,
    description text,
    created_by integer NOT NULL,
    tier character varying(50) NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT template_workout_plans_tier_check CHECK (((tier)::text = ANY (ARRAY[('premium'::character varying)::text, ('pt_only'::character varying)::text])))
);


--
-- Name: template_workout_plans_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.template_workout_plans_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: template_workout_plans_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.template_workout_plans_id_seq OWNED BY public.template_workout_plans.id;


--
-- Name: trainer_member_assignments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.trainer_member_assignments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    trainer_user_id uuid NOT NULL,
    member_user_id uuid,
    status character varying(20) DEFAULT 'active'::character varying NOT NULL,
    assigned_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
    created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
    member_id uuid,
    CONSTRAINT assigned_member_required CHECK (((member_user_id IS NOT NULL) OR (member_id IS NOT NULL))),
    CONSTRAINT trainer_member_assignments_status_check CHECK (((status)::text = ANY (ARRAY[('active'::character varying)::text, ('inactive'::character varying)::text, ('paused'::character varying)::text])))
);


--
-- Name: user_achievements; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_achievements (
    user_id uuid NOT NULL,
    achievement_id uuid NOT NULL,
    unlocked_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: user_badges; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_badges (
    id integer NOT NULL,
    user_id integer NOT NULL,
    badge_key character varying(100) NOT NULL,
    earned_at timestamp with time zone DEFAULT now()
);


--
-- Name: user_badges_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.user_badges_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: user_badges_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.user_badges_id_seq OWNED BY public.user_badges.id;


--
-- Name: user_diet_assignments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_diet_assignments (
    id integer NOT NULL,
    user_id integer NOT NULL,
    plan_id integer NOT NULL,
    assigned_by integer NOT NULL,
    assigned_at timestamp with time zone DEFAULT now(),
    active boolean DEFAULT true
);


--
-- Name: user_diet_assignments_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.user_diet_assignments_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: user_diet_assignments_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.user_diet_assignments_id_seq OWNED BY public.user_diet_assignments.id;


--
-- Name: user_fitness_plans; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_fitness_plans (
    id integer NOT NULL,
    user_id integer NOT NULL,
    workout_plan_id integer,
    diet_plan_id integer,
    active smallint DEFAULT 1,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: user_fitness_plans_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.user_fitness_plans_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: user_fitness_plans_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.user_fitness_plans_id_seq OWNED BY public.user_fitness_plans.id;


--
-- Name: user_goals; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_goals (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid,
    goal_type text NOT NULL,
    target_value numeric(10,2),
    current_value numeric(10,2),
    target_date date,
    status text DEFAULT 'ACTIVE'::text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: user_meal_tracking; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_meal_tracking (
    id integer NOT NULL,
    user_id integer NOT NULL,
    date date NOT NULL,
    meal_type character varying(50) DEFAULT NULL::character varying,
    food_item character varying(255) DEFAULT NULL::character varying,
    calories integer DEFAULT 0,
    protein integer DEFAULT 0,
    carbs integer DEFAULT 0,
    fats integer DEFAULT 0,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: user_meal_tracking_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.user_meal_tracking_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: user_meal_tracking_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.user_meal_tracking_id_seq OWNED BY public.user_meal_tracking.id;


--
-- Name: user_milestones; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_milestones (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid,
    type text NOT NULL,
    description text NOT NULL,
    date timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: user_notification_settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_notification_settings (
    id integer NOT NULL,
    user_id integer NOT NULL,
    daily_reminder smallint DEFAULT 1,
    reminder_time time without time zone DEFAULT '08:00:00'::time without time zone,
    streak_alerts smallint DEFAULT 1,
    badge_alerts smallint DEFAULT 1,
    weekly_summary smallint DEFAULT 1
);


--
-- Name: user_notification_settings_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.user_notification_settings_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: user_notification_settings_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.user_notification_settings_id_seq OWNED BY public.user_notification_settings.id;


--
-- Name: user_preferences; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_preferences (
    id uuid NOT NULL,
    unit_system text DEFAULT 'metric'::text,
    push_notifications_enabled boolean DEFAULT true,
    email_notifications_enabled boolean DEFAULT true,
    weekly_reports_enabled boolean DEFAULT true,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: user_progress; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_progress (
    id integer NOT NULL,
    user_id integer NOT NULL,
    date date NOT NULL,
    activity_minutes integer DEFAULT 0,
    calories_burned integer DEFAULT 0,
    water_litres numeric(4,2) DEFAULT 0,
    protein_g numeric(6,1) DEFAULT 0,
    carbs_g numeric(6,1) DEFAULT 0,
    fat_g numeric(6,1) DEFAULT 0,
    protein numeric(7,2) DEFAULT 0,
    carbs numeric(7,2) DEFAULT 0,
    fats numeric(7,2) DEFAULT 0
);


--
-- Name: user_progress_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.user_progress_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: user_progress_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.user_progress_id_seq OWNED BY public.user_progress.id;


--
-- Name: user_stats; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_stats (
    user_id integer NOT NULL,
    total_workouts integer DEFAULT 0,
    current_streak integer DEFAULT 0,
    longest_streak integer DEFAULT 0,
    last_workout_date date,
    updated_at timestamp with time zone DEFAULT now()
);


--
-- Name: user_streaks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_streaks (
    id integer NOT NULL,
    user_id integer NOT NULL,
    current_streak integer DEFAULT 0,
    longest_streak integer DEFAULT 0,
    last_active_date date
);


--
-- Name: user_streaks_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.user_streaks_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: user_streaks_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.user_streaks_id_seq OWNED BY public.user_streaks.id;


--
-- Name: user_workout_assignments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_workout_assignments (
    id integer NOT NULL,
    user_id integer NOT NULL,
    plan_id integer NOT NULL,
    assigned_by integer NOT NULL,
    assigned_at timestamp with time zone DEFAULT now(),
    active boolean DEFAULT true
);


--
-- Name: user_workout_assignments_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.user_workout_assignments_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: user_workout_assignments_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.user_workout_assignments_id_seq OWNED BY public.user_workout_assignments.id;


--
-- Name: users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.users (
    id integer NOT NULL,
    google_id character varying(255),
    name character varying(255),
    email character varying(255),
    avatar text,
    profile_context text,
    chat_id character varying(255),
    password character varying(255),
    phone character varying(50),
    water_goal integer DEFAULT 2000,
    calorie_goal integer DEFAULT 0,
    protein_goal integer DEFAULT 0,
    carb_goal integer DEFAULT 0,
    fat_goal integer DEFAULT 0,
    created_at timestamp with time zone DEFAULT now(),
    last_login timestamp with time zone DEFAULT now(),
    is_admin boolean DEFAULT false
);


--
-- Name: users_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.users_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: users_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.users_id_seq OWNED BY public.users.id;


--
-- Name: v2_nutrition_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.v2_nutrition_logs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    date date DEFAULT CURRENT_DATE NOT NULL,
    meal_type character varying(32) DEFAULT 'snack'::character varying NOT NULL,
    food_name text NOT NULL,
    calories integer DEFAULT 0 NOT NULL,
    protein_g numeric(6,2) DEFAULT 0.00 NOT NULL,
    carbs_g numeric(6,2) DEFAULT 0.00 NOT NULL,
    fats_g numeric(6,2) DEFAULT 0.00 NOT NULL,
    notes text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT v2_nutrition_logs_calories_check CHECK (((calories >= 0) AND (calories <= 20000))),
    CONSTRAINT v2_nutrition_logs_carbs_g_check CHECK (((carbs_g >= 0.00) AND (carbs_g <= 1000.00))),
    CONSTRAINT v2_nutrition_logs_fats_g_check CHECK (((fats_g >= 0.00) AND (fats_g <= 1000.00))),
    CONSTRAINT v2_nutrition_logs_food_name_check CHECK ((char_length(TRIM(BOTH FROM food_name)) >= 1)),
    CONSTRAINT v2_nutrition_logs_meal_type_check CHECK (((meal_type)::text = ANY (ARRAY[('breakfast'::character varying)::text, ('lunch'::character varying)::text, ('dinner'::character varying)::text, ('snack'::character varying)::text]))),
    CONSTRAINT v2_nutrition_logs_protein_g_check CHECK (((protein_g >= 0.00) AND (protein_g <= 1000.00)))
);


--
-- Name: v2_daily_nutrition_summary; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.v2_daily_nutrition_summary WITH (security_invoker='true') AS
 SELECT user_id,
    date,
    (sum(calories))::integer AS total_calories,
    (round(sum(protein_g), 2))::numeric(8,2) AS total_protein_g,
    (round(sum(carbs_g), 2))::numeric(8,2) AS total_carbs_g,
    (round(sum(fats_g), 2))::numeric(8,2) AS total_fats_g,
    (count(id))::integer AS meal_count,
    min(created_at) AS first_logged_at,
    max(created_at) AS last_logged_at
   FROM public.v2_nutrition_logs
  GROUP BY user_id, date;


--
-- Name: v2_fitness_profiles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.v2_fitness_profiles (
    id uuid NOT NULL,
    level public.fitness_level DEFAULT 'beginner'::public.fitness_level,
    height_cm numeric(5,2),
    target_weight_kg numeric(5,2),
    primary_goal text,
    medical_conditions text[],
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: v2_workout_plans; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.v2_workout_plans (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    organization_id uuid,
    title character varying(255) DEFAULT 'Workout Plan'::character varying NOT NULL,
    description text,
    schedule jsonb DEFAULT '{}'::jsonb NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT v2_workout_plans_title_check CHECK ((char_length(TRIM(BOTH FROM title)) >= 1))
);


--
-- Name: v2_workout_sessions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.v2_workout_sessions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    plan_id uuid,
    day_id character varying(64),
    title character varying(255) DEFAULT 'Workout Session'::character varying NOT NULL,
    state character varying(32) DEFAULT 'started'::character varying NOT NULL,
    started_at timestamp with time zone DEFAULT now(),
    completed_at timestamp with time zone,
    notes text,
    organization_id uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT v2_workout_sessions_state_check CHECK (((state)::text = ANY (ARRAY[('planned'::character varying)::text, ('ready'::character varying)::text, ('started'::character varying)::text, ('paused'::character varying)::text, ('completed'::character varying)::text, ('abandoned'::character varying)::text, ('cancelled'::character varying)::text]))),
    CONSTRAINT v2_workout_sessions_title_check CHECK ((char_length(TRIM(BOTH FROM title)) >= 1))
);


--
-- Name: water_goals; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.water_goals (
    id integer NOT NULL,
    user_id integer NOT NULL,
    daily_goal integer NOT NULL,
    generated_by_ai smallint DEFAULT 0,
    goal_reason character varying(255) DEFAULT NULL::character varying,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: water_goals_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.water_goals_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: water_goals_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.water_goals_id_seq OWNED BY public.water_goals.id;


--
-- Name: water_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.water_logs (
    id integer NOT NULL,
    user_id integer,
    intake_amount integer NOT NULL,
    intake_type character varying(50) DEFAULT 'water'::character varying,
    source character varying(50) DEFAULT 'manual'::character varying,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    profile_id uuid,
    amount_ml integer
);


--
-- Name: water_logs_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.water_logs_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: water_logs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.water_logs_id_seq OWNED BY public.water_logs.id;


--
-- Name: weekly_progress; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.weekly_progress (
    id integer NOT NULL,
    user_id integer NOT NULL,
    date date NOT NULL,
    workouts_completed integer DEFAULT 0,
    exercises_completed integer DEFAULT 0,
    calories_burned integer DEFAULT 0,
    workout_duration integer DEFAULT 0,
    hydration_completion integer DEFAULT 0,
    diet_completion integer DEFAULT 0,
    streak_value integer DEFAULT 0,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: weekly_progress_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.weekly_progress_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: weekly_progress_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.weekly_progress_id_seq OWNED BY public.weekly_progress.id;


--
-- Name: workout_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.workout_logs (
    id integer NOT NULL,
    user_id integer NOT NULL,
    plan_id integer,
    date date NOT NULL,
    exercise_name character varying(255) DEFAULT NULL::character varying,
    workout_name character varying(255) DEFAULT NULL::character varying,
    sets_done smallint,
    reps_done character varying(50) DEFAULT NULL::character varying,
    weight_used numeric(6,2) DEFAULT NULL::numeric,
    difficulty smallint,
    duration_minutes integer,
    notes text,
    logged_at timestamp with time zone DEFAULT now()
);


--
-- Name: workout_logs_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.workout_logs_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: workout_logs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.workout_logs_id_seq OWNED BY public.workout_logs.id;


--
-- Name: workout_plans; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.workout_plans (
    id integer NOT NULL,
    user_id integer NOT NULL,
    date date NOT NULL,
    focus character varying(100) DEFAULT NULL::character varying,
    duration character varying(50) DEFAULT NULL::character varying,
    exercises jsonb NOT NULL,
    calories_estimate integer DEFAULT 0,
    difficulty character varying(50) DEFAULT 'Moderate'::character varying,
    raw_prompt text,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: workout_plans_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.workout_plans_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: workout_plans_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.workout_plans_id_seq OWNED BY public.workout_plans.id;


--
-- Name: workout_progress; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.workout_progress (
    id integer NOT NULL,
    session_id integer NOT NULL,
    exercise_name character varying(255) NOT NULL,
    sets_completed smallint DEFAULT 0,
    reps_done character varying(50) DEFAULT NULL::character varying,
    weight_used numeric(6,2) DEFAULT NULL::numeric,
    is_completed boolean DEFAULT false,
    logged_at timestamp with time zone DEFAULT now()
);


--
-- Name: workout_progress_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.workout_progress_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: workout_progress_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.workout_progress_id_seq OWNED BY public.workout_progress.id;


--
-- Name: workout_sessions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.workout_sessions (
    id integer NOT NULL,
    user_id integer NOT NULL,
    plan_id integer NOT NULL,
    status character varying(20) DEFAULT 'active'::character varying,
    start_time timestamp with time zone DEFAULT now(),
    end_time timestamp with time zone,
    completed_exercises jsonb,
    progress_percentage integer DEFAULT 0,
    calories_burned integer DEFAULT 0,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT workout_sessions_status_check CHECK (((status)::text = ANY (ARRAY[('active'::character varying)::text, ('completed'::character varying)::text, ('cancelled'::character varying)::text])))
);


--
-- Name: workout_sessions_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.workout_sessions_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: workout_sessions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.workout_sessions_id_seq OWNED BY public.workout_sessions.id;


--
-- Name: activity_logs id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.activity_logs ALTER COLUMN id SET DEFAULT nextval('public.activity_logs_id_seq'::regclass);


--
-- Name: admins id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.admins ALTER COLUMN id SET DEFAULT nextval('public.admins_id_seq'::regclass);


--
-- Name: ai_chat_logs id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ai_chat_logs ALTER COLUMN id SET DEFAULT nextval('public.ai_chat_logs_id_seq'::regclass);


--
-- Name: allowed_users id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.allowed_users ALTER COLUMN id SET DEFAULT nextval('public.allowed_users_id_seq'::regclass);


--
-- Name: chatbot_generated_diets id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chatbot_generated_diets ALTER COLUMN id SET DEFAULT nextval('public.chatbot_generated_diets_id_seq'::regclass);


--
-- Name: chatbot_generated_plans id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chatbot_generated_plans ALTER COLUMN id SET DEFAULT nextval('public.chatbot_generated_plans_id_seq'::regclass);


--
-- Name: chatbot_generated_workouts id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chatbot_generated_workouts ALTER COLUMN id SET DEFAULT nextval('public.chatbot_generated_workouts_id_seq'::regclass);


--
-- Name: daily_plans id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.daily_plans ALTER COLUMN id SET DEFAULT nextval('public.daily_plans_id_seq'::regclass);


--
-- Name: fitness_profiles id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fitness_profiles ALTER COLUMN id SET DEFAULT nextval('public.fitness_profiles_id_seq'::regclass);


--
-- Name: meal_plans id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meal_plans ALTER COLUMN id SET DEFAULT nextval('public.meal_plans_id_seq'::regclass);


--
-- Name: membership_plans id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.membership_plans ALTER COLUMN id SET DEFAULT nextval('public.membership_plans_id_seq'::regclass);


--
-- Name: memberships id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.memberships ALTER COLUMN id SET DEFAULT nextval('public.memberships_id_seq'::regclass);


--
-- Name: nutrition_logs id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.nutrition_logs ALTER COLUMN id SET DEFAULT nextval('public.nutrition_logs_id_seq'::regclass);


--
-- Name: progress id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.progress ALTER COLUMN id SET DEFAULT nextval('public.progress_id_seq'::regclass);


--
-- Name: progress_logs id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.progress_logs ALTER COLUMN id SET DEFAULT nextval('public.progress_logs_id_seq'::regclass);


--
-- Name: pt_assignments id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pt_assignments ALTER COLUMN id SET DEFAULT nextval('public.pt_assignments_id_seq'::regclass);


--
-- Name: push_subscriptions id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.push_subscriptions ALTER COLUMN id SET DEFAULT nextval('public.push_subscriptions_id_seq'::regclass);


--
-- Name: template_diet_plans id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.template_diet_plans ALTER COLUMN id SET DEFAULT nextval('public.template_diet_plans_id_seq'::regclass);


--
-- Name: template_workout_plans id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.template_workout_plans ALTER COLUMN id SET DEFAULT nextval('public.template_workout_plans_id_seq'::regclass);


--
-- Name: user_badges id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_badges ALTER COLUMN id SET DEFAULT nextval('public.user_badges_id_seq'::regclass);


--
-- Name: user_diet_assignments id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_diet_assignments ALTER COLUMN id SET DEFAULT nextval('public.user_diet_assignments_id_seq'::regclass);


--
-- Name: user_fitness_plans id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_fitness_plans ALTER COLUMN id SET DEFAULT nextval('public.user_fitness_plans_id_seq'::regclass);


--
-- Name: user_meal_tracking id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_meal_tracking ALTER COLUMN id SET DEFAULT nextval('public.user_meal_tracking_id_seq'::regclass);


--
-- Name: user_notification_settings id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_notification_settings ALTER COLUMN id SET DEFAULT nextval('public.user_notification_settings_id_seq'::regclass);


--
-- Name: user_progress id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_progress ALTER COLUMN id SET DEFAULT nextval('public.user_progress_id_seq'::regclass);


--
-- Name: user_streaks id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_streaks ALTER COLUMN id SET DEFAULT nextval('public.user_streaks_id_seq'::regclass);


--
-- Name: user_workout_assignments id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_workout_assignments ALTER COLUMN id SET DEFAULT nextval('public.user_workout_assignments_id_seq'::regclass);


--
-- Name: users id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users ALTER COLUMN id SET DEFAULT nextval('public.users_id_seq'::regclass);


--
-- Name: water_goals id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.water_goals ALTER COLUMN id SET DEFAULT nextval('public.water_goals_id_seq'::regclass);


--
-- Name: water_logs id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.water_logs ALTER COLUMN id SET DEFAULT nextval('public.water_logs_id_seq'::regclass);


--
-- Name: weekly_progress id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.weekly_progress ALTER COLUMN id SET DEFAULT nextval('public.weekly_progress_id_seq'::regclass);


--
-- Name: workout_logs id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workout_logs ALTER COLUMN id SET DEFAULT nextval('public.workout_logs_id_seq'::regclass);


--
-- Name: workout_plans id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workout_plans ALTER COLUMN id SET DEFAULT nextval('public.workout_plans_id_seq'::regclass);


--
-- Name: workout_progress id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workout_progress ALTER COLUMN id SET DEFAULT nextval('public.workout_progress_id_seq'::regclass);


--
-- Name: workout_sessions id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workout_sessions ALTER COLUMN id SET DEFAULT nextval('public.workout_sessions_id_seq'::regclass);


--
-- Name: _migrations _migrations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public._migrations
    ADD CONSTRAINT _migrations_pkey PRIMARY KEY (name);


--
-- Name: achievements achievements_key_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.achievements
    ADD CONSTRAINT achievements_key_key UNIQUE (key);


--
-- Name: achievements achievements_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.achievements
    ADD CONSTRAINT achievements_pkey PRIMARY KEY (id);


--
-- Name: activity_logs activity_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.activity_logs
    ADD CONSTRAINT activity_logs_pkey PRIMARY KEY (id);


--
-- Name: activity_tracking_state activity_tracking_state_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.activity_tracking_state
    ADD CONSTRAINT activity_tracking_state_pkey PRIMARY KEY (user_id);


--
-- Name: admins admins_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.admins
    ADD CONSTRAINT admins_email_key UNIQUE (email);


--
-- Name: admins admins_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.admins
    ADD CONSTRAINT admins_pkey PRIMARY KEY (id);


--
-- Name: ai_agent_memories ai_agent_memories_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ai_agent_memories
    ADD CONSTRAINT ai_agent_memories_pkey PRIMARY KEY (id);


--
-- Name: ai_chat_logs ai_chat_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ai_chat_logs
    ADD CONSTRAINT ai_chat_logs_pkey PRIMARY KEY (id);


--
-- Name: ai_conversations ai_conversations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ai_conversations
    ADD CONSTRAINT ai_conversations_pkey PRIMARY KEY (id);


--
-- Name: ai_memory ai_memory_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ai_memory
    ADD CONSTRAINT ai_memory_pkey PRIMARY KEY (id);


--
-- Name: ai_memory ai_memory_user_id_category_key_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ai_memory
    ADD CONSTRAINT ai_memory_user_id_category_key_key UNIQUE (user_id, category, key);


--
-- Name: ai_messages ai_messages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ai_messages
    ADD CONSTRAINT ai_messages_pkey PRIMARY KEY (id);


--
-- Name: ai_tool_executions ai_tool_executions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ai_tool_executions
    ADD CONSTRAINT ai_tool_executions_pkey PRIMARY KEY (id);


--
-- Name: ai_usage_analytics ai_usage_analytics_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ai_usage_analytics
    ADD CONSTRAINT ai_usage_analytics_pkey PRIMARY KEY (id);


--
-- Name: allowed_users allowed_users_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.allowed_users
    ADD CONSTRAINT allowed_users_email_key UNIQUE (email);


--
-- Name: allowed_users allowed_users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.allowed_users
    ADD CONSTRAINT allowed_users_pkey PRIMARY KEY (id);


--
-- Name: attendance_logs attendance_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.attendance_logs
    ADD CONSTRAINT attendance_logs_pkey PRIMARY KEY (id);


--
-- Name: chatbot_generated_diets chatbot_generated_diets_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chatbot_generated_diets
    ADD CONSTRAINT chatbot_generated_diets_pkey PRIMARY KEY (id);


--
-- Name: chatbot_generated_plans chatbot_generated_plans_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chatbot_generated_plans
    ADD CONSTRAINT chatbot_generated_plans_pkey PRIMARY KEY (id);


--
-- Name: chatbot_generated_workouts chatbot_generated_workouts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chatbot_generated_workouts
    ADD CONSTRAINT chatbot_generated_workouts_pkey PRIMARY KEY (id);


--
-- Name: daily_fitness_stats daily_fitness_stats_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.daily_fitness_stats
    ADD CONSTRAINT daily_fitness_stats_pkey PRIMARY KEY (user_id);


--
-- Name: daily_hydration_progress daily_hydration_progress_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.daily_hydration_progress
    ADD CONSTRAINT daily_hydration_progress_pkey PRIMARY KEY (user_id, date);


--
-- Name: daily_plans daily_plans_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.daily_plans
    ADD CONSTRAINT daily_plans_pkey PRIMARY KEY (id);


--
-- Name: daily_plans daily_plans_user_id_date_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.daily_plans
    ADD CONSTRAINT daily_plans_user_id_date_key UNIQUE (user_id, date);


--
-- Name: equipment equipment_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.equipment
    ADD CONSTRAINT equipment_name_key UNIQUE (name);


--
-- Name: equipment equipment_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.equipment
    ADD CONSTRAINT equipment_pkey PRIMARY KEY (id);


--
-- Name: exercise_alternatives exercise_alternatives_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.exercise_alternatives
    ADD CONSTRAINT exercise_alternatives_pkey PRIMARY KEY (exercise_id, alternative_id);


--
-- Name: exercise_categories exercise_categories_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.exercise_categories
    ADD CONSTRAINT exercise_categories_name_key UNIQUE (name);


--
-- Name: exercise_categories exercise_categories_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.exercise_categories
    ADD CONSTRAINT exercise_categories_pkey PRIMARY KEY (id);


--
-- Name: exercise_equipment exercise_equipment_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.exercise_equipment
    ADD CONSTRAINT exercise_equipment_pkey PRIMARY KEY (exercise_id, equipment_id);


--
-- Name: exercise_muscles exercise_muscles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.exercise_muscles
    ADD CONSTRAINT exercise_muscles_pkey PRIMARY KEY (exercise_id, muscle_group_id);


--
-- Name: exercise_sets exercise_sets_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.exercise_sets
    ADD CONSTRAINT exercise_sets_pkey PRIMARY KEY (id);


--
-- Name: exercise_tags_map exercise_tags_map_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.exercise_tags_map
    ADD CONSTRAINT exercise_tags_map_pkey PRIMARY KEY (exercise_id, tag_id);


--
-- Name: exercise_tags exercise_tags_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.exercise_tags
    ADD CONSTRAINT exercise_tags_name_key UNIQUE (name);


--
-- Name: exercise_tags exercise_tags_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.exercise_tags
    ADD CONSTRAINT exercise_tags_pkey PRIMARY KEY (id);


--
-- Name: exercise_types exercise_types_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.exercise_types
    ADD CONSTRAINT exercise_types_name_key UNIQUE (name);


--
-- Name: exercise_types exercise_types_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.exercise_types
    ADD CONSTRAINT exercise_types_pkey PRIMARY KEY (id);


--
-- Name: exercise_variations exercise_variations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.exercise_variations
    ADD CONSTRAINT exercise_variations_pkey PRIMARY KEY (exercise_id, variation_id);


--
-- Name: exercises exercises_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.exercises
    ADD CONSTRAINT exercises_name_key UNIQUE (name);


--
-- Name: exercises exercises_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.exercises
    ADD CONSTRAINT exercises_pkey PRIMARY KEY (id);


--
-- Name: exercises exercises_slug_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.exercises
    ADD CONSTRAINT exercises_slug_key UNIQUE (slug);


--
-- Name: feature_usage feature_usage_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.feature_usage
    ADD CONSTRAINT feature_usage_pkey PRIMARY KEY (id);


--
-- Name: feature_usage feature_usage_user_id_feature_key_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.feature_usage
    ADD CONSTRAINT feature_usage_user_id_feature_key_key UNIQUE (user_id, feature_key);


--
-- Name: fitness_profiles fitness_profiles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fitness_profiles
    ADD CONSTRAINT fitness_profiles_pkey PRIMARY KEY (id);


--
-- Name: fitness_profiles fitness_profiles_user_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fitness_profiles
    ADD CONSTRAINT fitness_profiles_user_id_key UNIQUE (user_id);


--
-- Name: gym_member_details gym_member_details_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.gym_member_details
    ADD CONSTRAINT gym_member_details_pkey PRIMARY KEY (organization_id, member_id);


--
-- Name: gym_member_fee_entries gym_member_fee_entries_organization_id_member_id_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.gym_member_fee_entries
    ADD CONSTRAINT gym_member_fee_entries_organization_id_member_id_id_key UNIQUE (organization_id, member_id, id);


--
-- Name: gym_member_fee_entries gym_member_fee_entries_organization_id_request_key_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.gym_member_fee_entries
    ADD CONSTRAINT gym_member_fee_entries_organization_id_request_key_key UNIQUE (organization_id, request_key);


--
-- Name: gym_member_fee_entries gym_member_fee_entries_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.gym_member_fee_entries
    ADD CONSTRAINT gym_member_fee_entries_pkey PRIMARY KEY (id);


--
-- Name: gym_member_imports gym_member_imports_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.gym_member_imports
    ADD CONSTRAINT gym_member_imports_pkey PRIMARY KEY (organization_id, checksum);


--
-- Name: gym_plan_periods gym_plan_periods_organization_id_request_key_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.gym_plan_periods
    ADD CONSTRAINT gym_plan_periods_organization_id_request_key_key UNIQUE (organization_id, request_key);


--
-- Name: gym_plan_periods gym_plan_periods_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.gym_plan_periods
    ADD CONSTRAINT gym_plan_periods_pkey PRIMARY KEY (organization_id, starts_on);


--
-- Name: gym_plan_versions gym_plan_versions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.gym_plan_versions
    ADD CONSTRAINT gym_plan_versions_pkey PRIMARY KEY (code, version);


--
-- Name: invoices invoices_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.invoices
    ADD CONSTRAINT invoices_pkey PRIMARY KEY (id);


--
-- Name: invoices invoices_stripe_invoice_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.invoices
    ADD CONSTRAINT invoices_stripe_invoice_id_key UNIQUE (stripe_invoice_id);


--
-- Name: legacy_user_id_map legacy_user_id_map_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.legacy_user_id_map
    ADD CONSTRAINT legacy_user_id_map_pkey PRIMARY KEY (legacy_integer_id);


--
-- Name: legacy_user_id_map legacy_user_id_map_profile_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.legacy_user_id_map
    ADD CONSTRAINT legacy_user_id_map_profile_id_key UNIQUE (profile_id);


--
-- Name: meal_plans meal_plans_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meal_plans
    ADD CONSTRAINT meal_plans_pkey PRIMARY KEY (id);


--
-- Name: meal_plans meal_plans_user_id_date_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meal_plans
    ADD CONSTRAINT meal_plans_user_id_date_key UNIQUE (user_id, date);


--
-- Name: member_settings member_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.member_settings
    ADD CONSTRAINT member_settings_pkey PRIMARY KEY (id);


--
-- Name: membership_plans membership_plans_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.membership_plans
    ADD CONSTRAINT membership_plans_pkey PRIMARY KEY (id);


--
-- Name: memberships memberships_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.memberships
    ADD CONSTRAINT memberships_pkey PRIMARY KEY (id);


--
-- Name: movement_patterns movement_patterns_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.movement_patterns
    ADD CONSTRAINT movement_patterns_name_key UNIQUE (name);


--
-- Name: movement_patterns movement_patterns_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.movement_patterns
    ADD CONSTRAINT movement_patterns_pkey PRIMARY KEY (id);


--
-- Name: muscle_groups muscle_groups_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.muscle_groups
    ADD CONSTRAINT muscle_groups_name_key UNIQUE (name);


--
-- Name: muscle_groups muscle_groups_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.muscle_groups
    ADD CONSTRAINT muscle_groups_pkey PRIMARY KEY (id);


--
-- Name: nutrition_logs nutrition_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.nutrition_logs
    ADD CONSTRAINT nutrition_logs_pkey PRIMARY KEY (id);


--
-- Name: organization_audit_logs organization_audit_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_audit_logs
    ADD CONSTRAINT organization_audit_logs_pkey PRIMARY KEY (id);


--
-- Name: organization_billing_accounts organization_billing_accounts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_billing_accounts
    ADD CONSTRAINT organization_billing_accounts_pkey PRIMARY KEY (id);


--
-- Name: organization_branding organization_branding_organization_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_branding
    ADD CONSTRAINT organization_branding_organization_id_key UNIQUE (organization_id);


--
-- Name: organization_branding organization_branding_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_branding
    ADD CONSTRAINT organization_branding_pkey PRIMARY KEY (id);


--
-- Name: organization_invitations organization_invitations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_invitations
    ADD CONSTRAINT organization_invitations_pkey PRIMARY KEY (id);


--
-- Name: organization_invitations organization_invitations_token_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_invitations
    ADD CONSTRAINT organization_invitations_token_key UNIQUE (token);


--
-- Name: organization_invoices organization_invoices_invoice_number_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_invoices
    ADD CONSTRAINT organization_invoices_invoice_number_key UNIQUE (invoice_number);


--
-- Name: organization_invoices organization_invoices_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_invoices
    ADD CONSTRAINT organization_invoices_pkey PRIMARY KEY (id);


--
-- Name: organization_locations organization_locations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_locations
    ADD CONSTRAINT organization_locations_pkey PRIMARY KEY (id);


--
-- Name: organization_members organization_members_gym_id; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_members
    ADD CONSTRAINT organization_members_gym_id UNIQUE (organization_id, id);


--
-- Name: organization_members organization_members_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_members
    ADD CONSTRAINT organization_members_pkey PRIMARY KEY (id);


--
-- Name: organization_notification_reads organization_notification_reads_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_notification_reads
    ADD CONSTRAINT organization_notification_reads_pkey PRIMARY KEY (id);


--
-- Name: organization_notifications organization_notifications_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_notifications
    ADD CONSTRAINT organization_notifications_pkey PRIMARY KEY (id);


--
-- Name: organization_payment_events organization_payment_events_event_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_payment_events
    ADD CONSTRAINT organization_payment_events_event_id_key UNIQUE (event_id);


--
-- Name: organization_payment_events organization_payment_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_payment_events
    ADD CONSTRAINT organization_payment_events_pkey PRIMARY KEY (id);


--
-- Name: organization_permissions organization_permissions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_permissions
    ADD CONSTRAINT organization_permissions_pkey PRIMARY KEY (id);


--
-- Name: organization_roles organization_roles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_roles
    ADD CONSTRAINT organization_roles_pkey PRIMARY KEY (id);


--
-- Name: organization_settings organization_settings_organization_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_settings
    ADD CONSTRAINT organization_settings_organization_id_key UNIQUE (organization_id);


--
-- Name: organization_settings organization_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_settings
    ADD CONSTRAINT organization_settings_pkey PRIMARY KEY (id);


--
-- Name: organization_staff organization_staff_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_staff
    ADD CONSTRAINT organization_staff_pkey PRIMARY KEY (id);


--
-- Name: organization_subscription_plans organization_subscription_plans_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_subscription_plans
    ADD CONSTRAINT organization_subscription_plans_pkey PRIMARY KEY (id);


--
-- Name: organization_subscription_plans organization_subscription_plans_plan_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_subscription_plans
    ADD CONSTRAINT organization_subscription_plans_plan_code_key UNIQUE (plan_code);


--
-- Name: organization_subscriptions organization_subscriptions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_subscriptions
    ADD CONSTRAINT organization_subscriptions_pkey PRIMARY KEY (id);


--
-- Name: organization_subscriptions organization_subscriptions_razorpay_subscription_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_subscriptions
    ADD CONSTRAINT organization_subscriptions_razorpay_subscription_id_key UNIQUE (razorpay_subscription_id);


--
-- Name: organizations organizations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organizations
    ADD CONSTRAINT organizations_pkey PRIMARY KEY (id);


--
-- Name: organizations organizations_slug_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organizations
    ADD CONSTRAINT organizations_slug_key UNIQUE (slug);


--
-- Name: payment_events payment_events_event_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payment_events
    ADD CONSTRAINT payment_events_event_id_key UNIQUE (event_id);


--
-- Name: payment_events payment_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payment_events
    ADD CONSTRAINT payment_events_pkey PRIMARY KEY (id);


--
-- Name: profiles profiles_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_email_key UNIQUE (email);


--
-- Name: profiles profiles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_pkey PRIMARY KEY (id);


--
-- Name: progress_logs progress_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.progress_logs
    ADD CONSTRAINT progress_logs_pkey PRIMARY KEY (id);


--
-- Name: progress_logs progress_logs_user_id_date_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.progress_logs
    ADD CONSTRAINT progress_logs_user_id_date_key UNIQUE (user_id, date);


--
-- Name: progress progress_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.progress
    ADD CONSTRAINT progress_pkey PRIMARY KEY (id);


--
-- Name: progress_snapshots progress_snapshots_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.progress_snapshots
    ADD CONSTRAINT progress_snapshots_pkey PRIMARY KEY (id);


--
-- Name: progress_snapshots progress_snapshots_user_id_type_snapshot_date_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.progress_snapshots
    ADD CONSTRAINT progress_snapshots_user_id_type_snapshot_date_key UNIQUE (user_id, type, snapshot_date);


--
-- Name: progress_statistics progress_statistics_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.progress_statistics
    ADD CONSTRAINT progress_statistics_pkey PRIMARY KEY (user_id);


--
-- Name: pt_assignments pt_assignments_client_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pt_assignments
    ADD CONSTRAINT pt_assignments_client_id_key UNIQUE (client_id);


--
-- Name: pt_assignments pt_assignments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pt_assignments
    ADD CONSTRAINT pt_assignments_pkey PRIMARY KEY (id);


--
-- Name: push_subscriptions push_subscriptions_endpoint_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.push_subscriptions
    ADD CONSTRAINT push_subscriptions_endpoint_key UNIQUE (endpoint);


--
-- Name: push_subscriptions push_subscriptions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.push_subscriptions
    ADD CONSTRAINT push_subscriptions_pkey PRIMARY KEY (id);


--
-- Name: recommendations recommendations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.recommendations
    ADD CONSTRAINT recommendations_pkey PRIMARY KEY (id);


--
-- Name: recovery_logs recovery_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.recovery_logs
    ADD CONSTRAINT recovery_logs_pkey PRIMARY KEY (id);


--
-- Name: recovery_logs recovery_logs_user_id_date_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.recovery_logs
    ADD CONSTRAINT recovery_logs_user_id_date_key UNIQUE (user_id, date);


--
-- Name: session session_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.session
    ADD CONSTRAINT session_pkey PRIMARY KEY (sid);


--
-- Name: subscriptions subscriptions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.subscriptions
    ADD CONSTRAINT subscriptions_pkey PRIMARY KEY (id);


--
-- Name: subscriptions subscriptions_razorpay_customer_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.subscriptions
    ADD CONSTRAINT subscriptions_razorpay_customer_id_key UNIQUE (razorpay_customer_id);


--
-- Name: subscriptions subscriptions_razorpay_subscription_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.subscriptions
    ADD CONSTRAINT subscriptions_razorpay_subscription_id_key UNIQUE (razorpay_subscription_id);


--
-- Name: subscriptions subscriptions_stripe_customer_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.subscriptions
    ADD CONSTRAINT subscriptions_stripe_customer_id_key UNIQUE (stripe_customer_id);


--
-- Name: subscriptions subscriptions_stripe_subscription_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.subscriptions
    ADD CONSTRAINT subscriptions_stripe_subscription_id_key UNIQUE (stripe_subscription_id);


--
-- Name: subscriptions subscriptions_user_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.subscriptions
    ADD CONSTRAINT subscriptions_user_id_key UNIQUE (user_id);


--
-- Name: template_diet_plans template_diet_plans_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.template_diet_plans
    ADD CONSTRAINT template_diet_plans_pkey PRIMARY KEY (id);


--
-- Name: template_workout_plans template_workout_plans_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.template_workout_plans
    ADD CONSTRAINT template_workout_plans_pkey PRIMARY KEY (id);


--
-- Name: trainer_member_assignments trainer_member_assignments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trainer_member_assignments
    ADD CONSTRAINT trainer_member_assignments_pkey PRIMARY KEY (id);


--
-- Name: ai_agent_memories uq_ai_agent_memories_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ai_agent_memories
    ADD CONSTRAINT uq_ai_agent_memories_key UNIQUE (user_id, organization_id, agent_id, memory_key);


--
-- Name: organization_notification_reads uq_notification_user_read; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_notification_reads
    ADD CONSTRAINT uq_notification_user_read UNIQUE (notification_id, user_id);


--
-- Name: organization_billing_accounts uq_org_billing_accounts_org; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_billing_accounts
    ADD CONSTRAINT uq_org_billing_accounts_org UNIQUE (organization_id);


--
-- Name: organization_subscriptions uq_org_subscriptions_org; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_subscriptions
    ADD CONSTRAINT uq_org_subscriptions_org UNIQUE (organization_id);


--
-- Name: organization_members uq_organization_members_org_user; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_members
    ADD CONSTRAINT uq_organization_members_org_user UNIQUE (organization_id, user_id);


--
-- Name: weekly_progress uq_wp_user_date; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.weekly_progress
    ADD CONSTRAINT uq_wp_user_date UNIQUE (user_id, date);


--
-- Name: user_achievements user_achievements_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_achievements
    ADD CONSTRAINT user_achievements_pkey PRIMARY KEY (user_id, achievement_id);


--
-- Name: user_badges user_badges_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_badges
    ADD CONSTRAINT user_badges_pkey PRIMARY KEY (id);


--
-- Name: user_badges user_badges_user_id_badge_key_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_badges
    ADD CONSTRAINT user_badges_user_id_badge_key_key UNIQUE (user_id, badge_key);


--
-- Name: user_diet_assignments user_diet_assignments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_diet_assignments
    ADD CONSTRAINT user_diet_assignments_pkey PRIMARY KEY (id);


--
-- Name: user_fitness_plans user_fitness_plans_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_fitness_plans
    ADD CONSTRAINT user_fitness_plans_pkey PRIMARY KEY (id);


--
-- Name: user_goals user_goals_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_goals
    ADD CONSTRAINT user_goals_pkey PRIMARY KEY (id);


--
-- Name: user_meal_tracking user_meal_tracking_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_meal_tracking
    ADD CONSTRAINT user_meal_tracking_pkey PRIMARY KEY (id);


--
-- Name: user_milestones user_milestones_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_milestones
    ADD CONSTRAINT user_milestones_pkey PRIMARY KEY (id);


--
-- Name: user_notification_settings user_notification_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_notification_settings
    ADD CONSTRAINT user_notification_settings_pkey PRIMARY KEY (id);


--
-- Name: user_notification_settings user_notification_settings_user_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_notification_settings
    ADD CONSTRAINT user_notification_settings_user_id_key UNIQUE (user_id);


--
-- Name: user_preferences user_preferences_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_preferences
    ADD CONSTRAINT user_preferences_pkey PRIMARY KEY (id);


--
-- Name: user_progress user_progress_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_progress
    ADD CONSTRAINT user_progress_pkey PRIMARY KEY (id);


--
-- Name: user_progress user_progress_user_id_date_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_progress
    ADD CONSTRAINT user_progress_user_id_date_key UNIQUE (user_id, date);


--
-- Name: user_stats user_stats_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_stats
    ADD CONSTRAINT user_stats_pkey PRIMARY KEY (user_id);


--
-- Name: user_streaks user_streaks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_streaks
    ADD CONSTRAINT user_streaks_pkey PRIMARY KEY (id);


--
-- Name: user_streaks user_streaks_user_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_streaks
    ADD CONSTRAINT user_streaks_user_id_key UNIQUE (user_id);


--
-- Name: user_workout_assignments user_workout_assignments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_workout_assignments
    ADD CONSTRAINT user_workout_assignments_pkey PRIMARY KEY (id);


--
-- Name: users users_google_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_google_id_key UNIQUE (google_id);


--
-- Name: users users_phone_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_phone_key UNIQUE (phone);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: v2_fitness_profiles v2_fitness_profiles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.v2_fitness_profiles
    ADD CONSTRAINT v2_fitness_profiles_pkey PRIMARY KEY (id);


--
-- Name: v2_nutrition_logs v2_nutrition_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.v2_nutrition_logs
    ADD CONSTRAINT v2_nutrition_logs_pkey PRIMARY KEY (id);


--
-- Name: v2_workout_plans v2_workout_plans_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.v2_workout_plans
    ADD CONSTRAINT v2_workout_plans_pkey PRIMARY KEY (id);


--
-- Name: v2_workout_sessions v2_workout_sessions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.v2_workout_sessions
    ADD CONSTRAINT v2_workout_sessions_pkey PRIMARY KEY (id);


--
-- Name: water_goals water_goals_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.water_goals
    ADD CONSTRAINT water_goals_pkey PRIMARY KEY (id);


--
-- Name: water_logs water_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.water_logs
    ADD CONSTRAINT water_logs_pkey PRIMARY KEY (id);


--
-- Name: weekly_progress weekly_progress_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.weekly_progress
    ADD CONSTRAINT weekly_progress_pkey PRIMARY KEY (id);


--
-- Name: workout_logs workout_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workout_logs
    ADD CONSTRAINT workout_logs_pkey PRIMARY KEY (id);


--
-- Name: workout_plans workout_plans_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workout_plans
    ADD CONSTRAINT workout_plans_pkey PRIMARY KEY (id);


--
-- Name: workout_plans workout_plans_user_id_date_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workout_plans
    ADD CONSTRAINT workout_plans_user_id_date_key UNIQUE (user_id, date);


--
-- Name: workout_progress workout_progress_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workout_progress
    ADD CONSTRAINT workout_progress_pkey PRIMARY KEY (id);


--
-- Name: workout_sessions workout_sessions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workout_sessions
    ADD CONSTRAINT workout_sessions_pkey PRIMARY KEY (id);


--
-- Name: IDX_session_expire; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_session_expire" ON public.session USING btree (expire);


--
-- Name: gym_directory_latest_attendance_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX gym_directory_latest_attendance_idx ON public.attendance_logs USING btree (organization_id, user_id, check_in_time DESC);


--
-- Name: gym_directory_member_page_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX gym_directory_member_page_idx ON public.organization_members USING btree (organization_id, created_at DESC, id);


--
-- Name: gym_member_active_trainer; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX gym_member_active_trainer ON public.trainer_member_assignments USING btree (organization_id, member_id) WHERE ((member_id IS NOT NULL) AND ((status)::text = 'active'::text));


--
-- Name: gym_member_attendance_latest; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX gym_member_attendance_latest ON public.attendance_logs USING btree (organization_id, member_id, check_in_time DESC);


--
-- Name: gym_member_fee_dues; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX gym_member_fee_dues ON public.gym_member_fee_entries USING btree (organization_id, member_id, entry_on) WHERE (kind = 'due'::text);


--
-- Name: gym_member_fee_history; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX gym_member_fee_history ON public.gym_member_fee_entries USING btree (organization_id, member_id, recorded_at DESC, id DESC);


--
-- Name: gym_member_fee_one_replacement; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX gym_member_fee_one_replacement ON public.gym_member_fee_entries USING btree (organization_id, target_entry_id) WHERE (target_entry_id IS NOT NULL);


--
-- Name: gym_member_fee_payments; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX gym_member_fee_payments ON public.gym_member_fee_entries USING btree (organization_id, due_id) WHERE (due_id IS NOT NULL);


--
-- Name: gym_member_name_key; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX gym_member_name_key ON public.gym_member_details USING btree (organization_id, private.member_name_key(name));


--
-- Name: idx_acl_user_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_acl_user_date ON public.ai_chat_logs USING btree (user_id, date);


--
-- Name: idx_acl_user_type_key; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_acl_user_type_key ON public.ai_chat_logs USING btree (user_id, date, data_type, data_key);


--
-- Name: idx_ai_agent_memories_expires; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_ai_agent_memories_expires ON public.ai_agent_memories USING btree (expires_at);


--
-- Name: idx_ai_agent_memories_lookup; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_ai_agent_memories_lookup ON public.ai_agent_memories USING btree (user_id, organization_id, agent_id);


--
-- Name: idx_ai_agent_memories_organization_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_ai_agent_memories_organization_id ON public.ai_agent_memories USING btree (organization_id);


--
-- Name: idx_ai_conversations_org_scope; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_ai_conversations_org_scope ON public.ai_conversations USING btree (organization_id, scope);


--
-- Name: idx_ai_conversations_scope; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_ai_conversations_scope ON public.ai_conversations USING btree (scope);


--
-- Name: idx_ai_conversations_user_org_scope; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_ai_conversations_user_org_scope ON public.ai_conversations USING btree (user_id, organization_id, scope);


--
-- Name: idx_ai_messages_conversation_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_ai_messages_conversation_id ON public.ai_messages USING btree (conversation_id, created_at);


--
-- Name: idx_ai_tool_executions_conversation_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_ai_tool_executions_conversation_id ON public.ai_tool_executions USING btree (conversation_id);


--
-- Name: idx_ai_tool_executions_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_ai_tool_executions_user_id ON public.ai_tool_executions USING btree (user_id);


--
-- Name: idx_ai_usage_analytics_agent; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_ai_usage_analytics_agent ON public.ai_usage_analytics USING btree (agent_id, created_at);


--
-- Name: idx_ai_usage_analytics_consumer_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_ai_usage_analytics_consumer_user ON public.ai_usage_analytics USING btree (user_id, created_at) WHERE (organization_id IS NULL);


--
-- Name: idx_ai_usage_analytics_org_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_ai_usage_analytics_org_created ON public.ai_usage_analytics USING btree (organization_id, created_at);


--
-- Name: idx_ai_usage_analytics_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_ai_usage_analytics_user ON public.ai_usage_analytics USING btree (user_id, created_at);


--
-- Name: idx_attendance_logs_location_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_attendance_logs_location_id ON public.attendance_logs USING btree (location_id) WHERE (location_id IS NOT NULL);


--
-- Name: idx_attendance_logs_org_checkin; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_attendance_logs_org_checkin ON public.attendance_logs USING btree (organization_id, check_in_time);


--
-- Name: idx_attendance_logs_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_attendance_logs_user ON public.attendance_logs USING btree (user_id, check_in_time);


--
-- Name: idx_exercise_muscles_primary; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_exercise_muscles_primary ON public.exercise_muscles USING btree (muscle_group_id) WHERE (is_primary = true);


--
-- Name: idx_exercise_sets_exercise; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_exercise_sets_exercise ON public.exercise_sets USING btree (exercise_id);


--
-- Name: idx_exercise_sets_session; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_exercise_sets_session ON public.exercise_sets USING btree (session_id);


--
-- Name: idx_exercises_category; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_exercises_category ON public.exercises USING btree (category_id);


--
-- Name: idx_exercises_pattern; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_exercises_pattern ON public.exercises USING btree (movement_pattern_id);


--
-- Name: idx_exercises_slug; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_exercises_slug ON public.exercises USING btree (slug);


--
-- Name: idx_exercises_type; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_exercises_type ON public.exercises USING btree (exercise_type_id);


--
-- Name: idx_feature_usage_user_feature; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_feature_usage_user_feature ON public.feature_usage USING btree (user_id, feature_key);


--
-- Name: idx_invoices_subscription_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_invoices_subscription_id ON public.invoices USING btree (subscription_id) WHERE (subscription_id IS NOT NULL);


--
-- Name: idx_invoices_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_invoices_user_id ON public.invoices USING btree (user_id);


--
-- Name: idx_invoices_user_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_invoices_user_status ON public.invoices USING btree (user_id, status, paid_at);


--
-- Name: idx_legacy_user_map_email; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_legacy_user_map_email ON public.legacy_user_id_map USING btree (lower(email));


--
-- Name: idx_legacy_user_map_profile; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_legacy_user_map_profile ON public.legacy_user_id_map USING btree (profile_id);


--
-- Name: idx_nutrition_logs_user_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_nutrition_logs_user_date ON public.nutrition_logs USING btree (user_id, date);


--
-- Name: idx_org_audit_logs_org_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_org_audit_logs_org_created ON public.organization_audit_logs USING btree (organization_id, created_at DESC);


--
-- Name: idx_org_billing_accounts_org; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_org_billing_accounts_org ON public.organization_billing_accounts USING btree (organization_id);


--
-- Name: idx_org_invoices_issued; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_org_invoices_issued ON public.organization_invoices USING btree (issued_at);


--
-- Name: idx_org_invoices_number; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_org_invoices_number ON public.organization_invoices USING btree (invoice_number);


--
-- Name: idx_org_invoices_org; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_org_invoices_org ON public.organization_invoices USING btree (organization_id);


--
-- Name: idx_org_invoices_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_org_invoices_status ON public.organization_invoices USING btree (status);


--
-- Name: idx_org_invoices_subscription_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_org_invoices_subscription_id ON public.organization_invoices USING btree (subscription_id) WHERE (subscription_id IS NOT NULL);


--
-- Name: idx_org_members_location_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_org_members_location_id ON public.organization_members USING btree (location_id) WHERE (location_id IS NOT NULL);


--
-- Name: idx_org_members_org_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_org_members_org_created ON public.organization_members USING btree (organization_id, created_at DESC);


--
-- Name: idx_org_members_org_role; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_org_members_org_role ON public.organization_members USING btree (organization_id, role);


--
-- Name: idx_org_members_org_role_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_org_members_org_role_created ON public.organization_members USING btree (organization_id, role, created_at DESC);


--
-- Name: idx_org_members_org_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_org_members_org_status ON public.organization_members USING btree (organization_id, status);


--
-- Name: idx_org_members_org_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_org_members_org_user ON public.organization_members USING btree (organization_id, user_id);


--
-- Name: idx_org_members_user_role; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_org_members_user_role ON public.organization_members USING btree (user_id, role);


--
-- Name: idx_org_notif_reads_org; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_org_notif_reads_org ON public.organization_notification_reads USING btree (organization_id, user_id);


--
-- Name: idx_org_notif_reads_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_org_notif_reads_user ON public.organization_notification_reads USING btree (user_id, notification_id);


--
-- Name: idx_org_notifications_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_org_notifications_created ON public.organization_notifications USING btree (created_at DESC);


--
-- Name: idx_org_notifications_dedup; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_org_notifications_dedup ON public.organization_notifications USING btree (organization_id, deduplication_key);


--
-- Name: idx_org_notifications_org; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_org_notifications_org ON public.organization_notifications USING btree (organization_id);


--
-- Name: idx_org_notifications_read; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_org_notifications_read ON public.organization_notifications USING btree (organization_id, is_read);


--
-- Name: idx_org_notifications_recipient; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_org_notifications_recipient ON public.organization_notifications USING btree (recipient_user_id);


--
-- Name: idx_org_notifications_role; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_org_notifications_role ON public.organization_notifications USING btree (organization_id, recipient_role);


--
-- Name: idx_org_pay_events_event_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_org_pay_events_event_id ON public.organization_payment_events USING btree (event_id);


--
-- Name: idx_org_pay_events_org; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_org_pay_events_org ON public.organization_payment_events USING btree (organization_id);


--
-- Name: idx_org_pay_events_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_org_pay_events_status ON public.organization_payment_events USING btree (status);


--
-- Name: idx_org_staff_location_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_org_staff_location_id ON public.organization_staff USING btree (location_id) WHERE (location_id IS NOT NULL);


--
-- Name: idx_org_sub_plans_active; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_org_sub_plans_active ON public.organization_subscription_plans USING btree (is_active);


--
-- Name: idx_org_sub_plans_code; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_org_sub_plans_code ON public.organization_subscription_plans USING btree (plan_code);


--
-- Name: idx_org_subs_org; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_org_subs_org ON public.organization_subscriptions USING btree (organization_id);


--
-- Name: idx_org_subs_plan_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_org_subs_plan_id ON public.organization_subscriptions USING btree (plan_id) WHERE (plan_id IS NOT NULL);


--
-- Name: idx_org_subs_razorpay_sub_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_org_subs_razorpay_sub_id ON public.organization_subscriptions USING btree (razorpay_subscription_id);


--
-- Name: idx_org_subs_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_org_subs_status ON public.organization_subscriptions USING btree (status);


--
-- Name: idx_organization_invitations_org; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_organization_invitations_org ON public.organization_invitations USING btree (organization_id);


--
-- Name: idx_organization_invitations_token; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_organization_invitations_token ON public.organization_invitations USING btree (token);


--
-- Name: idx_organization_locations_organization_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_organization_locations_organization_id ON public.organization_locations USING btree (organization_id);


--
-- Name: idx_organization_roles_organization_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_organization_roles_organization_id ON public.organization_roles USING btree (organization_id);


--
-- Name: idx_organization_staff_org_role; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_organization_staff_org_role ON public.organization_staff USING btree (organization_id, role_key);


--
-- Name: idx_organizations_owner_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_organizations_owner_id ON public.organizations USING btree (owner_id);


--
-- Name: idx_payment_events_event_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_payment_events_event_id ON public.payment_events USING btree (event_id);


--
-- Name: idx_profiles_org_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_profiles_org_created ON public.profiles USING btree (organization_id, created_at);


--
-- Name: idx_recovery_logs_user_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_recovery_logs_user_date ON public.recovery_logs USING btree (user_id, date);


--
-- Name: idx_subscriptions_provider; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_subscriptions_provider ON public.subscriptions USING btree (provider);


--
-- Name: idx_subscriptions_razorpay_sub_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_subscriptions_razorpay_sub_id ON public.subscriptions USING btree (razorpay_subscription_id);


--
-- Name: idx_subscriptions_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_subscriptions_status ON public.subscriptions USING btree (status);


--
-- Name: idx_subscriptions_status_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_subscriptions_status_created ON public.subscriptions USING btree (status, created_at);


--
-- Name: idx_subscriptions_tier; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_subscriptions_tier ON public.subscriptions USING btree (tier);


--
-- Name: idx_subscriptions_trial_ends_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_subscriptions_trial_ends_at ON public.subscriptions USING btree (trial_ends_at);


--
-- Name: idx_subscriptions_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_subscriptions_user_id ON public.subscriptions USING btree (user_id);


--
-- Name: idx_trainer_assignments_member_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_trainer_assignments_member_user_id ON public.trainer_member_assignments USING btree (member_user_id);


--
-- Name: idx_trainer_assignments_org_member; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_trainer_assignments_org_member ON public.trainer_member_assignments USING btree (organization_id, member_user_id, status);


--
-- Name: idx_trainer_assignments_org_trainer; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_trainer_assignments_org_trainer ON public.trainer_member_assignments USING btree (organization_id, trainer_user_id, status);


--
-- Name: idx_trainer_assignments_trainer_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_trainer_assignments_trainer_user_id ON public.trainer_member_assignments USING btree (trainer_user_id);


--
-- Name: idx_unique_active_member_trainer_assignment; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_unique_active_member_trainer_assignment ON public.trainer_member_assignments USING btree (organization_id, member_user_id) WHERE ((status)::text = 'active'::text);


--
-- Name: idx_user_active; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_active ON public.water_goals USING btree (user_id, created_at DESC);


--
-- Name: idx_user_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_created ON public.activity_logs USING btree (user_id, created_at DESC);


--
-- Name: idx_user_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_date ON public.water_logs USING btree (user_id, created_at);


--
-- Name: idx_v2_nutrition_logs_user_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_v2_nutrition_logs_user_created ON public.v2_nutrition_logs USING btree (user_id, created_at DESC);


--
-- Name: idx_v2_nutrition_logs_user_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_v2_nutrition_logs_user_date ON public.v2_nutrition_logs USING btree (user_id, date);


--
-- Name: idx_v2_workout_plans_org; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_v2_workout_plans_org ON public.v2_workout_plans USING btree (organization_id);


--
-- Name: idx_v2_workout_plans_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_v2_workout_plans_user ON public.v2_workout_plans USING btree (user_id, is_active);


--
-- Name: idx_v2_workout_sessions_org; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_v2_workout_sessions_org ON public.v2_workout_sessions USING btree (organization_id);


--
-- Name: idx_v2_workout_sessions_plan_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_v2_workout_sessions_plan_id ON public.v2_workout_sessions USING btree (plan_id) WHERE (plan_id IS NOT NULL);


--
-- Name: idx_v2_workout_sessions_single_active; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_v2_workout_sessions_single_active ON public.v2_workout_sessions USING btree (user_id) WHERE ((state)::text = ANY (ARRAY[('started'::character varying)::text, ('paused'::character varying)::text]));


--
-- Name: idx_v2_workout_sessions_started; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_v2_workout_sessions_started ON public.v2_workout_sessions USING btree (user_id, started_at DESC);


--
-- Name: idx_v2_workout_sessions_user_state; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_v2_workout_sessions_user_state ON public.v2_workout_sessions USING btree (user_id, state);


--
-- Name: idx_water_logs_created_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_water_logs_created_at ON public.water_logs USING btree (created_at);


--
-- Name: idx_water_logs_profile_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_water_logs_profile_id ON public.water_logs USING btree (profile_id);


--
-- Name: uq_org_notifications_active_dedup; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_org_notifications_active_dedup ON public.organization_notifications USING btree (organization_id, deduplication_key) WHERE ((is_read = false) AND (deduplication_key IS NOT NULL));


--
-- Name: attendance_logs link_attendance_member; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER link_attendance_member BEFORE INSERT OR UPDATE OF member_id, user_id, organization_id ON public.attendance_logs FOR EACH ROW EXECUTE FUNCTION private.link_gym_member('user_id');


--
-- Name: trainer_member_assignments link_trainer_member; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER link_trainer_member BEFORE INSERT OR UPDATE OF member_id, member_user_id, organization_id ON public.trainer_member_assignments FOR EACH ROW EXECUTE FUNCTION private.link_gym_member('member_user_id');


--
-- Name: v2_workout_sessions trg_enforce_workout_session_state_transition; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_enforce_workout_session_state_transition BEFORE UPDATE OF state ON public.v2_workout_sessions FOR EACH ROW EXECUTE FUNCTION public.enforce_workout_session_state_transition();


--
-- Name: fitness_profiles trg_fitness_profiles_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_fitness_profiles_updated_at BEFORE UPDATE ON public.fitness_profiles FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: memberships trg_memberships_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_memberships_updated_at BEFORE UPDATE ON public.memberships FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: water_logs trg_sync_water_logs_compatibility; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_sync_water_logs_compatibility BEFORE INSERT OR UPDATE ON public.water_logs FOR EACH ROW EXECUTE FUNCTION public.sync_water_logs_compatibility();


--
-- Name: user_stats trg_user_stats_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_user_stats_updated_at BEFORE UPDATE ON public.user_stats FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: ai_conversations update_ai_conversations_modtime; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_ai_conversations_modtime BEFORE UPDATE ON public.ai_conversations FOR EACH ROW EXECUTE FUNCTION public.update_modified_column();


--
-- Name: ai_memory update_ai_memory_modtime; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_ai_memory_modtime BEFORE UPDATE ON public.ai_memory FOR EACH ROW EXECUTE FUNCTION public.update_modified_column();


--
-- Name: feature_usage update_feature_usage_modtime; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_feature_usage_modtime BEFORE UPDATE ON public.feature_usage FOR EACH ROW EXECUTE FUNCTION public.update_modified_column();


--
-- Name: v2_fitness_profiles update_fitness_profiles_modtime; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_fitness_profiles_modtime BEFORE UPDATE ON public.v2_fitness_profiles FOR EACH ROW EXECUTE FUNCTION public.update_modified_column();


--
-- Name: member_settings update_member_settings_modtime; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_member_settings_modtime BEFORE UPDATE ON public.member_settings FOR EACH ROW EXECUTE FUNCTION public.update_modified_column();


--
-- Name: profiles update_profiles_modtime; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_profiles_modtime BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.update_modified_column();


--
-- Name: progress_statistics update_progress_stats_modtime; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_progress_stats_modtime BEFORE UPDATE ON public.progress_statistics FOR EACH ROW EXECUTE FUNCTION public.update_modified_column();


--
-- Name: recovery_logs update_recovery_logs_modtime; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_recovery_logs_modtime BEFORE UPDATE ON public.recovery_logs FOR EACH ROW EXECUTE FUNCTION public.update_modified_column();


--
-- Name: subscriptions update_subscriptions_modtime; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_subscriptions_modtime BEFORE UPDATE ON public.subscriptions FOR EACH ROW EXECUTE FUNCTION public.update_modified_column();


--
-- Name: user_goals update_user_goals_modtime; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_user_goals_modtime BEFORE UPDATE ON public.user_goals FOR EACH ROW EXECUTE FUNCTION public.update_modified_column();


--
-- Name: user_preferences update_user_preferences_modtime; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_user_preferences_modtime BEFORE UPDATE ON public.user_preferences FOR EACH ROW EXECUTE FUNCTION public.update_modified_column();


--
-- Name: activity_logs activity_logs_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.activity_logs
    ADD CONSTRAINT activity_logs_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: activity_tracking_state activity_tracking_state_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.activity_tracking_state
    ADD CONSTRAINT activity_tracking_state_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: ai_agent_memories ai_agent_memories_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ai_agent_memories
    ADD CONSTRAINT ai_agent_memories_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: ai_agent_memories ai_agent_memories_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ai_agent_memories
    ADD CONSTRAINT ai_agent_memories_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: ai_chat_logs ai_chat_logs_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ai_chat_logs
    ADD CONSTRAINT ai_chat_logs_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: ai_conversations ai_conversations_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ai_conversations
    ADD CONSTRAINT ai_conversations_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: ai_conversations ai_conversations_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ai_conversations
    ADD CONSTRAINT ai_conversations_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: ai_memory ai_memory_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ai_memory
    ADD CONSTRAINT ai_memory_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: ai_messages ai_messages_conversation_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ai_messages
    ADD CONSTRAINT ai_messages_conversation_id_fkey FOREIGN KEY (conversation_id) REFERENCES public.ai_conversations(id) ON DELETE CASCADE;


--
-- Name: ai_tool_executions ai_tool_executions_conversation_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ai_tool_executions
    ADD CONSTRAINT ai_tool_executions_conversation_id_fkey FOREIGN KEY (conversation_id) REFERENCES public.ai_conversations(id) ON DELETE CASCADE;


--
-- Name: ai_tool_executions ai_tool_executions_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ai_tool_executions
    ADD CONSTRAINT ai_tool_executions_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: ai_usage_analytics ai_usage_analytics_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ai_usage_analytics
    ADD CONSTRAINT ai_usage_analytics_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: ai_usage_analytics ai_usage_analytics_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ai_usage_analytics
    ADD CONSTRAINT ai_usage_analytics_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: attendance_logs attendance_logs_location_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.attendance_logs
    ADD CONSTRAINT attendance_logs_location_id_fkey FOREIGN KEY (location_id) REFERENCES public.organization_locations(id) ON DELETE SET NULL;


--
-- Name: attendance_logs attendance_logs_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.attendance_logs
    ADD CONSTRAINT attendance_logs_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: attendance_logs attendance_logs_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.attendance_logs
    ADD CONSTRAINT attendance_logs_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: chatbot_generated_diets chatbot_generated_diets_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chatbot_generated_diets
    ADD CONSTRAINT chatbot_generated_diets_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: chatbot_generated_plans chatbot_generated_plans_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chatbot_generated_plans
    ADD CONSTRAINT chatbot_generated_plans_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: chatbot_generated_workouts chatbot_generated_workouts_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chatbot_generated_workouts
    ADD CONSTRAINT chatbot_generated_workouts_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: daily_fitness_stats daily_fitness_stats_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.daily_fitness_stats
    ADD CONSTRAINT daily_fitness_stats_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: daily_hydration_progress daily_hydration_progress_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.daily_hydration_progress
    ADD CONSTRAINT daily_hydration_progress_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: daily_plans daily_plans_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.daily_plans
    ADD CONSTRAINT daily_plans_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: exercise_alternatives exercise_alternatives_alternative_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.exercise_alternatives
    ADD CONSTRAINT exercise_alternatives_alternative_id_fkey FOREIGN KEY (alternative_id) REFERENCES public.exercises(id) ON DELETE CASCADE;


--
-- Name: exercise_alternatives exercise_alternatives_exercise_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.exercise_alternatives
    ADD CONSTRAINT exercise_alternatives_exercise_id_fkey FOREIGN KEY (exercise_id) REFERENCES public.exercises(id) ON DELETE CASCADE;


--
-- Name: exercise_equipment exercise_equipment_equipment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.exercise_equipment
    ADD CONSTRAINT exercise_equipment_equipment_id_fkey FOREIGN KEY (equipment_id) REFERENCES public.equipment(id) ON DELETE CASCADE;


--
-- Name: exercise_equipment exercise_equipment_exercise_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.exercise_equipment
    ADD CONSTRAINT exercise_equipment_exercise_id_fkey FOREIGN KEY (exercise_id) REFERENCES public.exercises(id) ON DELETE CASCADE;


--
-- Name: exercise_muscles exercise_muscles_exercise_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.exercise_muscles
    ADD CONSTRAINT exercise_muscles_exercise_id_fkey FOREIGN KEY (exercise_id) REFERENCES public.exercises(id) ON DELETE CASCADE;


--
-- Name: exercise_muscles exercise_muscles_muscle_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.exercise_muscles
    ADD CONSTRAINT exercise_muscles_muscle_group_id_fkey FOREIGN KEY (muscle_group_id) REFERENCES public.muscle_groups(id) ON DELETE CASCADE;


--
-- Name: exercise_sets exercise_sets_exercise_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.exercise_sets
    ADD CONSTRAINT exercise_sets_exercise_id_fkey FOREIGN KEY (exercise_id) REFERENCES public.exercises(id) ON DELETE SET NULL;


--
-- Name: exercise_sets exercise_sets_session_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.exercise_sets
    ADD CONSTRAINT exercise_sets_session_id_fkey FOREIGN KEY (session_id) REFERENCES public.v2_workout_sessions(id) ON DELETE CASCADE;


--
-- Name: exercise_tags_map exercise_tags_map_exercise_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.exercise_tags_map
    ADD CONSTRAINT exercise_tags_map_exercise_id_fkey FOREIGN KEY (exercise_id) REFERENCES public.exercises(id) ON DELETE CASCADE;


--
-- Name: exercise_tags_map exercise_tags_map_tag_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.exercise_tags_map
    ADD CONSTRAINT exercise_tags_map_tag_id_fkey FOREIGN KEY (tag_id) REFERENCES public.exercise_tags(id) ON DELETE CASCADE;


--
-- Name: exercise_variations exercise_variations_exercise_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.exercise_variations
    ADD CONSTRAINT exercise_variations_exercise_id_fkey FOREIGN KEY (exercise_id) REFERENCES public.exercises(id) ON DELETE CASCADE;


--
-- Name: exercise_variations exercise_variations_variation_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.exercise_variations
    ADD CONSTRAINT exercise_variations_variation_id_fkey FOREIGN KEY (variation_id) REFERENCES public.exercises(id) ON DELETE CASCADE;


--
-- Name: exercises exercises_category_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.exercises
    ADD CONSTRAINT exercises_category_id_fkey FOREIGN KEY (category_id) REFERENCES public.exercise_categories(id) ON DELETE SET NULL;


--
-- Name: exercises exercises_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.exercises
    ADD CONSTRAINT exercises_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: exercises exercises_exercise_type_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.exercises
    ADD CONSTRAINT exercises_exercise_type_id_fkey FOREIGN KEY (exercise_type_id) REFERENCES public.exercise_types(id) ON DELETE SET NULL;


--
-- Name: exercises exercises_movement_pattern_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.exercises
    ADD CONSTRAINT exercises_movement_pattern_id_fkey FOREIGN KEY (movement_pattern_id) REFERENCES public.movement_patterns(id) ON DELETE SET NULL;


--
-- Name: feature_usage feature_usage_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.feature_usage
    ADD CONSTRAINT feature_usage_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: fitness_profiles fitness_profiles_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fitness_profiles
    ADD CONSTRAINT fitness_profiles_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: organization_members fk_org_members_profile; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_members
    ADD CONSTRAINT fk_org_members_profile FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: gym_member_details gym_member_details_organization_id_member_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.gym_member_details
    ADD CONSTRAINT gym_member_details_organization_id_member_id_fkey FOREIGN KEY (organization_id, member_id) REFERENCES public.organization_members(organization_id, id) ON DELETE CASCADE;


--
-- Name: gym_member_fee_entries gym_member_fee_entries_organization_id_member_id_due_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.gym_member_fee_entries
    ADD CONSTRAINT gym_member_fee_entries_organization_id_member_id_due_id_fkey FOREIGN KEY (organization_id, member_id, due_id) REFERENCES public.gym_member_fee_entries(organization_id, member_id, id);


--
-- Name: gym_member_fee_entries gym_member_fee_entries_organization_id_member_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.gym_member_fee_entries
    ADD CONSTRAINT gym_member_fee_entries_organization_id_member_id_fkey FOREIGN KEY (organization_id, member_id) REFERENCES public.organization_members(organization_id, id);


--
-- Name: gym_member_fee_entries gym_member_fee_entries_organization_id_member_id_target_en_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.gym_member_fee_entries
    ADD CONSTRAINT gym_member_fee_entries_organization_id_member_id_target_en_fkey FOREIGN KEY (organization_id, member_id, target_entry_id) REFERENCES public.gym_member_fee_entries(organization_id, member_id, id);


--
-- Name: gym_member_imports gym_member_imports_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.gym_member_imports
    ADD CONSTRAINT gym_member_imports_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: gym_plan_periods gym_plan_periods_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.gym_plan_periods
    ADD CONSTRAINT gym_plan_periods_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE RESTRICT;


--
-- Name: gym_plan_periods gym_plan_periods_plan_code_plan_version_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.gym_plan_periods
    ADD CONSTRAINT gym_plan_periods_plan_code_plan_version_fkey FOREIGN KEY (plan_code, plan_version) REFERENCES public.gym_plan_versions(code, version) ON DELETE RESTRICT;


--
-- Name: invoices invoices_subscription_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.invoices
    ADD CONSTRAINT invoices_subscription_id_fkey FOREIGN KEY (subscription_id) REFERENCES public.subscriptions(id) ON DELETE SET NULL;


--
-- Name: invoices invoices_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.invoices
    ADD CONSTRAINT invoices_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: legacy_user_id_map legacy_user_id_map_legacy_integer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.legacy_user_id_map
    ADD CONSTRAINT legacy_user_id_map_legacy_integer_id_fkey FOREIGN KEY (legacy_integer_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: legacy_user_id_map legacy_user_id_map_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.legacy_user_id_map
    ADD CONSTRAINT legacy_user_id_map_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: meal_plans meal_plans_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meal_plans
    ADD CONSTRAINT meal_plans_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: member_settings member_settings_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.member_settings
    ADD CONSTRAINT member_settings_id_fkey FOREIGN KEY (id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: memberships memberships_assigned_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.memberships
    ADD CONSTRAINT memberships_assigned_by_fkey FOREIGN KEY (assigned_by) REFERENCES public.admins(id) ON DELETE SET NULL;


--
-- Name: memberships memberships_plan_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.memberships
    ADD CONSTRAINT memberships_plan_id_fkey FOREIGN KEY (plan_id) REFERENCES public.membership_plans(id) ON DELETE CASCADE;


--
-- Name: memberships memberships_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.memberships
    ADD CONSTRAINT memberships_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: nutrition_logs nutrition_logs_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.nutrition_logs
    ADD CONSTRAINT nutrition_logs_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: organization_audit_logs organization_audit_logs_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_audit_logs
    ADD CONSTRAINT organization_audit_logs_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: organization_billing_accounts organization_billing_accounts_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_billing_accounts
    ADD CONSTRAINT organization_billing_accounts_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: organization_branding organization_branding_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_branding
    ADD CONSTRAINT organization_branding_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: organization_invitations organization_invitations_invited_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_invitations
    ADD CONSTRAINT organization_invitations_invited_by_fkey FOREIGN KEY (invited_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: organization_invitations organization_invitations_location_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_invitations
    ADD CONSTRAINT organization_invitations_location_id_fkey FOREIGN KEY (location_id) REFERENCES public.organization_locations(id) ON DELETE SET NULL;


--
-- Name: organization_invitations organization_invitations_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_invitations
    ADD CONSTRAINT organization_invitations_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: organization_invoices organization_invoices_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_invoices
    ADD CONSTRAINT organization_invoices_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: organization_invoices organization_invoices_subscription_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_invoices
    ADD CONSTRAINT organization_invoices_subscription_id_fkey FOREIGN KEY (subscription_id) REFERENCES public.organization_subscriptions(id) ON DELETE SET NULL;


--
-- Name: organization_locations organization_locations_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_locations
    ADD CONSTRAINT organization_locations_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: organization_members organization_members_location_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_members
    ADD CONSTRAINT organization_members_location_id_fkey FOREIGN KEY (location_id) REFERENCES public.organization_locations(id) ON DELETE SET NULL;


--
-- Name: organization_members organization_members_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_members
    ADD CONSTRAINT organization_members_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: organization_members organization_members_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_members
    ADD CONSTRAINT organization_members_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: organization_notification_reads organization_notification_reads_notification_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_notification_reads
    ADD CONSTRAINT organization_notification_reads_notification_id_fkey FOREIGN KEY (notification_id) REFERENCES public.organization_notifications(id) ON DELETE CASCADE;


--
-- Name: organization_notification_reads organization_notification_reads_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_notification_reads
    ADD CONSTRAINT organization_notification_reads_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: organization_notification_reads organization_notification_reads_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_notification_reads
    ADD CONSTRAINT organization_notification_reads_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: organization_notifications organization_notifications_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_notifications
    ADD CONSTRAINT organization_notifications_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: organization_notifications organization_notifications_recipient_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_notifications
    ADD CONSTRAINT organization_notifications_recipient_user_id_fkey FOREIGN KEY (recipient_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: organization_payment_events organization_payment_events_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_payment_events
    ADD CONSTRAINT organization_payment_events_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: organization_roles organization_roles_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_roles
    ADD CONSTRAINT organization_roles_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: organization_settings organization_settings_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_settings
    ADD CONSTRAINT organization_settings_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: organization_staff organization_staff_location_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_staff
    ADD CONSTRAINT organization_staff_location_id_fkey FOREIGN KEY (location_id) REFERENCES public.organization_locations(id) ON DELETE SET NULL;


--
-- Name: organization_staff organization_staff_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_staff
    ADD CONSTRAINT organization_staff_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: organization_subscriptions organization_subscriptions_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_subscriptions
    ADD CONSTRAINT organization_subscriptions_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: organization_subscriptions organization_subscriptions_plan_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_subscriptions
    ADD CONSTRAINT organization_subscriptions_plan_id_fkey FOREIGN KEY (plan_id) REFERENCES public.organization_subscription_plans(id) ON DELETE SET NULL;


--
-- Name: organizations organizations_owner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organizations
    ADD CONSTRAINT organizations_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: profiles profiles_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: progress_logs progress_logs_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.progress_logs
    ADD CONSTRAINT progress_logs_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: progress_snapshots progress_snapshots_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.progress_snapshots
    ADD CONSTRAINT progress_snapshots_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: progress_statistics progress_statistics_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.progress_statistics
    ADD CONSTRAINT progress_statistics_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: progress progress_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.progress
    ADD CONSTRAINT progress_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: pt_assignments pt_assignments_assigned_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pt_assignments
    ADD CONSTRAINT pt_assignments_assigned_by_fkey FOREIGN KEY (assigned_by) REFERENCES public.admins(id) ON DELETE CASCADE;


--
-- Name: pt_assignments pt_assignments_client_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pt_assignments
    ADD CONSTRAINT pt_assignments_client_id_fkey FOREIGN KEY (client_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: pt_assignments pt_assignments_trainer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pt_assignments
    ADD CONSTRAINT pt_assignments_trainer_id_fkey FOREIGN KEY (trainer_id) REFERENCES public.admins(id) ON DELETE CASCADE;


--
-- Name: push_subscriptions push_subscriptions_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.push_subscriptions
    ADD CONSTRAINT push_subscriptions_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: recommendations recommendations_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.recommendations
    ADD CONSTRAINT recommendations_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: recovery_logs recovery_logs_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.recovery_logs
    ADD CONSTRAINT recovery_logs_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: attendance_logs striva_attendance_member_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.attendance_logs
    ADD CONSTRAINT striva_attendance_member_fk FOREIGN KEY (organization_id, member_id) REFERENCES public.organization_members(organization_id, id);


--
-- Name: trainer_member_assignments striva_trainer_member_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trainer_member_assignments
    ADD CONSTRAINT striva_trainer_member_fk FOREIGN KEY (organization_id, member_id) REFERENCES public.organization_members(organization_id, id);


--
-- Name: subscriptions subscriptions_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.subscriptions
    ADD CONSTRAINT subscriptions_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: template_diet_plans template_diet_plans_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.template_diet_plans
    ADD CONSTRAINT template_diet_plans_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.admins(id) ON DELETE CASCADE;


--
-- Name: template_workout_plans template_workout_plans_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.template_workout_plans
    ADD CONSTRAINT template_workout_plans_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.admins(id) ON DELETE CASCADE;


--
-- Name: trainer_member_assignments trainer_member_assignments_member_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trainer_member_assignments
    ADD CONSTRAINT trainer_member_assignments_member_user_id_fkey FOREIGN KEY (member_user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: trainer_member_assignments trainer_member_assignments_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trainer_member_assignments
    ADD CONSTRAINT trainer_member_assignments_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: trainer_member_assignments trainer_member_assignments_trainer_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trainer_member_assignments
    ADD CONSTRAINT trainer_member_assignments_trainer_user_id_fkey FOREIGN KEY (trainer_user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: user_achievements user_achievements_achievement_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_achievements
    ADD CONSTRAINT user_achievements_achievement_id_fkey FOREIGN KEY (achievement_id) REFERENCES public.achievements(id) ON DELETE CASCADE;


--
-- Name: user_achievements user_achievements_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_achievements
    ADD CONSTRAINT user_achievements_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: user_badges user_badges_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_badges
    ADD CONSTRAINT user_badges_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: user_diet_assignments user_diet_assignments_assigned_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_diet_assignments
    ADD CONSTRAINT user_diet_assignments_assigned_by_fkey FOREIGN KEY (assigned_by) REFERENCES public.admins(id) ON DELETE CASCADE;


--
-- Name: user_diet_assignments user_diet_assignments_plan_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_diet_assignments
    ADD CONSTRAINT user_diet_assignments_plan_id_fkey FOREIGN KEY (plan_id) REFERENCES public.template_diet_plans(id) ON DELETE CASCADE;


--
-- Name: user_diet_assignments user_diet_assignments_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_diet_assignments
    ADD CONSTRAINT user_diet_assignments_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: user_fitness_plans user_fitness_plans_diet_plan_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_fitness_plans
    ADD CONSTRAINT user_fitness_plans_diet_plan_id_fkey FOREIGN KEY (diet_plan_id) REFERENCES public.chatbot_generated_diets(id) ON DELETE SET NULL;


--
-- Name: user_fitness_plans user_fitness_plans_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_fitness_plans
    ADD CONSTRAINT user_fitness_plans_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: user_fitness_plans user_fitness_plans_workout_plan_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_fitness_plans
    ADD CONSTRAINT user_fitness_plans_workout_plan_id_fkey FOREIGN KEY (workout_plan_id) REFERENCES public.chatbot_generated_workouts(id) ON DELETE SET NULL;


--
-- Name: user_goals user_goals_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_goals
    ADD CONSTRAINT user_goals_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: user_meal_tracking user_meal_tracking_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_meal_tracking
    ADD CONSTRAINT user_meal_tracking_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: user_milestones user_milestones_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_milestones
    ADD CONSTRAINT user_milestones_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: user_notification_settings user_notification_settings_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_notification_settings
    ADD CONSTRAINT user_notification_settings_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: user_preferences user_preferences_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_preferences
    ADD CONSTRAINT user_preferences_id_fkey FOREIGN KEY (id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: user_progress user_progress_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_progress
    ADD CONSTRAINT user_progress_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: user_stats user_stats_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_stats
    ADD CONSTRAINT user_stats_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: user_streaks user_streaks_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_streaks
    ADD CONSTRAINT user_streaks_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: user_workout_assignments user_workout_assignments_assigned_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_workout_assignments
    ADD CONSTRAINT user_workout_assignments_assigned_by_fkey FOREIGN KEY (assigned_by) REFERENCES public.admins(id) ON DELETE CASCADE;


--
-- Name: user_workout_assignments user_workout_assignments_plan_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_workout_assignments
    ADD CONSTRAINT user_workout_assignments_plan_id_fkey FOREIGN KEY (plan_id) REFERENCES public.template_workout_plans(id) ON DELETE CASCADE;


--
-- Name: user_workout_assignments user_workout_assignments_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_workout_assignments
    ADD CONSTRAINT user_workout_assignments_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: v2_fitness_profiles v2_fitness_profiles_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.v2_fitness_profiles
    ADD CONSTRAINT v2_fitness_profiles_id_fkey FOREIGN KEY (id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: v2_nutrition_logs v2_nutrition_logs_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.v2_nutrition_logs
    ADD CONSTRAINT v2_nutrition_logs_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: v2_workout_plans v2_workout_plans_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.v2_workout_plans
    ADD CONSTRAINT v2_workout_plans_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE SET NULL;


--
-- Name: v2_workout_plans v2_workout_plans_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.v2_workout_plans
    ADD CONSTRAINT v2_workout_plans_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: v2_workout_sessions v2_workout_sessions_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.v2_workout_sessions
    ADD CONSTRAINT v2_workout_sessions_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE SET NULL;


--
-- Name: v2_workout_sessions v2_workout_sessions_plan_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.v2_workout_sessions
    ADD CONSTRAINT v2_workout_sessions_plan_id_fkey FOREIGN KEY (plan_id) REFERENCES public.v2_workout_plans(id) ON DELETE SET NULL;


--
-- Name: v2_workout_sessions v2_workout_sessions_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.v2_workout_sessions
    ADD CONSTRAINT v2_workout_sessions_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: water_goals water_goals_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.water_goals
    ADD CONSTRAINT water_goals_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: water_logs water_logs_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.water_logs
    ADD CONSTRAINT water_logs_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE SET NULL;


--
-- Name: water_logs water_logs_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.water_logs
    ADD CONSTRAINT water_logs_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: weekly_progress weekly_progress_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.weekly_progress
    ADD CONSTRAINT weekly_progress_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: workout_logs workout_logs_plan_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workout_logs
    ADD CONSTRAINT workout_logs_plan_id_fkey FOREIGN KEY (plan_id) REFERENCES public.workout_plans(id) ON DELETE SET NULL;


--
-- Name: workout_logs workout_logs_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workout_logs
    ADD CONSTRAINT workout_logs_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: workout_plans workout_plans_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workout_plans
    ADD CONSTRAINT workout_plans_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: workout_progress workout_progress_session_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workout_progress
    ADD CONSTRAINT workout_progress_session_id_fkey FOREIGN KEY (session_id) REFERENCES public.workout_sessions(id) ON DELETE CASCADE;


--
-- Name: workout_sessions workout_sessions_plan_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workout_sessions
    ADD CONSTRAINT workout_sessions_plan_id_fkey FOREIGN KEY (plan_id) REFERENCES public.workout_plans(id) ON DELETE CASCADE;


--
-- Name: workout_sessions workout_sessions_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workout_sessions
    ADD CONSTRAINT workout_sessions_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: organization_subscription_plans Authenticated users view subscription plans; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users view subscription plans" ON public.organization_subscription_plans FOR SELECT USING ((auth.uid() IS NOT NULL));


--
-- Name: ai_conversations Authorized staff manage organization advisor conversations; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authorized staff manage organization advisor conversations" ON public.ai_conversations TO authenticated USING (((user_id = ( SELECT auth.uid() AS uid)) AND (organization_id IS NOT NULL) AND (scope = 'organization_advisor'::text) AND (public.is_org_manager(organization_id) OR ( SELECT private.is_gym_platform_admin() AS is_gym_platform_admin)))) WITH CHECK (((user_id = ( SELECT auth.uid() AS uid)) AND (organization_id IS NOT NULL) AND (scope = 'organization_advisor'::text) AND (public.is_org_manager(organization_id) OR ( SELECT private.is_gym_platform_admin() AS is_gym_platform_admin))));


--
-- Name: organization_notifications Authorized tenant members read organization notifications; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authorized tenant members read organization notifications" ON public.organization_notifications FOR SELECT TO authenticated USING ((public.is_org_member(organization_id) AND ((recipient_user_id = ( SELECT auth.uid() AS uid)) OR (EXISTS ( SELECT 1
   FROM public.organizations o
  WHERE ((o.id = organization_notifications.organization_id) AND (o.owner_id = ( SELECT auth.uid() AS uid))))) OR (EXISTS ( SELECT 1
   FROM public.organization_members m
  WHERE ((m.organization_id = organization_notifications.organization_id) AND (m.user_id = ( SELECT auth.uid() AS uid)) AND ((m.status)::text = 'active'::text) AND ((lower(btrim((m.role)::text)) = ANY (ARRAY['organization owner'::text, 'gym owner'::text, 'owner'::text, 'platform super admin'::text])) OR (((organization_notifications.type)::text !~~ 'billing_%'::text) AND ((lower(btrim((m.role)::text)) = 'gym manager'::text) OR ((m.role)::text = (organization_notifications.recipient_role)::text))))))))));


--
-- Name: trainer_member_assignments Manage organization trainer assignments; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Manage organization trainer assignments" ON public.trainer_member_assignments TO authenticated USING (public.is_org_manager(organization_id)) WITH CHECK (public.is_org_manager(organization_id));


--
-- Name: organization_invitations Managers manage organization invitations; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Managers manage organization invitations" ON public.organization_invitations TO authenticated USING (public.is_org_manager(organization_id)) WITH CHECK (public.is_org_manager(organization_id));


--
-- Name: organization_locations Managers manage organization locations; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Managers manage organization locations" ON public.organization_locations TO authenticated USING (public.is_org_manager(organization_id)) WITH CHECK (public.is_org_manager(organization_id));


--
-- Name: organization_branding Managers update organization branding; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Managers update organization branding" ON public.organization_branding TO authenticated USING (public.is_org_manager(organization_id)) WITH CHECK (public.is_org_manager(organization_id));


--
-- Name: organization_audit_logs Managers view organization audit logs; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Managers view organization audit logs" ON public.organization_audit_logs FOR SELECT TO authenticated USING (public.is_org_manager(organization_id));


--
-- Name: user_milestones Members Read Own Milestones; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Members Read Own Milestones" ON public.user_milestones FOR SELECT USING ((auth.uid() = user_id));


--
-- Name: progress_snapshots Members Read Own Snapshots; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Members Read Own Snapshots" ON public.progress_snapshots FOR SELECT USING ((auth.uid() = user_id));


--
-- Name: progress_statistics Members Read Own Stats; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Members Read Own Stats" ON public.progress_statistics FOR SELECT USING ((auth.uid() = user_id));


--
-- Name: user_achievements Members Read Own Unlocked Achievements; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Members Read Own Unlocked Achievements" ON public.user_achievements FOR SELECT USING ((auth.uid() = user_id));


--
-- Name: user_goals Members manage own goals; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Members manage own goals" ON public.user_goals USING ((auth.uid() = user_id));


--
-- Name: ai_memory Members manage own memory; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Members manage own memory" ON public.ai_memory USING ((auth.uid() = user_id));


--
-- Name: ai_messages Members manage own messages; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Members manage own messages" ON public.ai_messages USING ((conversation_id IN ( SELECT ai_conversations.id
   FROM public.ai_conversations
  WHERE (ai_conversations.user_id = auth.uid()))));


--
-- Name: recovery_logs Members manage own recovery; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Members manage own recovery" ON public.recovery_logs USING ((auth.uid() = user_id));


--
-- Name: water_logs Members manage own water logs; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Members manage own water logs" ON public.water_logs TO authenticated USING (((auth.uid() = profile_id) OR (EXISTS ( SELECT 1
   FROM public.legacy_user_id_map m
  WHERE ((m.legacy_integer_id = water_logs.user_id) AND (m.profile_id = auth.uid())))))) WITH CHECK (((auth.uid() = profile_id) OR (EXISTS ( SELECT 1
   FROM public.legacy_user_id_map m
  WHERE ((m.legacy_integer_id = water_logs.user_id) AND (m.profile_id = auth.uid()))))));


--
-- Name: recommendations Members read own recommendations; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Members read own recommendations" ON public.recommendations FOR SELECT USING ((auth.uid() = user_id));


--
-- Name: ai_tool_executions Members read own tool executions; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Members read own tool executions" ON public.ai_tool_executions FOR SELECT USING ((auth.uid() = user_id));


--
-- Name: organizations Members view assigned organization; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Members view assigned organization" ON public.organizations FOR SELECT TO authenticated USING ((public.is_org_member(id) OR (owner_id = auth.uid())));


--
-- Name: organization_branding Members view organization branding; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Members view organization branding" ON public.organization_branding FOR SELECT TO authenticated USING (public.is_org_member(organization_id));


--
-- Name: organization_locations Members view organization locations; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Members view organization locations" ON public.organization_locations FOR SELECT TO authenticated USING (public.is_org_member(organization_id));


--
-- Name: organization_members Members view tenant memberships; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Members view tenant memberships" ON public.organization_members FOR SELECT TO authenticated USING ((((user_id = ( SELECT auth.uid() AS uid)) AND ((status)::text = 'active'::text)) OR private.can_read_gym_member(organization_id, user_id) OR (((role)::text = 'Member'::text) AND private.can_read_assigned_gym_member(organization_id, id))));


--
-- Name: organization_invoices Owners and managers view organization invoices; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Owners and managers view organization invoices" ON public.organization_invoices FOR SELECT TO authenticated USING (public.is_org_manager(organization_id));


--
-- Name: organizations Owners update organization; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Owners update organization" ON public.organizations FOR UPDATE TO authenticated USING (((owner_id = ( SELECT auth.uid() AS uid)) OR (EXISTS ( SELECT 1
   FROM public.organization_members m
  WHERE ((m.organization_id = organizations.id) AND (m.user_id = ( SELECT auth.uid() AS uid)) AND ((m.status)::text = 'active'::text) AND (lower(btrim((m.role)::text)) = ANY (ARRAY['organization owner'::text, 'gym owner'::text, 'owner'::text, 'platform super admin'::text]))))))) WITH CHECK (((owner_id = ( SELECT auth.uid() AS uid)) OR (EXISTS ( SELECT 1
   FROM public.organization_members m
  WHERE ((m.organization_id = organizations.id) AND (m.user_id = ( SELECT auth.uid() AS uid)) AND ((m.status)::text = 'active'::text) AND (lower(btrim((m.role)::text)) = ANY (ARRAY['organization owner'::text, 'gym owner'::text, 'owner'::text, 'platform super admin'::text])))))));


--
-- Name: organization_settings Owners update organization settings; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Owners update organization settings" ON public.organization_settings TO authenticated USING (((EXISTS ( SELECT 1
   FROM public.organizations o
  WHERE ((o.id = organization_settings.organization_id) AND (o.owner_id = ( SELECT auth.uid() AS uid))))) OR (EXISTS ( SELECT 1
   FROM public.organization_members m
  WHERE ((m.organization_id = organization_settings.organization_id) AND (m.user_id = ( SELECT auth.uid() AS uid)) AND ((m.status)::text = 'active'::text) AND (lower(btrim((m.role)::text)) = ANY (ARRAY['organization owner'::text, 'gym owner'::text, 'owner'::text, 'platform super admin'::text])))))));


--
-- Name: organization_billing_accounts Owners view organization billing account; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Owners view organization billing account" ON public.organization_billing_accounts FOR SELECT TO authenticated USING (((EXISTS ( SELECT 1
   FROM public.organizations o
  WHERE ((o.id = organization_billing_accounts.organization_id) AND (o.owner_id = ( SELECT auth.uid() AS uid))))) OR (EXISTS ( SELECT 1
   FROM public.organization_members m
  WHERE ((m.organization_id = organization_billing_accounts.organization_id) AND (m.user_id = ( SELECT auth.uid() AS uid)) AND ((m.status)::text = 'active'::text) AND (lower(btrim((m.role)::text)) = ANY (ARRAY['organization owner'::text, 'gym owner'::text, 'owner'::text, 'platform super admin'::text])))))));


--
-- Name: organization_subscriptions Owners view organization subscription; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Owners view organization subscription" ON public.organization_subscriptions FOR SELECT TO authenticated USING (((EXISTS ( SELECT 1
   FROM public.organizations o
  WHERE ((o.id = organization_subscriptions.organization_id) AND (o.owner_id = ( SELECT auth.uid() AS uid))))) OR (EXISTS ( SELECT 1
   FROM public.organization_members m
  WHERE ((m.organization_id = organization_subscriptions.organization_id) AND (m.user_id = ( SELECT auth.uid() AS uid)) AND ((m.status)::text = 'active'::text) AND (lower(btrim((m.role)::text)) = ANY (ARRAY['organization owner'::text, 'gym owner'::text, 'owner'::text, 'platform super admin'::text])))))));


--
-- Name: achievements Public Read Achievements; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Public Read Achievements" ON public.achievements FOR SELECT USING ((auth.role() = 'authenticated'::text));


--
-- Name: equipment Public read access to equipment; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Public read access to equipment" ON public.equipment FOR SELECT USING (true);


--
-- Name: exercise_categories Public read access to exercise categories; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Public read access to exercise categories" ON public.exercise_categories FOR SELECT USING (true);


--
-- Name: exercise_tags Public read access to exercise tags; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Public read access to exercise tags" ON public.exercise_tags FOR SELECT USING (true);


--
-- Name: exercise_types Public read access to exercise types; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Public read access to exercise types" ON public.exercise_types FOR SELECT USING (true);


--
-- Name: exercise_alternatives Public read access to exercise_alternatives; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Public read access to exercise_alternatives" ON public.exercise_alternatives FOR SELECT USING (true);


--
-- Name: exercise_equipment Public read access to exercise_equipment; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Public read access to exercise_equipment" ON public.exercise_equipment FOR SELECT USING (true);


--
-- Name: exercise_muscles Public read access to exercise_muscles; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Public read access to exercise_muscles" ON public.exercise_muscles FOR SELECT USING (true);


--
-- Name: exercise_tags_map Public read access to exercise_tags_map; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Public read access to exercise_tags_map" ON public.exercise_tags_map FOR SELECT USING (true);


--
-- Name: exercise_variations Public read access to exercise_variations; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Public read access to exercise_variations" ON public.exercise_variations FOR SELECT USING (true);


--
-- Name: exercises Public read access to exercises; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Public read access to exercises" ON public.exercises FOR SELECT USING (true);


--
-- Name: movement_patterns Public read access to movement patterns; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Public read access to movement patterns" ON public.movement_patterns FOR SELECT USING (true);


--
-- Name: muscle_groups Public read access to muscle groups; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Public read access to muscle groups" ON public.muscle_groups FOR SELECT USING (true);


--
-- Name: organization_notifications Recipients update read state of organization notifications; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Recipients update read state of organization notifications" ON public.organization_notifications FOR UPDATE TO authenticated USING ((public.is_org_manager(organization_id) OR ((recipient_user_id = ( SELECT auth.uid() AS uid)) AND public.is_org_member(organization_id)))) WITH CHECK ((public.is_org_manager(organization_id) OR ((recipient_user_id = ( SELECT auth.uid() AS uid)) AND public.is_org_member(organization_id))));


--
-- Name: legacy_user_id_map Service role manages legacy mapping; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Service role manages legacy mapping" ON public.legacy_user_id_map TO service_role USING (true) WITH CHECK (true);


--
-- Name: water_logs Service role manages water logs; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Service role manages water logs" ON public.water_logs TO service_role USING (true) WITH CHECK (true);


--
-- Name: organization_members Staff managers manage organization members; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Staff managers manage organization members" ON public.organization_members TO authenticated, service_role USING (public.is_org_manager(organization_id)) WITH CHECK (public.is_org_manager(organization_id));


--
-- Name: organization_invitations Staff view organization invitations; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Staff view organization invitations" ON public.organization_invitations FOR SELECT TO authenticated USING (public.is_org_member(organization_id));


--
-- Name: organization_settings Staff view organization settings; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Staff view organization settings" ON public.organization_settings FOR SELECT TO authenticated USING (public.is_org_member(organization_id));


--
-- Name: organization_payment_events Super admins view organization payment events; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Super admins view organization payment events" ON public.organization_payment_events FOR SELECT TO authenticated USING (( SELECT private.is_gym_platform_admin() AS is_gym_platform_admin));


--
-- Name: organization_audit_logs System insert audit logs; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "System insert audit logs" ON public.organization_audit_logs FOR INSERT TO authenticated WITH CHECK (public.is_org_member(organization_id));


--
-- Name: ai_agent_memories Tenant AI agent memories access policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Tenant AI agent memories access policy" ON public.ai_agent_memories USING ((organization_id = (NULLIF(current_setting('app.current_organization_id'::text, true), ''::text))::uuid)) WITH CHECK ((organization_id = (NULLIF(current_setting('app.current_organization_id'::text, true), ''::text))::uuid));


--
-- Name: ai_usage_analytics Tenant AI usage analytics insert policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Tenant AI usage analytics insert policy" ON public.ai_usage_analytics FOR INSERT WITH CHECK ((organization_id = (NULLIF(current_setting('app.current_organization_id'::text, true), ''::text))::uuid));


--
-- Name: ai_usage_analytics Tenant AI usage analytics select policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Tenant AI usage analytics select policy" ON public.ai_usage_analytics FOR SELECT USING ((organization_id = (NULLIF(current_setting('app.current_organization_id'::text, true), ''::text))::uuid));


--
-- Name: attendance_logs Tenant attendance logs access policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Tenant attendance logs access policy" ON public.attendance_logs TO service_role USING ((organization_id = (NULLIF(current_setting('app.current_organization_id'::text, true), ''::text))::uuid)) WITH CHECK ((organization_id = (NULLIF(current_setting('app.current_organization_id'::text, true), ''::text))::uuid));


--
-- Name: organization_permissions Tenant permissions access policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Tenant permissions access policy" ON public.organization_permissions FOR SELECT USING (true);


--
-- Name: organization_roles Tenant roles access policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Tenant roles access policy" ON public.organization_roles USING (((organization_id IS NULL) OR (organization_id = (NULLIF(current_setting('app.current_organization_id'::text, true), ''::text))::uuid))) WITH CHECK ((organization_id = (NULLIF(current_setting('app.current_organization_id'::text, true), ''::text))::uuid));


--
-- Name: admins Users can check own admin status; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can check own admin status" ON public.admins FOR SELECT USING (((email)::text = (auth.jwt() ->> 'email'::text)));


--
-- Name: v2_fitness_profiles Users can read own fitness profile; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can read own fitness profile" ON public.v2_fitness_profiles FOR SELECT USING ((auth.uid() = id));


--
-- Name: user_preferences Users can read own preferences; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can read own preferences" ON public.user_preferences FOR SELECT USING ((auth.uid() = id));


--
-- Name: profiles Users can read own profile; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can read own profile" ON public.profiles FOR SELECT USING ((auth.uid() = id));


--
-- Name: member_settings Users can read own settings; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can read own settings" ON public.member_settings FOR SELECT USING ((auth.uid() = id));


--
-- Name: v2_fitness_profiles Users can update own fitness profile; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can update own fitness profile" ON public.v2_fitness_profiles FOR UPDATE USING ((auth.uid() = id));


--
-- Name: user_preferences Users can update own preferences; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can update own preferences" ON public.user_preferences FOR UPDATE USING ((auth.uid() = id));


--
-- Name: profiles Users can update own profile; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can update own profile" ON public.profiles FOR UPDATE USING ((auth.uid() = id));


--
-- Name: member_settings Users can update own settings; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can update own settings" ON public.member_settings FOR UPDATE USING ((auth.uid() = id));


--
-- Name: ai_usage_analytics Users insert own consumer AI usage analytics; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users insert own consumer AI usage analytics" ON public.ai_usage_analytics FOR INSERT WITH CHECK (((auth.uid() = user_id) AND (organization_id IS NULL)));


--
-- Name: ai_conversations Users manage own consumer conversations; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users manage own consumer conversations" ON public.ai_conversations TO authenticated USING (((user_id = ( SELECT auth.uid() AS uid)) AND (organization_id IS NULL) AND ((scope = 'consumer'::text) OR (scope IS NULL)))) WITH CHECK (((user_id = ( SELECT auth.uid() AS uid)) AND (organization_id IS NULL) AND ((scope = 'consumer'::text) OR (scope IS NULL))));


--
-- Name: organization_notification_reads Users mark notifications read for themselves; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users mark notifications read for themselves" ON public.organization_notification_reads FOR INSERT TO authenticated WITH CHECK (((user_id = ( SELECT auth.uid() AS uid)) AND public.is_org_member(organization_id)));


--
-- Name: feature_usage Users read own feature usage; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users read own feature usage" ON public.feature_usage FOR SELECT USING ((auth.uid() = user_id));


--
-- Name: invoices Users read own invoices; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users read own invoices" ON public.invoices FOR SELECT USING ((auth.uid() = user_id));


--
-- Name: subscriptions Users read own subscription; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users read own subscription" ON public.subscriptions FOR SELECT USING ((auth.uid() = user_id));


--
-- Name: ai_usage_analytics Users view own consumer AI usage analytics; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users view own consumer AI usage analytics" ON public.ai_usage_analytics FOR SELECT USING (((auth.uid() = user_id) AND (organization_id IS NULL)));


--
-- Name: legacy_user_id_map Users view own legacy mapping; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users view own legacy mapping" ON public.legacy_user_id_map FOR SELECT TO authenticated USING ((auth.uid() = profile_id));


--
-- Name: organization_notification_reads Users view own notification read state; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users view own notification read state" ON public.organization_notification_reads FOR SELECT TO authenticated USING (((user_id = ( SELECT auth.uid() AS uid)) AND public.is_org_member(organization_id)));


--
-- Name: trainer_member_assignments View organization trainer assignments; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "View organization trainer assignments" ON public.trainer_member_assignments FOR SELECT TO authenticated USING (((trainer_user_id = ( SELECT auth.uid() AS uid)) AND ((status)::text = 'active'::text) AND (private.can_read_gym_member(organization_id, member_user_id) OR private.can_read_assigned_gym_member(organization_id, member_id))));


--
-- Name: _migrations; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public._migrations ENABLE ROW LEVEL SECURITY;

--
-- Name: achievements; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.achievements ENABLE ROW LEVEL SECURITY;

--
-- Name: activity_logs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

--
-- Name: activity_tracking_state; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.activity_tracking_state ENABLE ROW LEVEL SECURITY;

--
-- Name: admins; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.admins ENABLE ROW LEVEL SECURITY;

--
-- Name: ai_agent_memories; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.ai_agent_memories ENABLE ROW LEVEL SECURITY;

--
-- Name: ai_chat_logs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.ai_chat_logs ENABLE ROW LEVEL SECURITY;

--
-- Name: ai_conversations; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.ai_conversations ENABLE ROW LEVEL SECURITY;

--
-- Name: ai_memory; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.ai_memory ENABLE ROW LEVEL SECURITY;

--
-- Name: ai_messages; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.ai_messages ENABLE ROW LEVEL SECURITY;

--
-- Name: ai_tool_executions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.ai_tool_executions ENABLE ROW LEVEL SECURITY;

--
-- Name: ai_usage_analytics; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.ai_usage_analytics ENABLE ROW LEVEL SECURITY;

--
-- Name: allowed_users; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.allowed_users ENABLE ROW LEVEL SECURITY;

--
-- Name: attendance_logs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.attendance_logs ENABLE ROW LEVEL SECURITY;

--
-- Name: chatbot_generated_diets; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.chatbot_generated_diets ENABLE ROW LEVEL SECURITY;

--
-- Name: chatbot_generated_plans; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.chatbot_generated_plans ENABLE ROW LEVEL SECURITY;

--
-- Name: chatbot_generated_workouts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.chatbot_generated_workouts ENABLE ROW LEVEL SECURITY;

--
-- Name: daily_fitness_stats; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.daily_fitness_stats ENABLE ROW LEVEL SECURITY;

--
-- Name: daily_hydration_progress; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.daily_hydration_progress ENABLE ROW LEVEL SECURITY;

--
-- Name: daily_plans; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.daily_plans ENABLE ROW LEVEL SECURITY;

--
-- Name: equipment; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.equipment ENABLE ROW LEVEL SECURITY;

--
-- Name: exercise_alternatives; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.exercise_alternatives ENABLE ROW LEVEL SECURITY;

--
-- Name: exercise_categories; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.exercise_categories ENABLE ROW LEVEL SECURITY;

--
-- Name: exercise_equipment; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.exercise_equipment ENABLE ROW LEVEL SECURITY;

--
-- Name: exercise_muscles; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.exercise_muscles ENABLE ROW LEVEL SECURITY;

--
-- Name: exercise_sets; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.exercise_sets ENABLE ROW LEVEL SECURITY;

--
-- Name: exercise_sets exercise_sets_own_session_manage; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY exercise_sets_own_session_manage ON public.exercise_sets TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.v2_workout_sessions s
  WHERE ((s.id = exercise_sets.session_id) AND (s.user_id = ( SELECT auth.uid() AS uid)))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.v2_workout_sessions s
  WHERE ((s.id = exercise_sets.session_id) AND (s.user_id = ( SELECT auth.uid() AS uid))))));


--
-- Name: exercise_sets exercise_sets_session_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY exercise_sets_session_read ON public.exercise_sets FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.v2_workout_sessions s
  WHERE (s.id = exercise_sets.session_id))));


--
-- Name: exercise_tags; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.exercise_tags ENABLE ROW LEVEL SECURITY;

--
-- Name: exercise_tags_map; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.exercise_tags_map ENABLE ROW LEVEL SECURITY;

--
-- Name: exercise_types; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.exercise_types ENABLE ROW LEVEL SECURITY;

--
-- Name: exercise_variations; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.exercise_variations ENABLE ROW LEVEL SECURITY;

--
-- Name: exercises; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.exercises ENABLE ROW LEVEL SECURITY;

--
-- Name: feature_usage; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.feature_usage ENABLE ROW LEVEL SECURITY;

--
-- Name: fitness_profiles; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.fitness_profiles ENABLE ROW LEVEL SECURITY;

--
-- Name: gym_member_details; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.gym_member_details ENABLE ROW LEVEL SECURITY;

--
-- Name: gym_member_fee_entries; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.gym_member_fee_entries ENABLE ROW LEVEL SECURITY;

--
-- Name: gym_member_fee_entries gym_member_fee_server_append; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY gym_member_fee_server_append ON public.gym_member_fee_entries FOR INSERT TO service_role WITH CHECK (true);


--
-- Name: gym_member_fee_entries gym_member_fee_server_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY gym_member_fee_server_read ON public.gym_member_fee_entries FOR SELECT TO service_role USING (true);


--
-- Name: gym_member_imports; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.gym_member_imports ENABLE ROW LEVEL SECURITY;

--
-- Name: gym_plan_periods; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.gym_plan_periods ENABLE ROW LEVEL SECURITY;

--
-- Name: gym_plan_periods gym_plan_periods_service_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY gym_plan_periods_service_read ON public.gym_plan_periods FOR SELECT TO service_role USING (true);


--
-- Name: gym_plan_periods gym_plan_periods_service_record; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY gym_plan_periods_service_record ON public.gym_plan_periods FOR INSERT TO service_role WITH CHECK (true);


--
-- Name: gym_plan_versions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.gym_plan_versions ENABLE ROW LEVEL SECURITY;

--
-- Name: gym_plan_versions gym_plan_versions_service_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY gym_plan_versions_service_read ON public.gym_plan_versions FOR SELECT TO service_role USING (true);


--
-- Name: invoices; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;

--
-- Name: legacy_user_id_map; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.legacy_user_id_map ENABLE ROW LEVEL SECURITY;

--
-- Name: meal_plans; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.meal_plans ENABLE ROW LEVEL SECURITY;

--
-- Name: member_settings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.member_settings ENABLE ROW LEVEL SECURITY;

--
-- Name: membership_plans; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.membership_plans ENABLE ROW LEVEL SECURITY;

--
-- Name: memberships; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.memberships ENABLE ROW LEVEL SECURITY;

--
-- Name: movement_patterns; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.movement_patterns ENABLE ROW LEVEL SECURITY;

--
-- Name: muscle_groups; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.muscle_groups ENABLE ROW LEVEL SECURITY;

--
-- Name: nutrition_logs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.nutrition_logs ENABLE ROW LEVEL SECURITY;

--
-- Name: organization_audit_logs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.organization_audit_logs ENABLE ROW LEVEL SECURITY;

--
-- Name: organization_billing_accounts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.organization_billing_accounts ENABLE ROW LEVEL SECURITY;

--
-- Name: organization_branding; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.organization_branding ENABLE ROW LEVEL SECURITY;

--
-- Name: organization_invitations; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.organization_invitations ENABLE ROW LEVEL SECURITY;

--
-- Name: organization_invoices; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.organization_invoices ENABLE ROW LEVEL SECURITY;

--
-- Name: organization_locations; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.organization_locations ENABLE ROW LEVEL SECURITY;

--
-- Name: organization_members; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;

--
-- Name: organization_notification_reads; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.organization_notification_reads ENABLE ROW LEVEL SECURITY;

--
-- Name: organization_notifications; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.organization_notifications ENABLE ROW LEVEL SECURITY;

--
-- Name: organization_payment_events; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.organization_payment_events ENABLE ROW LEVEL SECURITY;

--
-- Name: organization_permissions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.organization_permissions ENABLE ROW LEVEL SECURITY;

--
-- Name: organization_roles; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.organization_roles ENABLE ROW LEVEL SECURITY;

--
-- Name: organization_settings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.organization_settings ENABLE ROW LEVEL SECURITY;

--
-- Name: organization_staff; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.organization_staff ENABLE ROW LEVEL SECURITY;

--
-- Name: organization_subscription_plans; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.organization_subscription_plans ENABLE ROW LEVEL SECURITY;

--
-- Name: organization_subscriptions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.organization_subscriptions ENABLE ROW LEVEL SECURITY;

--
-- Name: organizations; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;

--
-- Name: payment_events; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.payment_events ENABLE ROW LEVEL SECURITY;

--
-- Name: profiles; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

--
-- Name: progress; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.progress ENABLE ROW LEVEL SECURITY;

--
-- Name: progress_logs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.progress_logs ENABLE ROW LEVEL SECURITY;

--
-- Name: progress_snapshots; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.progress_snapshots ENABLE ROW LEVEL SECURITY;

--
-- Name: progress_statistics; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.progress_statistics ENABLE ROW LEVEL SECURITY;

--
-- Name: pt_assignments; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.pt_assignments ENABLE ROW LEVEL SECURITY;

--
-- Name: push_subscriptions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

--
-- Name: recommendations; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.recommendations ENABLE ROW LEVEL SECURITY;

--
-- Name: recovery_logs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.recovery_logs ENABLE ROW LEVEL SECURITY;

--
-- Name: session; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.session ENABLE ROW LEVEL SECURITY;

--
-- Name: subscriptions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;

--
-- Name: template_diet_plans; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.template_diet_plans ENABLE ROW LEVEL SECURITY;

--
-- Name: template_workout_plans; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.template_workout_plans ENABLE ROW LEVEL SECURITY;

--
-- Name: trainer_member_assignments; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.trainer_member_assignments ENABLE ROW LEVEL SECURITY;

--
-- Name: user_achievements; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.user_achievements ENABLE ROW LEVEL SECURITY;

--
-- Name: user_badges; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.user_badges ENABLE ROW LEVEL SECURITY;

--
-- Name: user_diet_assignments; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.user_diet_assignments ENABLE ROW LEVEL SECURITY;

--
-- Name: user_fitness_plans; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.user_fitness_plans ENABLE ROW LEVEL SECURITY;

--
-- Name: user_goals; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.user_goals ENABLE ROW LEVEL SECURITY;

--
-- Name: user_meal_tracking; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.user_meal_tracking ENABLE ROW LEVEL SECURITY;

--
-- Name: user_milestones; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.user_milestones ENABLE ROW LEVEL SECURITY;

--
-- Name: user_notification_settings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.user_notification_settings ENABLE ROW LEVEL SECURITY;

--
-- Name: user_preferences; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;

--
-- Name: user_progress; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.user_progress ENABLE ROW LEVEL SECURITY;

--
-- Name: user_stats; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.user_stats ENABLE ROW LEVEL SECURITY;

--
-- Name: user_streaks; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.user_streaks ENABLE ROW LEVEL SECURITY;

--
-- Name: user_workout_assignments; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.user_workout_assignments ENABLE ROW LEVEL SECURITY;

--
-- Name: users; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

--
-- Name: v2_fitness_profiles; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.v2_fitness_profiles ENABLE ROW LEVEL SECURITY;

--
-- Name: v2_nutrition_logs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.v2_nutrition_logs ENABLE ROW LEVEL SECURITY;

--
-- Name: v2_nutrition_logs v2_nutrition_member_delete; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY v2_nutrition_member_delete ON public.v2_nutrition_logs FOR DELETE TO authenticated USING ((auth.uid() = user_id));


--
-- Name: v2_nutrition_logs v2_nutrition_member_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY v2_nutrition_member_insert ON public.v2_nutrition_logs FOR INSERT TO authenticated WITH CHECK ((auth.uid() = user_id));


--
-- Name: v2_nutrition_logs v2_nutrition_member_select; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY v2_nutrition_member_select ON public.v2_nutrition_logs FOR SELECT TO authenticated USING ((auth.uid() = user_id));


--
-- Name: v2_nutrition_logs v2_nutrition_member_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY v2_nutrition_member_update ON public.v2_nutrition_logs FOR UPDATE TO authenticated USING ((auth.uid() = user_id)) WITH CHECK ((auth.uid() = user_id));


--
-- Name: v2_workout_plans; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.v2_workout_plans ENABLE ROW LEVEL SECURITY;

--
-- Name: v2_workout_plans v2_workout_plans_member_delete; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY v2_workout_plans_member_delete ON public.v2_workout_plans FOR DELETE TO authenticated USING ((auth.uid() = user_id));


--
-- Name: v2_workout_plans v2_workout_plans_member_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY v2_workout_plans_member_insert ON public.v2_workout_plans FOR INSERT TO authenticated WITH CHECK ((auth.uid() = user_id));


--
-- Name: v2_workout_plans v2_workout_plans_member_select; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY v2_workout_plans_member_select ON public.v2_workout_plans FOR SELECT TO authenticated USING (((user_id = ( SELECT auth.uid() AS uid)) OR private.can_read_gym_member(organization_id, user_id)));


--
-- Name: v2_workout_plans v2_workout_plans_member_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY v2_workout_plans_member_update ON public.v2_workout_plans FOR UPDATE TO authenticated USING ((auth.uid() = user_id)) WITH CHECK ((auth.uid() = user_id));


--
-- Name: v2_workout_sessions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.v2_workout_sessions ENABLE ROW LEVEL SECURITY;

--
-- Name: v2_workout_sessions v2_workout_sessions_member_delete; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY v2_workout_sessions_member_delete ON public.v2_workout_sessions FOR DELETE TO authenticated USING ((auth.uid() = user_id));


--
-- Name: v2_workout_sessions v2_workout_sessions_member_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY v2_workout_sessions_member_insert ON public.v2_workout_sessions FOR INSERT TO authenticated WITH CHECK ((auth.uid() = user_id));


--
-- Name: v2_workout_sessions v2_workout_sessions_member_select; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY v2_workout_sessions_member_select ON public.v2_workout_sessions FOR SELECT TO authenticated USING (((user_id = ( SELECT auth.uid() AS uid)) OR private.can_read_gym_member(organization_id, user_id)));


--
-- Name: v2_workout_sessions v2_workout_sessions_member_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY v2_workout_sessions_member_update ON public.v2_workout_sessions FOR UPDATE TO authenticated USING ((auth.uid() = user_id)) WITH CHECK ((auth.uid() = user_id));


--
-- Name: water_goals; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.water_goals ENABLE ROW LEVEL SECURITY;

--
-- Name: water_logs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.water_logs ENABLE ROW LEVEL SECURITY;

--
-- Name: weekly_progress; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.weekly_progress ENABLE ROW LEVEL SECURITY;

--
-- Name: workout_logs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.workout_logs ENABLE ROW LEVEL SECURITY;

--
-- Name: workout_plans; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.workout_plans ENABLE ROW LEVEL SECURITY;

--
-- Name: workout_progress; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.workout_progress ENABLE ROW LEVEL SECURITY;

--
-- Name: workout_sessions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.workout_sessions ENABLE ROW LEVEL SECURITY;

--
-- Name: SCHEMA private; Type: ACL; Schema: -; Owner: -
--

GRANT USAGE ON SCHEMA private TO service_role;


--
-- Name: SCHEMA public; Type: ACL; Schema: -; Owner: -
--

GRANT USAGE ON SCHEMA public TO postgres;
GRANT USAGE ON SCHEMA public TO anon;
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT USAGE ON SCHEMA public TO service_role;


--
-- Name: FUNCTION can_read_assigned_gym_member(gym uuid, member uuid); Type: ACL; Schema: private; Owner: -
--

REVOKE ALL ON FUNCTION private.can_read_assigned_gym_member(gym uuid, member uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION private.can_read_assigned_gym_member(gym uuid, member uuid) TO authenticated;


--
-- Name: FUNCTION can_read_gym_member(gym_id uuid, member_id uuid); Type: ACL; Schema: private; Owner: -
--

REVOKE ALL ON FUNCTION private.can_read_gym_member(gym_id uuid, member_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION private.can_read_gym_member(gym_id uuid, member_id uuid) TO authenticated;


--
-- Name: FUNCTION gym_fee_balances(gym uuid, member uuid); Type: ACL; Schema: private; Owner: -
--

REVOKE ALL ON FUNCTION private.gym_fee_balances(gym uuid, member uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION private.gym_fee_balances(gym uuid, member uuid) TO service_role;


--
-- Name: FUNCTION gym_member_duplicate(gym uuid, member uuid, candidate jsonb, flag_namesakes boolean); Type: ACL; Schema: private; Owner: -
--

REVOKE ALL ON FUNCTION private.gym_member_duplicate(gym uuid, member uuid, candidate jsonb, flag_namesakes boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION private.gym_member_duplicate(gym uuid, member uuid, candidate jsonb, flag_namesakes boolean) TO service_role;


--
-- Name: FUNCTION is_gym_platform_admin(); Type: ACL; Schema: private; Owner: -
--

REVOKE ALL ON FUNCTION private.is_gym_platform_admin() FROM PUBLIC;
GRANT ALL ON FUNCTION private.is_gym_platform_admin() TO authenticated;


--
-- Name: FUNCTION link_gym_member(); Type: ACL; Schema: private; Owner: -
--

REVOKE ALL ON FUNCTION private.link_gym_member() FROM PUBLIC;


--
-- Name: FUNCTION member_name_key(value text); Type: ACL; Schema: private; Owner: -
--

REVOKE ALL ON FUNCTION private.member_name_key(value text) FROM PUBLIC;
GRANT ALL ON FUNCTION private.member_name_key(value text) TO service_role;


--
-- Name: FUNCTION assign_gym_member_trainer(p_org uuid, p_trainer uuid, p_member uuid, p_user uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.assign_gym_member_trainer(p_org uuid, p_trainer uuid, p_member uuid, p_user uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.assign_gym_member_trainer(p_org uuid, p_trainer uuid, p_member uuid, p_user uuid) TO anon;
GRANT ALL ON FUNCTION public.assign_gym_member_trainer(p_org uuid, p_trainer uuid, p_member uuid, p_user uuid) TO authenticated;
GRANT ALL ON FUNCTION public.assign_gym_member_trainer(p_org uuid, p_trainer uuid, p_member uuid, p_user uuid) TO service_role;


--
-- Name: FUNCTION check_in_gym_member(p_org uuid, p_member uuid, p_user uuid, p_location uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.check_in_gym_member(p_org uuid, p_member uuid, p_user uuid, p_location uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.check_in_gym_member(p_org uuid, p_member uuid, p_user uuid, p_location uuid) TO anon;
GRANT ALL ON FUNCTION public.check_in_gym_member(p_org uuid, p_member uuid, p_user uuid, p_location uuid) TO authenticated;
GRANT ALL ON FUNCTION public.check_in_gym_member(p_org uuid, p_member uuid, p_user uuid, p_location uuid) TO service_role;


--
-- Name: FUNCTION enforce_workout_session_state_transition(); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.enforce_workout_session_state_transition() TO anon;
GRANT ALL ON FUNCTION public.enforce_workout_session_state_transition() TO authenticated;
GRANT ALL ON FUNCTION public.enforce_workout_session_state_transition() TO service_role;


--
-- Name: FUNCTION export_gym_pilot_rows(p_org uuid, p_dataset text, p_from date, p_to date); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.export_gym_pilot_rows(p_org uuid, p_dataset text, p_from date, p_to date) FROM PUBLIC;
GRANT ALL ON FUNCTION public.export_gym_pilot_rows(p_org uuid, p_dataset text, p_from date, p_to date) TO anon;
GRANT ALL ON FUNCTION public.export_gym_pilot_rows(p_org uuid, p_dataset text, p_from date, p_to date) TO authenticated;
GRANT ALL ON FUNCTION public.export_gym_pilot_rows(p_org uuid, p_dataset text, p_from date, p_to date) TO service_role;


--
-- Name: FUNCTION get_admin_role(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.get_admin_role() FROM PUBLIC;
GRANT ALL ON FUNCTION public.get_admin_role() TO anon;
GRANT ALL ON FUNCTION public.get_admin_role() TO authenticated;
GRANT ALL ON FUNCTION public.get_admin_role() TO service_role;


--
-- Name: FUNCTION handle_new_user(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC;
GRANT ALL ON FUNCTION public.handle_new_user() TO anon;
GRANT ALL ON FUNCTION public.handle_new_user() TO authenticated;
GRANT ALL ON FUNCTION public.handle_new_user() TO service_role;
GRANT ALL ON FUNCTION public.handle_new_user() TO supabase_auth_admin;


--
-- Name: FUNCTION import_gym_members(p_org uuid, p_actor uuid, p_rows jsonb, p_commit boolean, p_checksum text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.import_gym_members(p_org uuid, p_actor uuid, p_rows jsonb, p_commit boolean, p_checksum text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.import_gym_members(p_org uuid, p_actor uuid, p_rows jsonb, p_commit boolean, p_checksum text) TO anon;
GRANT ALL ON FUNCTION public.import_gym_members(p_org uuid, p_actor uuid, p_rows jsonb, p_commit boolean, p_checksum text) TO authenticated;
GRANT ALL ON FUNCTION public.import_gym_members(p_org uuid, p_actor uuid, p_rows jsonb, p_commit boolean, p_checksum text) TO service_role;


--
-- Name: FUNCTION is_admin(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT ALL ON FUNCTION public.is_admin() TO anon;
GRANT ALL ON FUNCTION public.is_admin() TO authenticated;
GRANT ALL ON FUNCTION public.is_admin() TO service_role;


--
-- Name: FUNCTION is_org_manager(target_org_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.is_org_manager(target_org_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.is_org_manager(target_org_id uuid) TO anon;
GRANT ALL ON FUNCTION public.is_org_manager(target_org_id uuid) TO authenticated;
GRANT ALL ON FUNCTION public.is_org_manager(target_org_id uuid) TO service_role;


--
-- Name: FUNCTION is_org_member(target_org_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.is_org_member(target_org_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.is_org_member(target_org_id uuid) TO anon;
GRANT ALL ON FUNCTION public.is_org_member(target_org_id uuid) TO authenticated;
GRANT ALL ON FUNCTION public.is_org_member(target_org_id uuid) TO service_role;


--
-- Name: FUNCTION read_gym_fee_overview(p_org uuid, p_page integer, p_search text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.read_gym_fee_overview(p_org uuid, p_page integer, p_search text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.read_gym_fee_overview(p_org uuid, p_page integer, p_search text) TO anon;
GRANT ALL ON FUNCTION public.read_gym_fee_overview(p_org uuid, p_page integer, p_search text) TO authenticated;
GRANT ALL ON FUNCTION public.read_gym_fee_overview(p_org uuid, p_page integer, p_search text) TO service_role;


--
-- Name: FUNCTION read_gym_member_directory(p_organization_id uuid, p_page integer, p_limit integer, p_search text, p_status text, p_role text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.read_gym_member_directory(p_organization_id uuid, p_page integer, p_limit integer, p_search text, p_status text, p_role text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.read_gym_member_directory(p_organization_id uuid, p_page integer, p_limit integer, p_search text, p_status text, p_role text) TO anon;
GRANT ALL ON FUNCTION public.read_gym_member_directory(p_organization_id uuid, p_page integer, p_limit integer, p_search text, p_status text, p_role text) TO authenticated;
GRANT ALL ON FUNCTION public.read_gym_member_directory(p_organization_id uuid, p_page integer, p_limit integer, p_search text, p_status text, p_role text) TO service_role;


--
-- Name: FUNCTION read_gym_member_fees(p_org uuid, p_member uuid, p_due_page integer, p_history_page integer); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.read_gym_member_fees(p_org uuid, p_member uuid, p_due_page integer, p_history_page integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.read_gym_member_fees(p_org uuid, p_member uuid, p_due_page integer, p_history_page integer) TO anon;
GRANT ALL ON FUNCTION public.read_gym_member_fees(p_org uuid, p_member uuid, p_due_page integer, p_history_page integer) TO authenticated;
GRANT ALL ON FUNCTION public.read_gym_member_fees(p_org uuid, p_member uuid, p_due_page integer, p_history_page integer) TO service_role;


--
-- Name: FUNCTION read_gym_trainer_roster(p_org uuid, p_trainer uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.read_gym_trainer_roster(p_org uuid, p_trainer uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.read_gym_trainer_roster(p_org uuid, p_trainer uuid) TO anon;
GRANT ALL ON FUNCTION public.read_gym_trainer_roster(p_org uuid, p_trainer uuid) TO authenticated;
GRANT ALL ON FUNCTION public.read_gym_trainer_roster(p_org uuid, p_trainer uuid) TO service_role;


--
-- Name: FUNCTION record_gym_member_fee(p_org uuid, p_member uuid, p_actor uuid, p_request uuid, p_action jsonb); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.record_gym_member_fee(p_org uuid, p_member uuid, p_actor uuid, p_request uuid, p_action jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.record_gym_member_fee(p_org uuid, p_member uuid, p_actor uuid, p_request uuid, p_action jsonb) TO anon;
GRANT ALL ON FUNCTION public.record_gym_member_fee(p_org uuid, p_member uuid, p_actor uuid, p_request uuid, p_action jsonb) TO authenticated;
GRANT ALL ON FUNCTION public.record_gym_member_fee(p_org uuid, p_member uuid, p_actor uuid, p_request uuid, p_action jsonb) TO service_role;


--
-- Name: FUNCTION record_gym_plan_month(p_organization_id uuid, p_plan_code text, p_plan_version integer, p_starts_on date, p_request_key uuid, p_recorded_by uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.record_gym_plan_month(p_organization_id uuid, p_plan_code text, p_plan_version integer, p_starts_on date, p_request_key uuid, p_recorded_by uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.record_gym_plan_month(p_organization_id uuid, p_plan_code text, p_plan_version integer, p_starts_on date, p_request_key uuid, p_recorded_by uuid) TO anon;
GRANT ALL ON FUNCTION public.record_gym_plan_month(p_organization_id uuid, p_plan_code text, p_plan_version integer, p_starts_on date, p_request_key uuid, p_recorded_by uuid) TO authenticated;
GRANT ALL ON FUNCTION public.record_gym_plan_month(p_organization_id uuid, p_plan_code text, p_plan_version integer, p_starts_on date, p_request_key uuid, p_recorded_by uuid) TO service_role;


--
-- Name: FUNCTION reset_demo_account(target_user_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.reset_demo_account(target_user_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.reset_demo_account(target_user_id uuid) TO anon;
GRANT ALL ON FUNCTION public.reset_demo_account(target_user_id uuid) TO authenticated;
GRANT ALL ON FUNCTION public.reset_demo_account(target_user_id uuid) TO service_role;


--
-- Name: FUNCTION save_gym_member(p_org uuid, p_actor uuid, p_member uuid, p_values jsonb); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.save_gym_member(p_org uuid, p_actor uuid, p_member uuid, p_values jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.save_gym_member(p_org uuid, p_actor uuid, p_member uuid, p_values jsonb) TO anon;
GRANT ALL ON FUNCTION public.save_gym_member(p_org uuid, p_actor uuid, p_member uuid, p_values jsonb) TO authenticated;
GRANT ALL ON FUNCTION public.save_gym_member(p_org uuid, p_actor uuid, p_member uuid, p_values jsonb) TO service_role;


--
-- Name: FUNCTION sync_water_logs_compatibility(); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.sync_water_logs_compatibility() TO anon;
GRANT ALL ON FUNCTION public.sync_water_logs_compatibility() TO authenticated;
GRANT ALL ON FUNCTION public.sync_water_logs_compatibility() TO service_role;


--
-- Name: FUNCTION update_membership_statuses(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.update_membership_statuses() FROM PUBLIC;
GRANT ALL ON FUNCTION public.update_membership_statuses() TO anon;
GRANT ALL ON FUNCTION public.update_membership_statuses() TO authenticated;
GRANT ALL ON FUNCTION public.update_membership_statuses() TO service_role;


--
-- Name: FUNCTION update_modified_column(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.update_modified_column() FROM PUBLIC;
GRANT ALL ON FUNCTION public.update_modified_column() TO anon;
GRANT ALL ON FUNCTION public.update_modified_column() TO authenticated;
GRANT ALL ON FUNCTION public.update_modified_column() TO service_role;


--
-- Name: FUNCTION update_updated_at_column(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.update_updated_at_column() FROM PUBLIC;
GRANT ALL ON FUNCTION public.update_updated_at_column() TO anon;
GRANT ALL ON FUNCTION public.update_updated_at_column() TO authenticated;
GRANT ALL ON FUNCTION public.update_updated_at_column() TO service_role;


--
-- Name: TABLE _migrations; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public._migrations TO anon;
GRANT ALL ON TABLE public._migrations TO authenticated;
GRANT ALL ON TABLE public._migrations TO service_role;


--
-- Name: TABLE achievements; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.achievements TO anon;
GRANT ALL ON TABLE public.achievements TO authenticated;
GRANT ALL ON TABLE public.achievements TO service_role;


--
-- Name: TABLE activity_logs; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.activity_logs TO anon;
GRANT ALL ON TABLE public.activity_logs TO authenticated;
GRANT ALL ON TABLE public.activity_logs TO service_role;


--
-- Name: SEQUENCE activity_logs_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE public.activity_logs_id_seq TO anon;
GRANT ALL ON SEQUENCE public.activity_logs_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.activity_logs_id_seq TO service_role;


--
-- Name: TABLE activity_tracking_state; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.activity_tracking_state TO anon;
GRANT ALL ON TABLE public.activity_tracking_state TO authenticated;
GRANT ALL ON TABLE public.activity_tracking_state TO service_role;


--
-- Name: TABLE admins; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.admins TO anon;
GRANT ALL ON TABLE public.admins TO authenticated;
GRANT ALL ON TABLE public.admins TO service_role;


--
-- Name: SEQUENCE admins_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE public.admins_id_seq TO anon;
GRANT ALL ON SEQUENCE public.admins_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.admins_id_seq TO service_role;


--
-- Name: TABLE ai_agent_memories; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.ai_agent_memories TO anon;
GRANT ALL ON TABLE public.ai_agent_memories TO authenticated;
GRANT ALL ON TABLE public.ai_agent_memories TO service_role;


--
-- Name: TABLE ai_chat_logs; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.ai_chat_logs TO anon;
GRANT ALL ON TABLE public.ai_chat_logs TO authenticated;
GRANT ALL ON TABLE public.ai_chat_logs TO service_role;


--
-- Name: SEQUENCE ai_chat_logs_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE public.ai_chat_logs_id_seq TO anon;
GRANT ALL ON SEQUENCE public.ai_chat_logs_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.ai_chat_logs_id_seq TO service_role;


--
-- Name: TABLE ai_conversations; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.ai_conversations TO anon;
GRANT ALL ON TABLE public.ai_conversations TO authenticated;
GRANT ALL ON TABLE public.ai_conversations TO service_role;


--
-- Name: TABLE ai_memory; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.ai_memory TO anon;
GRANT ALL ON TABLE public.ai_memory TO authenticated;
GRANT ALL ON TABLE public.ai_memory TO service_role;


--
-- Name: TABLE ai_messages; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.ai_messages TO anon;
GRANT ALL ON TABLE public.ai_messages TO authenticated;
GRANT ALL ON TABLE public.ai_messages TO service_role;


--
-- Name: TABLE ai_tool_executions; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.ai_tool_executions TO anon;
GRANT ALL ON TABLE public.ai_tool_executions TO authenticated;
GRANT ALL ON TABLE public.ai_tool_executions TO service_role;


--
-- Name: TABLE ai_usage_analytics; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.ai_usage_analytics TO anon;
GRANT ALL ON TABLE public.ai_usage_analytics TO authenticated;
GRANT ALL ON TABLE public.ai_usage_analytics TO service_role;


--
-- Name: TABLE allowed_users; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.allowed_users TO anon;
GRANT ALL ON TABLE public.allowed_users TO authenticated;
GRANT ALL ON TABLE public.allowed_users TO service_role;


--
-- Name: SEQUENCE allowed_users_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE public.allowed_users_id_seq TO anon;
GRANT ALL ON SEQUENCE public.allowed_users_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.allowed_users_id_seq TO service_role;


--
-- Name: TABLE attendance_logs; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.attendance_logs TO anon;
GRANT ALL ON TABLE public.attendance_logs TO authenticated;
GRANT ALL ON TABLE public.attendance_logs TO service_role;


--
-- Name: TABLE chatbot_generated_diets; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.chatbot_generated_diets TO anon;
GRANT ALL ON TABLE public.chatbot_generated_diets TO authenticated;
GRANT ALL ON TABLE public.chatbot_generated_diets TO service_role;


--
-- Name: SEQUENCE chatbot_generated_diets_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE public.chatbot_generated_diets_id_seq TO anon;
GRANT ALL ON SEQUENCE public.chatbot_generated_diets_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.chatbot_generated_diets_id_seq TO service_role;


--
-- Name: TABLE chatbot_generated_plans; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.chatbot_generated_plans TO anon;
GRANT ALL ON TABLE public.chatbot_generated_plans TO authenticated;
GRANT ALL ON TABLE public.chatbot_generated_plans TO service_role;


--
-- Name: SEQUENCE chatbot_generated_plans_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE public.chatbot_generated_plans_id_seq TO anon;
GRANT ALL ON SEQUENCE public.chatbot_generated_plans_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.chatbot_generated_plans_id_seq TO service_role;


--
-- Name: TABLE chatbot_generated_workouts; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.chatbot_generated_workouts TO anon;
GRANT ALL ON TABLE public.chatbot_generated_workouts TO authenticated;
GRANT ALL ON TABLE public.chatbot_generated_workouts TO service_role;


--
-- Name: SEQUENCE chatbot_generated_workouts_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE public.chatbot_generated_workouts_id_seq TO anon;
GRANT ALL ON SEQUENCE public.chatbot_generated_workouts_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.chatbot_generated_workouts_id_seq TO service_role;


--
-- Name: TABLE daily_fitness_stats; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.daily_fitness_stats TO anon;
GRANT ALL ON TABLE public.daily_fitness_stats TO authenticated;
GRANT ALL ON TABLE public.daily_fitness_stats TO service_role;


--
-- Name: TABLE daily_hydration_progress; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.daily_hydration_progress TO anon;
GRANT ALL ON TABLE public.daily_hydration_progress TO authenticated;
GRANT ALL ON TABLE public.daily_hydration_progress TO service_role;


--
-- Name: TABLE daily_plans; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.daily_plans TO anon;
GRANT ALL ON TABLE public.daily_plans TO authenticated;
GRANT ALL ON TABLE public.daily_plans TO service_role;


--
-- Name: SEQUENCE daily_plans_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE public.daily_plans_id_seq TO anon;
GRANT ALL ON SEQUENCE public.daily_plans_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.daily_plans_id_seq TO service_role;


--
-- Name: TABLE equipment; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.equipment TO anon;
GRANT ALL ON TABLE public.equipment TO authenticated;
GRANT ALL ON TABLE public.equipment TO service_role;


--
-- Name: TABLE exercise_alternatives; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.exercise_alternatives TO anon;
GRANT ALL ON TABLE public.exercise_alternatives TO authenticated;
GRANT ALL ON TABLE public.exercise_alternatives TO service_role;


--
-- Name: TABLE exercise_categories; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.exercise_categories TO anon;
GRANT ALL ON TABLE public.exercise_categories TO authenticated;
GRANT ALL ON TABLE public.exercise_categories TO service_role;


--
-- Name: TABLE exercise_equipment; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.exercise_equipment TO anon;
GRANT ALL ON TABLE public.exercise_equipment TO authenticated;
GRANT ALL ON TABLE public.exercise_equipment TO service_role;


--
-- Name: TABLE exercise_muscles; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.exercise_muscles TO anon;
GRANT ALL ON TABLE public.exercise_muscles TO authenticated;
GRANT ALL ON TABLE public.exercise_muscles TO service_role;


--
-- Name: TABLE exercise_sets; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.exercise_sets TO anon;
GRANT ALL ON TABLE public.exercise_sets TO authenticated;
GRANT ALL ON TABLE public.exercise_sets TO service_role;


--
-- Name: TABLE exercise_tags; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.exercise_tags TO anon;
GRANT ALL ON TABLE public.exercise_tags TO authenticated;
GRANT ALL ON TABLE public.exercise_tags TO service_role;


--
-- Name: TABLE exercise_tags_map; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.exercise_tags_map TO anon;
GRANT ALL ON TABLE public.exercise_tags_map TO authenticated;
GRANT ALL ON TABLE public.exercise_tags_map TO service_role;


--
-- Name: TABLE exercise_types; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.exercise_types TO anon;
GRANT ALL ON TABLE public.exercise_types TO authenticated;
GRANT ALL ON TABLE public.exercise_types TO service_role;


--
-- Name: TABLE exercise_variations; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.exercise_variations TO anon;
GRANT ALL ON TABLE public.exercise_variations TO authenticated;
GRANT ALL ON TABLE public.exercise_variations TO service_role;


--
-- Name: TABLE exercises; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.exercises TO anon;
GRANT ALL ON TABLE public.exercises TO authenticated;
GRANT ALL ON TABLE public.exercises TO service_role;


--
-- Name: TABLE feature_usage; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.feature_usage TO anon;
GRANT ALL ON TABLE public.feature_usage TO authenticated;
GRANT ALL ON TABLE public.feature_usage TO service_role;


--
-- Name: TABLE fitness_profiles; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.fitness_profiles TO anon;
GRANT ALL ON TABLE public.fitness_profiles TO authenticated;
GRANT ALL ON TABLE public.fitness_profiles TO service_role;


--
-- Name: SEQUENCE fitness_profiles_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE public.fitness_profiles_id_seq TO anon;
GRANT ALL ON SEQUENCE public.fitness_profiles_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.fitness_profiles_id_seq TO service_role;


--
-- Name: TABLE gym_member_details; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.gym_member_details TO anon;
GRANT ALL ON TABLE public.gym_member_details TO authenticated;
GRANT ALL ON TABLE public.gym_member_details TO service_role;


--
-- Name: TABLE gym_member_fee_entries; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.gym_member_fee_entries TO anon;
GRANT ALL ON TABLE public.gym_member_fee_entries TO authenticated;
GRANT ALL ON TABLE public.gym_member_fee_entries TO service_role;


--
-- Name: TABLE gym_member_imports; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.gym_member_imports TO anon;
GRANT ALL ON TABLE public.gym_member_imports TO authenticated;
GRANT ALL ON TABLE public.gym_member_imports TO service_role;


--
-- Name: TABLE gym_plan_periods; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.gym_plan_periods TO anon;
GRANT ALL ON TABLE public.gym_plan_periods TO authenticated;
GRANT ALL ON TABLE public.gym_plan_periods TO service_role;


--
-- Name: TABLE gym_plan_versions; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.gym_plan_versions TO anon;
GRANT ALL ON TABLE public.gym_plan_versions TO authenticated;
GRANT ALL ON TABLE public.gym_plan_versions TO service_role;


--
-- Name: TABLE invoices; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.invoices TO anon;
GRANT ALL ON TABLE public.invoices TO authenticated;
GRANT ALL ON TABLE public.invoices TO service_role;


--
-- Name: TABLE legacy_user_id_map; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.legacy_user_id_map TO anon;
GRANT ALL ON TABLE public.legacy_user_id_map TO authenticated;
GRANT ALL ON TABLE public.legacy_user_id_map TO service_role;


--
-- Name: TABLE meal_plans; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.meal_plans TO anon;
GRANT ALL ON TABLE public.meal_plans TO authenticated;
GRANT ALL ON TABLE public.meal_plans TO service_role;


--
-- Name: SEQUENCE meal_plans_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE public.meal_plans_id_seq TO anon;
GRANT ALL ON SEQUENCE public.meal_plans_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.meal_plans_id_seq TO service_role;


--
-- Name: TABLE member_settings; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.member_settings TO anon;
GRANT ALL ON TABLE public.member_settings TO authenticated;
GRANT ALL ON TABLE public.member_settings TO service_role;


--
-- Name: TABLE membership_plans; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.membership_plans TO anon;
GRANT ALL ON TABLE public.membership_plans TO authenticated;
GRANT ALL ON TABLE public.membership_plans TO service_role;


--
-- Name: SEQUENCE membership_plans_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE public.membership_plans_id_seq TO anon;
GRANT ALL ON SEQUENCE public.membership_plans_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.membership_plans_id_seq TO service_role;


--
-- Name: TABLE memberships; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.memberships TO anon;
GRANT ALL ON TABLE public.memberships TO authenticated;
GRANT ALL ON TABLE public.memberships TO service_role;


--
-- Name: SEQUENCE memberships_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE public.memberships_id_seq TO anon;
GRANT ALL ON SEQUENCE public.memberships_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.memberships_id_seq TO service_role;


--
-- Name: TABLE movement_patterns; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.movement_patterns TO anon;
GRANT ALL ON TABLE public.movement_patterns TO authenticated;
GRANT ALL ON TABLE public.movement_patterns TO service_role;


--
-- Name: TABLE muscle_groups; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.muscle_groups TO anon;
GRANT ALL ON TABLE public.muscle_groups TO authenticated;
GRANT ALL ON TABLE public.muscle_groups TO service_role;


--
-- Name: TABLE nutrition_logs; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.nutrition_logs TO anon;
GRANT ALL ON TABLE public.nutrition_logs TO authenticated;
GRANT ALL ON TABLE public.nutrition_logs TO service_role;


--
-- Name: SEQUENCE nutrition_logs_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE public.nutrition_logs_id_seq TO anon;
GRANT ALL ON SEQUENCE public.nutrition_logs_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.nutrition_logs_id_seq TO service_role;


--
-- Name: TABLE organization_audit_logs; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.organization_audit_logs TO anon;
GRANT ALL ON TABLE public.organization_audit_logs TO authenticated;
GRANT ALL ON TABLE public.organization_audit_logs TO service_role;


--
-- Name: TABLE organization_billing_accounts; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.organization_billing_accounts TO anon;
GRANT ALL ON TABLE public.organization_billing_accounts TO authenticated;
GRANT ALL ON TABLE public.organization_billing_accounts TO service_role;


--
-- Name: TABLE organization_branding; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.organization_branding TO anon;
GRANT ALL ON TABLE public.organization_branding TO authenticated;
GRANT ALL ON TABLE public.organization_branding TO service_role;


--
-- Name: TABLE organization_invitations; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.organization_invitations TO anon;
GRANT ALL ON TABLE public.organization_invitations TO authenticated;
GRANT ALL ON TABLE public.organization_invitations TO service_role;


--
-- Name: TABLE organization_invoices; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.organization_invoices TO anon;
GRANT ALL ON TABLE public.organization_invoices TO authenticated;
GRANT ALL ON TABLE public.organization_invoices TO service_role;


--
-- Name: TABLE organization_locations; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.organization_locations TO anon;
GRANT ALL ON TABLE public.organization_locations TO authenticated;
GRANT ALL ON TABLE public.organization_locations TO service_role;


--
-- Name: TABLE organization_members; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.organization_members TO anon;
GRANT ALL ON TABLE public.organization_members TO authenticated;
GRANT ALL ON TABLE public.organization_members TO service_role;


--
-- Name: TABLE organization_notification_reads; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.organization_notification_reads TO anon;
GRANT ALL ON TABLE public.organization_notification_reads TO authenticated;
GRANT ALL ON TABLE public.organization_notification_reads TO service_role;


--
-- Name: TABLE organization_notifications; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.organization_notifications TO anon;
GRANT ALL ON TABLE public.organization_notifications TO authenticated;
GRANT ALL ON TABLE public.organization_notifications TO service_role;


--
-- Name: TABLE organization_payment_events; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.organization_payment_events TO anon;
GRANT ALL ON TABLE public.organization_payment_events TO authenticated;
GRANT ALL ON TABLE public.organization_payment_events TO service_role;


--
-- Name: TABLE organization_permissions; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.organization_permissions TO anon;
GRANT ALL ON TABLE public.organization_permissions TO authenticated;
GRANT ALL ON TABLE public.organization_permissions TO service_role;


--
-- Name: TABLE organization_roles; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.organization_roles TO anon;
GRANT ALL ON TABLE public.organization_roles TO authenticated;
GRANT ALL ON TABLE public.organization_roles TO service_role;


--
-- Name: TABLE organization_settings; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.organization_settings TO anon;
GRANT ALL ON TABLE public.organization_settings TO authenticated;
GRANT ALL ON TABLE public.organization_settings TO service_role;


--
-- Name: TABLE organization_staff; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.organization_staff TO anon;
GRANT ALL ON TABLE public.organization_staff TO authenticated;
GRANT ALL ON TABLE public.organization_staff TO service_role;


--
-- Name: TABLE organization_subscription_plans; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.organization_subscription_plans TO anon;
GRANT ALL ON TABLE public.organization_subscription_plans TO authenticated;
GRANT ALL ON TABLE public.organization_subscription_plans TO service_role;


--
-- Name: TABLE organization_subscriptions; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.organization_subscriptions TO anon;
GRANT ALL ON TABLE public.organization_subscriptions TO authenticated;
GRANT ALL ON TABLE public.organization_subscriptions TO service_role;


--
-- Name: TABLE organizations; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.organizations TO anon;
GRANT ALL ON TABLE public.organizations TO authenticated;
GRANT ALL ON TABLE public.organizations TO service_role;


--
-- Name: TABLE payment_events; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.payment_events TO anon;
GRANT ALL ON TABLE public.payment_events TO authenticated;
GRANT ALL ON TABLE public.payment_events TO service_role;


--
-- Name: TABLE profiles; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.profiles TO anon;
GRANT ALL ON TABLE public.profiles TO authenticated;
GRANT ALL ON TABLE public.profiles TO service_role;


--
-- Name: TABLE progress; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.progress TO anon;
GRANT ALL ON TABLE public.progress TO authenticated;
GRANT ALL ON TABLE public.progress TO service_role;


--
-- Name: SEQUENCE progress_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE public.progress_id_seq TO anon;
GRANT ALL ON SEQUENCE public.progress_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.progress_id_seq TO service_role;


--
-- Name: TABLE progress_logs; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.progress_logs TO anon;
GRANT ALL ON TABLE public.progress_logs TO authenticated;
GRANT ALL ON TABLE public.progress_logs TO service_role;


--
-- Name: SEQUENCE progress_logs_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE public.progress_logs_id_seq TO anon;
GRANT ALL ON SEQUENCE public.progress_logs_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.progress_logs_id_seq TO service_role;


--
-- Name: TABLE progress_snapshots; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.progress_snapshots TO anon;
GRANT ALL ON TABLE public.progress_snapshots TO authenticated;
GRANT ALL ON TABLE public.progress_snapshots TO service_role;


--
-- Name: TABLE progress_statistics; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.progress_statistics TO anon;
GRANT ALL ON TABLE public.progress_statistics TO authenticated;
GRANT ALL ON TABLE public.progress_statistics TO service_role;


--
-- Name: TABLE pt_assignments; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.pt_assignments TO anon;
GRANT ALL ON TABLE public.pt_assignments TO authenticated;
GRANT ALL ON TABLE public.pt_assignments TO service_role;


--
-- Name: SEQUENCE pt_assignments_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE public.pt_assignments_id_seq TO anon;
GRANT ALL ON SEQUENCE public.pt_assignments_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.pt_assignments_id_seq TO service_role;


--
-- Name: TABLE push_subscriptions; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.push_subscriptions TO anon;
GRANT ALL ON TABLE public.push_subscriptions TO authenticated;
GRANT ALL ON TABLE public.push_subscriptions TO service_role;


--
-- Name: SEQUENCE push_subscriptions_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE public.push_subscriptions_id_seq TO anon;
GRANT ALL ON SEQUENCE public.push_subscriptions_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.push_subscriptions_id_seq TO service_role;


--
-- Name: TABLE recommendations; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.recommendations TO anon;
GRANT ALL ON TABLE public.recommendations TO authenticated;
GRANT ALL ON TABLE public.recommendations TO service_role;


--
-- Name: TABLE recovery_logs; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.recovery_logs TO anon;
GRANT ALL ON TABLE public.recovery_logs TO authenticated;
GRANT ALL ON TABLE public.recovery_logs TO service_role;


--
-- Name: TABLE session; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.session TO anon;
GRANT ALL ON TABLE public.session TO authenticated;
GRANT ALL ON TABLE public.session TO service_role;


--
-- Name: TABLE subscriptions; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.subscriptions TO anon;
GRANT ALL ON TABLE public.subscriptions TO authenticated;
GRANT ALL ON TABLE public.subscriptions TO service_role;


--
-- Name: TABLE template_diet_plans; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.template_diet_plans TO anon;
GRANT ALL ON TABLE public.template_diet_plans TO authenticated;
GRANT ALL ON TABLE public.template_diet_plans TO service_role;


--
-- Name: SEQUENCE template_diet_plans_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE public.template_diet_plans_id_seq TO anon;
GRANT ALL ON SEQUENCE public.template_diet_plans_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.template_diet_plans_id_seq TO service_role;


--
-- Name: TABLE template_workout_plans; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.template_workout_plans TO anon;
GRANT ALL ON TABLE public.template_workout_plans TO authenticated;
GRANT ALL ON TABLE public.template_workout_plans TO service_role;


--
-- Name: SEQUENCE template_workout_plans_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE public.template_workout_plans_id_seq TO anon;
GRANT ALL ON SEQUENCE public.template_workout_plans_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.template_workout_plans_id_seq TO service_role;


--
-- Name: TABLE trainer_member_assignments; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.trainer_member_assignments TO anon;
GRANT ALL ON TABLE public.trainer_member_assignments TO authenticated;
GRANT ALL ON TABLE public.trainer_member_assignments TO service_role;


--
-- Name: TABLE user_achievements; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.user_achievements TO anon;
GRANT ALL ON TABLE public.user_achievements TO authenticated;
GRANT ALL ON TABLE public.user_achievements TO service_role;


--
-- Name: TABLE user_badges; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.user_badges TO anon;
GRANT ALL ON TABLE public.user_badges TO authenticated;
GRANT ALL ON TABLE public.user_badges TO service_role;


--
-- Name: SEQUENCE user_badges_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE public.user_badges_id_seq TO anon;
GRANT ALL ON SEQUENCE public.user_badges_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.user_badges_id_seq TO service_role;


--
-- Name: TABLE user_diet_assignments; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.user_diet_assignments TO anon;
GRANT ALL ON TABLE public.user_diet_assignments TO authenticated;
GRANT ALL ON TABLE public.user_diet_assignments TO service_role;


--
-- Name: SEQUENCE user_diet_assignments_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE public.user_diet_assignments_id_seq TO anon;
GRANT ALL ON SEQUENCE public.user_diet_assignments_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.user_diet_assignments_id_seq TO service_role;


--
-- Name: TABLE user_fitness_plans; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.user_fitness_plans TO anon;
GRANT ALL ON TABLE public.user_fitness_plans TO authenticated;
GRANT ALL ON TABLE public.user_fitness_plans TO service_role;


--
-- Name: SEQUENCE user_fitness_plans_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE public.user_fitness_plans_id_seq TO anon;
GRANT ALL ON SEQUENCE public.user_fitness_plans_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.user_fitness_plans_id_seq TO service_role;


--
-- Name: TABLE user_goals; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.user_goals TO anon;
GRANT ALL ON TABLE public.user_goals TO authenticated;
GRANT ALL ON TABLE public.user_goals TO service_role;


--
-- Name: TABLE user_meal_tracking; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.user_meal_tracking TO anon;
GRANT ALL ON TABLE public.user_meal_tracking TO authenticated;
GRANT ALL ON TABLE public.user_meal_tracking TO service_role;


--
-- Name: SEQUENCE user_meal_tracking_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE public.user_meal_tracking_id_seq TO anon;
GRANT ALL ON SEQUENCE public.user_meal_tracking_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.user_meal_tracking_id_seq TO service_role;


--
-- Name: TABLE user_milestones; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.user_milestones TO anon;
GRANT ALL ON TABLE public.user_milestones TO authenticated;
GRANT ALL ON TABLE public.user_milestones TO service_role;


--
-- Name: TABLE user_notification_settings; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.user_notification_settings TO anon;
GRANT ALL ON TABLE public.user_notification_settings TO authenticated;
GRANT ALL ON TABLE public.user_notification_settings TO service_role;


--
-- Name: SEQUENCE user_notification_settings_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE public.user_notification_settings_id_seq TO anon;
GRANT ALL ON SEQUENCE public.user_notification_settings_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.user_notification_settings_id_seq TO service_role;


--
-- Name: TABLE user_preferences; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.user_preferences TO anon;
GRANT ALL ON TABLE public.user_preferences TO authenticated;
GRANT ALL ON TABLE public.user_preferences TO service_role;


--
-- Name: TABLE user_progress; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.user_progress TO anon;
GRANT ALL ON TABLE public.user_progress TO authenticated;
GRANT ALL ON TABLE public.user_progress TO service_role;


--
-- Name: SEQUENCE user_progress_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE public.user_progress_id_seq TO anon;
GRANT ALL ON SEQUENCE public.user_progress_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.user_progress_id_seq TO service_role;


--
-- Name: TABLE user_stats; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.user_stats TO anon;
GRANT ALL ON TABLE public.user_stats TO authenticated;
GRANT ALL ON TABLE public.user_stats TO service_role;


--
-- Name: TABLE user_streaks; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.user_streaks TO anon;
GRANT ALL ON TABLE public.user_streaks TO authenticated;
GRANT ALL ON TABLE public.user_streaks TO service_role;


--
-- Name: SEQUENCE user_streaks_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE public.user_streaks_id_seq TO anon;
GRANT ALL ON SEQUENCE public.user_streaks_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.user_streaks_id_seq TO service_role;


--
-- Name: TABLE user_workout_assignments; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.user_workout_assignments TO anon;
GRANT ALL ON TABLE public.user_workout_assignments TO authenticated;
GRANT ALL ON TABLE public.user_workout_assignments TO service_role;


--
-- Name: SEQUENCE user_workout_assignments_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE public.user_workout_assignments_id_seq TO anon;
GRANT ALL ON SEQUENCE public.user_workout_assignments_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.user_workout_assignments_id_seq TO service_role;


--
-- Name: TABLE users; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.users TO anon;
GRANT ALL ON TABLE public.users TO authenticated;
GRANT ALL ON TABLE public.users TO service_role;


--
-- Name: SEQUENCE users_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE public.users_id_seq TO anon;
GRANT ALL ON SEQUENCE public.users_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.users_id_seq TO service_role;


--
-- Name: TABLE v2_nutrition_logs; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.v2_nutrition_logs TO anon;
GRANT ALL ON TABLE public.v2_nutrition_logs TO authenticated;
GRANT ALL ON TABLE public.v2_nutrition_logs TO service_role;


--
-- Name: TABLE v2_daily_nutrition_summary; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.v2_daily_nutrition_summary TO anon;
GRANT ALL ON TABLE public.v2_daily_nutrition_summary TO authenticated;
GRANT ALL ON TABLE public.v2_daily_nutrition_summary TO service_role;


--
-- Name: TABLE v2_fitness_profiles; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.v2_fitness_profiles TO anon;
GRANT ALL ON TABLE public.v2_fitness_profiles TO authenticated;
GRANT ALL ON TABLE public.v2_fitness_profiles TO service_role;


--
-- Name: TABLE v2_workout_plans; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.v2_workout_plans TO anon;
GRANT ALL ON TABLE public.v2_workout_plans TO authenticated;
GRANT ALL ON TABLE public.v2_workout_plans TO service_role;


--
-- Name: TABLE v2_workout_sessions; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.v2_workout_sessions TO anon;
GRANT ALL ON TABLE public.v2_workout_sessions TO authenticated;
GRANT ALL ON TABLE public.v2_workout_sessions TO service_role;


--
-- Name: TABLE water_goals; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.water_goals TO anon;
GRANT ALL ON TABLE public.water_goals TO authenticated;
GRANT ALL ON TABLE public.water_goals TO service_role;


--
-- Name: SEQUENCE water_goals_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE public.water_goals_id_seq TO anon;
GRANT ALL ON SEQUENCE public.water_goals_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.water_goals_id_seq TO service_role;


--
-- Name: TABLE water_logs; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.water_logs TO anon;
GRANT ALL ON TABLE public.water_logs TO authenticated;
GRANT ALL ON TABLE public.water_logs TO service_role;


--
-- Name: SEQUENCE water_logs_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE public.water_logs_id_seq TO anon;
GRANT ALL ON SEQUENCE public.water_logs_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.water_logs_id_seq TO service_role;


--
-- Name: TABLE weekly_progress; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.weekly_progress TO anon;
GRANT ALL ON TABLE public.weekly_progress TO authenticated;
GRANT ALL ON TABLE public.weekly_progress TO service_role;


--
-- Name: SEQUENCE weekly_progress_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE public.weekly_progress_id_seq TO anon;
GRANT ALL ON SEQUENCE public.weekly_progress_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.weekly_progress_id_seq TO service_role;


--
-- Name: TABLE workout_logs; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.workout_logs TO anon;
GRANT ALL ON TABLE public.workout_logs TO authenticated;
GRANT ALL ON TABLE public.workout_logs TO service_role;


--
-- Name: SEQUENCE workout_logs_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE public.workout_logs_id_seq TO anon;
GRANT ALL ON SEQUENCE public.workout_logs_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.workout_logs_id_seq TO service_role;


--
-- Name: TABLE workout_plans; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.workout_plans TO anon;
GRANT ALL ON TABLE public.workout_plans TO authenticated;
GRANT ALL ON TABLE public.workout_plans TO service_role;


--
-- Name: SEQUENCE workout_plans_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE public.workout_plans_id_seq TO anon;
GRANT ALL ON SEQUENCE public.workout_plans_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.workout_plans_id_seq TO service_role;


--
-- Name: TABLE workout_progress; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.workout_progress TO anon;
GRANT ALL ON TABLE public.workout_progress TO authenticated;
GRANT ALL ON TABLE public.workout_progress TO service_role;


--
-- Name: SEQUENCE workout_progress_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE public.workout_progress_id_seq TO anon;
GRANT ALL ON SEQUENCE public.workout_progress_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.workout_progress_id_seq TO service_role;


--
-- Name: TABLE workout_sessions; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.workout_sessions TO anon;
GRANT ALL ON TABLE public.workout_sessions TO authenticated;
GRANT ALL ON TABLE public.workout_sessions TO service_role;


--
-- Name: SEQUENCE workout_sessions_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE public.workout_sessions_id_seq TO anon;
GRANT ALL ON SEQUENCE public.workout_sessions_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.workout_sessions_id_seq TO service_role;


--
-- Name: DEFAULT PRIVILEGES FOR SEQUENCES; Type: DEFAULT ACL; Schema: public; Owner: -
--



--
-- Name: DEFAULT PRIVILEGES FOR SEQUENCES; Type: DEFAULT ACL; Schema: public; Owner: -
--



--
-- Name: DEFAULT PRIVILEGES FOR FUNCTIONS; Type: DEFAULT ACL; Schema: public; Owner: -
--



--
-- Name: DEFAULT PRIVILEGES FOR FUNCTIONS; Type: DEFAULT ACL; Schema: public; Owner: -
--



--
-- Name: DEFAULT PRIVILEGES FOR TABLES; Type: DEFAULT ACL; Schema: public; Owner: -
--



--
-- Name: DEFAULT PRIVILEGES FOR TABLES; Type: DEFAULT ACL; Schema: public; Owner: -
--



--
-- PostgreSQL database dump complete
--



CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- Fresh staff-only projects expose gym data through Express.
REVOKE ALL ON ALL TABLES IN SCHEMA public,private FROM PUBLIC,anon,authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public,private FROM PUBLIC,anon,authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public,private REVOKE ALL ON TABLES FROM PUBLIC,anon,authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public,private REVOKE ALL ON SEQUENCES FROM PUBLIC,anon,authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public,private REVOKE ALL ON FUNCTIONS FROM anon,authenticated;
DO $$
DECLARE fn regprocedure;
BEGIN
  FOR fn IN SELECT p.oid::regprocedure FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname IN ('public','private') AND p.prokind='f'
      AND p.proowner=current_user::regrole
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated',fn);
  END LOOP;
END
$$;
COMMIT;
