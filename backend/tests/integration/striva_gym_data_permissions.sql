\set ON_ERROR_STOP on
BEGIN;
SET LOCAL statement_timeout = '20s';

DO $$
BEGIN
  IF current_database() <> 'striva_release_rehearsal_20261209' OR inet_server_addr() IS NOT NULL THEN
    RAISE EXCEPTION 'Disposable local release database required';
  END IF;
END;
$$;

SET LOCAL ROLE service_role;
DO $$
BEGIN
  -- These reads and the required write paths are also exercised through Express.
  PERFORM 1 FROM public.gym_plan_versions LIMIT 1;
  PERFORM 1 FROM public.gym_member_details LIMIT 1;
  PERFORM 1 FROM public.gym_member_imports LIMIT 1;

  BEGIN
    INSERT INTO public.gym_plan_versions (code, version) SELECT 'starter', 1 WHERE false;
    RAISE EXCEPTION 'The service role can insert into the plan catalog';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    UPDATE public.gym_plan_versions SET version = version WHERE false;
    RAISE EXCEPTION 'The service role can mutate the plan catalog';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    DELETE FROM public.gym_member_details WHERE false;
    RAISE EXCEPTION 'The service role can delete member details';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    UPDATE public.gym_member_imports SET outcome = outcome WHERE false;
    RAISE EXCEPTION 'The service role can rewrite member import history';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    DELETE FROM public.gym_member_imports WHERE false;
    RAISE EXCEPTION 'The service role can delete member import history';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  RAISE NOTICE 'Verified retained reads and direct mutation denials for the three gym data tables';
END;
$$;

ROLLBACK;
