-- Staff-authored workout and diet plans for a gym membership, including accountless members.
BEGIN;

CREATE TABLE public.gym_member_plans (
  organization_id uuid NOT NULL,
  member_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('workout', 'diet')),
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 100 AND title ~ '[^[:space:]]'),
  instructions text NOT NULL CHECK (char_length(instructions) BETWEEN 1 AND 6000 AND instructions ~ '[^[:space:]]'),
  revision integer NOT NULL CHECK (revision > 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid NOT NULL,
  PRIMARY KEY (organization_id, member_id, kind),
  FOREIGN KEY (organization_id, member_id)
    REFERENCES public.organization_members (organization_id, id) ON DELETE CASCADE
);

ALTER TABLE public.gym_member_plans ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.gym_member_plans FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON public.gym_member_plans TO service_role;
CREATE POLICY gym_member_plans_read ON public.gym_member_plans FOR SELECT TO service_role USING (true);
CREATE POLICY gym_member_plans_insert ON public.gym_member_plans FOR INSERT TO service_role WITH CHECK (true);
CREATE POLICY gym_member_plans_update ON public.gym_member_plans FOR UPDATE TO service_role USING (true) WITH CHECK (true);

-- The actor UUID comes from verified Auth in Express. Recheck and lock current staff scope
-- before reading or writing so reassignment and plan edits cannot race past each other.
CREATE FUNCTION private.require_gym_member_plan_access(p_org uuid, p_member uuid, p_actor uuid)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  target public.organization_members%ROWTYPE;
  staff_role text;
BEGIN
  SELECT * INTO target FROM public.organization_members
  WHERE organization_id = p_org AND id = p_member AND role = 'Member' FOR SHARE;
  IF NOT FOUND OR p_actor IS NULL THEN RAISE no_data_found; END IF;

  PERFORM 1 FROM public.organizations
  WHERE id = p_org AND owner_id = p_actor FOR SHARE;
  IF FOUND THEN RETURN; END IF;

  SELECT lower(btrim(role)) INTO staff_role FROM public.organization_members
  WHERE organization_id = p_org AND user_id = p_actor AND status = 'active' FOR SHARE;
  IF staff_role IN ('organization owner', 'gym owner', 'owner') THEN RETURN; END IF;

  IF staff_role = 'trainer' AND target.status = 'active' THEN
    PERFORM 1 FROM public.trainer_member_assignments
    WHERE organization_id = p_org AND trainer_user_id = p_actor AND status = 'active'
      AND (member_id = p_member OR (member_id IS NULL AND member_user_id = target.user_id))
    FOR SHARE;
    IF FOUND THEN RETURN; END IF;
  END IF;
  RAISE no_data_found;
END;
$$;

CREATE FUNCTION private.gym_member_plan_response(plan public.gym_member_plans)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$
  SELECT jsonb_build_object('kind', plan.kind, 'title', plan.title, 'instructions', plan.instructions,
    'revision', plan.revision, 'updatedAt', plan.updated_at);
$$;

CREATE FUNCTION public.read_gym_member_plans(p_org uuid, p_member uuid, p_actor uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  plans jsonb;
BEGIN
  PERFORM private.require_gym_member_plan_access(p_org, p_member, p_actor);
  SELECT coalesce(jsonb_agg(private.gym_member_plan_response(p) ORDER BY p.kind), '[]'::jsonb)
    INTO plans FROM public.gym_member_plans p
  WHERE p.organization_id = p_org AND p.member_id = p_member;
  RETURN plans;
END;
$$;

CREATE FUNCTION public.save_gym_member_plan(
  p_org uuid, p_member uuid, p_actor uuid, p_kind text, p_title text, p_instructions text, p_expected_revision integer
)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  saved public.gym_member_plans%ROWTYPE;
BEGIN
  PERFORM private.require_gym_member_plan_access(p_org, p_member, p_actor);
  IF p_kind IS NULL OR p_kind NOT IN ('workout', 'diet')
    OR p_expected_revision IS NULL OR p_expected_revision NOT BETWEEN 0 AND 2147483646
    OR p_title IS NULL OR char_length(p_title) NOT BETWEEN 1 AND 100 OR p_title !~ '[^[:space:]]'
    OR p_instructions IS NULL OR char_length(p_instructions) NOT BETWEEN 1 AND 6000 OR p_instructions !~ '[^[:space:]]'
    THEN RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Invalid member plan';
  END IF;

  IF p_expected_revision = 0 THEN
    INSERT INTO public.gym_member_plans(organization_id, member_id, kind, title, instructions, revision, updated_by)
    VALUES (p_org, p_member, p_kind, p_title, p_instructions, 1, p_actor)
    ON CONFLICT (organization_id, member_id, kind) DO NOTHING
    RETURNING * INTO saved;
  ELSE
    UPDATE public.gym_member_plans
    SET title = p_title, instructions = p_instructions, revision = revision + 1, updated_at = now(), updated_by = p_actor
    WHERE organization_id = p_org AND member_id = p_member AND kind = p_kind AND revision = p_expected_revision
    RETURNING * INTO saved;
  END IF;

  IF saved.member_id IS NOT NULL THEN
    INSERT INTO public.organization_audit_logs(organization_id, user_id, action, entity_type, entity_id, metadata)
    VALUES (p_org, p_actor, 'member_plan.saved', 'organization_member', p_member::text,
      jsonb_build_object('kind', saved.kind, 'revision', saved.revision));
    RETURN private.gym_member_plan_response(saved);
  END IF;

  -- An identical retry by the same editor can recover a lost successful response.
  SELECT * INTO saved FROM public.gym_member_plans
  WHERE organization_id = p_org AND member_id = p_member AND kind = p_kind
    AND revision = p_expected_revision + 1 AND updated_by = p_actor
    AND title = p_title AND instructions = p_instructions;
  IF FOUND THEN RETURN private.gym_member_plan_response(saved); END IF;
  RAISE EXCEPTION USING ERRCODE = '23505', MESSAGE = 'Member plan revision has changed';
END;
$$;

REVOKE ALL ON FUNCTION
  private.require_gym_member_plan_access(uuid, uuid, uuid), private.gym_member_plan_response(public.gym_member_plans),
  public.read_gym_member_plans(uuid, uuid, uuid), public.save_gym_member_plan(uuid, uuid, uuid, text, text, text, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION
  private.require_gym_member_plan_access(uuid, uuid, uuid), private.gym_member_plan_response(public.gym_member_plans),
  public.read_gym_member_plans(uuid, uuid, uuid), public.save_gym_member_plan(uuid, uuid, uuid, text, text, text, integer)
  TO service_role;

COMMIT;
