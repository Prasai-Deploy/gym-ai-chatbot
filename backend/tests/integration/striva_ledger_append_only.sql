-- Run with psql over the Unix socket of the independently verified disposable fixture.
\set ON_ERROR_STOP on

BEGIN;
SET LOCAL statement_timeout = '20s';
SET LOCAL lock_timeout = '2s';

DO $seed$
DECLARE
  gym uuid := gen_random_uuid();
  foreign_gym uuid := gen_random_uuid();
  actor uuid := gen_random_uuid();
  member uuid := gen_random_uuid();
BEGIN
  IF current_database() NOT IN ('striva_ledger_rehearsal', 'striva_ledger_rehearsal_clean')
     OR inet_server_addr() IS NOT NULL THEN
    RAISE EXCEPTION 'Use the verified disposable ledger rehearsal database and its Unix socket';
  END IF;

  INSERT INTO auth.users (id, email) VALUES (actor, actor || '@audit.example.test');
  INSERT INTO public.organizations (id, owner_id, name, slug) VALUES
    (gym, actor, 'Ledger rehearsal gym', 'ledger-' || gym),
    (foreign_gym, NULL, 'Foreign rehearsal gym', 'ledger-' || foreign_gym);
  INSERT INTO public.organization_members (id, organization_id, role, status)
    VALUES (member, gym, 'Member', 'active');

  PERFORM set_config('striva_ledger_rehearsal.gym', gym::text, true),
          set_config('striva_ledger_rehearsal.foreign_gym', foreign_gym::text, true),
          set_config('striva_ledger_rehearsal.actor', actor::text, true),
          set_config('striva_ledger_rehearsal.member', member::text, true);
END;
$seed$;

SET LOCAL ROLE service_role;

DO $ledger$
DECLARE
  gym uuid := current_setting('striva_ledger_rehearsal.gym')::uuid;
  foreign_gym uuid := current_setting('striva_ledger_rehearsal.foreign_gym')::uuid;
  actor uuid := current_setting('striva_ledger_rehearsal.actor')::uuid;
  member uuid := current_setting('striva_ledger_rehearsal.member')::uuid;
  business_day date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  plan_month date := date_trunc('month', business_day)::date;
  following_month date := (plan_month + interval '1 month')::date;
  plan_key uuid := gen_random_uuid();
  fee_key uuid := gen_random_uuid();
  rolled_back_key uuid := gen_random_uuid();
  due_action jsonb := jsonb_build_object(
    'kind', 'due', 'label', 'Synthetic fee', 'amountMinor', 100000, 'dueOn', business_day
  );
  created_due_id uuid;
  payment_id uuid;
  correction_id uuid;
  payment jsonb;
  original_fee jsonb;
  original_period jsonb;
  routine regprocedure;
  statement text;
BEGIN
  IF current_user <> 'service_role' THEN
    RAISE EXCEPTION 'Test must execute with the backend role';
  END IF;

  FOREACH routine IN ARRAY ARRAY[
    'public.record_gym_member_fee(uuid,uuid,uuid,uuid,jsonb)'::regprocedure,
    'public.read_gym_member_fees(uuid,uuid,integer,integer)'::regprocedure,
    'public.read_gym_fee_overview(uuid,integer,text)'::regprocedure,
    'public.record_gym_plan_month(uuid,text,integer,date,uuid,uuid)'::regprocedure
  ] LOOP
    IF NOT has_function_privilege('service_role', routine, 'EXECUTE')
       OR has_function_privilege('anon', routine, 'EXECUTE')
       OR has_function_privilege('authenticated', routine, 'EXECUTE') THEN
      RAISE EXCEPTION 'Unexpected execution permissions on %', routine;
    END IF;
  END LOOP;

  created_due_id := public.record_gym_member_fee(gym, member, actor, gen_random_uuid(), due_action);
  PERFORM public.record_gym_plan_month(gym, 'starter', 1, plan_month, plan_key, actor);
  SELECT to_jsonb(e) INTO STRICT original_fee FROM public.gym_member_fee_entries e WHERE id = created_due_id;
  SELECT to_jsonb(p) INTO STRICT original_period FROM public.gym_plan_periods p
    WHERE organization_id = gym AND starts_on = plan_month;

  FOREACH statement IN ARRAY ARRAY[
    format('UPDATE public.gym_member_fee_entries SET label = %L WHERE id = %L', 'Unexpected edit', created_due_id),
    format('DELETE FROM public.gym_member_fee_entries WHERE id = %L', created_due_id),
    'TRUNCATE public.gym_member_fee_entries',
    format('UPDATE public.gym_plan_periods SET recorded_by = %L WHERE request_key = %L', gen_random_uuid(), plan_key),
    format('DELETE FROM public.gym_plan_periods WHERE request_key = %L', plan_key),
    'TRUNCATE public.gym_plan_periods'
  ] LOOP
    BEGIN
      EXECUTE statement;
      RAISE EXCEPTION 'Direct ledger mutation was unexpectedly allowed';
    EXCEPTION WHEN insufficient_privilege THEN
      NULL;
    END;
  END LOOP;
  RAISE NOTICE 'All six ledger mutations denied with SQLSTATE 42501';

  payment := jsonb_build_object('kind', 'payment', 'dueId', created_due_id, 'amountMinor', 30000,
    'receivedOn', business_day, 'method', 'cash');
  payment_id := public.record_gym_member_fee(gym, member, actor, fee_key, payment);
  IF public.record_gym_member_fee(gym, member, actor, fee_key, payment) IS DISTINCT FROM payment_id
     OR (public.read_gym_member_fees(gym, member, 1, 1)->>'outstandingMinor')::integer IS DISTINCT FROM 70000 THEN
    RAISE EXCEPTION 'Partial payment or exact retry did not reconcile';
  END IF;

  payment_id := public.record_gym_member_fee(gym, member, actor, gen_random_uuid(),
    payment || '{"amountMinor":70000}');
  IF (public.read_gym_member_fees(gym, member, 1, 1)->>'outstandingMinor')::integer IS DISTINCT FROM 0 THEN
    RAISE EXCEPTION 'Full settlement did not reconcile';
  END IF;

  correction_id := public.record_gym_member_fee(gym, member, actor, gen_random_uuid(),
    (payment - 'dueId') || jsonb_build_object('kind', 'correction', 'targetId', payment_id,
      'amountMinor', 60000, 'reason', 'Synthetic correction'));
  IF (public.read_gym_member_fees(gym, member, 1, 1)->>'outstandingMinor')::integer IS DISTINCT FROM 10000 THEN
    RAISE EXCEPTION 'Correction did not reopen the expected balance';
  END IF;

  PERFORM public.record_gym_member_fee(gym, member, actor, gen_random_uuid(),
    jsonb_build_object('kind', 'void', 'targetId', correction_id, 'reason', 'Synthetic void'));
  IF (public.read_gym_member_fees(gym, member, 1, 1)->>'outstandingMinor')::integer IS DISTINCT FROM 70000
     OR (public.read_gym_fee_overview(gym, 1, NULL)->>'outstandingMinor')::integer IS DISTINCT FROM 70000
     OR (SELECT count(*) FROM public.gym_member_fee_entries WHERE organization_id = gym) <> 5
     OR NOT EXISTS (
       SELECT FROM public.gym_member_fee_entries
       WHERE id = correction_id AND target_entry_id = payment_id AND recorded_by = actor
     ) THEN
    RAISE EXCEPTION 'Fee balances or linked correction history did not reconcile';
  END IF;

  BEGIN
    PERFORM public.read_gym_member_fees(foreign_gym, member, 1, 1);
    RAISE EXCEPTION 'Foreign-gym fee history was returned';
  EXCEPTION WHEN no_data_found THEN
    NULL;
  END;
  BEGIN
    PERFORM public.record_gym_member_fee(foreign_gym, member, actor, gen_random_uuid(), due_action);
    RAISE EXCEPTION 'Foreign-gym fee write was accepted';
  EXCEPTION WHEN no_data_found THEN
    NULL;
  END;

  PERFORM public.record_gym_plan_month(gym, 'starter', 1, plan_month, plan_key, actor);
  PERFORM public.record_gym_plan_month(gym, 'growth', 1, following_month, gen_random_uuid(), actor);
  BEGIN
    PERFORM public.record_gym_plan_month(gym, 'growth', 1, plan_month, gen_random_uuid(), actor);
    RAISE EXCEPTION 'A different assignment for the same month was accepted';
  EXCEPTION WHEN unique_violation THEN
    NULL;
  END;
  IF (SELECT count(*) FROM public.gym_plan_periods WHERE organization_id = gym) <> 2
     OR NOT EXISTS (
       SELECT FROM public.gym_plan_periods p JOIN public.gym_plan_versions v
         ON (v.code, v.version) = (p.plan_code, p.plan_version)
       WHERE p.organization_id = gym AND p.starts_on = plan_month
         AND p.ends_on = following_month AND p.recorded_by = actor
     ) THEN
    RAISE EXCEPTION 'Plan period replay, subsequent assignment or catalog read failed';
  END IF;

  BEGIN
    PERFORM public.record_gym_member_fee(gym, member, actor, rolled_back_key, due_action);
    PERFORM public.record_gym_plan_month(foreign_gym, 'starter', 1, plan_month, rolled_back_key, actor);
    PERFORM public.record_gym_plan_month(foreign_gym, 'growth', 1, plan_month, rolled_back_key, actor);
    RAISE EXCEPTION 'Conflicting plan period was accepted';
  EXCEPTION WHEN unique_violation THEN
    NULL;
  END;
  IF EXISTS (SELECT FROM public.gym_member_fee_entries WHERE request_key = rolled_back_key)
     OR EXISTS (SELECT FROM public.gym_plan_periods WHERE request_key = rolled_back_key) THEN
    RAISE EXCEPTION 'A failed transaction retained ledger entries';
  END IF;

  IF (SELECT to_jsonb(e) FROM public.gym_member_fee_entries e WHERE id = created_due_id) IS DISTINCT FROM original_fee
     OR (SELECT to_jsonb(p) FROM public.gym_plan_periods p WHERE request_key = plan_key) IS DISTINCT FROM original_period THEN
    RAISE EXCEPTION 'An existing ledger row changed';
  END IF;
  RAISE NOTICE 'Fee reconciliation, history, tenant scope, plan periods, and rollback passed';
END;
$ledger$;

ROLLBACK;
