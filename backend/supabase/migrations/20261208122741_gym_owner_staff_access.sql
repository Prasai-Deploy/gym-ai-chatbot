BEGIN;

CREATE FUNCTION private.require_staff_access_owner(p_org uuid, p_actor uuid)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  PERFORM 1 FROM public.organization_members
  WHERE organization_id = p_org AND user_id = p_actor AND status = 'active'
    AND lower(btrim(role)) IN ('organization owner', 'gym owner', 'owner')
  FOR SHARE;
  IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
END;
$$;

CREATE FUNCTION public.read_gym_staff_access(p_org uuid, p_actor uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE result jsonb;
BEGIN
  PERFORM private.require_staff_access_owner(p_org, p_actor);
  SELECT jsonb_build_object(
    'staff', coalesce((SELECT jsonb_agg(jsonb_build_object(
      'user_id',m.user_id,'role',CASE WHEN lower(btrim(m.role)) = 'trainer' THEN 'Trainer' ELSE 'Organization Owner' END,
      'status',m.status,'profiles',jsonb_build_object('full_name',p.full_name,'email',u.email)
    ) ORDER BY m.role, lower(coalesce(p.full_name,u.email,'')), m.user_id)
      FROM public.organization_members m JOIN auth.users u ON u.id = m.user_id
      LEFT JOIN public.profiles p ON p.id = m.user_id
      WHERE m.organization_id = p_org AND lower(btrim(m.role)) IN ('organization owner','gym owner','owner','trainer')
    ),'[]'::jsonb),
    'invitations', coalesce((SELECT jsonb_agg(jsonb_build_object(
      'id',id,'email',email,'expires_at',expires_at) ORDER BY expires_at,id)
      FROM public.organization_invitations WHERE organization_id = p_org AND role_key = 'Trainer'
        AND status = 'pending' AND expires_at > now() AND token LIKE 'trainer-v1:%'
    ),'[]'::jsonb)
  ) INTO result;
  RETURN result;
END;
$$;

CREATE FUNCTION public.invite_gym_trainer(p_org uuid, p_actor uuid, p_email text, p_digest text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  created public.organization_invitations%ROWTYPE;
  recipient text := lower(btrim(p_email));
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(p_org::text, 9007));
  PERFORM private.require_staff_access_owner(p_org, p_actor);
  IF recipient IS NULL OR char_length(recipient) NOT BETWEEN 3 AND 254 OR p_digest IS NULL
    OR p_digest !~ '^trainer-v1:[a-f0-9]{64}$' THEN RAISE invalid_parameter_value; END IF;

  IF EXISTS (
    SELECT 1 FROM public.organization_members AS m
    JOIN auth.users AS u ON u.id = m.user_id
    WHERE m.organization_id = p_org AND lower(u.email) = recipient
      AND (m.status = 'active' OR lower(btrim(m.role)) <> 'trainer')
  ) OR EXISTS (
    SELECT 1 FROM public.organization_invitations
    WHERE organization_id = p_org AND lower(email) = recipient AND status = 'pending' AND expires_at > now()
  ) THEN RAISE unique_violation; END IF;

  INSERT INTO public.organization_invitations(organization_id,email,role_key,token,status,expires_at,invited_by)
  VALUES (p_org,recipient,'Trainer',p_digest,'pending',now() + interval '7 days',p_actor) RETURNING * INTO created;
  INSERT INTO public.organization_audit_logs(organization_id,user_id,action,entity_type,entity_id,metadata)
  VALUES (p_org,p_actor,'trainer.invited','organization_invitation',created.id::text,jsonb_build_object('role','Trainer'));
  RETURN jsonb_build_object('id',created.id,'expiresAt',created.expires_at);
END;
$$;

CREATE FUNCTION public.accept_gym_trainer_invite(p_actor uuid, p_digest text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  invite public.organization_invitations%ROWTYPE;
  gym uuid;
  verified_email text;
  staff_id uuid;
BEGIN
  IF p_digest IS NULL OR p_digest !~ '^trainer-v1:[a-f0-9]{64}$' THEN RAISE no_data_found; END IF;
  SELECT organization_id INTO gym FROM public.organization_invitations WHERE token = p_digest AND role_key = 'Trainer';
  IF NOT FOUND THEN RAISE no_data_found; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(gym::text, 9007));
  SELECT * INTO invite FROM public.organization_invitations
    WHERE organization_id = gym AND token = p_digest AND role_key = 'Trainer' FOR UPDATE;
  IF NOT FOUND THEN RAISE no_data_found; END IF;
  SELECT lower(email) INTO verified_email FROM auth.users WHERE id = p_actor AND email_confirmed_at IS NOT NULL;
  IF verified_email IS NULL OR verified_email = 'demo@sweatfix.com' OR verified_email <> lower(invite.email)
    THEN RAISE insufficient_privilege; END IF;
  IF invite.status <> 'pending' OR invite.expires_at <= now() THEN RAISE invalid_parameter_value; END IF;

  INSERT INTO public.organization_members(organization_id,user_id,role,status)
  VALUES (gym,p_actor,'Trainer','active')
  ON CONFLICT (organization_id,user_id) DO UPDATE SET role = 'Trainer', status = 'active', updated_at = now()
  WHERE lower(btrim(organization_members.role)) = 'trainer' AND organization_members.status = 'inactive'
  RETURNING id INTO staff_id;
  IF staff_id IS NULL THEN RAISE unique_violation; END IF;

  UPDATE public.organization_invitations SET status = 'accepted' WHERE id = invite.id;
  INSERT INTO public.organization_audit_logs(organization_id,user_id,action,entity_type,entity_id,metadata)
  VALUES (gym,p_actor,'trainer.invitation_accepted','organization_member',staff_id::text,jsonb_build_object('invitationId',invite.id));
  RETURN jsonb_build_object('organizationId',gym);
END;
$$;

CREATE FUNCTION public.revoke_gym_trainer_access(p_org uuid, p_actor uuid, p_trainer uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  trainer public.organization_members%ROWTYPE;
  ended integer;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(p_org::text, 9007));
  PERFORM private.require_staff_access_owner(p_org, p_actor);
  IF p_actor = p_trainer THEN RAISE insufficient_privilege; END IF;
  SELECT * INTO trainer FROM public.organization_members
    WHERE organization_id = p_org AND user_id = p_trainer FOR UPDATE;
  IF NOT FOUND THEN RAISE no_data_found; END IF;
  IF lower(btrim(trainer.role)) <> 'trainer' THEN RAISE insufficient_privilege; END IF;
  IF trainer.status <> 'active' THEN RETURN jsonb_build_object('endedAssignments',0); END IF;

  UPDATE public.organization_members SET status = 'inactive', updated_at = now() WHERE id = trainer.id;
  UPDATE public.trainer_member_assignments SET status = 'inactive', updated_at = now()
    WHERE organization_id = p_org AND trainer_user_id = p_trainer AND status = 'active';
  GET DIAGNOSTICS ended = ROW_COUNT;
  UPDATE public.organization_invitations SET status = 'revoked'
    WHERE organization_id = p_org AND lower(email) = (SELECT lower(email) FROM auth.users WHERE id = p_trainer)
      AND status = 'pending' AND role_key = 'Trainer';
  INSERT INTO public.organization_audit_logs(organization_id,user_id,action,entity_type,entity_id,metadata)
  VALUES (p_org,p_actor,'trainer.access_revoked','organization_member',trainer.id::text,jsonb_build_object('endedAssignments',ended));
  RETURN jsonb_build_object('endedAssignments',ended);
END;
$$;

REVOKE ALL ON FUNCTION private.require_staff_access_owner(uuid,uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.read_gym_staff_access(uuid,uuid), public.invite_gym_trainer(uuid,uuid,text,text), public.accept_gym_trainer_invite(uuid,text),
  public.revoke_gym_trainer_access(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.read_gym_staff_access(uuid,uuid), public.invite_gym_trainer(uuid,uuid,text,text), public.accept_gym_trainer_invite(uuid,text),
  public.revoke_gym_trainer_access(uuid,uuid,uuid) TO service_role;

CREATE POLICY "Trainer invitations use the staff API" ON public.organization_invitations AS RESTRICTIVE
  FOR ALL TO anon,authenticated USING (token NOT LIKE 'trainer-v1:%') WITH CHECK (token NOT LIKE 'trainer-v1:%');

COMMIT;
