-- Launch pricing and manual calendar-month assignments. Legacy payment data is independent.
BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'service_role' AND rolbypassrls)
     OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'anon')
     OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'authenticated') THEN
    RAISE EXCEPTION 'Expected Supabase service and browser roles for the gym plan ledger';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_class
    WHERE oid = to_regclass('public.organizations') AND relkind IN ('r', 'p') AND relrowsecurity
  ) THEN
    RAISE EXCEPTION 'Expected the organizations table with RLS enabled';
  END IF;
END;
$$;

CREATE TABLE public.gym_plan_versions (
  code text NOT NULL CHECK (code IN ('starter', 'growth', 'pro')),
  version integer NOT NULL CHECK (version > 0),
  monthly_price_minor integer NOT NULL CHECK (monthly_price_minor > 0),
  currency text NOT NULL CHECK (currency = 'INR'),
  active_member_limit integer NOT NULL CHECK (active_member_limit > 0),
  trainer_limit integer NOT NULL CHECK (trainer_limit > 0),
  PRIMARY KEY (code, version)
);

INSERT INTO public.gym_plan_versions
  (code, version, monthly_price_minor, currency, active_member_limit, trainer_limit)
VALUES
  ('starter', 1, 99900, 'INR', 150, 2),
  ('growth', 1, 199900, 'INR', 500, 8),
  ('pro', 1, 349900, 'INR', 1500, 20);

CREATE TABLE public.gym_plan_periods (
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  starts_on date NOT NULL CHECK (isfinite(starts_on) AND extract(day FROM starts_on) = 1),
  ends_on date GENERATED ALWAYS AS ((starts_on + interval '1 month')::date) STORED NOT NULL,
  plan_code text NOT NULL,
  plan_version integer NOT NULL,
  request_key uuid NOT NULL,
  recorded_by uuid NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, starts_on),
  UNIQUE (organization_id, request_key),
  FOREIGN KEY (plan_code, plan_version) REFERENCES public.gym_plan_versions(code, version) ON DELETE RESTRICT
);

ALTER TABLE public.gym_plan_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gym_plan_periods ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.gym_plan_versions, public.gym_plan_periods FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.gym_plan_versions, public.gym_plan_periods TO service_role;
GRANT INSERT ON public.gym_plan_periods TO service_role;
CREATE POLICY gym_plan_versions_service_read ON public.gym_plan_versions FOR SELECT TO service_role USING (true);
CREATE POLICY gym_plan_periods_service_read ON public.gym_plan_periods FOR SELECT TO service_role USING (true);
CREATE POLICY gym_plan_periods_service_record ON public.gym_plan_periods FOR INSERT TO service_role WITH CHECK (true);

CREATE FUNCTION public.record_gym_plan_month(
  p_organization_id uuid, p_plan_code text, p_plan_version integer, p_starts_on date,
  p_request_key uuid, p_recorded_by uuid
) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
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

REVOKE ALL ON FUNCTION public.record_gym_plan_month(uuid, text, integer, date, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_gym_plan_month(uuid, text, integer, date, uuid, uuid) TO service_role;

DO $$
DECLARE
  browser_role name;
  relation regclass;
  writer regprocedure := 'public.record_gym_plan_month(uuid,text,integer,date,uuid,uuid)'::regprocedure;
BEGIN
  FOREACH browser_role IN ARRAY ARRAY['anon', 'authenticated']::name[] LOOP
    FOREACH relation IN ARRAY ARRAY['public.gym_plan_versions'::regclass, 'public.gym_plan_periods'::regclass] LOOP
      IF pg_catalog.has_table_privilege(browser_role, relation, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER,REFERENCES')
         OR pg_catalog.has_any_column_privilege(browser_role, relation, 'SELECT,INSERT,UPDATE,REFERENCES') THEN
        RAISE EXCEPTION 'Unexpected effective browser privileges on %', relation;
      END IF;
    END LOOP;
    IF pg_catalog.has_function_privilege(browser_role, writer, 'EXECUTE')
       OR pg_catalog.pg_has_role(browser_role, 'service_role', 'MEMBER') THEN
      RAISE EXCEPTION 'Unexpected browser plan-month execute privilege';
    END IF;
  END LOOP;

  IF pg_catalog.has_table_privilege('service_role', 'public.gym_plan_versions', 'INSERT,UPDATE,DELETE,TRUNCATE')
     OR pg_catalog.has_table_privilege('service_role', 'public.gym_plan_periods', 'UPDATE,DELETE,TRUNCATE')
     OR NOT pg_catalog.has_table_privilege('service_role', 'public.gym_plan_versions', 'SELECT')
     OR NOT pg_catalog.has_table_privilege('service_role', 'public.gym_plan_periods', 'SELECT')
     OR NOT pg_catalog.has_table_privilege('service_role', 'public.gym_plan_periods', 'INSERT')
     OR NOT pg_catalog.has_function_privilege('service_role', writer, 'EXECUTE') THEN
    RAISE EXCEPTION 'Expected append-only effective server permissions for gym plans';
  END IF;
END;
$$;

COMMIT;
