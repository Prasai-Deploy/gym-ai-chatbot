-- Use only in the disposable local database. All fixture writes roll back.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL statement_timeout = '20s';
DO $$
DECLARE
  owner uuid := gen_random_uuid();
  other_owner uuid := gen_random_uuid();
  linked_user uuid := gen_random_uuid();
  gym uuid := gen_random_uuid();
  other_gym uuid := gen_random_uuid();
BEGIN
  IF current_database() <> 'striva_communications_verify_20261209' OR inet_server_addr() IS NOT NULL THEN
    RAISE EXCEPTION 'Disposable local database required';
  END IF;
  IF has_table_privilege('anon', 'public.gym_member_callbacks', 'SELECT,INSERT,UPDATE')
    OR has_table_privilege('authenticated', 'public.gym_member_emails', 'SELECT,INSERT,UPDATE')
    OR has_function_privilege('authenticated', 'public.create_gym_member_callback(uuid,uuid,uuid,text)', 'EXECUTE')
    OR has_function_privilege('anon', 'public.request_gym_member_callback(text)', 'EXECUTE')
    OR has_function_privilege('authenticated', 'public.apply_gym_member_email_event(uuid,text,timestamptz)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Unexpected browser permission';
  END IF;
  INSERT INTO auth.users(id,email) VALUES
    (owner, owner::text || '@fixture.example.test'), (other_owner, other_owner::text || '@fixture.example.test'),
    (linked_user, linked_user::text || '@fixture.example.test');
  INSERT INTO public.organizations(id,name,slug) VALUES
    (gym, 'Fixture gym', 'fixture-' || gym), (other_gym, 'Other fixture', 'fixture-' || other_gym);
  PERFORM public.assign_platform_gym_owner(gym, owner, owner),
    public.assign_platform_gym_owner(other_gym, other_owner, other_owner);
  INSERT INTO public.organization_members(organization_id,user_id,role,status) VALUES (gym, linked_user, 'Member', 'inactive');
  PERFORM set_config('striva_fixture.gym', gym::text, true), set_config('striva_fixture.other_gym', other_gym::text, true),
    set_config('striva_fixture.owner', owner::text, true), set_config('striva_fixture.other_owner', other_owner::text, true),
    set_config('striva_fixture.linked_user', linked_user::text, true);
END;
$$;

SET LOCAL ROLE service_role;
DO $$
DECLARE
  gym uuid := current_setting('striva_fixture.gym')::uuid;
  other_gym uuid := current_setting('striva_fixture.other_gym')::uuid;
  owner uuid := current_setting('striva_fixture.owner')::uuid;
  other_owner uuid := current_setting('striva_fixture.other_owner')::uuid;
  linked_user uuid := current_setting('striva_fixture.linked_user')::uuid;
  member uuid;
  foreign_member uuid;
  visit uuid;
  request_id uuid := gen_random_uuid();
  resend_id uuid := gen_random_uuid();
  hash_a text := repeat(md5(gen_random_uuid()::text), 2);
  hash_b text := repeat(md5(gen_random_uuid()::text), 2);
  result jsonb;
  prepared jsonb;
  callback uuid;
  message uuid;
  requested timestamptz;
BEGIN
  member := (public.save_gym_member(gym, owner, NULL, '{"name":"Fixture member","email":"member@fixture.example.test"}')->>'id')::uuid;
  foreign_member := (public.save_gym_member(other_gym, other_owner, NULL, '{"name":"Other member"}')->>'id')::uuid;
  BEGIN
    PERFORM public.create_gym_member_callback(gym, foreign_member, owner, hash_a);
    RAISE EXCEPTION 'Foreign member callback was created';
  EXCEPTION WHEN no_data_found THEN NULL; END;
  BEGIN
    PERFORM public.create_gym_member_callback(gym, member, other_owner, hash_a);
    RAISE EXCEPTION 'Foreign owner created a callback';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  PERFORM public.create_gym_member_callback(gym, member, owner, hash_a);
  PERFORM public.create_gym_member_callback(gym, member, owner, hash_b);
  IF public.request_gym_member_callback(hash_a) OR NOT public.request_gym_member_callback(hash_b) THEN
    RAISE EXCEPTION 'Callback rotation or submission failed';
  END IF;
  SELECT id, requested_at INTO callback, requested FROM public.read_gym_member_callbacks(gym, owner);
  IF callback IS NULL OR EXISTS (SELECT 1 FROM public.read_gym_member_callbacks(other_gym, other_owner))
    OR public.resolve_gym_member_callback(other_gym, callback, other_owner) THEN
    RAISE EXCEPTION 'Callback was missing or visible to another gym';
  END IF;
  IF NOT public.request_gym_member_callback(hash_b)
    OR (SELECT requested_at FROM public.gym_member_callbacks WHERE id = callback) IS DISTINCT FROM requested THEN
    RAISE EXCEPTION 'Retry changed the callback request';
  END IF;
  BEGIN
    PERFORM public.create_gym_member_callback(gym, member, owner, repeat(md5(gen_random_uuid()::text), 2));
    RAISE EXCEPTION 'An open callback was replaced';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  IF NOT public.resolve_gym_member_callback(gym, callback, owner) THEN
    RAISE EXCEPTION 'Callback could not be marked handled';
  END IF;
  IF EXISTS (SELECT 1 FROM public.read_gym_member_callbacks(gym, owner)) THEN
    RAISE EXCEPTION 'Handled callback stayed in the open queue';
  END IF;

  BEGIN
    PERFORM public.prepare_gym_member_email(gym, member, owner, request_id, 'other@fixture.example.test', 'Update', hash_a);
    RAISE EXCEPTION 'Email was prepared for an arbitrary address';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  BEGIN
    PERFORM public.prepare_gym_member_email(gym, member, other_owner, request_id, 'member@fixture.example.test', 'Update', hash_a);
    RAISE EXCEPTION 'Foreign owner prepared email';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  prepared := public.prepare_gym_member_email(gym, member, owner, request_id, 'member@fixture.example.test', 'Update', hash_a);
  result := public.prepare_gym_member_email(gym, member, owner, request_id, 'member@fixture.example.test', 'Update', hash_a);
  IF result IS DISTINCT FROM prepared OR result->>'status' IS DISTINCT FROM 'pending' THEN
    RAISE EXCEPTION 'Retry created a different email record';
  END IF;
  BEGIN
    PERFORM public.prepare_gym_member_email(gym, member, owner, request_id, 'member@fixture.example.test', 'Other update', hash_b);
    RAISE EXCEPTION 'Changed message reused the same email request';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  message := (result->>'id')::uuid;
  UPDATE public.gym_member_emails SET status = 'accepted', provider_id = resend_id
    WHERE id = message;
  IF NOT public.apply_gym_member_email_event(resend_id, 'delivered', now()) THEN
    RAISE EXCEPTION 'Email delivery event was rejected';
  END IF;
  IF NOT public.apply_gym_member_email_event(resend_id, 'delayed', now() - interval '5 minutes') THEN
    RAISE EXCEPTION 'Known older email event was not acknowledged';
  END IF;
  IF (SELECT status FROM public.gym_member_emails WHERE id = message) IS DISTINCT FROM 'delivered' THEN
    RAISE EXCEPTION 'Email delivery did not retain the latest event';
  END IF;

  visit := (public.check_in_gym_member(gym, member, NULL, NULL)->>'id')::uuid;
  PERFORM public.save_gym_member(gym, owner, member, '{"status":"inactive"}');
  IF NOT EXISTS (SELECT 1 FROM public.attendance_logs WHERE id = visit AND status = 'active') THEN
    RAISE EXCEPTION 'Deactivation changed the open visit';
  END IF;
  UPDATE public.attendance_logs SET status = 'completed', check_out_time = now() WHERE id = visit;
  BEGIN
    PERFORM public.check_in_gym_member(gym, member, NULL, NULL);
    RAISE EXCEPTION 'Inactive member checked in by membership ID';
  EXCEPTION WHEN SQLSTATE 'PT403' THEN NULL; END;
  BEGIN
    INSERT INTO public.attendance_logs(organization_id,user_id,status) VALUES (gym,linked_user,'active');
    RAISE EXCEPTION 'Inactive linked member checked in through a direct write';
  EXCEPTION WHEN SQLSTATE 'PT403' THEN NULL; END;
  BEGIN
    PERFORM public.check_in_gym_member(gym, NULL, linked_user, NULL);
    RAISE EXCEPTION 'Inactive member checked in by linked user ID';
  EXCEPTION WHEN SQLSTATE 'PT403' THEN NULL; END;
  BEGIN
    UPDATE public.attendance_logs SET status = 'active' WHERE id = visit;
    RAISE EXCEPTION 'Inactive member reopened a visit';
  EXCEPTION WHEN SQLSTATE 'PT403' THEN NULL; END;
  PERFORM public.save_gym_member(gym, owner, member, '{"status":"active"}');
  PERFORM public.check_in_gym_member(gym, member, NULL, NULL);
  IF NOT EXISTS (SELECT 1 FROM public.attendance_logs WHERE id = visit AND status = 'completed') THEN
    RAISE EXCEPTION 'Completed visit was changed';
  END IF;
  RAISE NOTICE 'Passed callback privacy, email retry and event ordering, and inactive check-in with preserved checkout';
END;
$$;
ROLLBACK;
