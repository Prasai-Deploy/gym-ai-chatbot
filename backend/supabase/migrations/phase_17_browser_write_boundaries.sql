-- Restrict browser writes while preserving existing reads and service access.
BEGIN;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'anon')
       OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'authenticated') THEN
        RAISE EXCEPTION 'Phase 17 requires the documented browser roles';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM (VALUES ('v2_workout_sessions', 'user_id', true),
                     ('exercise_sets', 'session_id', true),
                     ('ai_usage_analytics', 'user_id', true),
                     ('ai_usage_analytics', 'organization_id', false)) AS required(relation, column_name, required_not_null)
        WHERE NOT EXISTS (
            SELECT 1 FROM pg_catalog.pg_class AS c
            JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
            JOIN pg_catalog.pg_attribute AS a ON a.attrelid = c.oid
            WHERE n.nspname = 'public' AND c.relname = required.relation
              AND c.relkind = 'r' AND c.relrowsecurity
              AND a.attname = required.column_name AND a.attnum > 0 AND NOT a.attisdropped
              AND a.atttypid = 'pg_catalog.uuid'::pg_catalog.regtype
              AND a.attnotnull = required.required_not_null
        )
    ) OR NOT EXISTS (
        SELECT 1 FROM pg_catalog.pg_constraint AS fk
        JOIN pg_catalog.pg_attribute AS a ON a.attrelid = fk.conrelid AND a.attname = 'session_id'
        JOIN pg_catalog.pg_attribute AS target ON target.attrelid = fk.confrelid AND target.attname = 'id'
        WHERE fk.contype = 'f' AND fk.convalidated
          AND fk.conrelid = pg_catalog.to_regclass('public.exercise_sets')
          AND fk.confrelid = pg_catalog.to_regclass('public.v2_workout_sessions')
          AND fk.conkey = ARRAY[a.attnum] AND fk.confkey = ARRAY[target.attnum]
    ) THEN
        RAISE EXCEPTION 'Phase 17 requires the canonical workout and AI usage schema with RLS enabled';
    END IF;
END $$;

DROP POLICY IF EXISTS "Users insert own consumer AI usage analytics" ON public.ai_usage_analytics;
DROP POLICY IF EXISTS "Tenant AI usage analytics insert policy" ON public.ai_usage_analytics;

CREATE POLICY phase17_deny_browser_insert ON public.v2_workout_sessions
    AS RESTRICTIVE FOR INSERT TO anon, authenticated WITH CHECK (false);
CREATE POLICY phase17_deny_browser_update ON public.v2_workout_sessions
    AS RESTRICTIVE FOR UPDATE TO anon, authenticated USING (false) WITH CHECK (false);
CREATE POLICY phase17_deny_browser_delete ON public.v2_workout_sessions
    AS RESTRICTIVE FOR DELETE TO anon, authenticated USING (false);

CREATE POLICY phase17_deny_browser_insert ON public.exercise_sets
    AS RESTRICTIVE FOR INSERT TO anon, authenticated WITH CHECK (false);
CREATE POLICY phase17_deny_browser_update ON public.exercise_sets
    AS RESTRICTIVE FOR UPDATE TO anon, authenticated USING (false) WITH CHECK (false);
CREATE POLICY phase17_deny_browser_delete ON public.exercise_sets
    AS RESTRICTIVE FOR DELETE TO anon, authenticated USING (false);

CREATE POLICY phase17_deny_browser_insert ON public.ai_usage_analytics
    AS RESTRICTIVE FOR INSERT TO anon, authenticated WITH CHECK (false);
CREATE POLICY phase17_deny_browser_update ON public.ai_usage_analytics
    AS RESTRICTIVE FOR UPDATE TO anon, authenticated USING (false) WITH CHECK (false);
CREATE POLICY phase17_deny_browser_delete ON public.ai_usage_analytics
    AS RESTRICTIVE FOR DELETE TO anon, authenticated USING (false);

-- TRUNCATE does not use row policies. Check for any remaining inherited access.
REVOKE TRUNCATE ON public.v2_workout_sessions, public.exercise_sets, public.ai_usage_analytics FROM anon, authenticated;
DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM (VALUES ('anon'), ('authenticated')) AS browser(role_name)
        CROSS JOIN (VALUES ('public.v2_workout_sessions'), ('public.exercise_sets'),
                          ('public.ai_usage_analytics')) AS protected(relation)
        JOIN pg_catalog.pg_roles AS r ON r.rolname = browser.role_name
        JOIN pg_catalog.pg_class AS c ON c.oid = pg_catalog.to_regclass(protected.relation)
        WHERE r.rolsuper OR r.rolbypassrls OR pg_catalog.pg_has_role(r.oid, c.relowner, 'MEMBER')
           OR pg_catalog.has_table_privilege(r.oid, c.oid, 'TRUNCATE')
    ) THEN
        RAISE EXCEPTION 'Phase 17 detected elevated browser access requiring catalog review';
    END IF;
END $$;

COMMIT;
