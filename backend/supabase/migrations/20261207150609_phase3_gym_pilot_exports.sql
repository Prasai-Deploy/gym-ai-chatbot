BEGIN;

CREATE FUNCTION public.export_gym_pilot_rows(p_org uuid,p_dataset text,p_from date,p_to date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  result jsonb;
  start_at timestamptz;
  end_at timestamptz;
BEGIN
  IF p_org IS NULL OR p_dataset IS NULL OR p_dataset NOT IN ('members','attendance','trainer-assignments','fees') THEN
    RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Invalid gym export';
  END IF;
  IF p_dataset IN ('attendance','fees') THEN
    IF p_from IS NULL OR p_to IS NULL OR NOT isfinite(p_from) OR NOT isfinite(p_to) OR p_to-p_from NOT BETWEEN 0 AND 89 THEN
      RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Invalid gym export date range';
    END IF;
    start_at := p_from::timestamp AT TIME ZONE 'Asia/Kolkata';
    end_at := (p_to+1)::timestamp AT TIME ZONE 'Asia/Kolkata';
  END IF;

  IF p_dataset='members' THEN
    SELECT jsonb_agg(exported.cells ORDER BY exported.id) INTO result
    FROM (
      SELECT m.id,jsonb_build_array(m.id,coalesce(d.name,nullif(p.full_name,''),'Member'),
        CASE WHEN d.member_id IS NULL THEN p.email ELSE d.email END,d.phone,m.status,d.renewal_date,m.created_at) AS cells
      FROM public.organization_members m
      LEFT JOIN public.gym_member_details d ON d.organization_id=m.organization_id AND d.member_id=m.id
      LEFT JOIN public.profiles p ON p.id=m.user_id
      WHERE m.organization_id=p_org AND m.role='Member'
      ORDER BY m.id LIMIT 20001
    ) AS exported;
  ELSIF p_dataset='attendance' THEN
    SELECT jsonb_agg(exported.cells ORDER BY exported.instant,exported.id) INTO result
    FROM (
      SELECT a.id,a.check_in_time AS instant,jsonb_build_array(a.id,a.member_id,coalesce(d.name,nullif(p.full_name,''),'Member'),
        a.check_in_time,a.check_out_time,a.duration_minutes,a.status,l.name) AS cells
      FROM public.attendance_logs a
      LEFT JOIN public.gym_member_details d ON d.organization_id=a.organization_id AND d.member_id=a.member_id
      LEFT JOIN public.profiles p ON p.id=a.user_id
      LEFT JOIN public.organization_locations l ON l.organization_id=a.organization_id AND l.id=a.location_id
      WHERE a.organization_id=p_org AND a.check_in_time>=start_at AND a.check_in_time<end_at
      ORDER BY a.check_in_time,a.id LIMIT 20001
    ) AS exported;
  ELSIF p_dataset='trainer-assignments' THEN
    SELECT jsonb_agg(exported.cells ORDER BY exported.id) INTO result
    FROM (
      SELECT a.id,jsonb_build_array(a.id,m.id,coalesce(d.name,nullif(p.full_name,''),'Member'),a.trainer_user_id,
        coalesce(nullif(t.full_name,''),'Trainer'),a.assigned_at) AS cells
      FROM public.trainer_member_assignments a
      JOIN public.organization_members m ON m.organization_id=a.organization_id AND m.role='Member'
        AND (m.id=a.member_id OR (a.member_id IS NULL AND m.user_id=a.member_user_id))
      JOIN public.organization_members staff ON staff.organization_id=a.organization_id AND staff.user_id=a.trainer_user_id
        AND staff.role='Trainer' AND staff.status='active'
      LEFT JOIN public.gym_member_details d ON d.organization_id=m.organization_id AND d.member_id=m.id
      LEFT JOIN public.profiles p ON p.id=m.user_id
      LEFT JOIN public.profiles t ON t.id=a.trainer_user_id
      WHERE a.organization_id=p_org AND a.status='active'
      ORDER BY a.id LIMIT 20001
    ) AS exported;
  ELSE
    SELECT jsonb_agg(exported.cells ORDER BY exported.instant,exported.id) INTO result
    FROM (
      SELECT e.id,e.recorded_at AS instant,jsonb_build_array(e.id,e.member_id,coalesce(d.name,nullif(p.full_name,''),'Member'),
        e.kind,coalesce(e.label,due.label),e.due_id,e.target_entry_id,e.amount_minor,'INR',e.entry_on,e.method,e.reference,
        e.reason,e.recorded_at,e.recorded_by,EXISTS(SELECT 1 FROM public.gym_member_fee_entries replacement
          WHERE replacement.organization_id=p_org AND replacement.target_entry_id=e.id)) AS cells
      FROM public.gym_member_fee_entries e
      JOIN public.organization_members m ON m.organization_id=e.organization_id AND m.id=e.member_id
      LEFT JOIN public.gym_member_details d ON d.organization_id=m.organization_id AND d.member_id=m.id
      LEFT JOIN public.profiles p ON p.id=m.user_id
      LEFT JOIN public.gym_member_fee_entries due ON due.organization_id=e.organization_id AND due.member_id=e.member_id AND due.id=e.due_id
      WHERE e.organization_id=p_org AND e.recorded_at>=start_at AND e.recorded_at<end_at
      ORDER BY e.recorded_at,e.id LIMIT 20001
    ) AS exported;
  END IF;
  RETURN coalesce(result,'[]'::jsonb);
END;
$$;

REVOKE ALL ON FUNCTION public.export_gym_pilot_rows(uuid,text,date,date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.export_gym_pilot_rows(uuid,text,date,date) TO service_role;
COMMIT;
