-- Phase 15A: Protect advisor conversations and the financial reporting boundary.
BEGIN;

-- Read the current server-managed role. A stale claim in a valid JWT cannot
-- keep administrator access after the Auth user has been demoted.
CREATE FUNCTION public.is_striva_platform_admin()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM auth.users AS u
        WHERE u.id = auth.uid()
          AND u.raw_app_meta_data->>'role' = 'Platform Super Admin'
          AND lower(coalesce(u.email, '')) <> 'demo@sweatfix.com'
    );
$$;

REVOKE ALL ON FUNCTION public.is_striva_platform_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_striva_platform_admin() TO authenticated;

CREATE FUNCTION public.has_organization_management_access(target_org_id uuid, allow_manager boolean)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM auth.users AS u
        JOIN public.organizations AS o ON o.id = target_org_id
        WHERE u.id = auth.uid()
          AND lower(coalesce(u.email, '')) <> 'demo@sweatfix.com'
          AND u.raw_app_meta_data->>'role' IS DISTINCT FROM 'Demo User'
          AND (
              public.is_striva_platform_admin()
              OR o.owner_id = u.id
              OR EXISTS (
                  SELECT 1
                  FROM public.organization_members AS m
                  WHERE m.organization_id = o.id
                    AND m.user_id = u.id
                    AND m.status = 'active'
                    AND (
                        lower(btrim(m.role)) IN ('organization owner', 'gym owner', 'owner')
                        OR (
                            allow_manager
                            AND lower(btrim(m.role)) IN ('gym manager', 'gym_manager', 'manager')
                        )
                    )
              )
          )
    );
$$;

REVOKE ALL ON FUNCTION public.has_organization_management_access(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_organization_management_access(uuid, boolean) TO authenticated;

-- Membership and invitation mutations go through the existing organization
-- service, where caller roles, role transitions and invitations are validated.
DROP POLICY IF EXISTS "Staff managers manage organization members" ON public.organization_members;
DROP POLICY IF EXISTS "Managers manage organization invitations" ON public.organization_invitations;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.organization_members, public.organization_invitations
    FROM PUBLIC, anon, authenticated;

-- Drop both historical conversation policies because permissive policies
-- combine with OR. Preserve legacy consumer rows with NULL scope and no tenant.
DROP POLICY IF EXISTS "Members manage own conversations" ON public.ai_conversations;
DROP POLICY IF EXISTS "Users manage own consumer conversations" ON public.ai_conversations;
DROP POLICY IF EXISTS "Authorized staff manage organization advisor conversations" ON public.ai_conversations;

CREATE POLICY "Users manage own consumer conversations" ON public.ai_conversations
    FOR ALL TO authenticated
    USING (user_id = auth.uid() AND organization_id IS NULL AND (scope = 'consumer' OR scope IS NULL))
    WITH CHECK (user_id = auth.uid() AND organization_id IS NULL AND (scope = 'consumer' OR scope IS NULL));

CREATE POLICY "Authorized staff manage organization advisor conversations" ON public.ai_conversations
    FOR ALL TO authenticated
    USING (
        user_id = auth.uid()
        AND scope = 'organization_advisor'
        AND public.has_organization_management_access(organization_id, true)
    )
    WITH CHECK (
        user_id = auth.uid()
        AND scope = 'organization_advisor'
        AND public.has_organization_management_access(organization_id, true)
    );

-- Preserve the conversation's scope, tenant and owner on updates. Message
-- access inherits the parent conversation policy via the existing RLS policy.
REVOKE UPDATE ON public.ai_conversations, public.ai_messages FROM PUBLIC, anon, authenticated;
GRANT UPDATE (title, status, ended_at, updated_at) ON public.ai_conversations TO authenticated;
GRANT UPDATE (content, tool_calls, tool_call_id) ON public.ai_messages TO authenticated;

DROP POLICY IF EXISTS "Owners view organization billing account" ON public.organization_billing_accounts;
CREATE POLICY "Owners view organization billing account" ON public.organization_billing_accounts
    FOR SELECT TO authenticated
    USING (public.has_organization_management_access(organization_id, false));

DROP POLICY IF EXISTS "Owners view organization subscription" ON public.organization_subscriptions;
CREATE POLICY "Owners view organization subscription" ON public.organization_subscriptions
    FOR SELECT TO authenticated
    USING (public.has_organization_management_access(organization_id, false));

DROP POLICY IF EXISTS "Owners and managers view organization invoices" ON public.organization_invoices;
CREATE POLICY "Owners and managers view organization invoices" ON public.organization_invoices
    FOR SELECT TO authenticated
    USING (public.has_organization_management_access(organization_id, true));

DROP POLICY IF EXISTS "Super admins view organization payment events" ON public.organization_payment_events;
CREATE POLICY "Super admins view organization payment events" ON public.organization_payment_events
    FOR SELECT TO authenticated
    USING ((SELECT public.is_striva_platform_admin()));

-- Expose only platform-level counts grouped by commercial state. The caller
-- must be an authenticated platform administrator and receives no user rows.
CREATE FUNCTION public.get_platform_subscription_counts()
RETURNS TABLE (tier text, "interval" text, status text, subscription_count bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
    IF NOT public.is_striva_platform_admin() THEN
        RAISE EXCEPTION 'Platform administrator access required' USING ERRCODE = '42501';
    END IF;

    RETURN QUERY
        SELECT s.tier::text, s.interval::text, s.status::text, count(*)
        FROM public.subscriptions AS s
        GROUP BY s.tier, s.interval, s.status;
END;
$$;

REVOKE ALL ON FUNCTION public.get_platform_subscription_counts() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_platform_subscription_counts() TO authenticated;

COMMIT;
