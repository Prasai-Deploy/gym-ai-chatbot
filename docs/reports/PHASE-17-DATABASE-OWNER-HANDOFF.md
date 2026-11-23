# STRIVA V2 Phase 17 database owner handoff

Phase 17 is open pending a complete effective-policy review and isolated verification. The free submission build retires billing, inbound wearable webhooks, and the legacy workout set PATCH. The remaining organization change must enforce active membership at the database layer while preserving direct-owner access and personal fitness records.

## Read-only Supabase preflight on 21 November 2026

The connected dashboard identified the `gym-ai-chatbot` project on its `main` branch with no separate branch listed. Catalog queries returned PostgreSQL 17.6. The project’s isolation was not established. The queries inspected database metadata without reading application rows or applying migrations.

| Area | Observed result |
| --- | --- |
| Tenant authorization | `is_org_member(uuid)` and `is_org_manager(uuid)` allow membership-based access without checking `organization_members.status`. Both retain a direct-owner alternative. The policy scan found references to membership or these helpers on 18 relations, with direct membership checks on several of them. A complete review must still account for overlapping policies and indirect access through views or routines. |
| Browser writes | The three protected tables have RLS enabled and the expected UUID columns. The sets-to-sessions foreign key is validated. The catalog showed no Phase 17 restrictive write policies, and both AI usage `INSERT` policies the migration is intended to remove are installed. Browser roles have no observed RLS bypass or inherited `TRUNCATE` grant from an unrelated role on these tables. Direct `TRUNCATE` grants were observed and are addressed by the prepared migration. |
| Signup | `handle_new_user()` matches the guarded Phase 11 body and still writes subscriptions. The effective Auth administrator execute grant is present. The function has one enabled Auth signup trigger binding, and the browser roles cannot execute it directly. These are catalog preflight results. |
| Runtime baseline | The catalog did not contain `log_consumer_workout_set`, `complete_consumer_workout`, or `consume_consumer_ai_quota`. The application calls these routines. A compatible isolated baseline needs them before the normal workout and TRINETRA checks can pass. [Phase 16B migration](../../backend/supabase/migrations/phase_16b_core_mvp.sql) |

Use a confirmed isolated target with a reviewed Phase 16B-compatible baseline for native acceptance. The connected main branch was used for inspection only.

## Request for the database owner

Please provide a dated, schema-only catalog export for the database baseline that will be reproduced in the isolated test environment. Include the PostgreSQL version and applied migration identifiers for that baseline. Use a neutral environment label. Exclude connection details, credentials, JWTs, and table rows. If a definition must be redacted, identify the object and flag the redaction so its definition can be verified separately.

| Area | Export needed |
| --- | --- |
| Tenant helpers | `pg_proc` metadata and `pg_get_functiondef` for every installed overload of `public.is_org_member` and `public.is_org_manager`, plus any routine they or the effective tenant policies call to authorize access. Include each schema, identity signature, owner, security mode, configuration including `search_path`, and ACL. |
| Effective policies | `pg_policies` or equivalent `pg_policy` output for the app-exposed schemas and any referenced relations in other schemas. Include schema, table, policy name, command, permissive or restrictive mode, roles, `USING`, and `WITH CHECK`. Include all policies on affected tables so overlapping policies can be evaluated. Include definitions and security settings for views or callable RPCs that grant access to the same tenant data. |
| Tenant relations and roles | Relation ownership, RLS and FORCE RLS flags, membership status type and constraints, and the grants on `public.organization_members`, `public.organizations`, and the relations governed by the policies above. Include table and column privileges, function execute privileges, grants to `PUBLIC`, and the relevant `pg_roles` and `pg_auth_members` entries. Include `INHERIT`, `BYPASSRLS`, and superuser flags, membership options where supported, and effective role access for browser, service, and routine owner roles. |
| Signup | The `auth.users` insert trigger inventory, including `on_auth_user_created`, its enabled state, trigger definition, and bound function signature. Include the installed `public.handle_new_user()` definition, owner, configuration, and execute grants, along with definitions for any other enabled insert triggers or routines that write a subscription during signup. Include the schema of the affected profile and subscription relations. |
| Workout and AI | Schema, constraints, ownership, grants, and RLS metadata for `public.v2_workout_sessions`, `public.exercise_sets`, and `public.ai_usage_analytics`. Include the validated foreign key from `exercise_sets.session_id` to `v2_workout_sessions.id`, the known INSERT policy definitions if present, any effective `TRUNCATE` privileges, and the definitions and grants of `log_consumer_workout_set`, `complete_consumer_workout`, and `consume_consumer_ai_quota`. |

Return only the metadata and identify any unavailable entries. Older migration files and prior staging reports are reference material for reviewing the export.

### Collection commands for the database owner

Use an approved connection from your existing database administration environment. Export the application and Auth schemas without table data. Add a `--schema` argument for each other app-exposed schema or referenced schema that contains authorization dependencies. Keep ownership and privilege statements in the export.

```sh
pg_dump --schema-only --no-comments --schema=public --schema=auth --file=phase17-schema.sql
```

Run the following read-only queries in the same database. Include any additional schemas selected for the dump in the relation query. The role query selects authorization flags and omits password information.

```sql
SHOW server_version;

SELECT n.nspname AS schema_name, c.relname AS relation_name,
       pg_get_userbyid(c.relowner) AS owner_name,
       c.relrowsecurity AS rls_enabled, c.relforcerowsecurity AS force_rls
FROM pg_catalog.pg_class AS c
JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
WHERE n.nspname IN ('public', 'auth') AND c.relkind IN ('r', 'p')
ORDER BY n.nspname, c.relname;

SELECT rolname, rolinherit, rolbypassrls, rolsuper
FROM pg_catalog.pg_roles
ORDER BY rolname;

SELECT pg_get_userbyid(m.roleid) AS granted_role,
       pg_get_userbyid(m.member) AS member_role,
       pg_get_userbyid(m.grantor) AS grantor_role,
       to_jsonb(m) - 'roleid' - 'member' - 'grantor' AS membership_options
FROM pg_catalog.pg_auth_members AS m
ORDER BY granted_role, member_role, grantor_role;
```

Review the schema dump for embedded secrets before sharing it. Include the query results, the applied migration identifiers, and any entries from the request table that the dump omits. The dump is evidence for review and should be kept separate from the migrations to apply.

## Migration handoff

- **Organization membership.** Pending catalog review. The new additive migration will cover both helper-based and direct membership policies. It will abort if the installed grants, definitions, or policy inventory differ from the reviewed baseline. Preserve owner access and existing active role permissions while requiring active membership for membership-derived tenant access.
- **Browser writes.** [Phase 17 browser write boundaries](../../backend/supabase/migrations/phase_17_browser_write_boundaries.sql) is prepared and unapplied. Verify the expected RLS, columns, foreign key, roles, and effective privileges before applying it in the isolated database.
- **Signup.** [Phase 16E signup subscription removal](../../backend/supabase/migrations/phase_16e4b_signup_subscription_removal.sql) is prepared and unapplied. Apply it in the isolated database only if signup still creates subscriptions and the installed trigger matches the guarded predecessor. If signup already creates the required profiles without a subscription, record the passing behavior and skip the migration.

Use a disposable environment with the reviewed schema and synthetic accounts. Record the baseline and migration identifiers or checksums, the preflight result, and the outcome of each applicable migration. Stop on precondition failure and capture the specific mismatch for review. Use the relevant migrations from the reviewed baseline. Replaying the historical migration directory is outside this handoff.

## Isolated acceptance checks

| Check | Expected result |
| --- | --- |
| Tenant access | Across two synthetic organizations, eligible owners, managers, and members retain their documented permissions. A direct owner retains owner access where permitted. Non-owner suspended and inactive members are denied membership-derived tenant reads and writes, including after a previously active membership changes status. Unrelated accounts and anonymous requests are denied. Personal fitness access remains scoped to the account. |
| Workout writes | Browser roles cannot insert, update, delete, or truncate sessions and sets directly. Use a fresh connection and verify row state after each denied mutation. The signed-in owner of a workout session can start it, log a valid set, and complete it through the normal server paths. Wrong-user, locked-session, and completed-session mutations are denied. |
| TRINETRA accounting | Browser roles cannot insert, update, delete, or truncate trusted usage rows. The server can persist trusted usage and consume the configured quota. Consumer and organization memory remain isolated and organization reads require the exact authorized scope. |
| Signup | A fresh ordinary signup and a synthetic signup matching the configured demo identity each create one row in `profiles`, `v2_fitness_profiles`, `user_preferences`, and `member_settings`. Neither creates a subscription. Compare only synthetic fixture results. |
| Retired entry points | Consumer and organization billing routes return `410`. Inbound wearable webhooks remain disabled. The legacy workout set PATCH stays unavailable. No payment provider is needed for these checks. |

Return a dated sign-off with each scenario, the role and test environment label, expected and observed outcomes, and any skips with reasons. Phase 18 starts after the required native checks and the local checks pass. Production rollout is a separate decision.

## Local verification on 21 November 2026

- The focused backend suite passed 115 tests, including 51 free-submission route tests and the signup and browser-write SQL contract checks. The frontend suite passed 42 tests.
- The free-submission suite covers both organization billing aliases, legacy payment callbacks, administrative billing routes, retired financial exports, and authorized operational reports. It verifies the retired paths stop before storage or provider operations apart from the tenant checks on the shared report route.
- The workout repository test confirms the server supplies the named arguments expected by the Phase 16B set and completion RPCs. The mocked quota test checks `p_user_id` in both product configurations. The three RPC implementations still need isolated database verification.
- `npm run typecheck` passed for the active frontend and backend.
- Both production builds passed in a scratch directory. The frontend emitted 47 JavaScript bundles with no checkout code or Razorpay loader. The backend TypeScript build emitted `dist/server.js` and resolved path aliases.
- Local checks used network-disabled fixtures and synthetic build settings. The isolated target and its baseline are pending. The prepared migrations remain unapplied, and the organization membership migration awaits a complete effective-policy inventory.
