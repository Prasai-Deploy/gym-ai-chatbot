BEGIN;

CREATE TABLE public.gym_member_callbacks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  member_id uuid NOT NULL,
  token_hash text NOT NULL UNIQUE CHECK (token_hash ~ '^[a-f0-9]{64}$'),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '7 days'),
  requested_at timestamptz,
  revoked_at timestamptz,
  resolved_at timestamptz,
  resolved_by uuid,
  CHECK ((resolved_at IS NULL) = (resolved_by IS NULL)),
  FOREIGN KEY (organization_id, member_id) REFERENCES public.organization_members (organization_id, id)
);

CREATE UNIQUE INDEX gym_member_callbacks_open_member
  ON public.gym_member_callbacks (organization_id, member_id) WHERE revoked_at IS NULL AND resolved_at IS NULL;
CREATE INDEX gym_member_callbacks_queue
  ON public.gym_member_callbacks (organization_id, requested_at, id)
  WHERE requested_at IS NOT NULL AND resolved_at IS NULL;

CREATE TABLE public.gym_member_emails (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  member_id uuid NOT NULL,
  request_id uuid NOT NULL,
  actor_id uuid NOT NULL,
  content_hash text NOT NULL CHECK (content_hash ~ '^[a-f0-9]{64}$'),
  subject text NOT NULL CHECK (char_length(subject) BETWEEN 1 AND 160),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'delivered', 'bounced', 'delayed', 'failed', 'complained', 'suppressed')),
  provider_id uuid UNIQUE,
  provider_event_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, request_id),
  FOREIGN KEY (organization_id, member_id) REFERENCES public.organization_members (organization_id, id)
);

CREATE INDEX gym_member_emails_recent ON public.gym_member_emails (organization_id, member_id, created_at DESC);
CREATE INDEX gym_member_emails_quota ON public.gym_member_emails (organization_id, created_at DESC);

ALTER TABLE public.gym_member_callbacks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gym_member_emails ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.gym_member_callbacks, public.gym_member_emails FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON public.gym_member_callbacks, public.gym_member_emails TO service_role;

CREATE FUNCTION private.require_gym_communications_owner(p_org uuid, p_actor uuid)
RETURNS void LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.organization_members m
    JOIN public.organizations o ON o.id = m.organization_id AND o.status = 'active'
    WHERE m.organization_id = p_org AND m.user_id = p_actor AND m.status = 'active'
      AND lower(btrim(m.role)) IN ('organization owner', 'gym owner', 'owner')
  ) THEN RAISE insufficient_privilege; END IF;
END;
$$;

CREATE FUNCTION public.create_gym_member_callback(p_org uuid, p_member uuid, p_actor uuid, p_token_hash text)
RETURNS timestamptz LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  expires timestamptz;
BEGIN
  PERFORM private.require_gym_communications_owner(p_org, p_actor);
  PERFORM 1 FROM public.organization_members
    WHERE organization_id = p_org AND id = p_member AND role = 'Member' FOR UPDATE;
  IF NOT FOUND THEN RAISE no_data_found; END IF;
  UPDATE public.gym_member_callbacks SET revoked_at = now()
    WHERE organization_id = p_org AND member_id = p_member AND requested_at IS NULL AND revoked_at IS NULL;
  INSERT INTO public.gym_member_callbacks (organization_id, member_id, created_by, token_hash)
    VALUES (p_org, p_member, p_actor, p_token_hash) RETURNING expires_at INTO expires;
  RETURN expires;
END;
$$;

CREATE FUNCTION public.request_gym_member_callback(p_token_hash text)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
BEGIN
  UPDATE public.gym_member_callbacks c SET requested_at = coalesce(requested_at, clock_timestamp())
    WHERE c.token_hash = p_token_hash AND c.revoked_at IS NULL AND c.expires_at > clock_timestamp()
      AND EXISTS (SELECT 1 FROM public.organizations WHERE id = c.organization_id AND status = 'active');
  RETURN FOUND;
END;
$$;

CREATE FUNCTION public.read_gym_member_callbacks(p_org uuid, p_actor uuid)
RETURNS TABLE (id uuid, member_id uuid, member_name text, requested_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = ''
AS $$
BEGIN
  PERFORM private.require_gym_communications_owner(p_org, p_actor);
  RETURN QUERY SELECT c.id, c.member_id, coalesce(d.name, nullif(p.full_name, ''), 'Member'), c.requested_at
    FROM public.gym_member_callbacks c
    JOIN public.organization_members m ON (m.organization_id, m.id) = (c.organization_id, c.member_id)
    LEFT JOIN public.gym_member_details d ON (d.organization_id, d.member_id) = (c.organization_id, c.member_id)
    LEFT JOIN public.profiles p ON p.id = m.user_id
    WHERE c.organization_id = p_org AND c.requested_at IS NOT NULL AND c.resolved_at IS NULL
    ORDER BY c.requested_at, c.id LIMIT 25;
END;
$$;

CREATE FUNCTION public.resolve_gym_member_callback(p_org uuid, p_callback uuid, p_actor uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
BEGIN
  PERFORM private.require_gym_communications_owner(p_org, p_actor);
  UPDATE public.gym_member_callbacks SET resolved_at = coalesce(resolved_at, now()), resolved_by = coalesce(resolved_by, p_actor)
    WHERE organization_id = p_org AND id = p_callback AND requested_at IS NOT NULL;
  RETURN FOUND;
END;
$$;

CREATE FUNCTION public.prepare_gym_member_email(
  p_org uuid, p_member uuid, p_actor uuid, p_request uuid, p_expected_email text, p_subject text, p_content_hash text
)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  message public.gym_member_emails%ROWTYPE;
  recipient text;
BEGIN
  PERFORM private.require_gym_communications_owner(p_org, p_actor);
  PERFORM pg_advisory_xact_lock(hashtextextended('striva-member-emails:' || p_org::text, 0));
  SELECT * INTO message FROM public.gym_member_emails WHERE organization_id = p_org AND request_id = p_request;
  IF FOUND THEN
    IF message.member_id IS DISTINCT FROM p_member OR message.actor_id IS DISTINCT FROM p_actor
      OR message.content_hash IS DISTINCT FROM p_content_hash THEN RAISE unique_violation; END IF;
    IF message.status <> 'pending' THEN RETURN jsonb_build_object('id', message.id, 'status', message.status); END IF;
    IF message.created_at <= now() - interval '23 hours' THEN
      RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'Email retry window expired';
    END IF;
  END IF;

  SELECT lower(btrim(CASE WHEN d.member_id IS NOT NULL THEN d.email ELSE p.email END)) INTO recipient
    FROM public.organization_members m
    LEFT JOIN public.gym_member_details d ON (d.organization_id, d.member_id) = (m.organization_id, m.id)
    LEFT JOIN public.profiles p ON p.id = m.user_id
    WHERE m.organization_id = p_org AND m.id = p_member AND m.role = 'Member';
  IF NOT FOUND THEN RAISE no_data_found; END IF;
  IF nullif(recipient, '') IS NULL OR recipient IS DISTINCT FROM p_expected_email THEN
    RAISE invalid_parameter_value;
  END IF;
  IF message.id IS NULL THEN
    IF (SELECT count(*) FROM public.gym_member_emails WHERE organization_id = p_org
      AND created_at >= now() - interval '1 hour') >= 30 THEN
      RAISE EXCEPTION USING ERRCODE = 'PT429', MESSAGE = 'Gym email limit reached';
    END IF;
    INSERT INTO public.gym_member_emails (organization_id, member_id, actor_id, request_id, subject, content_hash)
      VALUES (p_org, p_member, p_actor, p_request, p_subject, p_content_hash) RETURNING * INTO message;
  END IF;
  RETURN jsonb_build_object('id', message.id, 'status', message.status, 'recipient', recipient);
END;
$$;

CREATE FUNCTION public.apply_gym_member_email_event(p_provider_id uuid, p_status text, p_event_at timestamptz)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
BEGIN
  IF p_status IS NULL OR p_status NOT IN ('delivered', 'bounced', 'delayed', 'failed', 'complained', 'suppressed')
    OR p_event_at IS NULL OR p_provider_id IS NULL THEN RAISE invalid_parameter_value; END IF;
  UPDATE public.gym_member_emails SET status = p_status, provider_event_at = p_event_at
    WHERE provider_id = p_provider_id AND (provider_event_at IS NULL OR provider_event_at < p_event_at);
  IF FOUND THEN RETURN true; END IF;
  RETURN EXISTS (SELECT 1 FROM public.gym_member_emails WHERE provider_id = p_provider_id);
END;
$$;

REVOKE ALL ON FUNCTION private.require_gym_communications_owner(uuid, uuid),
  public.create_gym_member_callback(uuid, uuid, uuid, text), public.request_gym_member_callback(text),
  public.read_gym_member_callbacks(uuid, uuid), public.resolve_gym_member_callback(uuid, uuid, uuid),
  public.prepare_gym_member_email(uuid, uuid, uuid, uuid, text, text, text),
  public.apply_gym_member_email_event(uuid, text, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.require_gym_communications_owner(uuid, uuid),
  public.create_gym_member_callback(uuid, uuid, uuid, text), public.request_gym_member_callback(text),
  public.read_gym_member_callbacks(uuid, uuid), public.resolve_gym_member_callback(uuid, uuid, uuid),
  public.prepare_gym_member_email(uuid, uuid, uuid, uuid, text, text, text),
  public.apply_gym_member_email_event(uuid, text, timestamptz) TO service_role;

COMMIT;
