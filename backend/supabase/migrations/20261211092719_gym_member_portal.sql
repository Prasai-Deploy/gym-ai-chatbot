BEGIN;

CREATE TABLE public.gym_member_portal_links (
  organization_id uuid NOT NULL,
  member_id uuid NOT NULL,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  activated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, member_id),
  UNIQUE (user_id, organization_id),
  FOREIGN KEY (organization_id, member_id) REFERENCES public.organization_members (organization_id, id) ON DELETE CASCADE
);

CREATE TABLE public.gym_member_portal_codes (
  organization_id uuid NOT NULL,
  member_id uuid NOT NULL,
  email text NOT NULL,
  digest text NOT NULL CHECK (digest ~ '^[a-f0-9]{64}$'),
  expires_at timestamptz NOT NULL,
  PRIMARY KEY (organization_id, member_id),
  FOREIGN KEY (organization_id, member_id) REFERENCES public.organization_members (organization_id, id) ON DELETE CASCADE
);

CREATE TABLE public.gym_member_portal_attempts (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  window_started_at timestamptz NOT NULL,
  attempts integer NOT NULL CHECK (attempts BETWEEN 1 AND 10)
);

ALTER TABLE public.gym_member_portal_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gym_member_portal_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gym_member_portal_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.gym_member_portal_links, public.gym_member_portal_codes,
  public.gym_member_portal_attempts FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.gym_member_portal_links, public.gym_member_portal_codes TO service_role;
GRANT SELECT, INSERT, UPDATE ON public.gym_member_portal_attempts TO service_role;
CREATE POLICY portal_links_service ON public.gym_member_portal_links FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY portal_codes_service ON public.gym_member_portal_codes FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY portal_attempts_service ON public.gym_member_portal_attempts FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE FUNCTION private.require_gym_owner(p_org uuid, p_actor uuid) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  PERFORM 1 FROM public.organizations WHERE id = p_org AND owner_id = p_actor FOR SHARE;
  IF FOUND THEN RETURN; END IF;
  PERFORM 1 FROM public.organization_members WHERE organization_id = p_org AND user_id = p_actor
    AND status = 'active' AND lower(btrim(role)) IN ('organization owner', 'gym owner', 'owner') FOR SHARE;
  IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
END;
$$;

CREATE FUNCTION public.manage_gym_member_portal(
  p_org uuid, p_member uuid, p_actor uuid, p_action text, p_digest text DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  recipient text;
  expiration timestamptz;
BEGIN
  PERFORM private.require_gym_owner(p_org, p_actor);
  PERFORM 1 FROM public.organization_members
  WHERE organization_id = p_org AND id = p_member AND role = 'Member' FOR UPDATE;
  IF NOT FOUND THEN RAISE no_data_found; END IF;

  IF p_action = 'status' THEN
    IF EXISTS (SELECT 1 FROM public.gym_member_portal_links WHERE organization_id = p_org AND member_id = p_member) THEN
      RETURN jsonb_build_object('status', 'active');
    END IF;
    SELECT expires_at INTO expiration FROM public.gym_member_portal_codes
    WHERE organization_id = p_org AND member_id = p_member AND expires_at > now();
    IF FOUND THEN RETURN jsonb_build_object('status', 'pending', 'expiresAt', expiration); END IF;
    RETURN jsonb_build_object('status', 'inactive');
  ELSIF p_action = 'revoke' THEN
    DELETE FROM public.gym_member_portal_codes WHERE organization_id = p_org AND member_id = p_member;
    DELETE FROM public.gym_member_portal_links WHERE organization_id = p_org AND member_id = p_member;
  ELSIF p_action = 'issue' THEN
    IF EXISTS (SELECT 1 FROM public.gym_member_portal_links WHERE organization_id = p_org AND member_id = p_member) THEN
      RAISE unique_violation;
    END IF;
    SELECT lower(btrim(email)) INTO recipient FROM public.gym_member_details
    WHERE organization_id = p_org AND member_id = p_member;
    IF recipient IS NULL OR char_length(recipient) > 254 OR recipient !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' THEN
      RAISE invalid_parameter_value;
    END IF;
    expiration := now() + interval '7 days';
    INSERT INTO public.gym_member_portal_codes(organization_id, member_id, email, digest, expires_at)
    VALUES (p_org, p_member, recipient, p_digest, expiration)
    ON CONFLICT (organization_id, member_id) DO UPDATE
    SET email = excluded.email, digest = excluded.digest, expires_at = excluded.expires_at;
  ELSE
    RAISE invalid_parameter_value;
  END IF;

  INSERT INTO public.organization_audit_logs(organization_id, user_id, action, entity_type, entity_id)
  VALUES (p_org, p_actor, 'member_portal.' || p_action, 'organization_member', p_member::text);
  RETURN jsonb_build_object('status', CASE WHEN p_action = 'issue' THEN 'pending' ELSE 'inactive' END,
    'expiresAt', expiration);
END;
$$;

CREATE FUNCTION public.activate_gym_member_portal(p_member uuid, p_actor uuid, p_email text, p_digest text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  gym uuid;
  attempt_time timestamptz := clock_timestamp();
BEGIN
  -- Count attempts by verified identity across process instances, including invalid IDs.
  INSERT INTO public.gym_member_portal_attempts AS attempts(user_id, window_started_at, attempts)
  VALUES (p_actor, attempt_time, 1)
  ON CONFLICT (user_id) DO UPDATE SET
    window_started_at = CASE WHEN attempts.window_started_at <= attempt_time - interval '15 minutes'
      THEN attempt_time ELSE attempts.window_started_at END,
    attempts = CASE WHEN attempts.window_started_at <= attempt_time - interval '15 minutes'
      THEN 1 ELSE attempts.attempts + 1 END
  WHERE attempts.window_started_at <= attempt_time - interval '15 minutes' OR attempts.attempts < 10;
  IF NOT FOUND THEN RETURN jsonb_build_object('status', 'limited'); END IF;

  SELECT organization_id INTO gym FROM public.organization_members
  WHERE id = p_member AND role = 'Member' FOR UPDATE;
  IF gym IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.gym_member_portal_codes c
    JOIN public.gym_member_details d USING (organization_id, member_id)
    WHERE c.organization_id = gym AND c.member_id = p_member AND c.expires_at > clock_timestamp()
      AND c.digest = p_digest AND c.email = p_email AND c.email = lower(btrim(d.email))
  ) THEN RETURN jsonb_build_object('status', 'invalid'); END IF;

  INSERT INTO public.gym_member_portal_links(organization_id, member_id, user_id)
  VALUES (gym, p_member, p_actor) ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN RETURN jsonb_build_object('status', 'invalid'); END IF;

  DELETE FROM public.gym_member_portal_codes WHERE organization_id = gym AND member_id = p_member;
  INSERT INTO public.organization_audit_logs(organization_id, user_id, action, entity_type, entity_id)
  VALUES (gym, p_actor, 'member_portal.activated', 'organization_member', p_member::text);
  RETURN jsonb_build_object('status', 'active', 'gymId', gym);
END;
$$;

CREATE FUNCTION public.list_member_portal_gyms(p_actor uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'name', o.name) ORDER BY lower(o.name), o.id), '[]'::jsonb)
  FROM public.gym_member_portal_links l
  JOIN public.organizations o ON o.id = l.organization_id
  JOIN public.organization_members m ON (m.organization_id, m.id) = (l.organization_id, l.member_id)
  WHERE l.user_id = p_actor AND m.role = 'Member';
$$;

CREATE OR REPLACE FUNCTION public.read_member_portal_gym(
  p_actor uuid, p_gym uuid, p_section text, p_page integer DEFAULT 1, p_history_page integer DEFAULT 1
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  membership public.organization_members%ROWTYPE;
  result jsonb;
  zone text;
BEGIN
  SELECT m.* INTO membership FROM public.gym_member_portal_links l
  JOIN public.organization_members m ON (m.organization_id, m.id) = (l.organization_id, l.member_id)
  WHERE l.user_id = p_actor AND l.organization_id = p_gym AND m.role = 'Member'
  FOR SHARE OF l;
  IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
  IF p_page NOT BETWEEN 1 AND 10000 OR p_history_page NOT BETWEEN 1 AND 10000 THEN RAISE invalid_parameter_value; END IF;

  IF p_section = 'summary' THEN
    SELECT coalesce(
      (SELECT tz.name FROM public.organization_locations l
       JOIN pg_catalog.pg_timezone_names tz ON tz.name = btrim(l.timezone)
       WHERE l.organization_id = p_gym AND l.is_primary ORDER BY l.id LIMIT 1),
      (SELECT tz.name FROM public.organization_branding b
       JOIN pg_catalog.pg_timezone_names tz ON tz.name = btrim(b.timezone)
       WHERE b.organization_id = p_gym),
      'UTC'
    ) INTO zone;
    SELECT jsonb_build_object('memberId', membership.id, 'memberName', coalesce(d.name, 'Member'),
      'status', CASE WHEN membership.status <> 'active' THEN 'inactive'
        WHEN d.renewal_date < (now() AT TIME ZONE zone)::date THEN 'expired' ELSE 'active' END,
      'expiresOn', d.renewal_date, 'timezone', zone)
    INTO result FROM public.organization_members m
    LEFT JOIN public.gym_member_details d ON (d.organization_id, d.member_id) = (m.organization_id, m.id)
    WHERE m.id = membership.id AND m.organization_id = p_gym;
  ELSIF p_section = 'plans' THEN
    SELECT coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'title', title, 'instructions', instructions,
      'updatedAt', updated_at) ORDER BY kind), '[]'::jsonb) INTO result
    FROM public.gym_member_plans WHERE organization_id = p_gym AND member_id = membership.id;
  ELSIF p_section = 'attendance' THEN
    SELECT jsonb_build_object(
      'visits', coalesce(jsonb_agg(jsonb_build_object('id', visit.id, 'checkInAt', visit.check_in_time,
        'checkOutAt', visit.check_out_time) ORDER BY visit.check_in_time DESC, visit.id DESC)
        FILTER (WHERE visit.row_number <= 20), '[]'::jsonb), 'hasMore', count(*) > 20)
    INTO result FROM (
      SELECT page.*, row_number() OVER (ORDER BY check_in_time DESC, id DESC)
      FROM (
        SELECT id, check_in_time, check_out_time FROM public.attendance_logs
        WHERE organization_id = p_gym AND member_id = membership.id
        ORDER BY check_in_time DESC, id DESC LIMIT 21 OFFSET (p_page - 1) * 20
      ) page
    ) visit;
  ELSIF p_section = 'fees' THEN
    result := public.read_gym_member_fees(p_gym, membership.id, p_page, p_history_page);
    -- Project payment history onto its member-facing fields. The owner ledger also contains staff and correction details.
    SELECT jsonb_set(result, '{history}', coalesce(jsonb_agg(
      jsonb_build_object('id', entry->'id', 'kind', entry->'kind', 'amountMinor', entry->'amountMinor',
        'date', entry->'date', 'method', entry->'method', 'label', entry->'label', 'replaced', entry->'replaced')
      ORDER BY position), '[]'::jsonb)) INTO result
    FROM jsonb_array_elements(result->'history') WITH ORDINALITY AS history(entry, position);
  ELSE
    RAISE invalid_parameter_value;
  END IF;
  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION private.require_gym_owner(uuid, uuid),
  public.manage_gym_member_portal(uuid, uuid, uuid, text, text),
  public.activate_gym_member_portal(uuid, uuid, text, text), public.list_member_portal_gyms(uuid),
  public.read_member_portal_gym(uuid, uuid, text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.require_gym_owner(uuid, uuid),
  public.manage_gym_member_portal(uuid, uuid, uuid, text, text),
  public.activate_gym_member_portal(uuid, uuid, text, text), public.list_member_portal_gyms(uuid),
  public.read_member_portal_gym(uuid, uuid, text, integer, integer) TO service_role;

-- Keep trainer records for owners while removing trainer access to the staff data surface.
CREATE OR REPLACE FUNCTION private.require_gym_member_plan_access(p_org uuid, p_member uuid, p_actor uuid)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  PERFORM private.require_gym_owner(p_org, p_actor);
  PERFORM 1 FROM public.organization_members
  WHERE organization_id = p_org AND id = p_member AND role = 'Member' FOR SHARE;
  IF NOT FOUND THEN RAISE no_data_found; END IF;
END;
$$;
CREATE OR REPLACE FUNCTION private.can_read_gym_member(gym_id uuid, member_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT public.is_org_manager(gym_id);
$$;
CREATE OR REPLACE FUNCTION public.is_org_member(target_org_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.organizations WHERE id = target_org_id AND owner_id = (SELECT auth.uid())
  ) OR EXISTS (
    SELECT 1 FROM public.organization_members WHERE organization_id = target_org_id AND user_id = (SELECT auth.uid())
      AND status = 'active' AND lower(btrim(role)) <> 'trainer'
  );
$$;
ALTER POLICY "Members view tenant memberships" ON public.organization_members TO authenticated
  USING ((user_id = (SELECT auth.uid()) AND status = 'active' AND lower(btrim(role)) <> 'trainer')
    OR private.can_read_gym_member(organization_id, user_id));
ALTER POLICY "View organization trainer assignments" ON public.trainer_member_assignments TO authenticated
  USING (public.is_org_manager(organization_id));
REVOKE EXECUTE ON FUNCTION public.invite_gym_trainer(uuid, uuid, text, text),
  public.accept_gym_trainer_invite(uuid, text) FROM PUBLIC, anon, authenticated, service_role;
REVOKE EXECUTE ON FUNCTION private.can_read_assigned_gym_member(uuid, uuid) FROM PUBLIC, anon, authenticated;

COMMIT;
