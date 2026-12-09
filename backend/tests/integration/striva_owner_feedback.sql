-- Use only on the disposable copy. No fixture rows survive this script.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL statement_timeout = '20s';
DO $$
DECLARE
  account uuid := gen_random_uuid();
  foreign_account uuid := gen_random_uuid();
BEGIN
  IF current_database() <> 'striva_owner_feedback_verify_20261209' OR inet_server_addr() IS NOT NULL THEN
    RAISE EXCEPTION 'Disposable local target required';
  END IF;
  INSERT INTO auth.users(id, email, email_confirmed_at) VALUES
    (account, account::text || '@fixture.example.test', now()),
    (foreign_account, foreign_account::text || '@fixture.example.test', now());
  PERFORM set_config('striva_fixture.owner', account::text, true),
    set_config('striva_fixture.foreign_owner', foreign_account::text, true);

  IF has_function_privilege('anon', 'public.setup_first_gym(uuid,text,text,text,text)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.setup_first_gym(uuid,text,text,text,text)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.apply_due_gym_member_renewals()', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.apply_due_gym_member_renewals()', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.set_gym_member_renewal_rule(uuid,uuid,uuid,integer)', 'EXECUTE')
     OR has_table_privilege('authenticated', 'public.gym_member_renewal_rules', 'SELECT,INSERT,UPDATE')
     OR has_table_privilege('anon', 'public.gym_member_renewal_events', 'SELECT')
     OR has_table_privilege('service_role', 'public.gym_member_renewal_events', 'UPDATE,DELETE,TRUNCATE') THEN
    RAISE EXCEPTION 'Unexpected renewal or workspace permission';
  END IF;
END;
$$;

SET LOCAL ROLE service_role;
DO $$
DECLARE
  gym uuid;
  other_gym uuid;
  account uuid := current_setting('striva_fixture.owner')::uuid;
  foreign_account uuid := current_setting('striva_fixture.foreign_owner')::uuid;
  slug text := 'self-service-' || gen_random_uuid()::text;
  result jsonb;
  member uuid;
  west_member uuid;
  inactive_member uuid;
  disabled_member uuid;
  boundary date := (clock_timestamp() AT TIME ZONE 'Pacific/Pago_Pago')::date;
  east_today date := (clock_timestamp() AT TIME ZONE 'Pacific/Kiritimati')::date;
  fees_before bigint;
BEGIN
  SELECT public.setup_first_gym(account, 'Fixture gym', slug, 'First location', 'Pacific/Kiritimati') INTO result;
  gym := (result->>'id')::uuid;
  IF result->>'created' IS DISTINCT FROM 'true' OR NOT EXISTS (
    SELECT 1 FROM public.organization_members WHERE organization_id = gym AND user_id = account
      AND role = 'Organization Owner' AND status = 'active'
  ) OR private.gym_membership_reporting_timezone(gym) IS DISTINCT FROM 'Pacific/Kiritimati' THEN
    RAISE EXCEPTION 'First gym did not create the expected owner and timezone';
  END IF;
  IF public.setup_first_gym(account, 'Fixture gym', slug, 'First location', 'Pacific/Kiritimati')
       IS DISTINCT FROM jsonb_build_object('id', gym, 'created', false) THEN
    RAISE EXCEPTION 'Setup retry did not return the same gym';
  END IF;
  BEGIN
    PERFORM public.setup_first_gym(account, 'Second gym', slug || '-two', 'Location', 'UTC');
    RAISE EXCEPTION 'Duplicate setup succeeded' USING ERRCODE = '23000';
  EXCEPTION WHEN raise_exception THEN NULL; END;
  BEGIN
    PERFORM public.setup_first_gym(foreign_account, 'Foreign gym', slug, 'Location', 'UTC');
    RAISE EXCEPTION 'Conflicting slug was accepted';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  other_gym := (public.setup_first_gym(foreign_account, 'Other fixture', slug || '-other', 'Location',
    'Pacific/Pago_Pago')->>'id')::uuid;

  member := (public.save_gym_member(gym, account, NULL, jsonb_build_object('name', 'Renewing member', 'renewalDate', east_today))->>'id')::uuid;
  west_member := (public.save_gym_member(other_gym, foreign_account, NULL,
    jsonb_build_object('name', 'West member', 'renewalDate', boundary))->>'id')::uuid;
  inactive_member := (public.save_gym_member(gym, account, NULL,
    jsonb_build_object('name', 'Inactive member', 'renewalDate', east_today))->>'id')::uuid;
  disabled_member := (public.save_gym_member(gym, account, NULL,
    jsonb_build_object('name', 'Unenrolled member', 'renewalDate', boundary))->>'id')::uuid;
  BEGIN
    PERFORM public.set_gym_member_renewal_rule(gym, member, foreign_account, 1);
    RAISE EXCEPTION 'Foreign owner configured renewal';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    PERFORM public.set_gym_member_renewal_rule(gym, west_member, account, 1);
    RAISE EXCEPTION 'Foreign member configured';
  EXCEPTION WHEN no_data_found THEN NULL; END;
  PERFORM public.set_gym_member_renewal_rule(gym, member, account, 1),
    public.set_gym_member_renewal_rule(gym, inactive_member, account, 1),
    public.set_gym_member_renewal_rule(other_gym, west_member, foreign_account, 1);

  PERFORM public.save_gym_member(gym, account, member, jsonb_build_object('renewalDate', boundary)),
    public.save_gym_member(gym, account, inactive_member, jsonb_build_object('renewalDate', boundary, 'status', 'inactive'));
  SELECT count(*) INTO fees_before FROM public.gym_member_fee_entries WHERE organization_id IN (gym, other_gym);
  IF public.apply_due_gym_member_renewals() IS DISTINCT FROM 1 THEN
    RAISE EXCEPTION 'Only the due, active, opted-in member should renew';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.gym_member_renewal_events WHERE organization_id = gym AND member_id = member
    AND configured_by = account AND previous_renewal_date = boundary AND renewed_through >= east_today) THEN
    RAISE EXCEPTION 'Renewal history did not match the extension';
  END IF;
  IF EXISTS (SELECT 1 FROM public.gym_member_details WHERE member_id IN (west_member, inactive_member, disabled_member) AND renewal_date <> boundary)
    OR (SELECT count(*) FROM public.gym_member_fee_entries WHERE organization_id IN (gym, other_gym)) <> fees_before
    OR public.apply_due_gym_member_renewals() IS DISTINCT FROM 0 THEN
    RAISE EXCEPTION 'Renewal repeated or touched a non-due membership or the fees ledger';
  END IF;
  PERFORM public.set_gym_member_renewal_rule(gym, member, account, NULL),
    public.save_gym_member(gym, account, member, jsonb_build_object('renewalDate', boundary));
  IF public.apply_due_gym_member_renewals() IS DISTINCT FROM 0 THEN
    RAISE EXCEPTION 'Disabled renewal was executed';
  END IF;
  RAISE NOTICE 'Passed workspace idempotency, tenant scoping, grants, gym day cutoff, opt-in, audit and ledger independence';
END;
$$;
ROLLBACK;
