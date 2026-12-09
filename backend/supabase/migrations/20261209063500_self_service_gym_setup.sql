BEGIN;

-- The API verifies the Supabase account. Only the trusted server may invoke this transaction.
CREATE FUNCTION public.setup_first_gym(p_actor uuid, p_name text, p_slug text, p_location text, p_timezone text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  gym_id uuid;
BEGIN
  IF p_actor IS NULL OR p_name IS NULL OR char_length(btrim(p_name)) NOT BETWEEN 1 AND 100
    OR p_location IS NULL OR char_length(btrim(p_location)) NOT BETWEEN 1 AND 100
    OR p_slug IS NULL OR char_length(p_slug) NOT BETWEEN 3 AND 80 OR p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
    OR p_timezone IS NULL OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_timezone_names WHERE name = p_timezone) THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Invalid gym setup';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('striva-first-gym:' || p_actor::text, 0));
  SELECT o.id INTO gym_id
  FROM public.organizations o
  JOIN public.organization_members m ON m.organization_id = o.id AND m.user_id = p_actor
  WHERE o.owner_id = p_actor AND o.slug = p_slug AND o.status = 'active'
    AND m.role = 'Organization Owner' AND m.status = 'active';
  IF FOUND THEN RETURN jsonb_build_object('id', gym_id, 'created', false); END IF;

  IF EXISTS (SELECT 1 FROM public.organizations WHERE owner_id = p_actor)
     OR EXISTS (SELECT 1 FROM public.organization_members WHERE user_id = p_actor AND lower(btrim(role)) <> 'member') THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'Account already has staff history';
  END IF;

  INSERT INTO public.organizations(name, slug, status)
    VALUES (btrim(p_name), p_slug, 'active') RETURNING id INTO gym_id;
  INSERT INTO public.organization_locations(organization_id, name, country, timezone, is_primary)
    VALUES (gym_id, btrim(p_location), NULL, p_timezone, true);
  PERFORM public.assign_platform_gym_owner(gym_id, p_actor, p_actor);
  INSERT INTO public.organization_audit_logs(organization_id, user_id, action, entity_type, entity_id)
    VALUES (gym_id, p_actor, 'gym.self_service_created', 'organization', gym_id::text);
  RETURN jsonb_build_object('id', gym_id, 'created', true);
END;
$$;

REVOKE ALL ON FUNCTION public.setup_first_gym(uuid, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.setup_first_gym(uuid, text, text, text, text) TO service_role;

COMMIT;
