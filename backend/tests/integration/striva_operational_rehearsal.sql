-- Run through psql inside the verified local synthetic STRIVA database container.
-- The fixture uses the installed RPCs in a single transaction and rolls back every row.
\set ON_ERROR_STOP on
\if :{?isolated_rehearsal}
\else
  \echo 'Set isolated_rehearsal only after independently verifying the local synthetic target.'
  \quit 3
\endif

BEGIN;
SET LOCAL statement_timeout = '20s';
SET LOCAL lock_timeout = '3s';

DO $$
DECLARE
  gym uuid := gen_random_uuid();
  other_gym uuid := gen_random_uuid();
  owner_id uuid := gen_random_uuid();
  trainer_id uuid := gen_random_uuid();
  next_trainer_id uuid := gen_random_uuid();
BEGIN
  IF inet_server_addr() IS NOT NULL THEN
    RAISE EXCEPTION 'Run from the verified local database container over its Unix socket';
  END IF;
  INSERT INTO auth.users(id, email) VALUES
    (owner_id, owner_id || '@audit.example.test'),
    (trainer_id, trainer_id || '@audit.example.test'),
    (next_trainer_id, next_trainer_id || '@audit.example.test');
  INSERT INTO public.organizations(id, name, slug, owner_id) VALUES
    (gym, 'Synthetic audit gym', 'audit-' || gym, owner_id),
    (other_gym, 'Synthetic foreign gym', 'audit-' || other_gym, NULL);
  INSERT INTO public.organization_members(organization_id, user_id, role, status) VALUES
    (gym, trainer_id, 'Trainer', 'active'), (gym, next_trainer_id, 'Trainer', 'active');
  PERFORM set_config('striva_audit.gym', gym::text, true), set_config('striva_audit.other_gym', other_gym::text, true),
    set_config('striva_audit.owner', owner_id::text, true), set_config('striva_audit.trainer', trainer_id::text, true),
    set_config('striva_audit.next_trainer', next_trainer_id::text, true);
END;
$$;

SET LOCAL ROLE service_role;

DO $$
DECLARE
  gym uuid := current_setting('striva_audit.gym')::uuid;
  other_gym uuid := current_setting('striva_audit.other_gym')::uuid;
  owner_id uuid := current_setting('striva_audit.owner')::uuid;
  member_id uuid;
  other_member_id uuid;
  lookup text;
  result jsonb;
  due_id uuid;
  full_due_id uuid;
  partial_id uuid;
  final_payment_id uuid;
  payment_key uuid := gen_random_uuid();
  business_date text := (now() AT TIME ZONE 'Asia/Kolkata')::date::text;
  payment jsonb;
  due jsonb := jsonb_build_object('kind', 'due', 'label', 'Audit due', 'dueOn', business_date, 'amountMinor', 100000);
BEGIN
  member_id := (public.save_gym_member(gym, owner_id, NULL,
    '{"name":"Audit Sample Member","phone":"+919876543210","email":"audit-member@example.test","status":"active"}')->>'id')::uuid;
  other_member_id := (public.save_gym_member(gym, owner_id, NULL,
    '{"name":"Other Audit Member","status":"active"}')->>'id')::uuid;
  PERFORM public.save_gym_member(other_gym, owner_id, NULL,
    '{"name":"Other Gym Twin","phone":"+919876543210","status":"active"}');

  FOREACH lookup IN ARRAY ARRAY['+919876543210', '9876543210', 'audit-member@example.test', 'Audit Sample'] LOOP
    result := public.read_gym_member_directory(gym, 1, 10, lookup, 'all', 'Member');
    IF result->>'total' IS DISTINCT FROM '1' OR result#>>'{items,0,id}' IS DISTINCT FROM member_id::text THEN
      RAISE EXCEPTION 'Directory lookup did not return the one scoped member';
    END IF;
  END LOOP;
  result := public.read_gym_member_directory(gym, 1, 10, '+91 98765-43210', 'all', 'Member');
  IF result->>'total' IS DISTINCT FROM '0' THEN RAISE EXCEPTION 'Recheck the documented phone-format limitation'; END IF;
  RAISE NOTICE 'Directory lookup passed for canonical phone, local digits, name and email';

  due_id := public.record_gym_member_fee(gym, member_id, owner_id, gen_random_uuid(), due);
  payment := jsonb_build_object('kind', 'payment', 'dueId', due_id, 'amountMinor', 30000, 'method', 'cash', 'receivedOn', business_date);
  partial_id := public.record_gym_member_fee(gym, member_id, owner_id, payment_key, payment);
  IF public.record_gym_member_fee(gym, member_id, owner_id, payment_key, payment) IS DISTINCT FROM partial_id THEN
    RAISE EXCEPTION 'Identical payment retry returned a different entry';
  END IF;
  result := public.read_gym_member_fees(gym, member_id, 1, 1);
  IF result->>'outstandingMinor' IS DISTINCT FROM '70000' OR result->>'historyCount' IS DISTINCT FROM '2' THEN
    RAISE EXCEPTION 'Partial payment did not reconcile';
  END IF;
  BEGIN
    PERFORM public.record_gym_member_fee(gym, member_id, owner_id, payment_key, payment || '{"amountMinor":31000}');
    RAISE EXCEPTION 'Changed payment with the same request key was accepted';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  BEGIN
    PERFORM public.record_gym_member_fee(gym, other_member_id, owner_id, gen_random_uuid(), payment);
    RAISE EXCEPTION 'Cross-member payment was accepted';
  EXCEPTION WHEN no_data_found THEN NULL; END;
  BEGIN
    PERFORM public.record_gym_member_fee(gym, member_id, owner_id, gen_random_uuid(),
      payment || jsonb_build_object('receivedOn', '2099-01-01'));
    RAISE EXCEPTION 'Future payment was accepted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  BEGIN
    PERFORM public.record_gym_member_fee(gym, member_id, owner_id, gen_random_uuid(), payment || '{"amountMinor":-1}');
    RAISE EXCEPTION 'Negative payment was accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    PERFORM public.read_gym_member_fees(other_gym, member_id, 1, 1);
    RAISE EXCEPTION 'Foreign gym ledger was visible';
  EXCEPTION WHEN no_data_found THEN NULL; END;

  final_payment_id := public.record_gym_member_fee(gym, member_id, owner_id, gen_random_uuid(), payment || '{"amountMinor":70000}');
  result := public.read_gym_member_fees(gym, member_id, 1, 1);
  IF result->>'outstandingMinor' IS DISTINCT FROM '0' OR result->>'paidMinor' IS DISTINCT FROM '100000' THEN
    RAISE EXCEPTION 'Two payments did not settle the due';
  END IF;
  BEGIN
    PERFORM public.record_gym_member_fee(gym, member_id, owner_id, gen_random_uuid(), payment);
    RAISE EXCEPTION 'Overpayment was accepted';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  PERFORM public.record_gym_member_fee(gym, member_id, owner_id, gen_random_uuid(),
    jsonb_build_object('kind','correction','targetId',final_payment_id,'amountMinor',60000,'method','upi','receivedOn',business_date,'reason','Audit correction'));
  PERFORM public.record_gym_member_fee(gym, member_id, owner_id, gen_random_uuid(),
    jsonb_build_object('kind','void','targetId',partial_id,'reason','Audit void'));

  full_due_id := public.record_gym_member_fee(gym, other_member_id, owner_id, gen_random_uuid(), due);
  PERFORM public.record_gym_member_fee(gym, other_member_id, owner_id, gen_random_uuid(),
    payment || jsonb_build_object('dueId', full_due_id, 'amountMinor',100000));
  IF (public.read_gym_member_fees(gym, other_member_id, 1, 1)->>'outstandingMinor') IS DISTINCT FROM '0' THEN
    RAISE EXCEPTION 'Full payment did not settle the second due';
  END IF;
  result := public.read_gym_member_fees(gym, member_id, 1, 1);
  IF result->>'outstandingMinor' IS DISTINCT FROM '40000' OR result->>'historyCount' IS DISTINCT FROM '5'
    OR NOT (result->'history' @> jsonb_build_array(jsonb_build_object('id', partial_id, 'replaced', true, 'actorId', owner_id)))
    OR (public.read_gym_fee_overview(gym, 1, NULL)->>'outstandingMinor') IS DISTINCT FROM '40000' THEN
    RAISE EXCEPTION 'Fee history or balances did not reconcile';
  END IF;
  PERFORM set_config('striva_audit.member', member_id::text, true);
  RAISE NOTICE 'Fee allocation, reconciliation, retries, history and tenant boundaries passed';
END;
$$;

DO $$
DECLARE
  gym uuid := current_setting('striva_audit.gym')::uuid;
  other_gym uuid := current_setting('striva_audit.other_gym')::uuid;
  owner_id uuid := current_setting('striva_audit.owner')::uuid;
  trainer_id uuid := current_setting('striva_audit.trainer')::uuid;
  next_trainer_id uuid := current_setting('striva_audit.next_trainer')::uuid;
  member_id uuid := current_setting('striva_audit.member')::uuid;
  plan_kind text;
  result jsonb;
BEGIN
  PERFORM public.assign_gym_member_trainer(gym, trainer_id, member_id, NULL);
  BEGIN
    PERFORM public.assign_gym_member_trainer(gym, trainer_id, member_id, NULL);
    RAISE EXCEPTION 'Duplicate trainer assignment was accepted';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  BEGIN
    PERFORM public.assign_gym_member_trainer(other_gym, next_trainer_id, member_id, NULL);
    RAISE EXCEPTION 'Cross-gym trainer assignment was accepted';
  EXCEPTION WHEN no_data_found THEN NULL; END;

  FOREACH plan_kind IN ARRAY ARRAY['workout', 'diet'] LOOP
    result := public.save_gym_member_plan(gym, member_id, owner_id, plan_kind, 'Owner draft', 'Synthetic test instructions', 0);
    IF result->>'revision' IS DISTINCT FROM '1' THEN RAISE EXCEPTION 'Owner plan creation did not advance revision'; END IF;
    result := public.save_gym_member_plan(gym, member_id, trainer_id, plan_kind, 'Trainer edit', 'Synthetic revision', 1);
    IF result->>'revision' IS DISTINCT FROM '2' THEN RAISE EXCEPTION 'Trainer plan edit did not advance revision'; END IF;
    IF public.save_gym_member_plan(gym, member_id, trainer_id, plan_kind, 'Trainer edit', 'Synthetic revision', 1) IS DISTINCT FROM result THEN
      RAISE EXCEPTION 'Exact plan retry changed the saved revision';
    END IF;
    BEGIN
      PERFORM public.save_gym_member_plan(gym, member_id, owner_id, plan_kind, 'Stale edit', 'Obsolete draft', 1);
      RAISE EXCEPTION 'A stale edit overwrote a newer plan';
    EXCEPTION WHEN unique_violation THEN NULL; END;
  END LOOP;
  IF jsonb_array_length(public.read_gym_member_plans(gym, member_id, trainer_id)) <> 2 THEN
    RAISE EXCEPTION 'Current trainer could not read both plans';
  END IF;

  PERFORM public.assign_gym_member_trainer(gym, next_trainer_id, member_id, NULL);
  IF jsonb_array_length(public.read_gym_trainer_roster(gym, trainer_id)) <> 0
    OR jsonb_array_length(public.read_gym_trainer_roster(gym, next_trainer_id)) <> 1
    OR (SELECT count(*) FROM public.trainer_member_assignments WHERE organization_id=gym AND status='inactive') <> 1 THEN
    RAISE EXCEPTION 'Reassignment did not retain and revoke the previous assignment';
  END IF;
  BEGIN
    PERFORM public.read_gym_member_plans(gym, member_id, trainer_id);
    RAISE EXCEPTION 'Former trainer retained plan access';
  EXCEPTION WHEN no_data_found THEN NULL; END;
  BEGIN
    PERFORM public.save_gym_member_plan(gym, member_id, trainer_id, 'diet', 'Former trainer', 'Synthetic revision', 2);
    RAISE EXCEPTION 'Former trainer retained plan write access';
  EXCEPTION WHEN no_data_found THEN NULL; END;
  BEGIN
    PERFORM public.read_gym_member_plans(other_gym, member_id, owner_id);
    RAISE EXCEPTION 'Foreign gym could read plan content';
  EXCEPTION WHEN no_data_found THEN NULL; END;
  UPDATE public.organization_members SET status='suspended' WHERE organization_id=gym AND user_id=next_trainer_id AND role='Trainer';
  BEGIN
    PERFORM public.read_gym_member_plans(gym, member_id, next_trainer_id);
    RAISE EXCEPTION 'An inactive trainer could read assigned plans';
  EXCEPTION WHEN no_data_found THEN NULL; END;
  IF (SELECT count(*) FROM public.organization_audit_logs WHERE organization_id=gym AND action='member_plan.saved') <> 4 THEN
    RAISE EXCEPTION 'Plan audit did not record precisely the committed revisions';
  END IF;
  RAISE NOTICE 'Atomic assignments, workout and diet revisions, and access revocation passed';
END;
$$;

ROLLBACK;
