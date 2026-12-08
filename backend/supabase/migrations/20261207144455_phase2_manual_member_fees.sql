BEGIN;

CREATE TABLE public.gym_member_fee_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  member_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('due','payment','correction','void')),
  due_id uuid,
  target_entry_id uuid,
  amount_minor integer CHECK (amount_minor BETWEEN 1 AND 99999999),
  entry_on date CHECK (isfinite(entry_on)),
  method text CHECK (method IN ('cash','upi','bank_transfer')),
  reference text CHECK (char_length(reference) BETWEEN 1 AND 80),
  label text CHECK (char_length(label) BETWEEN 1 AND 120),
  reason text CHECK (char_length(reason) BETWEEN 1 AND 250),
  recorded_by uuid NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  request_key uuid NOT NULL,
  request_payload jsonb NOT NULL,
  UNIQUE (organization_id,request_key),
  UNIQUE (organization_id,member_id,id),
  FOREIGN KEY (organization_id,member_id) REFERENCES public.organization_members(organization_id,id),
  FOREIGN KEY (organization_id,member_id,due_id) REFERENCES public.gym_member_fee_entries(organization_id,member_id,id),
  FOREIGN KEY (organization_id,member_id,target_entry_id) REFERENCES public.gym_member_fee_entries(organization_id,member_id,id),
  CHECK (
    (kind='due' AND due_id IS NULL AND target_entry_id IS NULL AND amount_minor IS NOT NULL AND entry_on IS NOT NULL
      AND label IS NOT NULL AND method IS NULL AND reference IS NULL AND reason IS NULL)
    OR (kind IN ('payment','correction') AND due_id IS NOT NULL AND amount_minor IS NOT NULL AND entry_on IS NOT NULL
      AND method IS NOT NULL AND label IS NULL
      AND ((kind='payment' AND target_entry_id IS NULL AND reason IS NULL)
           OR (kind='correction' AND target_entry_id IS NOT NULL AND reason IS NOT NULL)))
    OR (kind='void' AND due_id IS NOT NULL AND target_entry_id IS NOT NULL AND amount_minor IS NULL
      AND entry_on IS NULL AND method IS NULL AND reference IS NULL AND label IS NULL AND reason IS NOT NULL)
  )
);
CREATE UNIQUE INDEX gym_member_fee_one_replacement ON public.gym_member_fee_entries(organization_id,target_entry_id)
  WHERE target_entry_id IS NOT NULL;
CREATE INDEX gym_member_fee_history ON public.gym_member_fee_entries(organization_id,member_id,recorded_at DESC,id DESC);
CREATE INDEX gym_member_fee_payments ON public.gym_member_fee_entries(organization_id,due_id) WHERE due_id IS NOT NULL;
CREATE INDEX gym_member_fee_dues ON public.gym_member_fee_entries(organization_id,member_id,entry_on) WHERE kind='due';

ALTER TABLE public.gym_member_fee_entries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.gym_member_fee_entries FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT ON public.gym_member_fee_entries TO service_role;
CREATE POLICY gym_member_fee_server_read ON public.gym_member_fee_entries FOR SELECT TO service_role USING (true);
CREATE POLICY gym_member_fee_server_append ON public.gym_member_fee_entries FOR INSERT TO service_role WITH CHECK (true);

CREATE FUNCTION private.gym_fee_balances(gym uuid, member uuid)
RETURNS TABLE (id uuid,member_id uuid,label text,due_on date,amount_minor integer,paid_minor bigint,voided boolean)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$
  SELECT due.id,due.member_id,due.label,due.entry_on,due.amount_minor,
    coalesce(sum(p.amount_minor),0),EXISTS (
      SELECT 1 FROM public.gym_member_fee_entries v
      WHERE v.organization_id=gym AND v.target_entry_id=due.id AND v.kind='void'
    )
  FROM public.gym_member_fee_entries due
  LEFT JOIN public.gym_member_fee_entries p
    ON p.organization_id=gym AND p.due_id=due.id AND p.kind IN ('payment','correction')
    AND NOT EXISTS (
      SELECT 1 FROM public.gym_member_fee_entries replacement
      WHERE replacement.organization_id=gym AND replacement.target_entry_id=p.id
    )
  WHERE due.organization_id=gym AND due.kind='due' AND (member IS NULL OR due.member_id=member)
  GROUP BY due.id;
$$;

CREATE FUNCTION public.record_gym_member_fee(p_org uuid,p_member uuid,p_actor uuid,p_request uuid,p_action jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  action text := p_action->>'kind';
  amount integer := (p_action->>'amountMinor')::integer;
  action_date date := coalesce(p_action->>'dueOn',p_action->>'receivedOn')::date;
  method text := p_action->>'method';
  target uuid := (p_action->>'targetId')::uuid;
  due_id uuid := (p_action->>'dueId')::uuid;
  previous public.gym_member_fee_entries%ROWTYPE;
  balance record;
  inserted uuid;
BEGIN
  IF p_actor IS NULL OR p_request IS NULL OR action IS NULL OR action NOT IN ('due','payment','correction','void') THEN
    RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Invalid fee action';
  END IF;
  -- Serializes allocations and corrections for this gym member.
  PERFORM 1 FROM public.organization_members WHERE organization_id=p_org AND id=p_member AND role='Member' FOR UPDATE;
  IF NOT FOUND THEN RAISE no_data_found; END IF;
  SELECT * INTO previous FROM public.gym_member_fee_entries WHERE organization_id=p_org AND request_key=p_request;
  IF FOUND THEN
    IF previous.member_id=p_member AND previous.request_payload=p_action THEN RETURN previous.id; END IF;
    RAISE unique_violation;
  END IF;

  IF action IN ('correction','void') THEN
    SELECT * INTO previous FROM public.gym_member_fee_entries
      WHERE organization_id=p_org AND member_id=p_member AND id=target;
    IF NOT FOUND THEN RAISE no_data_found; END IF;
    IF previous.kind='void' OR (action='correction' AND previous.kind NOT IN ('payment','correction'))
       OR EXISTS (SELECT 1 FROM public.gym_member_fee_entries WHERE organization_id=p_org AND target_entry_id=target) THEN
      RAISE unique_violation;
    END IF;
    due_id := coalesce(previous.due_id,previous.id);
  END IF;

  IF action IN ('payment','correction') AND (action_date IS NULL OR action_date>(now() AT TIME ZONE 'Asia/Kolkata')::date) THEN
    RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Invalid payment date';
  END IF;
  IF action <> 'due' THEN
    SELECT * INTO balance FROM private.gym_fee_balances(p_org,p_member) WHERE id=due_id;
    IF NOT FOUND THEN RAISE no_data_found; END IF;
    IF balance.voided OR (action='void' AND previous.kind='due' AND balance.paid_minor>0) THEN
      RAISE unique_violation;
    END IF;
    IF action IN ('payment','correction') AND amount >
       (balance.amount_minor-balance.paid_minor+(CASE WHEN action='correction' THEN previous.amount_minor ELSE 0 END)) THEN
      RAISE unique_violation;
    END IF;
  END IF;

  INSERT INTO public.gym_member_fee_entries(
    organization_id,member_id,kind,due_id,target_entry_id,amount_minor,entry_on,method,reference,label,reason,
    recorded_by,request_key,request_payload
  ) VALUES (
    p_org,p_member,action,due_id,target,amount,action_date,method,p_action->>'reference',p_action->>'label',
    p_action->>'reason',p_actor,p_request,p_action
  ) RETURNING id INTO inserted;
  RETURN inserted;
END;
$$;

CREATE FUNCTION public.read_gym_member_fees(p_org uuid,p_member uuid,p_due_page integer,p_history_page integer)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = ''
AS $$
DECLARE result jsonb;
BEGIN
  IF p_due_page IS NULL OR p_history_page IS NULL OR p_due_page NOT BETWEEN 1 AND 10000 OR p_history_page NOT BETWEEN 1 AND 10000 THEN
    RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Invalid fee ledger page';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.organization_members WHERE organization_id=p_org AND id=p_member AND role='Member') THEN
    RAISE no_data_found;
  END IF;
  WITH dues AS MATERIALIZED (
    SELECT b.*,CASE WHEN b.voided THEN 0 ELSE b.amount_minor-b.paid_minor END outstanding
    FROM private.gym_fee_balances(p_org,p_member) b
  ), due_page AS (
    SELECT * FROM dues ORDER BY (outstanding>0) DESC,due_on,id LIMIT 20 OFFSET (p_due_page-1)*20
  ), history_page AS (
    SELECT e.id,e.kind,e.due_id,e.target_entry_id,e.amount_minor,e.entry_on,e.method,e.reference,e.label,e.reason,
      e.recorded_by,e.recorded_at,coalesce(nullif(p.full_name,''),p.email) actor_name, due.label due_label,
      EXISTS(SELECT 1 FROM public.gym_member_fee_entries r
             WHERE r.organization_id=p_org AND r.target_entry_id=e.id) replaced
    FROM public.gym_member_fee_entries e
    LEFT JOIN public.profiles p ON p.id=e.recorded_by
    LEFT JOIN public.gym_member_fee_entries due ON due.organization_id=e.organization_id AND due.id=e.due_id
    WHERE e.organization_id=p_org AND e.member_id=p_member
    ORDER BY e.recorded_at DESC,e.id DESC LIMIT 20 OFFSET (p_history_page-1)*20
  )
  SELECT jsonb_build_object(
    'currency','INR','outstandingMinor',coalesce((SELECT sum(outstanding) FROM dues),0),
    'paidMinor',coalesce((SELECT sum(paid_minor) FROM dues),0),
    'overdueMinor',coalesce((SELECT sum(outstanding) FROM dues WHERE due_on<(now() AT TIME ZONE 'Asia/Kolkata')::date),0),
    'dueCount',(SELECT count(*) FROM dues),
    'historyCount',(SELECT count(*) FROM public.gym_member_fee_entries WHERE organization_id=p_org AND member_id=p_member),
    'dues',coalesce((SELECT jsonb_agg(jsonb_build_object(
      'id',id,'label',label,'dueOn',due_on,'amountMinor',amount_minor,'paidMinor',paid_minor,'openMinor',outstanding,'voided',voided)
      ORDER BY (outstanding>0) DESC,due_on,id) FROM due_page),'[]'::jsonb),
    'history',coalesce((SELECT jsonb_agg(jsonb_build_object(
      'id',id,'kind',kind,'dueId',due_id,'targetId',target_entry_id,'amountMinor',amount_minor,'date',entry_on,'method',method,
      'reference',reference,'label',coalesce(label,due_label),'reason',reason,'actorId',recorded_by,'actorName',actor_name,
      'recordedAt',recorded_at,'replaced',replaced) ORDER BY recorded_at DESC,id DESC) FROM history_page),'[]'::jsonb)
  ) INTO result;
  RETURN result;
END;
$$;

CREATE FUNCTION public.read_gym_fee_overview(p_org uuid,p_page integer,p_search text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  result jsonb;
  today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
BEGIN
  IF p_page IS NULL OR p_page NOT BETWEEN 1 AND 10000 OR char_length(coalesce(p_search,''))>100 THEN
    RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Invalid fees overview page';
  END IF;
  WITH balances AS MATERIALIZED (
    SELECT b.member_id,sum(b.amount_minor-b.paid_minor) outstanding,
           sum(b.amount_minor-b.paid_minor) FILTER (WHERE b.due_on<today) overdue
    FROM private.gym_fee_balances(p_org,NULL) b WHERE NOT b.voided GROUP BY b.member_id
  ), roster AS MATERIALIZED (
    SELECT m.id,coalesce(d.name,nullif(p.full_name,''),'Member') name,m.status,d.renewal_date,
      coalesce(b.outstanding,0) outstanding,coalesce(b.overdue,0) overdue
    FROM public.organization_members m
    LEFT JOIN public.gym_member_details d ON d.organization_id=m.organization_id AND d.member_id=m.id
    LEFT JOIN public.profiles p ON p.id=m.user_id
    LEFT JOIN balances b ON b.member_id=m.id
    WHERE m.organization_id=p_org AND m.role='Member'
      AND (coalesce(p_search,'')='' OR strpos(lower(coalesce(d.name,nullif(p.full_name,''),'Member')),lower(p_search))>0)
  ), visible AS (
    SELECT * FROM roster ORDER BY overdue DESC,outstanding DESC,renewal_date NULLS LAST,name,id
    LIMIT 20 OFFSET (p_page-1)*20
  )
  SELECT jsonb_build_object('currency','INR','total',(SELECT count(*) FROM roster),
    'outstandingMinor',coalesce((SELECT sum(outstanding) FROM roster),0),
    'overdueMinor',coalesce((SELECT sum(overdue) FROM roster),0),
    'renewalsSoon',(SELECT count(*) FROM roster WHERE status='active' AND renewal_date BETWEEN today AND today+30),
    'members',coalesce((SELECT jsonb_agg(jsonb_build_object(
      'memberId',id,'name',name,'status',status,'renewalOn',renewal_date,'outstandingMinor',outstanding,'overdueMinor',overdue)
      ORDER BY overdue DESC,outstanding DESC,renewal_date NULLS LAST,name,id) FROM visible),'[]'::jsonb))
  INTO result;
  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION private.gym_fee_balances(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.gym_fee_balances(uuid,uuid) TO service_role;
REVOKE ALL ON FUNCTION public.record_gym_member_fee(uuid,uuid,uuid,uuid,jsonb),
  public.read_gym_member_fees(uuid,uuid,integer,integer),public.read_gym_fee_overview(uuid,integer,text)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.record_gym_member_fee(uuid,uuid,uuid,uuid,jsonb),
  public.read_gym_member_fees(uuid,uuid,integer,integer),public.read_gym_fee_overview(uuid,integer,text)
  TO service_role;
COMMIT;
