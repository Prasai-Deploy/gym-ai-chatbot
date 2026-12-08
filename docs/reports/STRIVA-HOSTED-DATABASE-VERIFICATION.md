# STRIVA hosted database verification

**Status: prepared for review. Hosted staging and production remain unverified.**

## Operator procedure

1. Obtain authorization for the named environment and have a second operator confirm the Supabase project ref against the active Hosting deployment's backend and frontend configuration. Use an existing approved read-only credential through the team's normal secure connection method. Record the target alias, UTC collection time, deploy ID, database project ref and PostgreSQL major in restricted evidence. Keep passwords, keys, connection strings, raw function bodies, and member or financial records out of the evidence.
2. Collect the enabled Data API schemas from the same project dashboard. Compare the list with any database session/role settings emitted by the collector. The collector's SQL connection can see different settings from PostgREST. Use the dashboard as the source of API exposure and record disagreements. `public` exposure is a configuration decision. Keep `private` and `striva_archive` outside the API. [Supabase exposed schemas](https://supabase.com/kb/troubleshooting/postgrest-error-pgrst002-could-not-query-the-database-for-the-schema-cache-c396e9)
3. Review the SQL below, supply the authorized dashboard schema list as the psql variable `exposed_schemas`, then run with `psql -X -v ON_ERROR_STOP=1` after target approval. Use an empty list only if the dashboard confirms no API schemas. The script uses a repeatable-read, read-only transaction and catalogs. It calls no application RPC, changes no role, and reads no operational rows. If metadata access is denied, record the affected section as blocked. Have the existing authorized database operator supply the missing metadata.
4. Reconcile each result with the expected versions for the deployed revision below. Record the expected and actual values, evidence source, discrepancy, reviewer and disposition per object. Preserve the output in restricted evidence. Treat a missing or empty ledger as missing provenance. An object in a checkpoint or live catalog alone cannot establish when or how it was applied.
5. Before any later dynamic verification, get separate approval for a synthetic staging role matrix. Exercise existing Express routes in both authorized and denied role scopes, verify same-gym and foreign-gym cases, and verify only the reviewed backend path accesses service-only RPCs. Use isolated fixtures for workflow writes and concurrency. Keep production collection read-only.

## Dated migration comparison

| Version | Expected objects and review |
| --- | --- |
| `202612020001` | Directory reader and two scoped indexes. Compare the final reader body against its replacement in `20261207132952`. Its service-only ACL must persist across replacement. |
| `202612020002` | Plan catalog and plan periods, RLS and service-only plan-month RPC. Catalog allows service reads. Period writes are append-only. Verify constraints and browser table/column denials. |
| `20261207104902` | Gym membership helpers, restricted policies, private authorization helpers, trainer scoping and service-role attendance policy. Check current policy commands and applicable roles, including policies amended by later migrations. |
| `20261207132952` | Accountless member details/imports, composite gym/member relationships, link triggers, canonical check-in and assignment, roster, directory replacement and assigned-member helper. Verify indexes, constraints, trigger bindings and service-only operational grants. |
| `20261207144455` | Member fee ledger, constraints, indexes, RLS, balance helper, fee readers and append-only writer. Verify browser table/column denials and service read/insert with update, delete and truncate denied. |
| `20261207150609` | Scoped owner export routine. Compare tenant predicates in all four datasets and service-only ACL. |
| `20261208070000` | Fifteen guarded redundant-index pairs. If approved and recorded for the target, verify each removed name is absent and the retained index is valid, ready, live, unique and on the intended relation. Compare key order, opclass, collation, predicate and expressions from the source definition where available. A missing redundant index can predate the migration. Absence alone does not prove application. For tables moved by the approved archive, look up indexes by relation and schema. |
| `20261208075459` | Current member plans, composite tenant FK, RLS, locking access guard, read and revision-safe save with audit. Check both plan kinds and browser denial. |
| `20261208082427` | Platform list, creation and first-owner assignment. Compare the RPCs and the platform-only Express boundary. Check ownership and audit constraints. |
| `20261208122741` | Staff access, invite, acceptance and revocation RPCs, owner helper and restrictive trainer-invite policy. Check exact definer owners, private helper reachability, lock discipline and ACL. |
| `20261208142755` | Fresh staff staging archive only unless separately approved for another target. Compare all 42 names from `archive_names` to catalog location. Expect migration-specified tables in `striva_archive` on the approved staging target, API exposure disabled and schema USAGE denied to browser and service roles. Relation ACLs, indexes, constraints and policies move with the tables. Check dependencies, publications and previous-artifact compatibility. Confirm the original emptiness checks from approved execution records. |

The historical runner reads and writes `_migrations` and ends at `phase_13b_foreign_key_indexes.sql`. It is a migration executor. Keep it separate from this catalog procedure. Record a canonical ledger version and legacy filename once per history source. Review cross-ledger matches as corroboration or competing provenance, since they may describe the same run. Flag duplicate rows in the same history source, expected versions absent from the applicable history, unexpected versions, and inversions only when execution timestamps or an audited provider event sequence establish order. The standard Supabase version is a filename identifier. `run_at` values can tie because the legacy runner uses `NOW()` within a transaction. Keep ties, nulls and missing order as unknown. [Migration inventory](../../backend/supabase/migrations) · [Legacy runner](../../backend/scripts/apply_staging_migrations.js) · [Supabase migration history](https://supabase.com/docs/reference/cli/supabase-migration-list)

The checkpoint describes a schema-only restore through gym rollout Phase 3. The reviewed working-tree file has raw-byte SHA-256 `208e327b71d900437c334295f3ca6beedecb888b518b3ba93cf8c51d32cd4dc7`. Its body and ACLs are separate evidence from each forward migration. Capture a checkpoint provenance record only if the operator can tie its checksum and restore job to the named project. The actual local native and old restore grant checks are recorded in the Phase 0 baseline. [Checkpoint](../../backend/supabase/migrations/staff-staging/phase3-checkpoint.sql) · [Phase 0 baseline](STRIVA-PHASE-0-RELEASE-BASELINE.md)

## RPC access contract and findings

Use three separate role views. Anonymous clients should have zero operational RPC execution. Authenticated staff use Express with verified Auth and gym membership. Their browser SQL role should also have zero execution for service-only RPCs. The reviewed RLS helper functions have deliberately narrower authenticated access. The backend service role exercises the service-only routines. A service role can bypass RLS and invoker functions operate with the caller's privileges, so verify both the Express actor/tenant resolution and the database's row, actor and operation checks. [Tenant middleware](../../backend/src/middleware/tenant.middleware.ts) · [Supabase function privileges](https://supabase.com/docs/guides/database/functions)

| Routine with unexpected browser EXECUTE in the previous old local restore | Intended actor and in-body scope |
| --- | --- |
| `public.read_gym_member_directory(uuid, integer, integer, text, text, text)` | Owner or scoped platform Express route. Invoker with empty search path. Gym supplied by Express scopes membership, details, location and attendance. No independent caller identity check in the routine. |
| `public.read_gym_fee_overview(uuid, integer, text)` | Same owner/platform boundary. Invoker, gym-scoped balances and roster. No independent actor check. |
| `public.read_gym_member_fees(uuid, uuid, integer, integer)` | Same owner/platform boundary. Invoker, confirms same-gym member before scoped history and balances. |
| `public.record_gym_member_fee(uuid, uuid, uuid, uuid, jsonb)` | Same owner/platform boundary. Invoker, locks the gym membership; scopes targets, replay and balance checks. Validates actor presence and trusts the backend for actor identity. |
| `public.check_in_gym_member(uuid, uuid, uuid, uuid)` | Owner or scoped platform desk. Invoker, locks same-gym member, checks location, and checks recent active sessions. The existing duplicate window is 12 hours. Checkout uses a separate repository write scoped by gym, visit ID and active status. |
| `public.assign_gym_member_trainer(uuid, uuid, uuid, uuid)` | Owner or scoped platform. Invoker, locks same-gym member and verifies active same-gym trainer, retains inactive history. Actor authorization comes from Express. |
| `public.read_gym_trainer_roster(uuid, uuid)` | Owner/scoped platform or trainer reading their own roster through Express. Invoker, filters by supplied gym and trainer and active assignment, joins a same-gym member. The routine trusts Express to verify the trainer identity and role. |

**Four additional declarations in the checkpoint file.** Browser roles also have explicit EXECUTE declarations for `public.record_gym_plan_month(uuid, text, integer, date, uuid, uuid)`, `public.export_gym_pilot_rows(uuid, text, date, date)`, `public.import_gym_members(uuid, uuid, jsonb, boolean, text)`, and `public.save_gym_member(uuid, uuid, uuid, jsonb)`. These are findings from the checkpoint text. Their effective grants in the old restore were outside the previous seven-RPC measurement, and hosted effective grants remain unknown. The dated migrations specify service-only access for all four. Review export tenant predicates, onboarding member/location validation and import deduplication, and the platform actor/append-only rules for the plan-month writer. [Checkpoint ACLs](../../backend/supabase/migrations/staff-staging/phase3-checkpoint.sql#L8568)

**Additional guards and definer review.**

- Both public workout/diet plan RPCs are invoker and service-only. Their private access helper locks the same-gym member, then verifies direct ownership, active owner membership, or an active trainer with an active assignment to an active member. Save scopes the revision update by gym, member and plan kind and records an audit entry. Express binds the actor to the verified request. The public reads also acquire row locks, so the catalog collector does not call them. [Member plans migration](../../backend/supabase/migrations/20261208075459_phase4_gym_member_plans.sql)
- The public membership helpers and private definer predicates use an empty search path and qualified relation names. `is_org_member`, `is_org_manager` and the assigned-member helpers bind identity through `auth.uid()`. The platform predicate checks server-controlled `auth.users.raw_app_meta_data`. The management helper recognizes stored legacy roles that the current workspace excludes. Reconcile inherited ACLs, the full policy set and the intended role matrix before concluding browser access matches Express. Include trigger-bound `private.link_gym_member()` in owner/search-path review. [Gym access boundaries](../../backend/supabase/migrations/20261207104902_phase0_gym_access_boundaries.sql) · [Member onboarding](../../backend/supabase/migrations/20261207132952_phase1_member_onboarding.sql)
- The four trainer-staff RPCs are public definer functions with explicit service-only ACLs and empty search path. Read, invite and revoke call a same-gym active-owner membership guard with the actor supplied by Express. Accept binds the invitation to a verified, confirmed account email and rechecks the pending invitation under lock. Confirm the routine owner and its effective privileges and validate the actor binding at the Express entrypoints. The platform list/provision/first-owner routines are invoker and depend on the verified platform route for actor and global scope. [Staff access migration](../../backend/supabase/migrations/20261208122741_gym_owner_staff_access.sql) · [Platform administration](../../backend/supabase/migrations/20261208082427_phase6_platform_gym_administration.sql)

**Proposed remedy if hosted drift is confirmed.** Attach exact identities, owners, hashes, exposure and ACL paths to the finding. For an approved forward permission change, restore the reviewed service-only contract by removing only unintended operational execute grants from PUBLIC, direct browser roles and any proven inherited grant path, preserving the backend execution grant. Treat deliberate RLS helpers separately. Review table/column privileges and policy composition for each dependency. Compare default ACLs for the actual routine creator and require explicit permissions in future routine migrations. Avoid blanket schema revocations. After review and separate approval, repeat the catalog check and synthetic staging role matrix, confirm legitimate workflows and previous-artifact compatibility, and obtain security sign-off. [PostgreSQL privilege introspection](https://www.postgresql.org/docs/current/functions-info.html)

## Read-only catalog collector

The collector is provided for review. Supply the dashboard schema list with `-v exposed_schemas="<reviewed comma-separated schemas>"`. Use the same PostgreSQL major and the same collector search path when comparing deparsed hashes. Digests identify installed statements and predicates. Compare owners, settings, ACLs and policies as separate fields. Inspect the actual SQL privately if a digest differs.

```sql
\set ON_ERROR_STOP on
\pset pager off
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '15s';
SET LOCAL lock_timeout = '2s';
SET LOCAL search_path = pg_catalog;
SET LOCAL TIME ZONE 'UTC';

SELECT current_database() AS database_name, current_user AS audit_role,
       current_setting('server_version_num') AS pg_version,
       current_setting('transaction_read_only') AS read_only, now() AS collected_at;

SELECT EXISTS (
         SELECT 1 FROM pg_attribute
         WHERE attrelid = to_regclass('supabase_migrations.schema_migrations')
           AND attname = 'version' AND NOT attisdropped
       ) AS has_canonical,
       EXISTS (
         SELECT 1 FROM pg_attribute
         WHERE attrelid = to_regclass('public._migrations')
           AND attname = 'name' AND NOT attisdropped
       ) AS has_legacy
\gset

SELECT n.nspname, c.relname
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE c.relname IN ('schema_migrations', '_migrations') AND c.relkind IN ('r', 'p')
ORDER BY 1, 2;

\if :has_canonical
SELECT version::text AS migration_version, to_jsonb(m)->>'name' AS recorded_name,
       to_jsonb(m)->>'applied_at' AS recorded_applied_at,
       to_jsonb(m)->>'executed_at' AS recorded_executed_at
FROM supabase_migrations.schema_migrations m ORDER BY 1, 2;

WITH expected(version) AS (
  VALUES ('202612020001'), ('202612020002'), ('20261207104902'),
         ('20261207132952'), ('20261207144455'), ('20261207150609'),
         ('20261208070000'), ('20261208075459'), ('20261208082427'),
         ('20261208122741'), ('20261208142755')
), observed AS (
  SELECT version::text AS version, count(*) AS entries
  FROM supabase_migrations.schema_migrations GROUP BY 1
)
SELECT coalesce(e.version, o.version) AS version, coalesce(o.entries, 0) AS entries,
       CASE WHEN o.entries > 1 THEN 'duplicate'
            WHEN e.version IS NULL THEN 'outside dated manifest'
            WHEN o.version IS NULL THEN 'no canonical entry for dated source'
            ELSE 'recorded once' END AS comparison
FROM expected e FULL JOIN observed o USING (version)
ORDER BY 1;
\else
\echo Canonical ledger absent or incompatible. Applied order is unknown from this source.
\endif

\if :has_legacy
SELECT name::text AS recorded_name, to_jsonb(m)->>'run_at' AS recorded_run_at,
       to_jsonb(m)->>'id' AS recorded_id, count(*) OVER (PARTITION BY name) AS matching_rows
FROM public._migrations m ORDER BY recorded_run_at NULLS LAST, recorded_name;
\else
\echo Legacy ledger absent or incompatible. Check operator evidence for any alternate ledger.
\endif

SELECT current_setting('pgrst.db_schemas', true) AS session_api_schemas;
SELECT coalesce(d.datname, '(all databases)') AS db_scope,
       coalesce(r.rolname, '(all roles)') AS role_scope, setting
FROM pg_db_role_setting s
LEFT JOIN pg_database d ON d.oid = s.setdatabase
LEFT JOIN pg_roles r ON r.oid = s.setrole
CROSS JOIN LATERAL unnest(s.setconfig) AS settings(setting)
WHERE setting LIKE 'pgrst.db_schemas=%'
  AND (s.setdatabase = 0 OR d.datname = current_database())
ORDER BY 1, 2;

SELECT role_name, r.oid IS NOT NULL AS present
FROM unnest(ARRAY['anon','authenticated','service_role','authenticator']) AS expected(role_name)
LEFT JOIN pg_roles r ON r.rolname = role_name ORDER BY 1;

WITH RECURSIVE reachable(oid) AS (
  SELECT oid FROM pg_roles WHERE rolname IN ('anon','authenticated','service_role','authenticator')
  UNION SELECT m.roleid FROM pg_auth_members m JOIN reachable x ON x.oid = m.member
)
SELECT member.rolname AS member_role, granted.rolname AS granted_role,
       member.rolinherit, member.rolbypassrls, member.rolsuper,
       granted.rolbypassrls AS granted_bypassrls, granted.rolsuper AS granted_superuser,
       m.admin_option, to_jsonb(m)->>'inherit_option' AS inherit_option,
       to_jsonb(m)->>'set_option' AS set_option
FROM pg_auth_members m JOIN reachable x ON x.oid = m.member
JOIN pg_roles member ON member.oid = m.member
JOIN pg_roles granted ON granted.oid = m.roleid ORDER BY 1, 2;

SELECT r.rolname, n.nspname, has_schema_privilege(r.oid, n.oid, 'USAGE') AS schema_usage
FROM pg_roles r CROSS JOIN pg_namespace n
WHERE r.rolname IN ('anon','authenticated','service_role','authenticator')
  AND (n.nspname IN ('public','private','striva_archive')
       OR n.nspname IN (SELECT btrim(value) FROM unnest(string_to_array(:'exposed_schemas', ',')) s(value)))
ORDER BY 2, 1;

SELECT pg_get_userbyid(d.defaclrole) AS object_creator, coalesce(n.nspname, '(global)') AS schema_scope,
       d.defaclobjtype, CASE WHEN a.grantee = 0 THEN 'PUBLIC'
                            ELSE pg_get_userbyid(a.grantee)::text END AS grantee, a.privilege_type
FROM pg_default_acl d LEFT JOIN pg_namespace n ON n.oid = d.defaclnamespace
CROSS JOIN LATERAL aclexplode(d.defaclacl) a
WHERE d.defaclobjtype IN ('f','r')
  AND (d.defaclnamespace = 0 OR n.nspname IN ('public','private','striva_archive')
       OR n.nspname IN (SELECT btrim(value) FROM unnest(string_to_array(:'exposed_schemas', ',')) s(value)))
ORDER BY 1, 2, 3, 4, 5;

WITH routines AS (
  SELECT p.*, n.nspname AS schema_name
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE p.prokind IN ('f','p')
    AND (
      (n.nspname IN ('public','private') AND p.proname IN (
        'read_gym_member_directory','read_gym_fee_overview','read_gym_member_fees','record_gym_member_fee',
        'check_in_gym_member','assign_gym_member_trainer','read_gym_trainer_roster','read_gym_member_plans',
        'save_gym_member_plan','record_gym_plan_month','export_gym_pilot_rows','save_gym_member','import_gym_members',
        'read_platform_gyms','assign_platform_gym_owner','create_platform_gym','read_gym_staff_access',
        'invite_gym_trainer','accept_gym_trainer_invite','revoke_gym_trainer_access','is_org_member','is_org_manager',
        'can_read_gym_member','can_read_assigned_gym_member','is_gym_platform_admin','link_gym_member',
        'gym_fee_balances','gym_member_duplicate','member_name_key','require_gym_member_plan_access',
        'gym_member_plan_response','require_staff_access_owner'
      ))
      OR (p.prosecdef AND n.nspname IN (
        SELECT btrim(value) FROM unnest(string_to_array(:'exposed_schemas', ',')) s(value)
      ))
    )
)
SELECT f.schema_name, f.proname, oidvectortypes(f.proargtypes) AS input_types,
       pg_get_function_identity_arguments(f.oid) AS signature,
       encode(sha256(convert_to(pg_get_functiondef(f.oid), 'UTF8')), 'hex') AS definition_sha256,
       owner.rolname AS owner, owner.rolsuper AS owner_superuser, owner.rolbypassrls AS owner_bypassrls,
       CASE WHEN f.prosecdef THEN 'definer' ELSE 'invoker' END AS security_mode,
       (SELECT c FROM unnest(f.proconfig) AS cfg(c) WHERE c LIKE 'search_path=%') AS routine_search_path,
       (SELECT string_agg(CASE WHEN a.grantee = 0 THEN 'PUBLIC'
                         ELSE pg_get_userbyid(a.grantee)::text END, ', ' ORDER BY a.grantee)
        FROM aclexplode(coalesce(f.proacl, acldefault('f', f.proowner))) a
        WHERE a.privilege_type = 'EXECUTE') AS direct_execute_acl,
       r.rolname AS tested_role,
       has_function_privilege(r.oid, f.oid, 'EXECUTE') AS effective_execute,
       has_schema_privilege(r.oid, f.pronamespace, 'USAGE') AS schema_usage
FROM routines f JOIN pg_roles owner ON owner.oid = f.proowner
CROSS JOIN pg_roles r
WHERE r.rolname IN ('anon','authenticated','service_role')
ORDER BY 1, 2, 3, r.rolname;

WITH relations AS (
  SELECT c.*, n.nspname AS schema_name
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE c.relkind IN ('r','p','v','m','f')
    AND (n.nspname IN ('public','private','striva_archive')
         OR n.nspname IN (SELECT btrim(value) FROM unnest(string_to_array(:'exposed_schemas', ',')) s(value)))
)
SELECT c.schema_name, c.relname, c.relkind, pg_get_userbyid(c.relowner) AS owner,
       c.relrowsecurity, c.relforcerowsecurity,
       (SELECT cfg FROM unnest(c.reloptions) AS opt(cfg) WHERE cfg LIKE 'security_invoker=%') AS view_invoker,
       r.rolname, has_schema_privilege(r.oid,c.relnamespace,'USAGE') AS schema_usage,
       ARRAY(SELECT privilege FROM unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) q(privilege)
             WHERE has_table_privilege(r.oid,c.oid,privilege)) AS effective_table_privileges,
       ARRAY(SELECT a.attname || ':' || privilege
             FROM pg_attribute a
             CROSS JOIN unnest(ARRAY['SELECT','INSERT','UPDATE','REFERENCES']) q(privilege)
             WHERE a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
               AND has_column_privilege(r.oid,c.oid,a.attnum,privilege)
               AND NOT has_table_privilege(r.oid,c.oid,privilege)
             ORDER BY a.attname, privilege) AS column_only_privileges,
       ARRAY(SELECT a.privilege_type FROM aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a
             WHERE a.grantee = 0 ORDER BY a.privilege_type) AS public_table_acl
FROM relations c CROSS JOIN pg_roles r
WHERE r.rolname IN ('anon','authenticated','service_role')
ORDER BY 1, 2, r.rolname;

SELECT n.nspname, c.relname, p.polname, p.polpermissive, p.polcmd,
       ARRAY(SELECT CASE WHEN x.role = 0 THEN 'PUBLIC' ELSE pg_get_userbyid(x.role)::text END
             FROM unnest(p.polroles) x(role) ORDER BY 1) AS roles,
       encode(sha256(convert_to(pg_get_expr(p.polqual, p.polrelid), 'UTF8')), 'hex') AS using_sha256,
       encode(sha256(convert_to(pg_get_expr(p.polwithcheck, p.polrelid), 'UTF8')), 'hex') AS check_sha256
FROM pg_policy p JOIN pg_class c ON c.oid = p.polrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname IN ('public','private','striva_archive')
   OR n.nspname IN (SELECT btrim(value) FROM unnest(string_to_array(:'exposed_schemas', ',')) s(value))
ORDER BY 1, 2, 3;

SELECT n.nspname, c.relname, i.relname AS index_name, x.indisunique, x.indisvalid, x.indisready, x.indislive,
       encode(sha256(convert_to(pg_get_indexdef(i.oid), 'UTF8')), 'hex') AS definition_sha256
FROM pg_index x JOIN pg_class c ON c.oid = x.indrelid
JOIN pg_class i ON i.oid = x.indexrelid JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname IN ('public','striva_archive') ORDER BY 1, 2, 3;

SELECT n.nspname, c.relname, k.conname, k.contype, k.convalidated,
       encode(sha256(convert_to(pg_get_constraintdef(k.oid), 'UTF8')), 'hex') AS definition_sha256
FROM pg_constraint k JOIN pg_class c ON c.oid = k.conrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname IN ('public','striva_archive') ORDER BY 1, 2, 3;

SELECT n.nspname, c.relname, t.tgname, t.tgenabled, t.tgfoid::regprocedure::text AS handler
FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE NOT t.tgisinternal AND n.nspname IN ('public','striva_archive') ORDER BY 1, 2, 3;

SELECT schemaname, tablename, pubname
FROM pg_publication_tables WHERE schemaname = 'striva_archive'
ORDER BY 1, 2, 3;

SELECT source_schema.nspname AS referencing_schema, source.relname AS referencing_table,
       k.conname, target.relname AS archived_table
FROM pg_constraint k JOIN pg_class source ON source.oid = k.conrelid
JOIN pg_namespace source_schema ON source_schema.oid = source.relnamespace
JOIN pg_class target ON target.oid = k.confrelid
JOIN pg_namespace target_schema ON target_schema.oid = target.relnamespace
WHERE k.contype = 'f' AND target_schema.nspname = 'striva_archive'
  AND source_schema.nspname <> 'striva_archive'
ORDER BY 1, 2, 3;

SELECT c.relname AS archived_table, d.classid::regclass::text AS dependent_catalog,
       pg_describe_object(d.classid, d.objid, d.objsubid) AS dependent_object
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
JOIN pg_depend d ON (
  (d.refclassid = 'pg_class'::regclass AND d.refobjid = c.oid)
  OR (d.refclassid = 'pg_type'::regclass AND d.refobjid = c.reltype)
)
WHERE n.nspname = 'striva_archive' AND c.relkind IN ('r','p')
  AND d.classid IN ('pg_proc'::regclass, 'pg_rewrite'::regclass)
ORDER BY 1, 2, 3;

ROLLBACK;
```

For the comparison, flag any expected signature missing from a routine export and any unexpected overload. Compare direct ACL sources when effective privileges differ, including default ACLs for the actual object creator and inherited grants. Compare table and column privileges and permissive/restrictive policies together. Review predicates securely if their hashes differ. The index and relation exports let the reviewer match every named index pair and archive relation without reading live rows.

To check order, map reliable applied events to the 11 version IDs and sort by the provider's actual event sequence or strictly increasing UTC timestamps. Compare earlier/later pairs against the dated sequence after accounting for approved checkpoint adoption and target-specific applicability. An earlier event with a larger known version is an inversion to review. For equal or missing timestamps, record unknown order unless an audited sequence resolves it.

Check the archive dependency outputs alongside a restricted source review for runtime names and dynamic SQL. Textual references and application queries can exist without a PostgreSQL dependency record. Treat an archive schema outside the approved target or exposed through the API as drift.
