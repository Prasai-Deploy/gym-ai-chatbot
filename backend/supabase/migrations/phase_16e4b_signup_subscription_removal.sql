-- Replace the Phase 11 signup body for Free MVP. No historical rows are rewritten.
-- One statement keeps the preconditions, replacement and postconditions atomic.
DO LANGUAGE plpgsql $migration$
DECLARE
    signup_oid oid := pg_catalog.to_regprocedure('public.handle_new_user()');
    auth_users_oid oid := pg_catalog.to_regclass('auth.users');
    predecessor pg_catalog.pg_proc%ROWTYPE;
    replacement pg_catalog.pg_proc%ROWTYPE;
    auth_trigger pg_catalog.pg_trigger%ROWTYPE;
    trigger_after pg_catalog.pg_trigger%ROWTYPE;
    approved_roles oid[] := ARRAY[
        'supabase_auth_admin'::pg_catalog.regrole::oid,
        'service_role'::pg_catalog.regrole::oid,
        'postgres'::pg_catalog.regrole::oid
    ];
    signup_body constant text := $signup$
BEGIN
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

    RETURN NEW;
END;
$signup$;
BEGIN
    SELECT * INTO predecessor FROM pg_catalog.pg_proc WHERE oid = signup_oid;
    IF NOT FOUND OR predecessor.prokind <> 'f' OR predecessor.proretset
       OR predecessor.prorettype <> 'pg_catalog.trigger'::pg_catalog.regtype
       OR predecessor.prolang <> (SELECT oid FROM pg_catalog.pg_language WHERE lanname = 'plpgsql')
       OR NOT predecessor.prosecdef
       OR predecessor.proconfig IS DISTINCT FROM ARRAY['search_path=pg_catalog, pg_temp']
       -- Phase 11 prosrc with line endings normalized, including its interior whitespace.
       OR pg_catalog.md5(pg_catalog.replace(predecessor.prosrc, pg_catalog.chr(13), ''))
          <> 'ed8d14d33e8bc13571d7bbe0444669e2' THEN
        RAISE EXCEPTION 'Expected the hardened Phase 11 public.handle_new_user() definition';
    END IF;

    -- Use the stored ACL. Check direct grants separately from effective browser privileges.
    IF EXISTS (
        SELECT 1
        FROM pg_catalog.aclexplode(
            coalesce(predecessor.proacl, pg_catalog.acldefault('f', predecessor.proowner))
        ) AS acl
        WHERE acl.privilege_type = 'EXECUTE'
          AND acl.grantee <> predecessor.proowner
          AND (acl.grantee <> ALL (approved_roles) OR acl.is_grantable)
    ) OR EXISTS (
        SELECT 1 FROM pg_catalog.unnest(approved_roles) AS required_role(role_oid)
        WHERE NOT pg_catalog.has_function_privilege(required_role.role_oid, signup_oid, 'EXECUTE')
           OR (required_role.role_oid <> predecessor.proowner AND NOT EXISTS (
               SELECT 1 FROM pg_catalog.aclexplode(predecessor.proacl) AS acl
               WHERE acl.grantee = required_role.role_oid AND acl.privilege_type = 'EXECUTE'
           ))
    ) OR pg_catalog.has_function_privilege('anon', signup_oid, 'EXECUTE')
      OR pg_catalog.has_function_privilege('authenticated', signup_oid, 'EXECUTE') THEN
        RAISE EXCEPTION 'Unexpected execute privileges on public.handle_new_user()';
    END IF;

    SELECT * INTO auth_trigger FROM pg_catalog.pg_trigger
    WHERE tgrelid = auth_users_oid AND tgname = 'on_auth_user_created';
    -- tgtype 5 is ROW (1) + INSERT (4), with neither BEFORE nor INSTEAD OF set.
    IF NOT FOUND OR auth_trigger.tgfoid <> signup_oid OR auth_trigger.tgtype <> 5
       OR auth_trigger.tgenabled <> 'O' OR auth_trigger.tgisinternal
       OR auth_trigger.tgnargs <> 0 OR auth_trigger.tgqual IS NOT NULL
       OR auth_trigger.tgconstraint <> 0 OR auth_trigger.tgoldtable IS NOT NULL
       OR auth_trigger.tgnewtable IS NOT NULL
       OR EXISTS (
           SELECT 1 FROM pg_catalog.pg_trigger
           WHERE tgfoid = signup_oid AND oid <> auth_trigger.oid
       ) THEN
        RAISE EXCEPTION 'Expected one enabled Phase 7B Auth signup trigger bound to public.handle_new_user()';
    END IF;

    EXECUTE pg_catalog.format($definition$
        CREATE OR REPLACE FUNCTION public.handle_new_user()
        RETURNS trigger
        LANGUAGE plpgsql
        SECURITY DEFINER
        SET search_path = pg_catalog, pg_temp
        AS %L
    $definition$, signup_body);

    SELECT * INTO STRICT replacement FROM pg_catalog.pg_proc
    WHERE oid = pg_catalog.to_regprocedure('public.handle_new_user()');
    SELECT * INTO STRICT trigger_after FROM pg_catalog.pg_trigger WHERE oid = auth_trigger.oid;

    -- Compare all routine fields except its body, including OID, owner, configuration and ACL.
    IF replacement.prosrc IS DISTINCT FROM signup_body
       OR (pg_catalog.to_jsonb(replacement) - 'prosrc')
          IS DISTINCT FROM (pg_catalog.to_jsonb(predecessor) - 'prosrc')
       OR pg_catalog.to_jsonb(trigger_after) IS DISTINCT FROM pg_catalog.to_jsonb(auth_trigger) THEN
        RAISE EXCEPTION 'Signup replacement changed routine metadata or the Auth trigger attachment';
    END IF;
END;
$migration$;
