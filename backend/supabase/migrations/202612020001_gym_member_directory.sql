-- Additive service-only directory for the Phase 8D member and attendance schema.
BEGIN;

DO $$
DECLARE
  relation regclass;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'service_role' AND rolbypassrls)
     OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'anon')
     OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'authenticated') THEN
    RAISE EXCEPTION 'Expected Supabase service and browser roles for the member directory';
  END IF;

  FOR relation IN
    SELECT object FROM (VALUES
      (to_regclass('public.organization_members')),
      (to_regclass('public.profiles')),
      (to_regclass('public.organization_locations')),
      (to_regclass('public.attendance_logs'))
    ) AS required(object)
  LOOP
    IF relation IS NULL OR NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_class
      WHERE oid = relation AND relkind IN ('r', 'p') AND relrowsecurity
    ) OR NOT pg_catalog.has_table_privilege('service_role', relation, 'SELECT') THEN
      RAISE EXCEPTION 'Incompatible member directory relation or server SELECT grant: %', relation;
    END IF;
  END LOOP;

  -- Resolve the checked-in column contract before taking CREATE INDEX locks.
  PERFORM m.id, m.organization_id, m.user_id, m.role, m.status, m.created_at, m.location_id,
          p.id, p.full_name, p.email, p.avatar_url, l.id, l.name, l.organization_id,
          a.organization_id, a.user_id, a.check_in_time
  FROM public.organization_members m, public.profiles p, public.organization_locations l, public.attendance_logs a
  LIMIT 0;
END;
$$;

CREATE INDEX gym_directory_member_page_idx
  ON public.organization_members (organization_id, created_at DESC, id ASC);

CREATE INDEX gym_directory_latest_attendance_idx
  ON public.attendance_logs (organization_id, user_id, check_in_time DESC);

CREATE FUNCTION public.read_gym_member_directory(
  p_organization_id uuid, p_page integer, p_limit integer, p_search text, p_status text, p_role text
) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  result jsonb;
BEGIN
  IF p_organization_id IS NULL OR p_page IS NULL OR p_page NOT BETWEEN 1 AND 10000
     OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100
     OR p_status IS NULL OR p_status NOT IN ('all', 'active', 'inactive', 'trial')
     OR char_length(coalesce(p_search, '')) > 100 OR char_length(coalesce(p_role, '')) > 50 THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Invalid member directory parameters';
  END IF;

  WITH eligible AS NOT MATERIALIZED (
    SELECT m.id, m.user_id, m.role, m.status, m.created_at, m.location_id,
           coalesce(nullif(p.full_name, ''), 'Member') AS name, coalesce(p.email, '') AS email,
           p.avatar_url
    FROM public.organization_members m
    LEFT JOIN public.profiles p ON p.id = m.user_id
    WHERE m.organization_id = p_organization_id
      AND (p_role IS NULL OR p_role = 'all' OR m.role = p_role)
      AND (p_status = 'all' OR (p_status = 'active' AND m.status = 'active')
           OR (p_status = 'inactive' AND m.status IS DISTINCT FROM 'active'))
      AND (nullif(p_search, '') IS NULL
           OR strpos(lower(coalesce(nullif(p.full_name, ''), 'Member')), lower(p_search)) > 0
           OR strpos(lower(coalesce(p.email, '')), lower(p_search)) > 0)
  ), page AS (
    SELECT * FROM eligible
    ORDER BY created_at DESC, id ASC
    LIMIT p_limit OFFSET (p_page - 1) * p_limit
  )
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM eligible),
    'items', coalesce(jsonb_agg(jsonb_build_object(
      'id', page.id, 'userId', page.user_id, 'name', page.name, 'email', page.email,
      'avatarUrl', page.avatar_url, 'role', coalesce(nullif(page.role, ''), 'Member'),
      'status', CASE WHEN page.status = 'active' THEN 'active' ELSE 'inactive' END,
      'membershipTier', NULL, 'isTrial', false, 'trialEndsAt', NULL, 'joinedAt', page.created_at,
      'lastActivityAt', visit.check_in_time, 'locationId', location.id, 'locationName', location.name
    ) ORDER BY page.created_at DESC, page.id ASC), '[]'::jsonb)
  ) INTO result
  FROM page
  LEFT JOIN public.organization_locations location
    ON location.id = page.location_id AND location.organization_id = p_organization_id
  LEFT JOIN LATERAL (
    SELECT a.check_in_time FROM public.attendance_logs a
    WHERE a.organization_id = p_organization_id AND a.user_id = page.user_id
    ORDER BY a.check_in_time DESC LIMIT 1
  ) visit ON true;

  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.read_gym_member_directory(uuid, integer, integer, text, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.read_gym_member_directory(uuid, integer, integer, text, text, text) TO service_role;

DO $$
DECLARE
  reader regprocedure := 'public.read_gym_member_directory(uuid,integer,integer,text,text,text)'::regprocedure;
BEGIN
  IF pg_catalog.has_function_privilege('anon', reader, 'EXECUTE')
     OR pg_catalog.has_function_privilege('authenticated', reader, 'EXECUTE')
     OR pg_catalog.pg_has_role('anon', 'service_role', 'MEMBER')
     OR pg_catalog.pg_has_role('authenticated', 'service_role', 'MEMBER')
     OR NOT pg_catalog.has_function_privilege('service_role', reader, 'EXECUTE') THEN
    RAISE EXCEPTION 'Unexpected effective function permissions for gym member directory';
  END IF;
END;
$$;

COMMIT;
