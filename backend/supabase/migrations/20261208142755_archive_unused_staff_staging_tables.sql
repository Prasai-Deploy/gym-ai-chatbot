-- Archive unused tables after the fresh STRIVA Staff staging migrations.
-- A table's grants, policies, indexes, and constraints travel with it.
DO $migration$
DECLARE
    archive_names constant text[] := ARRAY[
        'achievements',
        'activity_logs',
        'activity_tracking_state',
        'ai_agent_memories',
        'ai_chat_logs',
        'ai_conversations',
        'ai_memory',
        'ai_messages',
        'ai_tool_executions',
        'ai_usage_analytics',
        'allowed_users',
        'daily_fitness_stats',
        'daily_hydration_progress',
        'exercise_alternatives',
        'exercise_tags',
        'exercise_tags_map',
        'exercise_variations',
        'feature_usage',
        'meal_plans',
        'nutrition_logs',
        'organization_billing_accounts',
        'organization_invoices',
        'organization_payment_events',
        'organization_permissions',
        'organization_roles',
        'organization_settings',
        'payment_events',
        'progress_snapshots',
        'progress_statistics',
        'pt_assignments',
        'push_subscriptions',
        'recommendations',
        'user_achievements',
        'user_badges',
        'user_goals',
        'user_milestones',
        'user_notification_settings',
        'user_stats',
        'user_streaks',
        'water_goals',
        'weekly_progress',
        'workout_progress'
    ];
    archive_oids oid[] := ARRAY[]::oid[];
    table_name text;
    table_has_rows boolean;
BEGIN
    PERFORM pg_catalog.set_config('lock_timeout', '3s', true);

    -- Lock each table before checking it so a concurrent write cannot slip in.
    FOREACH table_name IN ARRAY archive_names LOOP
        EXECUTE format('LOCK TABLE public.%I IN ACCESS EXCLUSIVE MODE', table_name);
        EXECUTE format('SELECT EXISTS (SELECT FROM public.%I)', table_name)
            INTO table_has_rows;
        IF table_has_rows THEN
            RAISE EXCEPTION 'Cannot archive nonempty table public.%', table_name;
        END IF;
        archive_oids := array_append(archive_oids, to_regclass(format('public.%I', table_name))::oid);
    END LOOP;

    IF EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE contype = 'f'
          AND confrelid = ANY (archive_oids)
          AND conrelid <> ALL (archive_oids)
    ) OR EXISTS (
        SELECT 1
        FROM pg_depend AS dependency
        JOIN pg_class AS archived ON archived.oid = ANY (archive_oids)
        WHERE dependency.classid IN ('pg_proc'::regclass, 'pg_rewrite'::regclass)
          AND (
              (dependency.refclassid = 'pg_class'::regclass AND dependency.refobjid = archived.oid)
              OR (dependency.refclassid = 'pg_type'::regclass AND dependency.refobjid = archived.reltype)
          )
    ) OR EXISTS (
        SELECT 1
        FROM pg_proc AS routine
        JOIN pg_namespace AS routine_schema ON routine_schema.oid = routine.pronamespace
        CROSS JOIN unnest(archive_names) AS candidate(name)
        WHERE routine_schema.nspname IN ('public', 'private')
          AND routine.prokind IN ('f', 'p')
          AND routine.prosrc ~* (E'\\m' || candidate.name || E'\\M')
    ) OR EXISTS (
        SELECT 1
        FROM pg_publication_tables
        WHERE schemaname = 'public' AND tablename = ANY (archive_names)
    ) THEN
        RAISE EXCEPTION 'An application dependency still references a table selected for archival';
    END IF;

    CREATE SCHEMA striva_archive;
    REVOKE ALL ON SCHEMA striva_archive FROM PUBLIC, anon, authenticated, service_role;

    FOREACH table_name IN ARRAY archive_names LOOP
        EXECUTE format('ALTER TABLE public.%I SET SCHEMA striva_archive', table_name);
    END LOOP;

    PERFORM pg_notify('pgrst', 'reload schema');
END;
$migration$;
