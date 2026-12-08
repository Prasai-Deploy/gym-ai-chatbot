BEGIN;

ALTER TABLE public.organization_members
  ALTER COLUMN user_id DROP NOT NULL,
  ADD CONSTRAINT organization_staff_requires_auth CHECK (user_id IS NOT NULL OR role = 'Member'),
  ADD CONSTRAINT organization_members_gym_id UNIQUE (organization_id, id);

CREATE TABLE public.gym_member_details (
  organization_id uuid NOT NULL,
  member_id uuid NOT NULL,
  name text NOT NULL CHECK (btrim(name) <> ''),
  email text,
  phone text,
  renewal_date date,
  PRIMARY KEY (organization_id, member_id),
  FOREIGN KEY (organization_id, member_id)
    REFERENCES public.organization_members (organization_id, id) ON DELETE CASCADE
);

CREATE TABLE public.gym_member_imports (
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  checksum text NOT NULL CHECK (checksum ~ '^[a-f0-9]{64}$'),
  actor_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  outcome jsonb NOT NULL,
  PRIMARY KEY (organization_id, checksum)
);

ALTER TABLE public.gym_member_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gym_member_imports ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.gym_member_details, public.gym_member_imports FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON public.gym_member_details TO service_role;
GRANT SELECT, INSERT ON public.gym_member_imports TO service_role;

INSERT INTO public.gym_member_details(organization_id,member_id,name,email)
SELECT m.organization_id,m.id,coalesce(nullif(btrim(p.full_name),''),'Member'),
       nullif(lower(btrim(p.email)),'')
FROM public.organization_members AS m
LEFT JOIN public.profiles AS p ON p.id=m.user_id
WHERE m.role='Member';

ALTER TABLE public.attendance_logs
  ADD COLUMN member_id uuid,
  ALTER COLUMN user_id DROP NOT NULL,
  ADD CONSTRAINT striva_attendance_member_fk FOREIGN KEY (organization_id, member_id)
    REFERENCES public.organization_members (organization_id, id),
  ADD CONSTRAINT attendance_person_required CHECK (user_id IS NOT NULL OR member_id IS NOT NULL);

ALTER TABLE public.trainer_member_assignments
  ADD COLUMN member_id uuid,
  ALTER COLUMN member_user_id DROP NOT NULL,
  ADD CONSTRAINT striva_trainer_member_fk FOREIGN KEY (organization_id, member_id)
    REFERENCES public.organization_members (organization_id, id),
  ADD CONSTRAINT assigned_member_required CHECK (member_user_id IS NOT NULL OR member_id IS NOT NULL);

UPDATE public.attendance_logs a SET member_id=m.id
FROM public.organization_members m
WHERE m.organization_id=a.organization_id AND m.user_id=a.user_id AND m.role='Member';
UPDATE public.trainer_member_assignments a SET member_id=m.id
FROM public.organization_members m
WHERE m.organization_id=a.organization_id AND m.user_id=a.member_user_id AND m.role='Member';

CREATE INDEX gym_member_attendance_latest ON public.attendance_logs (organization_id,member_id,check_in_time DESC);
CREATE UNIQUE INDEX gym_member_active_trainer ON public.trainer_member_assignments (organization_id,member_id)
  WHERE member_id IS NOT NULL AND status='active';

-- Check both identities against the same gym during mixed-version writes.
CREATE FUNCTION private.link_gym_member() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  legacy_column text := TG_ARGV[0];
  legacy_user uuid := (to_jsonb(NEW)->>legacy_column)::uuid;
  member public.organization_members%ROWTYPE;
BEGIN
  IF NEW.member_id IS NULL AND legacy_user IS NULL THEN RETURN NEW; END IF;
  SELECT m.* INTO member FROM public.organization_members AS m
  WHERE m.organization_id=NEW.organization_id AND m.role='Member'
    AND (m.id=NEW.member_id OR (NEW.member_id IS NULL AND m.user_id=legacy_user));
  IF NOT FOUND THEN
    IF NEW.member_id IS NOT NULL OR legacy_column='member_user_id' THEN
      RAISE EXCEPTION USING ERRCODE='23503', MESSAGE='Member unavailable in this gym';
    END IF;
    RETURN NEW;
  END IF;
  IF legacy_user IS NOT NULL AND legacy_user IS DISTINCT FROM member.user_id THEN
    RAISE EXCEPTION USING ERRCODE='23503', MESSAGE='Conflicting member identities';
  END IF;
  NEW.member_id := member.id;
  RETURN jsonb_populate_record(NEW, jsonb_build_object(legacy_column,member.user_id));
END;
$$;
REVOKE ALL ON FUNCTION private.link_gym_member() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER link_attendance_member BEFORE INSERT OR UPDATE OF member_id,user_id,organization_id
  ON public.attendance_logs FOR EACH ROW EXECUTE FUNCTION private.link_gym_member('user_id');
CREATE TRIGGER link_trainer_member BEFORE INSERT OR UPDATE OF member_id,member_user_id,organization_id
  ON public.trainer_member_assignments FOR EACH ROW EXECUTE FUNCTION private.link_gym_member('member_user_id');

CREATE FUNCTION private.member_name_key(value text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = ''
AS $$ SELECT lower(regexp_replace(btrim(value),'[[:space:]]+',' ','g')); $$;

CREATE INDEX gym_member_name_key ON public.gym_member_details (organization_id,private.member_name_key(name));

CREATE FUNCTION private.gym_member_duplicate(
  gym uuid, member uuid, candidate jsonb, flag_namesakes boolean
) RETURNS boolean
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.organization_members m
    LEFT JOIN public.gym_member_details d ON d.organization_id=m.organization_id AND d.member_id=m.id
    LEFT JOIN public.profiles p ON p.id=m.user_id AND d.member_id IS NULL
    WHERE m.organization_id=gym AND m.id IS DISTINCT FROM member AND m.role='Member'
      AND private.member_name_key(coalesce(d.name,nullif(p.full_name,''),'Member'))=private.member_name_key(candidate->>'name')
      AND (coalesce(d.email,lower(p.email))=candidate->>'email' OR d.phone=candidate->>'phone'
           OR (flag_namesakes AND candidate->>'email' IS NULL AND candidate->>'phone' IS NULL))
  );
$$;

CREATE FUNCTION public.save_gym_member(p_org uuid,p_actor uuid,p_member uuid,p_values jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  member public.organization_members%ROWTYPE;
  previous jsonb := '{}'::jsonb;
  details jsonb;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('striva-member:' || p_org::text,0));
  IF p_member IS NOT NULL THEN
    SELECT * INTO member FROM public.organization_members
      WHERE organization_id=p_org AND id=p_member AND role='Member' FOR UPDATE;
    IF NOT FOUND THEN RAISE no_data_found; END IF;
    SELECT jsonb_build_object('name',name,'email',email,'phone',phone,'renewalDate',renewal_date)
      INTO previous FROM public.gym_member_details WHERE organization_id=p_org AND member_id=p_member;
    IF NOT FOUND THEN
      SELECT jsonb_build_object('name',coalesce(nullif(full_name,''),'Member'),'email',nullif(lower(email),''))
        INTO previous FROM public.profiles WHERE id=member.user_id;
    END IF;
  END IF;
  details := jsonb_build_object('name','Member') || coalesce(previous,'{}'::jsonb) || p_values;
  IF coalesce(btrim(details->>'name'),'')='' OR (p_values ? 'status' AND p_values->>'status' NOT IN ('active','inactive')) THEN
    RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Invalid member details';
  END IF;
  IF (p_member IS NULL OR details->>'name' IS DISTINCT FROM previous->>'name'
       OR details->>'email' IS DISTINCT FROM previous->>'email'
       OR details->>'phone' IS DISTINCT FROM previous->>'phone')
     AND private.gym_member_duplicate(p_org,p_member,details,false) THEN
    RAISE unique_violation;
  END IF;

  IF p_member IS NULL THEN
    INSERT INTO public.organization_members(organization_id,role,status)
      VALUES(p_org,'Member',coalesce(p_values->>'status','active')) RETURNING * INTO member;
  ELSE
    UPDATE public.organization_members SET status=coalesce(p_values->>'status',status),updated_at=now()
      WHERE organization_id=p_org AND id=p_member RETURNING * INTO member;
  END IF;
  INSERT INTO public.gym_member_details(organization_id,member_id,name,email,phone,renewal_date)
    VALUES(p_org,member.id,details->>'name',details->>'email',details->>'phone',(details->>'renewalDate')::date)
    ON CONFLICT (organization_id,member_id) DO UPDATE
    SET name=excluded.name,email=excluded.email,phone=excluded.phone,renewal_date=excluded.renewal_date;
  INSERT INTO public.organization_audit_logs(organization_id,user_id,action,entity_type,entity_id)
    VALUES(p_org,p_actor,CASE WHEN p_member IS NULL THEN 'member.created' ELSE 'member.updated' END,'organization_member',member.id::text);
  RETURN jsonb_build_object('id',member.id,'status',member.status,'userId',member.user_id)
    || jsonb_build_object('name',details->>'name','email',details->>'email','phone',details->>'phone','renewalDate',details->>'renewalDate');
END;
$$;

CREATE FUNCTION public.import_gym_members(p_org uuid,p_actor uuid,p_rows jsonb,p_commit boolean,p_checksum text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  candidate jsonb;
  accepted jsonb := '[]';
  results jsonb := '[]';
  outcome jsonb;
  base jsonb;
  existing uuid;
  eligible integer := 0;
  duplicate_count integer := 0;
  invalid_count integer := 0;
BEGIN
  IF jsonb_array_length(p_rows) NOT BETWEEN 1 AND 2000 OR p_checksum !~ '^[a-f0-9]{64}$' THEN
    RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Invalid member import';
  END IF;
  IF p_commit THEN
    PERFORM pg_advisory_xact_lock(hashtextextended('striva-member:' || p_org::text,0));
    SELECT i.outcome INTO outcome FROM public.gym_member_imports i WHERE organization_id=p_org AND checksum=p_checksum;
    IF FOUND THEN RETURN outcome; END IF;
  END IF;
  FOR candidate IN SELECT value FROM jsonb_array_elements(p_rows) LOOP
    base := jsonb_build_object('rowNumber',candidate->'rowNumber');
    IF candidate ? 'reason' THEN
      invalid_count := invalid_count+1;
      results := results || (base || jsonb_build_object('status','invalid','reason',candidate->>'reason'));
    ELSIF private.gym_member_duplicate(p_org,NULL,candidate,true) OR EXISTS (
      SELECT 1 FROM jsonb_array_elements(accepted) a
      WHERE private.member_name_key(a->>'name')=private.member_name_key(candidate->>'name')
        AND (a->>'email'=candidate->>'email' OR a->>'phone'=candidate->>'phone'
             OR (candidate->>'email' IS NULL AND candidate->>'phone' IS NULL)
             OR (a->>'email' IS NULL AND a->>'phone' IS NULL))
    ) THEN
      duplicate_count := duplicate_count+1;
      results := results || (base || jsonb_build_object('status','duplicate','reason','Matching member or namesake requires review.'));
    ELSE
      eligible := eligible+1;
      accepted := accepted || candidate;
      IF p_commit THEN
        existing := (public.save_gym_member(p_org,p_actor,NULL,candidate)->>'id')::uuid;
        results := results || (base || jsonb_build_object('status','created','memberId',existing));
      ELSE
        results := results || (base || jsonb_build_object('status','ready','name',candidate->>'name'));
      END IF;
    END IF;
  END LOOP;
  outcome := jsonb_build_object('rows',results,'ready',CASE WHEN p_commit THEN 0 ELSE eligible END,
    'created',CASE WHEN p_commit THEN eligible ELSE 0 END,'duplicates',duplicate_count,'invalid',invalid_count);
  IF p_commit THEN
    INSERT INTO public.gym_member_imports VALUES(p_org,p_checksum,p_actor,now(),outcome);
    INSERT INTO public.organization_audit_logs(organization_id,user_id,action,entity_type,metadata)
      VALUES(p_org,p_actor,'member.imported','organization_member',outcome-'rows');
  END IF;
  RETURN outcome;
END;
$$;

CREATE OR REPLACE FUNCTION public.read_gym_member_directory(
  p_organization_id uuid,p_page integer,p_limit integer,p_search text,p_status text,p_role text
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = ''
AS $$
DECLARE result jsonb;
BEGIN
  IF p_organization_id IS NULL OR p_page IS NULL OR p_page NOT BETWEEN 1 AND 10000
     OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100 OR p_status IS NULL
     OR p_status NOT IN ('all','active','inactive','trial')
     OR char_length(coalesce(p_search,''))>100 OR char_length(coalesce(p_role,''))>50 THEN
    RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Invalid member directory parameters';
  END IF;
  WITH eligible AS NOT MATERIALIZED (
    SELECT m.id,m.user_id,m.role,m.status,m.created_at,m.location_id,
      coalesce(d.name,nullif(p.full_name,''),'Member') name,
      CASE WHEN d.member_id IS NULL THEN coalesce(p.email,'') ELSE coalesce(d.email,'') END email,
      p.avatar_url,d.phone,d.renewal_date
    FROM public.organization_members m
    LEFT JOIN public.gym_member_details d ON d.organization_id=m.organization_id AND d.member_id=m.id AND m.role='Member'
    LEFT JOIN public.profiles p ON p.id=m.user_id
    WHERE m.organization_id=p_organization_id
      AND (p_role IS NULL OR p_role='all' OR m.role=p_role)
      AND (p_status='all' OR (p_status='active' AND m.status='active') OR (p_status='inactive' AND m.status IS DISTINCT FROM 'active'))
      AND (nullif(p_search,'') IS NULL
        OR strpos(lower(coalesce(d.name,nullif(p.full_name,''),'Member')),lower(p_search))>0
        OR strpos(lower(CASE WHEN d.member_id IS NULL THEN coalesce(p.email,'') ELSE coalesce(d.email,'') END),lower(p_search))>0
        OR strpos(coalesce(d.phone,''),p_search)>0)
  ), page AS (
    SELECT * FROM eligible ORDER BY created_at DESC,id ASC LIMIT p_limit OFFSET (p_page-1)*p_limit
  )
  SELECT jsonb_build_object('total',(SELECT count(*) FROM eligible),'items',coalesce(jsonb_agg(
    jsonb_build_object('id',page.id,'userId',page.user_id,'name',page.name,'email',page.email,'avatarUrl',page.avatar_url,
      'role',coalesce(nullif(page.role,''),'Member'),'status',CASE WHEN page.status='active' THEN 'active' ELSE 'inactive' END,
      'membershipTier',NULL,'isTrial',false,'trialEndsAt',NULL,'joinedAt',page.created_at,
      'lastActivityAt',greatest(by_member.check_in_time,by_user.check_in_time),'locationId',location.id,'locationName',location.name,
      'phone',page.phone,'renewalDate',page.renewal_date) ORDER BY page.created_at DESC,page.id ASC),'[]'::jsonb))
  INTO result FROM page
  LEFT JOIN public.organization_locations location ON location.id=page.location_id AND location.organization_id=p_organization_id
  LEFT JOIN LATERAL (
    SELECT check_in_time FROM public.attendance_logs WHERE organization_id=p_organization_id AND member_id=page.id
    ORDER BY check_in_time DESC LIMIT 1
  ) by_member ON true
  LEFT JOIN LATERAL (
    SELECT check_in_time FROM public.attendance_logs WHERE organization_id=p_organization_id AND user_id=page.user_id
    ORDER BY check_in_time DESC LIMIT 1
  ) by_user ON true;
  RETURN result;
END;
$$;

CREATE FUNCTION public.check_in_gym_member(p_org uuid,p_member uuid,p_user uuid,p_location uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  member public.organization_members%ROWTYPE;
  visit public.attendance_logs%ROWTYPE;
BEGIN
  SELECT * INTO member FROM public.organization_members
  WHERE organization_id=p_org AND role='Member' AND (id=p_member OR (p_member IS NULL AND user_id=p_user))
  FOR UPDATE;
  IF NOT FOUND THEN RAISE no_data_found; END IF;
  IF p_location IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.organization_locations WHERE organization_id=p_org AND id=p_location) THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Invalid attendance location';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.attendance_logs WHERE organization_id=p_org
      AND (member_id=member.id OR user_id=member.user_id)
      AND status='active' AND check_in_time>now()-interval '12 hours'
  ) THEN RAISE unique_violation; END IF;
  INSERT INTO public.attendance_logs(organization_id,member_id,user_id,location_id,status)
    VALUES(p_org,member.id,member.user_id,p_location,'active') RETURNING * INTO visit;
  RETURN to_jsonb(visit);
END;
$$;

CREATE FUNCTION public.assign_gym_member_trainer(p_org uuid,p_trainer uuid,p_member uuid,p_user uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  member public.organization_members%ROWTYPE;
  assignment public.trainer_member_assignments%ROWTYPE;
BEGIN
  SELECT * INTO member FROM public.organization_members
  WHERE organization_id=p_org AND role='Member' AND (id=p_member OR (p_member IS NULL AND user_id=p_user))
  FOR UPDATE;
  IF NOT FOUND THEN RAISE no_data_found; END IF;
  PERFORM 1 FROM public.organization_members WHERE organization_id=p_org AND user_id=p_trainer
    AND role='Trainer' AND status='active' FOR SHARE;
  IF NOT FOUND OR member.user_id=p_trainer THEN RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Trainer unavailable in this gym'; END IF;
  IF EXISTS (SELECT 1 FROM public.trainer_member_assignments
    WHERE organization_id=p_org AND (member_id=member.id OR member_user_id=member.user_id)
      AND status='active' AND trainer_user_id=p_trainer) THEN RAISE unique_violation; END IF;
  UPDATE public.trainer_member_assignments SET status='inactive',updated_at=now()
    WHERE organization_id=p_org AND (member_id=member.id OR member_user_id=member.user_id) AND status='active';
  INSERT INTO public.trainer_member_assignments(organization_id,trainer_user_id,member_id,member_user_id,status)
    VALUES(p_org,p_trainer,member.id,member.user_id,'active') RETURNING * INTO assignment;
  RETURN to_jsonb(assignment);
END;
$$;

CREATE FUNCTION public.read_gym_trainer_roster(p_org uuid,p_trainer uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'assignmentId',a.id,'memberId',m.id,'memberUserId',m.user_id,
    'name',coalesce(d.name,nullif(p.full_name,''),'Member'),
    'email',CASE WHEN d.member_id IS NULL THEN coalesce(p.email,'') ELSE coalesce(d.email,'') END,
    'avatarUrl',p.avatar_url,'status',a.status,'assignedAt',a.assigned_at
  ) ORDER BY a.assigned_at DESC,a.id),'[]'::jsonb)
  FROM public.trainer_member_assignments a
  JOIN public.organization_members m ON m.organization_id=a.organization_id AND m.role='Member'
    AND (m.id=a.member_id OR (a.member_id IS NULL AND m.user_id=a.member_user_id))
  LEFT JOIN public.gym_member_details d ON d.organization_id=m.organization_id AND d.member_id=m.id
  LEFT JOIN public.profiles p ON p.id=m.user_id
  WHERE a.organization_id=p_org AND a.trainer_user_id=p_trainer AND a.status='active';
$$;

CREATE FUNCTION private.can_read_assigned_gym_member(gym uuid, member uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.trainer_member_assignments a
    JOIN public.organization_members staff ON staff.organization_id=a.organization_id AND staff.user_id=a.trainer_user_id
    JOIN public.organization_members m ON m.organization_id=a.organization_id AND m.id=a.member_id
    WHERE a.organization_id=gym AND a.member_id=member AND a.status='active' AND m.role='Member'
      AND staff.user_id=(SELECT auth.uid()) AND staff.status='active' AND lower(btrim(staff.role))='trainer'
  );
$$;
REVOKE ALL ON FUNCTION private.can_read_assigned_gym_member(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION private.can_read_assigned_gym_member(uuid,uuid) TO authenticated;
ALTER POLICY "Members view tenant memberships" ON public.organization_members TO authenticated
  USING ((user_id=(SELECT auth.uid()) AND status='active')
    OR private.can_read_gym_member(organization_id,user_id)
    OR (role='Member' AND private.can_read_assigned_gym_member(organization_id,id)));
ALTER POLICY "View organization trainer assignments" ON public.trainer_member_assignments TO authenticated
  USING (trainer_user_id=(SELECT auth.uid()) AND status='active'
    AND (private.can_read_gym_member(organization_id,member_user_id)
         OR private.can_read_assigned_gym_member(organization_id,member_id)));

GRANT USAGE ON SCHEMA private TO service_role;
REVOKE ALL ON FUNCTION private.member_name_key(text), private.gym_member_duplicate(uuid,uuid,jsonb,boolean)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.member_name_key(text), private.gym_member_duplicate(uuid,uuid,jsonb,boolean) TO service_role;
REVOKE ALL ON FUNCTION public.save_gym_member(uuid,uuid,uuid,jsonb),
  public.import_gym_members(uuid,uuid,jsonb,boolean,text),public.check_in_gym_member(uuid,uuid,uuid,uuid),
  public.assign_gym_member_trainer(uuid,uuid,uuid,uuid),public.read_gym_trainer_roster(uuid,uuid)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.save_gym_member(uuid,uuid,uuid,jsonb),
  public.import_gym_members(uuid,uuid,jsonb,boolean,text),public.check_in_gym_member(uuid,uuid,uuid,uuid),
  public.assign_gym_member_trainer(uuid,uuid,uuid,uuid),public.read_gym_trainer_roster(uuid,uuid)
  TO service_role;
COMMIT;
