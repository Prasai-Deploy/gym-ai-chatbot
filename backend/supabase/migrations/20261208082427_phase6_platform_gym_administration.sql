-- Platform-only operations on the existing gym, staff, location and audit tables.
BEGIN;

CREATE FUNCTION public.read_platform_gyms(p_page integer, p_search text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  result jsonb;
BEGIN
  IF p_page IS NULL OR p_page NOT BETWEEN 1 AND 10000 OR p_search IS NULL OR char_length(p_search) > 100
    THEN RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Invalid gym directory filter'; END IF;
  WITH matched AS (
    SELECT id, name, slug, status, owner_id FROM public.organizations
    WHERE p_search = '' OR strpos(lower(name), lower(p_search)) > 0 OR strpos(lower(slug), lower(p_search)) > 0
  ), page AS (
    SELECT * FROM matched ORDER BY lower(name), id OFFSET ((p_page - 1) * 20) LIMIT 20
  )
  SELECT jsonb_build_object('total', (SELECT count(*) FROM matched),
    'items', coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'slug', slug,
      'status', status, 'ownerId', owner_id) ORDER BY lower(name), id), '[]'::jsonb))
  INTO result FROM page;
  RETURN result;
END;
$$;

-- The Express platform role guard verifies the actor. The service verifies the target Auth account.
-- A locked gym row serializes first-owner assignment and protects existing ownership.
CREATE FUNCTION public.assign_platform_gym_owner(p_gym uuid, p_owner uuid, p_actor uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  existing_owner uuid;
BEGIN
  IF p_gym IS NULL OR p_owner IS NULL OR p_actor IS NULL
    THEN RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Gym, owner and actor are required'; END IF;
  SELECT owner_id INTO existing_owner FROM public.organizations WHERE id = p_gym FOR UPDATE;
  IF NOT FOUND THEN RAISE no_data_found; END IF;
  IF existing_owner = p_owner THEN RETURN jsonb_build_object('id', p_gym); END IF;
  IF existing_owner IS NOT NULL
    THEN RAISE EXCEPTION USING ERRCODE = '23505', MESSAGE = 'Gym already has a different owner'; END IF;

  INSERT INTO public.organization_members(organization_id, user_id, role, status)
  VALUES (p_gym, p_owner, 'Organization Owner', 'active')
  ON CONFLICT (organization_id, user_id) DO NOTHING;
  PERFORM 1 FROM public.organization_members WHERE organization_id = p_gym AND user_id = p_owner
    AND lower(btrim(role)) IN ('organization owner', 'gym owner', 'owner') AND status = 'active'
    FOR SHARE;
  IF NOT FOUND
    THEN RAISE EXCEPTION USING ERRCODE = '23505', MESSAGE = 'Owner already has a different or inactive gym membership'; END IF;

  UPDATE public.organizations SET owner_id = p_owner, updated_at = now() WHERE id = p_gym;
  INSERT INTO public.organization_audit_logs(organization_id, user_id, action, entity_type, entity_id, metadata)
  VALUES (p_gym, p_actor, 'gym.owner_assigned', 'organization', p_gym::text, jsonb_build_object('ownerId', p_owner));
  RETURN jsonb_build_object('id', p_gym);
END;
$$;

CREATE FUNCTION public.create_platform_gym(p_name text, p_slug text, p_location text, p_owner uuid, p_actor uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  gym_id uuid;
  provision jsonb := jsonb_build_object('name', p_name, 'slug', p_slug, 'locationName', p_location, 'ownerId', p_owner);
BEGIN
  IF p_name IS NULL OR char_length(p_name) NOT BETWEEN 1 AND 100 OR p_name !~ '[^[:space:]]'
    OR p_location IS NULL OR char_length(p_location) NOT BETWEEN 1 AND 100 OR p_location !~ '[^[:space:]]'
    OR p_slug IS NULL OR char_length(p_slug) NOT BETWEEN 3 AND 80 OR p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
    OR p_owner IS NULL OR p_actor IS NULL
    THEN RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Invalid gym setup'; END IF;

  INSERT INTO public.organizations(name, slug, status) VALUES (p_name, p_slug, 'active')
  ON CONFLICT (slug) DO NOTHING RETURNING id INTO gym_id;
  IF NOT FOUND THEN
    SELECT o.id INTO gym_id FROM public.organizations o
    WHERE o.slug = p_slug AND o.owner_id = p_owner
      AND EXISTS (SELECT 1 FROM public.organization_audit_logs a WHERE a.organization_id = o.id
        AND a.user_id = p_actor AND a.action = 'gym.created' AND a.metadata = provision);
    IF FOUND THEN RETURN jsonb_build_object('id', gym_id, 'created', false); END IF;
    RAISE EXCEPTION USING ERRCODE = '23505', MESSAGE = 'Gym slug is already in use';
  END IF;

  INSERT INTO public.organization_locations(organization_id, name, country, timezone, is_primary)
  VALUES (gym_id, p_location, 'India', 'Asia/Kolkata', true);
  PERFORM public.assign_platform_gym_owner(gym_id, p_owner, p_actor);
  INSERT INTO public.organization_audit_logs(organization_id, user_id, action, entity_type, entity_id, metadata)
  VALUES (gym_id, p_actor, 'gym.created', 'organization', gym_id::text, provision);
  RETURN jsonb_build_object('id', gym_id, 'created', true);
END;
$$;

REVOKE ALL ON FUNCTION public.read_platform_gyms(integer, text),
  public.assign_platform_gym_owner(uuid, uuid, uuid), public.create_platform_gym(text, text, text, uuid, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.read_platform_gyms(integer, text),
  public.assign_platform_gym_owner(uuid, uuid, uuid), public.create_platform_gym(text, text, text, uuid, uuid)
  TO service_role;

COMMIT;
