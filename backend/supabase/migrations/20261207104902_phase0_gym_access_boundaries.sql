-- STRIVA V2 gym workspace authorization on the reviewed Supabase schema.
BEGIN;

-- These existing helpers resolve membership without recursing into membership RLS.
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_catalog.pg_roles
        WHERE rolname = current_user AND (rolsuper OR rolbypassrls)
    ) OR (
        SELECT count(*) FROM pg_catalog.pg_proc
        WHERE oid IN (
            'public.is_org_member(uuid)'::regprocedure,
            'public.is_org_manager(uuid)'::regprocedure
        ) AND prosecdef AND proowner = current_user::regrole
    ) <> 2 THEN
        RAISE EXCEPTION 'Expected the reviewed gym authorization routine ownership';
    END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.is_org_member(target_org_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.organizations AS o
        WHERE o.id = target_org_id AND o.owner_id = (SELECT auth.uid())
    ) OR EXISTS (
        SELECT 1 FROM public.organization_members AS m
        WHERE m.organization_id = target_org_id
          AND m.user_id = (SELECT auth.uid()) AND m.status = 'active'
    );
$$;

CREATE OR REPLACE FUNCTION public.is_org_manager(target_org_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.organizations AS o
        WHERE o.id = target_org_id AND o.owner_id = (SELECT auth.uid())
    ) OR EXISTS (
        SELECT 1 FROM public.organization_members AS m
        WHERE m.organization_id = target_org_id
          AND m.user_id = (SELECT auth.uid()) AND m.status = 'active'
          AND lower(btrim(m.role)) IN (
              'organization owner', 'gym owner', 'owner', 'gym manager', 'platform super admin'
          )
    );
$$;

REVOKE ALL ON FUNCTION public.is_org_member(uuid), public.is_org_manager(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_org_member(uuid), public.is_org_manager(uuid) TO authenticated, service_role;

CREATE SCHEMA IF NOT EXISTS private;

-- Resolves roster scope without reading either relation through its own RLS.
CREATE FUNCTION private.can_read_gym_member(gym_id uuid, member_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
    SELECT public.is_org_manager(gym_id) OR EXISTS (
        SELECT 1
        FROM public.organization_members AS staff
        JOIN public.trainer_member_assignments AS assignment
          ON assignment.organization_id = staff.organization_id
         AND assignment.trainer_user_id = staff.user_id
        JOIN public.organization_members AS member
          ON member.organization_id = assignment.organization_id
         AND member.user_id = assignment.member_user_id
        WHERE staff.organization_id = gym_id
          AND staff.user_id = (SELECT auth.uid()) AND staff.status = 'active'
          AND lower(btrim(staff.role)) = 'trainer'
          AND assignment.member_user_id = member_id AND assignment.status = 'active'
          AND lower(btrim(member.role)) = 'member'
    );
$$;

CREATE FUNCTION private.is_gym_platform_admin()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1 FROM auth.users AS u
        WHERE u.id = (SELECT auth.uid())
          AND u.raw_app_meta_data->>'role' = 'Platform Super Admin'
          AND lower(coalesce(u.email, '')) <> 'demo@sweatfix.com'
    );
$$;

REVOKE ALL ON FUNCTION private.can_read_gym_member(uuid, uuid), private.is_gym_platform_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.can_read_gym_member(uuid, uuid), private.is_gym_platform_admin() TO authenticated;

ALTER POLICY "Members view assigned organization" ON public.organizations TO authenticated;
ALTER POLICY "Owners update organization" ON public.organizations TO authenticated
    USING (
        owner_id = (SELECT auth.uid()) OR EXISTS (
            SELECT 1 FROM public.organization_members AS m
            WHERE m.organization_id = organizations.id AND m.user_id = (SELECT auth.uid())
              AND m.status = 'active'
              AND lower(btrim(m.role)) IN ('organization owner', 'gym owner', 'owner', 'platform super admin')
        )
    ) WITH CHECK (
        owner_id = (SELECT auth.uid()) OR EXISTS (
            SELECT 1 FROM public.organization_members AS m
            WHERE m.organization_id = organizations.id AND m.user_id = (SELECT auth.uid())
              AND m.status = 'active'
              AND lower(btrim(m.role)) IN ('organization owner', 'gym owner', 'owner', 'platform super admin')
        )
    );
ALTER POLICY "Members view tenant memberships" ON public.organization_members TO authenticated
    USING (
        (user_id = (SELECT auth.uid()) AND status = 'active')
        OR private.can_read_gym_member(organization_id, user_id)
    );

ALTER POLICY "View organization trainer assignments" ON public.trainer_member_assignments TO authenticated
    USING (
        trainer_user_id = (SELECT auth.uid()) AND status = 'active'
        AND private.can_read_gym_member(organization_id, member_user_id)
    );
ALTER POLICY "Manage organization trainer assignments" ON public.trainer_member_assignments TO authenticated
    USING (public.is_org_manager(organization_id)) WITH CHECK (public.is_org_manager(organization_id));
ALTER POLICY "Tenant attendance logs access policy" ON public.attendance_logs TO service_role;

ALTER POLICY "Managers view organization audit logs" ON public.organization_audit_logs TO authenticated
    USING (public.is_org_manager(organization_id));
ALTER POLICY "System insert audit logs" ON public.organization_audit_logs TO authenticated;
ALTER POLICY "Managers update organization branding" ON public.organization_branding TO authenticated
    USING (public.is_org_manager(organization_id)) WITH CHECK (public.is_org_manager(organization_id));
ALTER POLICY "Members view organization branding" ON public.organization_branding TO authenticated;
ALTER POLICY "Managers manage organization invitations" ON public.organization_invitations TO authenticated
    USING (public.is_org_manager(organization_id)) WITH CHECK (public.is_org_manager(organization_id));
ALTER POLICY "Staff view organization invitations" ON public.organization_invitations TO authenticated;
ALTER POLICY "Managers manage organization locations" ON public.organization_locations TO authenticated
    USING (public.is_org_manager(organization_id)) WITH CHECK (public.is_org_manager(organization_id));
ALTER POLICY "Members view organization locations" ON public.organization_locations TO authenticated;

-- Keep the existing owner-only policies narrower than management access.
ALTER POLICY "Owners update organization settings" ON public.organization_settings TO authenticated
    USING (
        EXISTS (SELECT 1 FROM public.organizations AS o
                WHERE o.id = organization_id AND o.owner_id = (SELECT auth.uid()))
        OR EXISTS (SELECT 1 FROM public.organization_members AS m
                   WHERE m.organization_id = organization_settings.organization_id
                     AND m.user_id = (SELECT auth.uid()) AND m.status = 'active'
                     AND lower(btrim(m.role)) IN ('organization owner', 'gym owner', 'owner', 'platform super admin'))
    );
ALTER POLICY "Staff view organization settings" ON public.organization_settings TO authenticated;
ALTER POLICY "Owners view organization billing account" ON public.organization_billing_accounts TO authenticated
    USING (
        EXISTS (SELECT 1 FROM public.organizations AS o
                WHERE o.id = organization_id AND o.owner_id = (SELECT auth.uid()))
        OR EXISTS (SELECT 1 FROM public.organization_members AS m
                   WHERE m.organization_id = organization_billing_accounts.organization_id
                     AND m.user_id = (SELECT auth.uid()) AND m.status = 'active'
                     AND lower(btrim(m.role)) IN ('organization owner', 'gym owner', 'owner', 'platform super admin'))
    );
ALTER POLICY "Owners view organization subscription" ON public.organization_subscriptions TO authenticated
    USING (
        EXISTS (SELECT 1 FROM public.organizations AS o
                WHERE o.id = organization_id AND o.owner_id = (SELECT auth.uid()))
        OR EXISTS (SELECT 1 FROM public.organization_members AS m
                   WHERE m.organization_id = organization_subscriptions.organization_id
                     AND m.user_id = (SELECT auth.uid()) AND m.status = 'active'
                     AND lower(btrim(m.role)) IN ('organization owner', 'gym owner', 'owner', 'platform super admin'))
    );
ALTER POLICY "Owners and managers view organization invoices" ON public.organization_invoices TO authenticated
    USING (public.is_org_manager(organization_id));
ALTER POLICY "Super admins view organization payment events" ON public.organization_payment_events TO authenticated
    USING ((SELECT private.is_gym_platform_admin()));

ALTER POLICY "Users mark notifications read for themselves" ON public.organization_notification_reads TO authenticated
    WITH CHECK (user_id = (SELECT auth.uid()) AND public.is_org_member(organization_id));
ALTER POLICY "Users view own notification read state" ON public.organization_notification_reads TO authenticated
    USING (user_id = (SELECT auth.uid()) AND public.is_org_member(organization_id));
ALTER POLICY "Authorized tenant members read organization notifications" ON public.organization_notifications TO authenticated
    USING (
        public.is_org_member(organization_id) AND (
            recipient_user_id = (SELECT auth.uid())
            OR EXISTS (SELECT 1 FROM public.organizations AS o
                       WHERE o.id = organization_id AND o.owner_id = (SELECT auth.uid()))
            OR EXISTS (
                SELECT 1 FROM public.organization_members AS m
                WHERE m.organization_id = organization_notifications.organization_id
                  AND m.user_id = (SELECT auth.uid()) AND m.status = 'active'
                  AND (
                      lower(btrim(m.role)) IN ('organization owner', 'gym owner', 'owner', 'platform super admin')
                      OR (type NOT LIKE 'billing_%' AND (
                          lower(btrim(m.role)) = 'gym manager'
                          OR m.role = organization_notifications.recipient_role
                      ))
                  )
            )
        )
    );
ALTER POLICY "Recipients update read state of organization notifications" ON public.organization_notifications TO authenticated
    USING (
        public.is_org_manager(organization_id)
        OR (recipient_user_id = (SELECT auth.uid()) AND public.is_org_member(organization_id))
    ) WITH CHECK (
        public.is_org_manager(organization_id)
        OR (recipient_user_id = (SELECT auth.uid()) AND public.is_org_member(organization_id))
    );

-- Retain personal rows while enforcing the staff boundary on historical gym rows.
ALTER POLICY "Users manage own consumer conversations" ON public.ai_conversations TO authenticated
    USING (user_id = (SELECT auth.uid()) AND organization_id IS NULL AND (scope = 'consumer' OR scope IS NULL))
    WITH CHECK (user_id = (SELECT auth.uid()) AND organization_id IS NULL AND (scope = 'consumer' OR scope IS NULL));
ALTER POLICY "Authorized staff manage organization advisor conversations" ON public.ai_conversations TO authenticated
    USING (
        user_id = (SELECT auth.uid()) AND organization_id IS NOT NULL AND scope = 'organization_advisor'
        AND (public.is_org_manager(organization_id) OR (SELECT private.is_gym_platform_admin()))
    ) WITH CHECK (
        user_id = (SELECT auth.uid()) AND organization_id IS NOT NULL AND scope = 'organization_advisor'
        AND (public.is_org_manager(organization_id) OR (SELECT private.is_gym_platform_admin()))
    );
ALTER POLICY v2_workout_plans_member_select ON public.v2_workout_plans
    USING (user_id = (SELECT auth.uid()) OR private.can_read_gym_member(organization_id, user_id));
ALTER POLICY v2_workout_sessions_member_select ON public.v2_workout_sessions
    USING (user_id = (SELECT auth.uid()) OR private.can_read_gym_member(organization_id, user_id));

DROP POLICY exercise_sets_session_scope ON public.exercise_sets;
CREATE POLICY exercise_sets_session_read ON public.exercise_sets FOR SELECT TO authenticated
    USING (EXISTS (SELECT 1 FROM public.v2_workout_sessions AS s WHERE s.id = session_id));
CREATE POLICY exercise_sets_own_session_manage ON public.exercise_sets FOR ALL TO authenticated
    USING (EXISTS (SELECT 1 FROM public.v2_workout_sessions AS s
                  WHERE s.id = session_id AND s.user_id = (SELECT auth.uid())))
    WITH CHECK (EXISTS (SELECT 1 FROM public.v2_workout_sessions AS s
                       WHERE s.id = session_id AND s.user_id = (SELECT auth.uid())));

COMMIT;
