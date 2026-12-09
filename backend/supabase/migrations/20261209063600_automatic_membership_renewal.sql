BEGIN;

CREATE TABLE public.gym_member_renewal_rules (
  organization_id uuid NOT NULL,
  member_id uuid NOT NULL,
  duration_months integer CHECK (duration_months BETWEEN 1 AND 36),
  configured_by uuid NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, member_id),
  FOREIGN KEY (organization_id, member_id)
    REFERENCES public.organization_members (organization_id, id) ON DELETE CASCADE
);

CREATE TABLE public.gym_member_renewal_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  member_id uuid NOT NULL,
  previous_renewal_date date NOT NULL,
  renewed_through date NOT NULL CHECK (renewed_through > previous_renewal_date),
  duration_months integer NOT NULL CHECK (duration_months BETWEEN 1 AND 36),
  configured_by uuid NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (organization_id, member_id)
    REFERENCES public.organization_members (organization_id, id)
);

ALTER TABLE public.gym_member_renewal_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gym_member_renewal_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.gym_member_renewal_rules, public.gym_member_renewal_events
  FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON public.gym_member_renewal_rules TO service_role;
GRANT SELECT, INSERT ON public.gym_member_renewal_events TO service_role;
CREATE INDEX gym_member_renewal_events_member_date
  ON public.gym_member_renewal_events (organization_id, member_id, recorded_at DESC);
CREATE INDEX gym_member_renewal_rules_opted_in
  ON public.gym_member_renewal_rules (organization_id, member_id) WHERE duration_months IS NOT NULL;

CREATE FUNCTION private.gym_membership_reporting_timezone(p_org uuid)
RETURNS text LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$
  SELECT coalesce(
    (SELECT btrim(l.timezone) FROM public.organization_locations l
     WHERE l.organization_id = p_org AND l.is_primary
       AND EXISTS (SELECT 1 FROM pg_catalog.pg_timezone_names tz WHERE tz.name = btrim(l.timezone))
     ORDER BY l.id LIMIT 1),
    (SELECT btrim(b.timezone) FROM public.organization_branding b
     WHERE b.organization_id = p_org
       AND EXISTS (SELECT 1 FROM pg_catalog.pg_timezone_names tz WHERE tz.name = btrim(b.timezone)))
  );
$$;

CREATE FUNCTION public.set_gym_member_renewal_rule(p_org uuid, p_member uuid, p_actor uuid, p_months integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  gym_day date;
  member_status text;
  valid_through date;
BEGIN
  IF p_org IS NULL OR p_member IS NULL OR p_actor IS NULL OR p_months NOT BETWEEN 1 AND 36 THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Invalid renewal configuration';
  END IF;
  -- Match save_gym_member's lock order so a manual edit and a renewal cannot overwrite each other.
  PERFORM pg_advisory_xact_lock(hashtextextended('striva-member:' || p_org::text, 0));
  IF NOT EXISTS (SELECT 1 FROM public.organization_members m WHERE m.organization_id = p_org AND m.user_id = p_actor
    AND m.status = 'active' AND lower(btrim(m.role)) IN ('organization owner', 'gym owner', 'owner')) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Active gym owner required';
  END IF;
  SELECT m.status, d.renewal_date INTO member_status, valid_through
    FROM public.organization_members m
    LEFT JOIN public.gym_member_details d ON (d.organization_id, d.member_id) = (m.organization_id, m.id)
    WHERE m.organization_id = p_org AND m.id = p_member AND m.role = 'Member';
  IF NOT FOUND THEN RAISE no_data_found; END IF;
  IF p_months IS NOT NULL THEN
    gym_day := (clock_timestamp() AT TIME ZONE private.gym_membership_reporting_timezone(p_org))::date;
    IF gym_day IS NULL OR member_status <> 'active' OR valid_through IS NULL
      OR valid_through < gym_day OR valid_through >= DATE '9999-01-01' THEN
      RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'An active membership, current renewal date and gym timezone are required';
    END IF;
  END IF;

  INSERT INTO public.gym_member_renewal_rules (organization_id, member_id, duration_months, configured_by)
    VALUES (p_org, p_member, p_months, p_actor)
  ON CONFLICT (organization_id, member_id) DO UPDATE
    SET duration_months = excluded.duration_months, configured_by = excluded.configured_by, updated_at = now();
  RETURN jsonb_build_object('durationMonths', p_months);
END;
$$;

CREATE FUNCTION public.apply_due_gym_member_renewals()
RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  candidate record;
  rule record;
  job_time timestamptz := clock_timestamp();
  gym_day date;
  renewed_through date;
  start_day date;
  target_month_end date;
  renewed_count integer := 0;
BEGIN
  IF NOT pg_try_advisory_xact_lock(hashtextextended('striva-automatic-gym-renewals', 0)) THEN RETURN 0; END IF;
  FOR candidate IN
    WITH gym_days AS MATERIALIZED (
      SELECT enabled.organization_id,
        (job_time AT TIME ZONE private.gym_membership_reporting_timezone(enabled.organization_id))::date AS gym_day
      FROM (SELECT DISTINCT organization_id FROM public.gym_member_renewal_rules WHERE duration_months IS NOT NULL) enabled
      JOIN public.organizations o ON o.id = enabled.organization_id AND o.status = 'active'
    )
    SELECT r.organization_id, r.member_id
    FROM public.gym_member_renewal_rules r
    JOIN public.gym_member_details d USING (organization_id, member_id)
    JOIN public.organization_members m ON (m.organization_id, m.id) = (r.organization_id, r.member_id)
    JOIN gym_days g ON g.organization_id = r.organization_id
    WHERE r.duration_months IS NOT NULL AND m.role = 'Member' AND m.status = 'active'
      AND d.renewal_date < g.gym_day
      AND d.renewal_date >= (g.gym_day - INTERVAL '10 years')
    ORDER BY d.renewal_date, r.organization_id, r.member_id
    LIMIT 100
  LOOP
    IF NOT pg_try_advisory_xact_lock(hashtextextended('striva-member:' || candidate.organization_id::text, 0)) THEN CONTINUE; END IF;
    SELECT d.renewal_date, r.duration_months, r.configured_by INTO rule
    FROM public.gym_member_renewal_rules r
    JOIN public.gym_member_details d USING (organization_id, member_id)
    JOIN public.organization_members m ON (m.organization_id, m.id) = (r.organization_id, r.member_id)
    JOIN public.organizations o ON o.id = r.organization_id
    WHERE (r.organization_id, r.member_id) = (candidate.organization_id, candidate.member_id)
      AND r.duration_months IS NOT NULL AND d.renewal_date IS NOT NULL
      AND m.role = 'Member' AND m.status = 'active' AND o.status = 'active';
    IF NOT FOUND THEN CONTINUE; END IF;
    gym_day := (job_time AT TIME ZONE private.gym_membership_reporting_timezone(candidate.organization_id))::date;
    IF gym_day IS NULL OR rule.renewal_date >= gym_day OR rule.renewal_date < gym_day - INTERVAL '10 years' THEN CONTINUE; END IF;

    renewed_through := rule.renewal_date;
    WHILE renewed_through < gym_day LOOP
      start_day := renewed_through + 1;
      target_month_end := (date_trunc('month', start_day::timestamp) + make_interval(months => rule.duration_months + 1))::date - 1;
      renewed_through := CASE WHEN extract(day FROM start_day) > extract(day FROM target_month_end)
        THEN target_month_end ELSE (start_day + make_interval(months => rule.duration_months))::date - 1 END;
    END LOOP;
    UPDATE public.gym_member_details SET renewal_date = renewed_through
      WHERE (organization_id, member_id) = (candidate.organization_id, candidate.member_id);
    INSERT INTO public.gym_member_renewal_events
      (organization_id, member_id, previous_renewal_date, renewed_through, duration_months, configured_by)
    VALUES (candidate.organization_id, candidate.member_id, rule.renewal_date, renewed_through, rule.duration_months, rule.configured_by);
    renewed_count := renewed_count + 1;
  END LOOP;
  RETURN renewed_count;
END;
$$;

REVOKE ALL ON FUNCTION private.gym_membership_reporting_timezone(uuid),
  public.set_gym_member_renewal_rule(uuid, uuid, uuid, integer), public.apply_due_gym_member_renewals()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.gym_membership_reporting_timezone(uuid),
  public.set_gym_member_renewal_rule(uuid, uuid, uuid, integer), public.apply_due_gym_member_renewals()
  TO service_role;

COMMIT;
