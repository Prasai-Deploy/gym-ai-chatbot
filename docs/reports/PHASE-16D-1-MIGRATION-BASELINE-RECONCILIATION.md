# STRIVA V2 — Phase 16D-1: Migration baseline reconciliation

Date: 19 November 2026 (Asia/Calcutta). Scope: static repository audit and this report only.

## 1. Executive verdict

**NO-GO for starting the actual disposable native Supabase validation setup at this checkpoint. NO-GO for unchanged full-history migration replay.** The history is sufficiently mapped to choose a baseline strategy, but it has not been reconciled into an approved, deterministic bootstrap artifact. Docker readiness also remains NO-GO under Phase 16D-0.1. A separately approved baseline preparation phase should come next; environment startup requires its own later decision.

There are **37 canonical SQL migrations**, **13 older/supplemental source SQL files**, and **9 existing ignored backup SQL artifacts** (three schema, three data, three Auth). The staging runner registers **19 of 37** canonical migrations and omits **18**, including every Phase 15 and Phase 16B migration. **No Phase 16A SQL migration exists**: its product-mode and billing-shutdown work is in application/configuration changes. No canonical 007 or Phase 4C file was found; gaps in numbering do not prove a missing applied migration.

The decisive conflicts are:

- Three workout execution representations share names: original UUID exercise-session sets, the root additive variant, and Phase 10B direct-session sets. They cannot all be applied unchanged to one schema.
- The 011 identity map uses supabase_uuid; Phase 9B and the later reset/identity contracts use profile_id. No migration converts between them.
- Legacy integer identity, workout and nutrition tables coexist with modern UUID tables; several migrations assume these prerequisites already exist or assume columns not created by their declared predecessors.
- Phase 9B embeds specific historical identity and hydration counts. An empty disposable database cannot satisfy it unchanged. Synthetic fixtures must not be invented solely to bypass those historical assertions.
- Existing baseline 25/26/28 schema backups explain several shapes, but are not approved restore inputs. Their ACL, Auth-trigger, ownership, schema-creation and catalogue omissions need reconciliation.

**Recommended direction:** a newly reviewed, schema-only canonical bootstrap representing an explicit pre-Phase-15 checkpoint, informed by the existing baseline-28 artifact and audited migration contracts. Follow that with a fixed incremental chain: Phase 13B → 15A → 15B → 15C1 → 15C2 → 16B, subject to all gates in section 7. The bootstrap has not been generated, and this is not an executable migration authorization.

No database validation, hosted-project inspection, provider validation or Supabase/PostgREST execution is claimed. No Docker/WSL/PostgreSQL/Supabase startup, database connection, SQL execution, package installation, application launch, build or test suite was performed.

## 2. Evidence and inventory conventions

Reviewed the canonical directory, all supplemental source SQL, the two migration runners, selected owning repositories/routes, existing schema-backup definitions and the Phase 16C, 16D-0 and 16D-0.1 reports. Phase 16A/16B source/evidence remains preserved; their compatibility-harness results are not native Supabase evidence.

Reference reports:

- [Phase 16C release readiness](PHASE-16C-RELEASE-READINESS.md).
- [Phase 16D-0 environment preparation](PHASE-16D-0-ENVIRONMENT-PREPARATION.md).
- [Phase 16D-0.1 tooling and Docker readiness](PHASE-16D-0.1-TOOLING-DOCKER-READINESS.md).
- [Phase 16B completion](PHASE-16B-CORE-MVP-COMPLETION.md).
- [Phase 16A product mode](PHASE-16A-MVP-PRODUCT-MODE.md).

Inventory identifiers below are **filename stems**, not asserted database-ledger versions. Filenames are the runner's tracking key. They mix numbered domain migrations and historical phase names; lexical sorting is not dependency sorting or a verified Supabase CLI execution manifest.

In Appendix A, “targeted tables” includes structural ALTER and RLS ENABLE targets; it does not imply every listed table receives a new column. CREATE-policy entries include the table because the same policy name can exist on multiple tables. Index lists are explicit CREATE INDEX statements; inline PK/UNIQUE indexes are part of the table definitions. Functions/triggers are definitions, not invocation evidence. ACL statements are listed verbatim without terminators as documentary text. No explicit ACL means that the script leaves effective access dependent on existing/default privileges and roles; it does not prove denial or safe access.

“Guarded” means names/existence are checked. It does not mean shape, grants, policy expressions, function ownership or data are reconciled. All migrations can acquire locks; “no deletion” below does not imply a zero-risk operation.

## 3. Schema conflict reconciliation

### 3.1 exercise_sets and workout relationships

| Representation | Session/plan relationship | Set representation | Disposition |
| --- | --- | --- | --- |
| 003 original workout engine | programs → program_versions → blocks → weeks → days; UUID workout_sessions.day_id references workout_days | exercise_sets.exercise_session_id → exercise_sessions → workout_sessions; enum status; no session_id/exercise_id pair on sets | Historical branch. Cannot serve Phase 16B RPCs. Retained programme API needs a separately reviewed catalogue/planning contract. |
| Root v2_additive_migration.sql | Same catalogue/programme model, but renames session table to v2_workout_sessions; day_id remains UUID FK | Same indirect exercise_session_id sets | Supplemental alternative, not a safe missing canonical migration. Conflicts with Phase 10B session columns and sets. |
| Legacy schema-postgres / tracker redesign | Integer workout_plans and workout_sessions; plan_id integer; status/start_time/end_time and completed_exercises JSON | Legacy workout_progress/logs; no modern set contract | Preserve/quarantine if retained. Do not bind to UUID session FK or assume modern state/started_at columns. |
| Phase 10B | UUID v2_workout_plans with JSON schedule; UUID v2_workout_sessions.plan_id → modern plan (SET NULL); day_id is a string, not a workout_days FK | exercise_sets.session_id → v2_workout_sessions (CASCADE), exercise_id → exercises (SET NULL), numeric values and textual status | **Canonical current Free MVP execution contract**, based on Phase 16B RPCs and V2WorkoutSessionRepository. Needs reviewed constraints/ACLs. |
| Existing baseline 25/26/28 schema artifacts | Contain Phase 10B-style modern plans/sessions alongside integer legacy plans/sessions | Direct session_id/exercise_id shape | Corroborates intended separation in an artifact; not evidence of current deployed schema or equivalent constraints. |

003 then 10B leaves exercise_sets in its older shape because CREATE TABLE IF NOT EXISTS skips it; subsequent direct-session indexes/policies fail. Reversing order makes 003's unguarded CREATE TABLE fail. The root additive variant also fails to convert its day_id UUID/indirect sets into the modern contract. **Reordering alone is insufficient.** A future baseline must select one execution representation and explicitly document any retained historical planning tables.

WorkoutProgramRepository still queries programs/program_versions and workout routes expose programme APIs. None of the three inspected schema-backup artifacts contains those programme/planning tables. A baseline assembled solely from an existing dump would therefore need an explicit retained-feature decision and reviewed supplemental definitions; silently dropping routes or inventing mock tables is unacceptable.

Phase 10B's partial unique active-session index requires existing data to be consistent. Its plan FK is not a composite ownership FK; direct authenticated writes must be tested for a user's session referencing another user's plan. Phase 16B locks owned sessions and validates planned set slots through RPCs, but there is no unique database constraint on (session_id, exercise_id, set_number), and direct DML still bypasses RPC-only serialization.

The exercise_sets_session_scope ALL policy has USING(owner OR organization member), with owner-only WITH CHECK. DELETE uses USING without a new-row WITH CHECK: organization peers may delete another member's sets if effective grants permit. Existing inactive membership behavior increases this risk. Carry the Phase 16C security findings into native tests and remediation; a baseline is not an implicit approval of those policies.

### 3.2 legacy_user_id_map and hydration

| Source | Map columns and relation | Hydration expectation | Result |
| --- | --- | --- | --- |
| 011 | legacy_integer_id PK, supabase_uuid FK to profiles; no FK to integer users or unique profile_id contract | water_logs.user_id compared directly with UUID auth.uid() | Incompatible with supplied integer hydration schema and later map users. |
| Phase 9B | legacy_integer_id PK/FK users ON DELETE RESTRICT; profile_id UUID UNIQUE/FK profiles CASCADE; email/verification/timestamps | Integer user_id becomes nullable; adds profile_id, amount_ml; compatibility trigger and owner-or-mapped-identity RLS | **Canonical current compatibility contract**, used by Phase 11 reset and current identity/hydration paths. Historical data assertions prevent generic fresh replay. |
| Existing schema backups | profile_id map shape; water_logs has integer user_id plus profile_id/amount_ml | Both legacy and UUID paths present | Useful static shape evidence; no identity mapping or records copied or restored. |

011 first causes Phase 9B indexes/policies to reference absent profile_id/email. Phase 9B first causes 011 policies to reference absent supabase_uuid, and 011 still assumes UUID water ownership. No safe unmodified combined order exists.

Phase 9B specifically verifies two mappings for IDs 148 and 151, at least 13 water rows, exactly 12 unmapped rows for ID 153 and one for ID 147. These are source literals, not queried user data in this audit. New native Auth fixtures should use new synthetic identities, without importing these users, email addresses, Google subjects or hydration records.

The water trigger fills missing identity/amount compatibility fields but does not reject every contradiction when both integer and UUID identities are supplied. The OR policy can make a contradictory row accessible through either identity. A future canonical bootstrap must document whether the compatibility behavior is reproduced for regression testing or corrected through a separately reviewed additive security migration. Do not silently “fix” it in a snapshot.

### 3.3 Identity and profile provisioning

- 001 creates UUID fitness_profiles; legacy SQL creates integer fitness_profiles. Phase 4A deliberately creates a distinct v2_fitness_profiles. **Current personal UUID identity is profiles + v2_fitness_profiles + user_preferences + member_settings**, linked to native auth.users.
- 001 uses a preferred_unit enum for user_preferences.unit_system; Phase 4A uses text. IF NOT EXISTS preserves whichever came first. Explicitly select/test the current preference contract.
- Signup function replacement sequence is 001 or 4A → 7B → 11. 001/4A have no pinned definer search path; 7B pins public; 11 pins pg_catalog,pg_temp and restricts execution. Applying an earlier phase afterward can undo hardening and provisioning behavior.
- 001 and 4A reuse update_fitness_profiles_modtime on different fitness tables. Phase 4A tests trigger names globally; the old trigger can cause the new table's timestamp trigger to be skipped.
- Phase 4A backfills profile/personal rows from Auth. Phase 7A backfills free subscriptions for profiles existing at that point. Phase 7B/11 provision subscriptions for new signups. Identity/backfill order therefore affects existing-account entitlements.
- Phase 11 replaces handle_new_user but does not create its Auth trigger. The inspected public schema dumps also contain **no trigger on auth.users**. A future native bootstrap needs an explicitly reviewed Auth-trigger attachment and real local signup tests.
- Phase 16B ensure_consumer_profile repairs four personal rows for an existing Auth UUID and preserves existing values. It does not create an Auth user, repair contradictory identities or guarantee a subscription row. Null email or unique-email collision can still fail.
- Phase 11 immediately clears the fallback organization ID for profiles without a corresponding membership row; it does not also check organization ownership in that UPDATE predicate. Review intended behavior for an owner without membership. The function definitions that contain reset DELETE statements do not delete anything merely by being created.

### 3.4 Exercise, progress and nutrition variants

002 and Phase 4B share twelve catalogue table names but have different exercise metadata and variation columns. 002 uses base_exercise_id/variation_exercise_id; 4B uses exercise_id/variation_id and modern is_verified/created_by metadata. The schema artifacts match 4B. Select the modern branch, then verify all repository fields/relationships and retained catalogue APIs. Guarded creation cannot merge the variants.

004/4D and 006/4F are largely original/guarded alternatives. They must not both be treated as independent mandatory schema creation passes. The progress snapshot contract uses snapshot_date; ProgressRepository orders some reads by recorded_at, which no reviewed creation branch supplies. This is a retained API contract gap, not evidence that a new column may be invented without review.

005 creates UUID daily nutrition_logs; Phase 4E omits it. The legacy nutrition scripts create integer per-food nutrition_logs, with date. 010 unconditionally indexes nutrition_logs(user_id,date), so either compatible legacy or original-domain nutrition must already exist. Canonical Phase 4E alone is insufficient. Root v2_additive_migration.sql instead creates daily aggregate v2_nutrition_logs, while Phase 10A expects individual meal rows with food_name, meal_type and macros. That is another IF NOT EXISTS collision; the current Free MVP contract is **Phase 10A meal rows plus the invoker summary view**.

Legacy table definitions for admins, memberships and assignment tables do exist in schema-postgres.sql. They are **missing from the canonical bootstrap chain**, rather than absent from the repository. Phase 12's SQL admin helpers validate against admins when created; its maintenance function and Phase 11's reset additionally need their referenced legacy tables at invocation. Legacy schema creation carries no complete canonical RLS/grant setup and cannot simply be imported to fill gaps.

### 3.5 Organization helpers, RLS and ownership

- 008 initially uses app.current_organization_id-based policies and fallback organization seed/defaults. 8B replaces selected policies with verified-user membership/owner checks. Unreplaced permissive policies must be inventoried in the final catalog.
- 8B membership backfill can overwrite role/location on conflict. Its recursive management policy motivates 9A. 8D adds a profile FK as well as the pre-existing Auth-user linkage, so historical members need corresponding profiles.
- 9A validates the actual is_org_manager owner, BYPASSRLS/superuser or matching table ownership, and FORCE RLS before replacing a policy. Its gate is specific to that helper, not all later definers.
- 8B, 011, 11 is_org_member definitions do not require active membership. 9A is_org_manager and several older organization/trainer/notification policies also omit status checks. Phase 15A adds a stronger active-membership management helper for its financial/advisor boundary; it does not replace every older helper or policy.
- Phase 15A reads server-managed auth.users.raw_app_meta_data for platform administration, revokes browser membership/invitation mutations, and narrows conversation/message UPDATE grants. Reapplying 8J or 9A afterward can restore older policy behavior.
- No canonical SQL was found assigning an explicit function owner with OWNER TO. CREATE OR REPLACE retains prior ownership and unrelated ACLs. Source search paths and ACL text alone cannot prove effective native execution rights.
- Native validation must inspect proowner, proacl, prosecdef, proconfig, role membership/BYPASSRLS, schema USAGE/CREATE, table owners/FORCE RLS, table/column/sequence grants, default ACLs, and all surviving permissive policies. Test via real anon/authenticated JWTs as well as service role.

Latest intended definer definitions are Phase 11 signup/reset/is_org_member, Phase 9A is_org_manager, Phase 9B water compatibility, three Phase 15A authorization/reporting functions, Phase 15C2 reversal/coverage functions and four Phase 16B consumer functions. Earlier get_auth_user_id belongs to the incompatible 011 branch. Phase 12 admin/maintenance/timestamp routines and Phase 15B/15C1 billing routines are invoker functions; Phase 15C2's checkout-end trigger is also invoker. The old snapshot-only rls_auto_enable event-trigger function has no canonical migration definition or inspected event-trigger attachment; investigate its provenance/necessity rather than reproducing it automatically.

### 3.6 AI quota and analytics contracts

The quota table/RPC first appears in Phase 16B. It depends on profiles, service-role ACLs and the migration executor's ability to create/own a definer that can read/write the table. Its hardcoded current source cap is 100 uses per user per rolling 24-hour window anchored at first consumption, enforced through one atomic upsert/row lock. It is not a UTC calendar-day quota. This audit changed no value.

The four Phase 16B RPCs revoke PUBLIC/anon/authenticated execution and grant service_role. Their user UUID is a server-supplied parameter, making effective ACLs and authenticated server identity handling essential. The quota profile FK has no ON DELETE CASCADE; account deletion needs an explicit retention/dependency decision.

009 adds ai_agent_memories and ai_usage_analytics, distinct from old ai_memory and ai_tool_executions. 12B relaxes organization_id only for usage analytics and adds owner SELECT/INSERT policies. It does not make consumer agent-memory persistence work without an organization, nor make self-inserted usage trustworthy for billing/cost controls. There is no evidence here of an alternative canonical ai_usage table: verify the actual application accounting sink rather than renaming it in a baseline.

The compatibility harness substitutes simplified identity/water/Auth infrastructure and does not prove the native signup trigger, real legacy-map compatibility, effective ACLs, PostgREST relationship/RPC discovery or multi-instance native behavior. Source-level row-lock logic needs concurrent native tests before an operational sufficiency claim.

## 4. Dependency graph and execution classification

Solid arrows below are confirmed source dependencies: foreign keys, referenced columns/functions, or later definitions requiring earlier objects. Dashed arrows are an inferred historical branch or a deliberate future checkpoint, not an established applied history. “X” relationships are conflicts, not sequencing instructions.

~~~mermaid
flowchart TD
    N["Native Supabase Auth, roles, supported PostgreSQL"] --> I1["001 original identity"]
    N --> I4["4A modern identity"]
    I1 --> E2["002 original catalogue"]
    I4 --> E4["4B modern catalogue"]
    E2 --> W3["003 original workout"]
    I1 --> P4["004 progress"]
    I4 --> P4D["4D progress alternative"]
    I1 --> G5["005 intelligence + UUID nutrition"]
    I4 --> G4E["4E intelligence alternative"]
    I1 --> A6["006 runtime"]
    I4 --> A4F["4F runtime alternative"]
    I4 --> O8["008 organization foundation"]
    O8 --> O8B["8B membership / owner"]
    O8B --> O8D["8D member FK / indexes"]
    O8B --> O8F["8F trainer assignments"]
    O8B --> O8H["8H organization billing"]
    O8B --> O8I["8I notifications"]
    O8I --> O8IR["8I-1 recipient reads"]
    O8B --> O8J["8J advisor conversation scope"]
    A4F --> O8J
    A6 --> O8J
    I4 --> B7A["7A consumer billing"]
    B7A --> B7B["7B trial / signup"]
    O8 --> U9["009 memory / usage"]
    O8 --> AT10["010 attendance / indexes"]
    B7A --> AT10
    G5 --> AT10
    G4E --> AT10
    L["Supplemental integer legacy prerequisites"] --> AT10
    O8B --> R9A["9A recursion helper gate"]
    L --> M9B["9B identity / water data-specific gate"]
    I4 --> M9B
    E4 --> W10B["10B modern workout"]
    O8B --> W10B
    I4 --> D10A["10A meal nutrition"]
    W10B --> C11["011 conflicting consolidation"]
    D10A --> C11
    AT10 --> C11
    L -. "assumed UUID legacy ownership / missing org column" .-> C11
    W10B --> H11["11 signup / default / reset hardening"]
    B7B --> H11
    M9B --> H11
    D10A --> H11
    L --> H12["12 legacy routine hardening"]
    U9 --> H12B["12B consumer usage"]
    O8D --> IX13["13B cross-domain FK indexes"]
    O8F --> IX13
    O8H --> IX13
    O8J --> IX13
    AT10 --> IX13
    W10B --> IX13
    U9 --> IX13
    B7A --> IX13
    O8J --> S15A["15A authorization"]
    O8H --> S15A
    B7A --> S15A
    B7B --> S15B["15B billing integrity"]
    S15B --> S15C1["15C1 RPC replacement"]
    S15C1 --> S15C2["15C2 reversals / coverage"]
    I4 --> M16B["16B core / quota RPCs"]
    W10B --> M16B
    M9B --> M16B
    IX13 -. "approved checkpoint order" .-> S15A
    S15A -. "approved checkpoint order" .-> S15B
    S15C2 -. "approved checkpoint order" .-> M16B
    W3 -. "X: incompatible exercise_sets" .-> W10B
    C11 -. "X: supabase_uuid vs profile_id" .-> M9B
~~~

Some graph arrows require the same contract, not that specific whole file: 4A can supply the timestamp helper to original progress/runtime branches; 005's nutrition prerequisite can instead be a reviewed legacy nutrition table. The proposed baseline will replace such historical branch choices with explicit postconditions. No arrow proves a ledger entry was executed.

Confirmed additional requirements:

| Consumer | Required prerequisite / manual gate |
| --- | --- |
| 001–006 | Native auth.users/auth.uid/auth.role and compatible UUID functions; unguarded initial names must be absent. |
| 002/4B; 004/4D; 006/4F | Choose a branch; verify shared object signatures before any reuse. |
| 011 | Legacy workout_plans.organization_id and UUID user ownership are assumed but not supplied by the reviewed legacy creation scripts; map shape conflicts with 9B. Exclude from blind replay. |
| 8D | No organization_members user_id missing a matching profiles.id. Global constraint-name guard must not hide a wrong-table constraint. |
| 8I-1 | Notifications parent exists first, despite lexical filename order. |
| 9A | Actual helper owner can bypass membership RLS; no unresolved recursive policy path. |
| 9B | Pre-existing integer users/water sequence and verified historical records/counts. Not satisfiable by an empty native stack as written. |
| 010 | Existing billing, recovery and nutrition index columns; optional workout branch requires state as well as tested started_at. |
| 10A | Correct meal-row table shape and invoker-view support in the chosen native PostgreSQL image. |
| 10B | Direct-session set shape; no duplicate active sessions; valid FKs and terminal-state contract. |
| 11 | Provisioning subscription columns/types; reset runtime modern and legacy shapes; intended default cleanup data predicate reviewed. |
| 12 | SQL admin helper's public.admins at creation; invoker grants/RLS and runtime maintenance prerequisites. |
| 13B | All 16 index target relations/columns, including both billing domains, must exist. |
| 15B | Provider identifiers unique, periods/checks valid; correct enum types; service invoker privileges preserved. |
| 15C1 | Old nine-argument function exists and can be dropped; consumers adopt eleven arguments; historical event rewrite accepted. |
| 15C2 | Unique invoice payment reference, event ledger, checkout and termination fields; function-owner privileges; no duplicate existing names. |
| 16B | Compatible profile/session/set/water contracts; snapshot/target existing columns constrained correctly; quotas/definers/ACLs verified. |

**Explicit transaction boundaries:** only 15A, 15B, 15C1, 15C2 and 16B contain executable top-level BEGIN/COMMIT pairs. The other 32 canonical files do not. BEGIN inside PL/pgSQL or DO bodies is not a transaction boundary; transaction examples inside comments are not executed. No executable top-level ROLLBACK was found. Indexes in these sources are ordinary, not CONCURRENTLY.

**Replay classification:** 001–006 and 011 are not generic repeatable migrations. Several later files combine guarded tables/indexes with unguarded policies (009, 8B, 8F, 8H, 8J). Phase 15 is intentionally one-time, unguarded structural evolution. Phase 9B has nonportable record assertions. Other guarded migrations still require shape/grant/owner verification. No “rerun everything” procedure is safe.

## 5. Migration runner review

Owning source: backend/scripts/apply_staging_migrations.js. Read only; never invoked or imported.

### 5.1 Registered execution order (19 files)

1. 008_multi_tenant_saas_foundation.sql
2. phase_8b_organization_staff_foundation.sql
3. phase_8d_member_management.sql
4. phase_8f_trainer_assignments.sql
5. phase_8h_organization_billing.sql
6. phase_8i_organization_notifications.sql
7. phase_8i_1_recipient_read_state.sql
8. phase_8j_b2b_trinetra.sql
9. 009_ai_memory_and_usage.sql
10. 010_analytics_and_attendance.sql
11. phase_7b_trial_foundation.sql
12. phase_9a_rls_recursion_fix.sql
13. phase_9b_legacy_identity_bridge.sql
14. phase_10a_nutrition_core_schema.sql
15. phase_10b_workout_core_schema.sql
16. phase_11_prelaunch_hardening.sql
17. phase_12_legacy_routine_hardening.sql
18. phase_12b_consumer_analytics_persistence.sql
19. phase_13b_foreign_key_indexes.sql

Omitted (18): 001, 002, 003, 004, 005, 006, 011; Phase 4A, 4B, 4D, 4E, 4F; Phase 7A; Phase 15A, 15B, 15C1, 15C2; Phase 16B. Filenames are expanded in Appendix A.

This is an additive staging list, not an empty-database bootstrap. Its 8J assumes AI runtime already exists; 010 assumes billing/nutrition/recovery; 7B assumes 7A and modern identity; 9B assumes historical data. Target-file mode selects one registered name without checking dependencies.

### 5.2 Target and transaction model

The target guard requires a configured 20-character staging reference, exact hosted db.<reference>.supabase.co hostname, postgres/postgresql scheme, no query/fragment, and a distinct configured production reference. TLS certificate validation is enabled. This is useful hosted-target restriction, but **rejects a loopback native target** and does not make a hosted connection acceptable for this task. It does not independently pin the database name, login or port. run() loads backend/.env. Do not run it for the lab or weaken its hosted guard to repurpose it.

The implementation wraps the **entire selected list** in one client BEGIN/COMMIT and transaction advisory lock 746291048201582, despite historical comments describing per-file transactions. Each file's SQL and its _migrations insertion normally share that outer transaction.

None of the currently registered 19 files has executable top-level transaction boundaries, so the present list does not itself demonstrate an inner-COMMIT problem. **Appending the omitted Phase 15/16B files unchanged would create that problem:** inner BEGIN is not a nested independent transaction; an inner COMMIT ends the outer transaction, commits preceding work and releases the transaction-level advisory lock before that file's separate ledger insertion. Later work may run without the intended outer transaction. A disconnect between SQL commit and ledger write can leave applied DDL unrecorded. A subsequent ROLLBACK cannot undo a prior commit. Do not fix this by deleting migration transaction statements or changing existing files during this phase.

A future isolated orchestrator must adopt one documented transaction owner: file-owned transactions for the five existing files with a safe ledger protocol, or approved lab-only wrappers derived from hash-pinned sources with equivalence review. A session-scoped serialization lock and explicit pending/applied state/checksum plus postconditions are possible design elements; details require review and crash/retry rehearsal. Do not claim exact-once application from a filename insertion outside a file-owned commit.

### 5.3 Tracking, interruption and retry

- _migrations must already exist; the runner does not create it. Its name is unqualified and resolves via session search_path. It stores only name/run_at, with no source digest, schema fingerprint, expected predecessor or native Supabase ledger reconciliation.
- A named entry proves neither current file contents nor current catalog. Existing file edits can be skipped indefinitely. Baseline-number comments and filenames are not reliable record counts.
- The existing-name set is loaded once. The present registration list has no duplicates, but a future duplicate name in one list would not be caught by updating that set after application.
- Without inner transactions, a pre-COMMIT failure or connection loss should roll back the current outer transaction and its ledger writes; this remains an untested static expectation. A lost acknowledgement during COMMIT still requires catalog/ledger reconciliation before retry.
- After COMMIT, the runner performs information_schema inspection. That read can fail after successful commit; catch still attempts ROLLBACK and prints “Transaction rolled back safely.” This message is not reliable evidence of rollback.
- Advisory locking coordinates only clients using that same lock. It does not exclude a CLI/manual migration through another mechanism. There are no explicit lock/statement timeout or applied-schema postcondition gates.
- The separate legacy/migrations/run_migration.js does create _migrations with a filename primary key. It applies SQL and inserts tracking in separate pool.query calls, has no migration lock/checksums, reads ambient .env, may default to port 5432 and disables TLS validation for matching hosted URLs. It auto-runs on import. This is a source for the ledger shape, not proof it was used; never run/import it here.

## 6. Baseline strategy comparison

| Strategy | Benefit | Blocking risks/prerequisites | Assessment |
| --- | --- | --- | --- |
| Fresh full-history replay | Would exercise every historical transition if coherent | Colliding sets/maps/profiles/nutrition; nonportable 9B assertions; omitted legacy prerequisites; wrong lexical order; unguarded duplicates; no single branch manifest | **Reject unchanged replay.** Requires new reviewed reconciliation work; ordering alone cannot repair it. |
| Validated baseline plus additive migrations | Explicit starting contract; small deterministic incremental chain; can test upgrade semantics and synthetic old records | Author/review one schema-only bootstrap with canonical identity/ownership/legacy boundaries; prove constraints, ACLs, Auth trigger and required APIs; publish hashes/postconditions; no pre-populated historical ledger claims | **Preferred.** Use a pre-15 checkpoint including 12B; then 13B and the exact Phase 15/16B chain. |
| Generated schema snapshot plus verified incrementals | Can describe a coherent checkpoint and reduce replay ambiguity | Provenance and schema-only scope; exclude Auth/data/secrets; audit owners/default ACLs/extensions/public schema; avoid blindly inheriting permissive policies; repair missing trigger and catalogue contracts; native replay/diff required | **Possible input to preferred strategy**, not an automatic safe restore. No snapshot generated in this phase. |

### 6.1 Existing backup artifacts: what they establish

Three existing schema artifacts under scratch/backups were statically scanned; their associated Auth/data file content was not inspected or printed. All nine files were hashed for preservation only. These files are ignored by Git and are outside the canonical migrations directory.

| Artifact | Static observations | Consequence |
| --- | --- | --- |
| striva_staging_baseline_25_schema.sql | 99 CREATE TABLE statements, 85 CREATE POLICY statements, 434 GRANT statements and 24 ALTER DEFAULT PRIVILEGES statements; no explicit object OWNER TO found | Broad ACL/default privilege inheritance needs explicit security review. Filename “25” does not prove applied ledger contents. |
| striva_staging_baseline_26_schema.sql | 99 tables, 85 policies, no GRANT or ALTER DEFAULT PRIVILEGES statements; unpinned old admin/timestamp/maintenance function definitions remain | Cannot infer equivalent effective access or later hardening from the table list. |
| striva_staging_baseline_28_schema.sql | 99 tables, 87 policies, no GRANT or ALTER DEFAULT PRIVILEGES statements; admin/timestamp/maintenance definitions show Phase 12-style hardening; consumer usage policies present | Best candidate structural evidence for a pre-15 checkpoint, subject to full diff/review and explicit ACL reconstruction. |

All three contain CREATE SCHEMA public and no Auth signup trigger attachment. The 26/28 dumps also contain psql restrict/unrestrict directives; they cannot simply be sent as a pg client SQL string. No explicit object-owner assignments were found in these artifacts. Native roles/owners/default ACLs must therefore be deliberately established and validated; absence of GRANT statements does not prove safe denial under native default privileges.

All three match the modern variation columns, text preferences, direct-session sets and profile_id mapping; all retain integer legacy tables. None contains the retained programs/program_versions planning model. None is an approved current schema snapshot or an attestation about a shared database. The snapshot-only rls_auto_enable function has no matching canonical source and must not be blindly promoted.

Do not copy these original backups into the lab, restore their Auth/data partners, or reuse their identities. The Phase 16D-0 allowlist excludes backups and data clusters from the application snapshot. Any future baseline must be a newly reviewed canonical schema artifact with synthetic fixtures created separately.

## 7. Deterministic future preparation and execution plan

This is a sequence of approval gates and expected inputs, **not commands executed in this phase**. The current repository does not yet supply approved B0/B1 artifacts below.

### 7.1 Prepare and approve the baseline while Docker stays stopped

1. Name a database/security reviewer and approve a new canonical baseline artifact, its checkpoint and retained-feature scope. Preserve all historical SQL bytes and evidence. Do not edit, rename or mark historical files applied to make tooling pass.
2. Define **B0** as the pinned native Supabase image/CLI-generated platform prerequisite manifest: native Auth schema/functions/roles, supported PostgreSQL version, extensions and role/owner expectations. Do not mock native Auth or create substitute roles to satisfy tests.
3. Author **B1**, a new schema-only canonical bootstrap representing the chosen pre-15 contract through Phase 12B. Its filename/hash and full object/ACL manifest are mandatory review outputs. Use the existing baseline-28 schema only as evidence. Exclude CREATE SCHEMA public conflicts, psql-only control directives, historical data/identities, copied grants of uncertain origin, hosted extensions/endpoints and unreviewed event-trigger behavior.
4. Explicitly resolve B1 contracts: modern identity/text preferences; 4B catalogue; necessary programme APIs; 10B execution; 10A meals/invoker view; progress snapshot API mismatch; both billing foundations; organization/notifications/read receipts; native Auth trigger/latest signup body; legacy map/water/sequence; any required integer legacy reset/admin/maintenance objects. No stubs, fake successful functions or silently omitted API dependencies.
5. Review B1 RLS/grants/function ownership and compare against all historical effects. Decide how pre-existing Phase 16C security findings will be represented and fixed in separately reviewed additive migrations. Do not quietly encode security or product changes into an unexplained generated dump.
6. Give each historical file a manifest disposition: represented-by-B1, historical alternative excluded, data-specific migration represented by reviewed schema contract, or pending incremental. Do not insert fabricated per-file rows in _migrations or Supabase's migration ledger. Maintain a separate provenance map between the one B1 checkpoint and its reviewed sources.
7. Generate a deterministic catalog expectation and hash manifest for B1 plus the increments below. Record exact owner/ACL/index/constraint signatures, not only names. Approve a lab-only executor design that handles migration-owned transactions and tracking crash windows. No existing runner changes are authorized by this report.

### 7.2 Separately approve environment readiness and setup

8. Resolve Phase 16D-0.1 Docker restart-risk decision and resource gate. The user previously selected keeping Docker stopped; this audit does not revoke that decision. No engine or WSL start is authorized.
9. Recheck memory/disk headroom and all proposed ports 46310–46330 without database connections. Verify the local Linux context, loopback-only bindings, unique lab project/run identity, lab working directory and run-owned cleanup list only after separate engine-start approval.
10. Verify pinned portable tools by absolute path from the Phase 16D-0.1 lab; preserve system Node/npm/global PATH. Establish a reviewed local launcher with process-only synthetic credentials/loopback URLs, no hosted fallbacks and no source .env loading. Disable external email/Google/Groq/Razorpay operations; capture local email only. Do not copy repository credentials, backups or browser sessions.
11. Only with explicit setup approval, create/start the disposable native stack. Record image digests, resolved configuration, listeners and network isolation. Attest fresh native Auth state and absent STRIVA schema via that isolated target only.

### 7.3 Apply the approved manifest locally, after a separate migration-execution approval

| Order | Input | Must pass before advancing |
| --- | --- | --- |
| B0 | Fresh native platform prerequisites | Identity/role/version/network manifest matches; no shared credentials/URLs or copied records. |
| B1 | Newly reviewed canonical bootstrap (not yet authored) | Full object/constraint/index/trigger/RLS/grant/owner comparison; native signup attachment and retained API contracts. Hash is mandatory. |
| I1 | phase_13b_foreign_key_indexes.sql | All 16 targets exist; exact index expressions/predicates verified; no assumption from IF NOT EXISTS. |
| I2 | phase_15a_authorization_security.sql | Advisor/financial policies, browser mutation revocations and function ACL/ownership tests. |
| I3 | phase_15b_consumer_billing_integrity.sql | Checkout/RPC schema, service-only invoker execution, uniqueness/period constraints and synthetic event ledger behavior. |
| I4 | phase_15c1_billing_state_corrections.sql | Nine-argument RPC absent; eleven-argument RPC correct; synthetic event rewrite/cancellation ordering checked. |
| I5 | phase_15c2_consumer_reversal_policy.sql | Reversal audit/cutoff structures, service write boundary and authenticated paid_coverage authorization. |
| I6 | phase_16b_core_mvp.sql | Snapshot/targets/quota constraints, service-only RPCs, native PostgREST discovery and concurrency/ownership tests. |
| I7 | Any separately reviewed remediation migrations | Individually approved canonical artifacts, pinned hashes and acceptance criteria. None authored or implicitly authorized here. |

For each internal-transaction file, use the approved file-transaction/ledger protocol; never surround the whole chain with a misleading “nested” BEGIN/COMMIT. Capture pending/applied status, checksum, failure code and catalog postconditions, then stop at the first unexpected result. Recreate only the run-owned disposable database on unreconciled partial state after review; do not repair by altering historical ledger rows or running against port 5432.

### 7.4 Native validation acceptance sequence

1. Inspect catalog constraints/index definitions, FK actions, trigger attachment, enum values, schemas, RLS/FORCE RLS, every surviving policy, owners, ACLs/default ACLs and function paths/signatures. Confirm old conflicting columns/functions/policies are absent or explicitly retained and isolated.
2. Create fresh synthetic users through **native local Auth**. Test signup/profile/subscription provisioning, existing-account login, missing-row repair and local reset-mail handling. Google remains disabled; provider behavior is a separate phase.
3. Use native anon/authenticated/service tokens against local PostgREST, not only direct SQL impersonation. Test RPC overload discovery, composite return types, summary-view security_invoker, relationship embedding and status/error semantics. Never log tokens.
4. Exercise cross-user owner boundaries for profiles/preferences, plans/sessions/sets, nutrition/water, conversations/messages/tool audit and usage. Test direct table writes as well as backend endpoints. Test owner-without-member, inactive memberships, demoted platform admin, role changes, cross-organization references and contradictory water identity.
5. Test quota count/window boundaries, concurrent consumers across at least two application instances, retries/failures and service-only invocation. Record actual local usage accounting behavior with network-disabled/test provider boundaries; no real AI/email/payment call is needed.
6. Test synthetic older plan JSON shapes, indirect-format exclusion/conversion decision, snapshot-free sessions, duplicate active sessions/set slots, numeric precision retries, deleted exercises, weekly/lifetime history, nutrition view rollups, hydration and profile targets.
7. Validate billing DDL/RPC state transitions with local synthetic event fixtures only. No Razorpay API call or payment operation. Test crash-before/after-commit and tracking reconciliation with the approved executor.
8. Run the approved isolated consumer/browser acceptance checks, including conversation persistence/tools, mobile layouts and error states. Preserve failures and final schema diff. A harness pass is not a substitute for these native checks.
9. Clean up only the exact run-owned resources after approval and retain redacted evidence. Do not stop/remove unrelated workloads or use global prune/reset operations.

## 8. Blockers and unresolved assumptions

| Priority | Blocker / assumption | Required closure |
| --- | --- | --- |
| P0 | No approved coherent bootstrap; colliding history and record-specific 9B | Review/approve B1 and source-to-checkpoint disposition manifest. |
| P0 | Docker remains stopped; restart-risk and memory gate unresolved | Separate owner decision and successful permitted readiness checks. Prior report's resource readings must be refreshed, not treated as current measurements. |
| P0 | Native Auth/PostgREST/owners/ACLs untested | Execute only the separately approved isolated plan and retain catalog/API evidence. |
| P0 | Existing cross-user/inactive-member/direct-write policy risks | Native regression tests and reviewed additive remediation before release-readiness approval. |
| P1 | Existing backup provenance and ACL differences | Verify structural diffs and explicitly specify baseline grants/owners/Auth trigger. Do not restore real data. |
| P1 | Retained programme API absent from snapshot; progress date mismatch | Explicit feature scope and reviewed schema/API alignment. |
| P1 | Runner cannot bootstrap native target; tracking lacks hashes and transaction-safe increments | Review lab-only executor/manifest and interruption/retry behavior. Preserve current runner. |
| P1 | Historical data validity for FKs, partial unique indexes and billing constraints | Use synthetic edge fixtures locally; future production state requires its own explicit authorization and review. |
| P1 | Quota retention/account deletion; identity compatibility; older workout conversion | Owner/security decisions and explicit acceptance cases. |
| P2 | Guarded names hide drift; standard naming/ledger provenance unclear | New manifest with full signatures/digests, drift checks and a documented versioning convention for future files. |

**Exact next-phase approvals/prerequisites:** authorize only preparation/review of new canonical B1 and lab executor artifacts first; agree the pre-15 checkpoint and retained-feature scope; assign reviewers; require owner/ACL/security postconditions and exact hashes. Separately approve Docker startup risk/readiness, disposable project creation and then local SQL application. Production migration/deployment, shared-project inspection, provider operations and restoration of original Auth/data remain outside those approvals.

The Phase 16C release blockers and later production backup/recovery/monitoring approvals are not waived by baseline preparation. Nothing in this report authorizes production migration or deployment.

## 9. Preservation and verification

The audit used file listing/hashing, git status, rg searches, PowerShell reads and pure filesystem parsing scripts. Neither runner nor application/test setup was imported or executed. A few static search/read commands encountered PowerShell quoting, glob or absent-path errors; corrected/narrowed reads were used, with no side effects.

The preservation inventory covers **all Git-tracked files plus nonignored untracked files and the two existing .env files** (hashed privately, contents/hashes omitted here). Separate physical counts include ignored dependency/build/evidence files, excluding .git internals. The nine ignored backup SQL artifacts were additionally hashed. No ignored dependency/build tree was rewritten or fully content-hashed.

The complete migration/source hashes in Appendix C are the pre-report fingerprints and are compared again after writing. The original source files, both runners, previous reports and evidence must remain byte-identical. The only permitted new file is this report. Final measured results are recorded after the appendices.

## Appendix A — Complete canonical migration inventory

Each entry includes identifier, object targets, explicit functions/triggers, policy creation/removal, indexes, ACL statements, prerequisites, transaction boundaries and replay/destructive-operation assessment. “None” means no corresponding explicit statement in that file.

### 001_identity_domain.sql

- Identifier: `001_identity_domain`.
- Creates tables: `public.profiles`, `public.fitness_profiles`, `public.user_preferences`, `public.member_settings`.
- Targeted tables (including RLS): `public.profiles`, `public.fitness_profiles`, `public.user_preferences`, `public.member_settings`.
- Functions: `public.handle_new_user`, `update_modified_column`. Triggers: `on_auth_user_created`, `update_profiles_modtime`, `update_fitness_profiles_modtime`, `update_user_preferences_modtime`, `update_member_settings_modtime`. Views: None.
- Creates policies: `public.profiles`: "Users can read own profile"; `public.profiles`: "Users can update own profile"; `public.fitness_profiles`: "Users can read own fitness profile"; `public.fitness_profiles`: "Users can update own fitness profile"; `public.user_preferences`: "Users can read own preferences"; `public.user_preferences`: "Users can update own preferences"; `public.member_settings`: "Users can read own settings"; `public.member_settings`: "Users can update own settings".
- Drops policies: None.
- Explicit indexes (name → table): None.
- Explicit ACLs: None.
- Prerequisites: Native Auth/roles; original identity branch; supplies update_modified_column for 002–006.
- Transactions: No executable top-level BEGIN/COMMIT; caller must supply any desired transaction/lock policy.
- Replay / data and destructive-operation assessment: Non-replayable: unguarded enum/table/trigger/policy creation. Conflicts with integer fitness_profiles and with 4A preference type. Signup trigger writes old fitness_profiles; definer has no pinned search path. No top-level data deletion.

### 002_exercise_library.sql

- Identifier: `002_exercise_library`.
- Creates tables: `public.exercise_categories`, `public.muscle_groups`, `public.equipment`, `public.movement_patterns`, `public.exercise_types`, `public.exercise_tags`, `public.exercises`, `public.exercise_muscles`, `public.exercise_equipment`, `public.exercise_tags_map`, `public.exercise_variations`, `public.exercise_alternatives`.
- Targeted tables (including RLS): `public.exercise_categories`, `public.muscle_groups`, `public.equipment`, `public.movement_patterns`, `public.exercise_types`, `public.exercise_tags`, `public.exercises`, `public.exercise_muscles`, `public.exercise_equipment`, `public.exercise_tags_map`, `public.exercise_variations`, `public.exercise_alternatives`.
- Functions: None. Triggers: `update_exercises_modtime`. Views: None.
- Creates policies: `public.exercise_categories`: "Public Read Access"; `public.muscle_groups`: "Public Read Access"; `public.equipment`: "Public Read Access"; `public.movement_patterns`: "Public Read Access"; `public.exercise_types`: "Public Read Access"; `public.exercise_tags`: "Public Read Access"; `public.exercises`: "Public Read Access"; `public.exercise_muscles`: "Public Read Access"; `public.exercise_equipment`: "Public Read Access"; `public.exercise_tags_map`: "Public Read Access"; `public.exercise_variations`: "Public Read Access"; `public.exercise_alternatives`: "Public Read Access".
- Drops policies: None.
- Explicit indexes (name → table): None.
- Explicit ACLs: None.
- Prerequisites: 001 timestamp helper; native auth; original catalogue branch.
- Transactions: No executable top-level BEGIN/COMMIT; caller must supply any desired transaction/lock policy.
- Replay / data and destructive-operation assessment: Non-replayable: unguarded enum/table/trigger/policies. exercise_variations uses base_exercise_id/variation_exercise_id; conflicts with 4B. No row deletion; public catalogue read policies require ACL review.

### 003_workout_engine.sql

- Identifier: `003_workout_engine`.
- Creates tables: `public.programs`, `public.program_versions`, `public.workout_blocks`, `public.workout_weeks`, `public.workout_days`, `public.workout_day_exercises`, `public.workout_sessions`, `public.exercise_sessions`, `public.exercise_sets`, `public.workout_events`.
- Targeted tables (including RLS): `public.programs`, `public.program_versions`, `public.workout_blocks`, `public.workout_weeks`, `public.workout_days`, `public.workout_day_exercises`, `public.workout_sessions`, `public.exercise_sessions`, `public.exercise_sets`, `public.workout_events`.
- Functions: None. Triggers: `update_programs_modtime`, `update_workout_sessions_modtime`. Views: None.
- Creates policies: `public.program_versions`: "Public Read Published Versions"; `public.programs`: "Public Read Programs"; `public.workout_blocks`: "Public Read Blocks"; `public.workout_weeks`: "Public Read Weeks"; `public.workout_days`: "Public Read Days"; `public.workout_day_exercises`: "Public Read Day Exercises"; `public.workout_sessions`: "Members Manage Own Sessions"; `public.exercise_sessions`: "Members Manage Own Exercise Sessions"; `public.exercise_sets`: "Members Manage Own Sets"; `public.workout_events`: "Members Manage Own Events".
- Drops policies: None.
- Explicit indexes (name → table): None.
- Explicit ACLs: None.
- Prerequisites: 002 catalogue; 001 timestamp helper; native auth.
- Transactions: No executable top-level BEGIN/COMMIT; caller must supply any desired transaction/lock policy.
- Replay / data and destructive-operation assessment: Non-replayable: unguarded enums/tables/triggers/policies. Old exercise_session_id sets and UUID workout_sessions conflict with Phase 10B and integer legacy workout_sessions. No order resolves that collision.

### 004_progress_analytics.sql

- Identifier: `004_progress_analytics`.
- Creates tables: `public.progress_statistics`, `public.progress_snapshots`, `public.achievements`, `public.user_achievements`, `public.user_milestones`.
- Targeted tables (including RLS): `public.progress_statistics`, `public.progress_snapshots`, `public.achievements`, `public.user_achievements`, `public.user_milestones`.
- Functions: None. Triggers: `update_progress_stats_modtime`. Views: None.
- Creates policies: `public.progress_statistics`: "Members Read Own Stats"; `public.progress_snapshots`: "Members Read Own Snapshots"; `public.achievements`: "Public Read Achievements"; `public.user_achievements`: "Members Read Own Unlocked Achievements"; `public.user_milestones`: "Members Read Own Milestones".
- Drops policies: None.
- Explicit indexes (name → table): None.
- Explicit ACLs: None.
- Prerequisites: 001 timestamp helper; native auth.
- Transactions: No executable top-level BEGIN/COMMIT; caller must supply any desired transaction/lock policy.
- Replay / data and destructive-operation assessment: Non-replayable: unguarded snapshot_type, tables, trigger, policies. Alternative to 4D; snapshot_date is the declared date column. No data rewrite.

### 005_intelligence_domain.sql

- Identifier: `005_intelligence_domain`.
- Creates tables: `public.ai_memory`, `public.recovery_logs`, `public.nutrition_logs`, `public.user_goals`, `public.recommendations`.
- Targeted tables (including RLS): `public.ai_memory`, `public.recovery_logs`, `public.nutrition_logs`, `public.user_goals`, `public.recommendations`.
- Functions: None. Triggers: `update_ai_memory_modtime`, `update_recovery_logs_modtime`, `update_nutrition_logs_modtime`, `update_user_goals_modtime`. Views: None.
- Creates policies: `public.ai_memory`: "Members manage own memory"; `public.recovery_logs`: "Members manage own recovery"; `public.nutrition_logs`: "Members manage own nutrition"; `public.user_goals`: "Members manage own goals"; `public.recommendations`: "Members read own recommendations".
- Drops policies: None.
- Explicit indexes (name → table): None.
- Explicit ACLs: None.
- Prerequisites: 001 timestamp helper; native auth.
- Transactions: No executable top-level BEGIN/COMMIT; caller must supply any desired transaction/lock policy.
- Replay / data and destructive-operation assessment: Non-replayable: unguarded tables/triggers/policies. Includes UUID daily-aggregate nutrition_logs needed by one possible 010 branch; conflicts with integer legacy nutrition_logs. Alternative to 4E plus a separate nutrition contract.

### 006_ai_runtime.sql

- Identifier: `006_ai_runtime`.
- Creates tables: `public.ai_conversations`, `public.ai_messages`, `public.ai_tool_executions`.
- Targeted tables (including RLS): `public.ai_conversations`, `public.ai_messages`, `public.ai_tool_executions`.
- Functions: None. Triggers: `update_ai_conversations_modtime`. Views: None.
- Creates policies: `public.ai_conversations`: "Members manage own conversations"; `public.ai_messages`: "Members manage own messages"; `public.ai_tool_executions`: "Members read own tool executions".
- Drops policies: None.
- Explicit indexes (name → table): None.
- Explicit ACLs: None.
- Prerequisites: 001 timestamp helper; native auth.
- Transactions: No executable top-level BEGIN/COMMIT; caller must supply any desired transaction/lock policy.
- Replay / data and destructive-operation assessment: Non-replayable: unguarded tables/trigger/policies. Alternative to 4F. Conversation/message/tool ownership policies rely on parent RLS and grants.

### 008_multi_tenant_saas_foundation.sql

- Identifier: `008_multi_tenant_saas_foundation`.
- Creates tables: `public.organizations`, `public.organization_locations`, `public.organization_branding`, `public.organization_settings`, `public.organization_roles`, `public.organization_permissions`, `public.organization_staff`, `public.organization_invitations`, `public.organization_audit_logs`.
- Targeted tables (including RLS): `public.profiles`, `public.workouts`, `public.organizations`, `public.organization_locations`, `public.organization_branding`, `public.organization_settings`, `public.organization_roles`, `public.organization_permissions`, `public.organization_staff`, `public.organization_invitations`, `public.organization_audit_logs`.
- Functions: None. Triggers: None. Views: None.
- Creates policies: `public.organizations`: "Tenant organization access policy"; `public.organization_locations`: "Tenant locations access policy"; `public.organization_branding`: "Tenant branding access policy"; `public.organization_settings`: "Tenant settings access policy"; `public.organization_roles`: "Tenant roles access policy"; `public.organization_permissions`: "Tenant permissions access policy"; `public.organization_staff`: "Tenant staff access policy"; `public.organization_invitations`: "Tenant invitations access policy"; `public.organization_audit_logs`: "Tenant audit logs access policy".
- Drops policies: None.
- Explicit indexes (name → table): None.
- Explicit ACLs: None.
- Prerequisites: profiles from a chosen identity branch; optional workouts altered only if present.
- Transactions: No executable top-level BEGIN/COMMIT; caller must supply any desired transaction/lock policy.
- Replay / data and destructive-operation assessment: Partially guarded: table/column/index/policy guards do not reconcile shape. Inserts fixed fallback organization/location and adds profiles.organization_id with fallback default; 11 later removes/default-cleans it. Optional workouts branch is conditional. No table drop.

### 009_ai_memory_and_usage.sql

- Identifier: `009_ai_memory_and_usage`.
- Creates tables: `public.ai_agent_memories`, `public.ai_usage_analytics`.
- Targeted tables (including RLS): `public.ai_agent_memories`, `public.ai_usage_analytics`.
- Functions: None. Triggers: None. Views: None.
- Creates policies: `public.ai_agent_memories`: "Tenant AI agent memories access policy"; `public.ai_usage_analytics`: "Tenant AI usage analytics select policy"; `public.ai_usage_analytics`: "Tenant AI usage analytics insert policy".
- Drops policies: None.
- Explicit indexes (name → table): `idx_ai_agent_memories_lookup` → `public.ai_agent_memories`; `idx_ai_agent_memories_expires` → `public.ai_agent_memories`; `idx_ai_usage_analytics_org_created` → `public.ai_usage_analytics`; `idx_ai_usage_analytics_user` → `public.ai_usage_analytics`; `idx_ai_usage_analytics_agent` → `public.ai_usage_analytics`.
- Explicit ACLs: None.
- Prerequisites: 008 organizations; native auth users.
- Transactions: No executable top-level BEGIN/COMMIT; caller must supply any desired transaction/lock policy.
- Replay / data and destructive-operation assessment: Partially guarded tables/indexes but three CREATE POLICY statements are unguarded. Requires organization_id for agent memories and initial usage rows. No data rewrite; 12B relaxes usage only.

### 010_analytics_and_attendance.sql

- Identifier: `010_analytics_and_attendance`.
- Creates tables: `public.attendance_logs`.
- Targeted tables (including RLS): `public.attendance_logs`.
- Functions: None. Triggers: None. Views: None.
- Creates policies: `public.attendance_logs`: "Tenant attendance logs access policy".
- Drops policies: None.
- Explicit indexes (name → table): `idx_attendance_logs_org_checkin` → `public.attendance_logs`; `idx_attendance_logs_user` → `public.attendance_logs`; `idx_profiles_org_created` → `public.profiles`; `idx_subscriptions_status_created` → `public.subscriptions`; `idx_invoices_user_status` → `public.invoices`; `idx_workout_sessions_user_time` → `public.workout_sessions`; `idx_nutrition_logs_user_date` → `public.nutrition_logs`; `idx_recovery_logs_user_date` → `public.recovery_logs`; `idx_organization_staff_org_role` → `public.organization_staff`.
- Explicit ACLs: None.
- Prerequisites: 008 org/locations/profiles.organization_id; 7A subscriptions/invoices; recovery_logs from 005 or 4E; nutrition_logs(user_id,date) supplied separately.
- Transactions: No executable top-level BEGIN/COMMIT; caller must supply any desired transaction/lock policy.
- Replay / data and destructive-operation assessment: Mostly name-guarded objects, not shape-convergent. Unconditional nutrition index fails without its table/date column. Legacy workout_sessions index is conditional on started_at only; state/user_id still assumed. Ordinary indexes can block writes.

### 011_phase3_tenant_rls_consolidation.sql

- Identifier: `011_phase3_tenant_rls_consolidation`.
- Creates tables: `public.legacy_user_id_map`.
- Targeted tables (including RLS): `public.legacy_user_id_map`, `public.profiles`, `public.workout_plans`, `public.v2_workout_sessions`, `public.exercise_sets`, `public.v2_nutrition_logs`, `public.water_logs`, `public.attendance_logs`.
- Functions: `public.get_auth_user_id`, `public.is_org_member`. Triggers: None. Views: None.
- Creates policies: `public.legacy_user_id_map`: "Read own legacy map"; `public.profiles`: "Users access own profile"; `public.profiles`: "Gym staff view tenant member profiles"; `public.workout_plans`: "Members manage own workout plans"; `public.workout_plans`: "Tenant staff view organization workout plans"; `public.v2_workout_sessions`: "Members manage own workout sessions"; `public.exercise_sets`: "Members manage own exercise sets"; `public.v2_nutrition_logs`: "Members manage own nutrition logs"; `public.water_logs`: "Members manage own water logs"; `public.attendance_logs`: "Members view own attendance"; `public.attendance_logs`: "Tenant staff manage organization attendance".
- Drops policies: None.
- Explicit indexes (name → table): `idx_profiles_organization_id` → `public.profiles`; `idx_workout_plans_org_user` → `public.workout_plans`; `idx_v2_workout_sessions_user` → `public.v2_workout_sessions`; `idx_exercise_sets_session` → `public.exercise_sets`; `idx_v2_nutrition_logs_user` → `public.v2_nutrition_logs`; `idx_water_logs_user` → `public.water_logs`; `idx_attendance_logs_org_user` → `public.attendance_logs`.
- Explicit ACLs: None.
- Prerequisites: 008/8B organization membership/owner/helper inputs; 10A,10B,010; externally supplied workout_plans.organization_id and UUID ownership, water_logs with UUID user_id.
- Transactions: No executable top-level BEGIN/COMMIT; caller must supply any desired transaction/lock policy.
- Replay / data and destructive-operation assessment: Incompatible consolidation branch: creates legacy map with supabase_uuid, contrary to 9B profile_id. Policies reference UUID owner columns unlike supplied integer legacy tables. Unguarded policies prevent replay; no grants/revokes cure it. Replaces is_org_member with public search path.

### phase_10a_nutrition_core_schema.sql

- Identifier: `phase_10a_nutrition_core_schema`.
- Creates tables: `public.v2_nutrition_logs`.
- Targeted tables (including RLS): `public.v2_nutrition_logs`.
- Functions: None. Triggers: None. Views: `public.v2_daily_nutrition_summary`.
- Creates policies: `public.v2_nutrition_logs`: "v2_nutrition_member_select"; `public.v2_nutrition_logs`: "v2_nutrition_member_insert"; `public.v2_nutrition_logs`: "v2_nutrition_member_update"; `public.v2_nutrition_logs`: "v2_nutrition_member_delete".
- Drops policies: None.
- Explicit indexes (name → table): `idx_v2_nutrition_logs_user_date` → `public.v2_nutrition_logs`; `idx_v2_nutrition_logs_user_created` → `public.v2_nutrition_logs`.
- Explicit ACLs: `REVOKE ALL ON TABLE public.v2_nutrition_logs FROM PUBLIC, anon`; `REVOKE ALL ON TABLE public.v2_daily_nutrition_summary FROM PUBLIC, anon`; `GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.v2_nutrition_logs TO authenticated`; `GRANT SELECT ON TABLE public.v2_daily_nutrition_summary TO authenticated`; `GRANT ALL ON TABLE public.v2_nutrition_logs TO service_role`; `GRANT ALL ON TABLE public.v2_daily_nutrition_summary TO service_role`.
- Prerequisites: profiles; native authenticated/service_role roles; PostgreSQL security_invoker view support (15+).
- Transactions: No executable top-level BEGIN/COMMIT; caller must supply any desired transaction/lock policy.
- Replay / data and destructive-operation assessment: Mostly guarded tables/policies/indexes with replaceable invoker view; not shape-convergent against root daily-aggregate v2_nutrition_logs. Adds owner meal CRUD and explicit ACLs. No data conversion or deletion.

### phase_10b_workout_core_schema.sql

- Identifier: `phase_10b_workout_core_schema`.
- Creates tables: `public.v2_workout_plans`, `public.v2_workout_sessions`, `public.exercise_sets`.
- Targeted tables (including RLS): `public.v2_workout_plans`, `public.v2_workout_sessions`, `public.exercise_sets`.
- Functions: `public.enforce_workout_session_state_transition`. Triggers: `trg_enforce_workout_session_state_transition`. Views: None.
- Creates policies: `public.v2_workout_plans`: "v2_workout_plans_member_select"; `public.v2_workout_plans`: "v2_workout_plans_member_insert"; `public.v2_workout_plans`: "v2_workout_plans_member_update"; `public.v2_workout_plans`: "v2_workout_plans_member_delete"; `public.v2_workout_sessions`: "v2_workout_sessions_member_select"; `public.v2_workout_sessions`: "v2_workout_sessions_member_insert"; `public.v2_workout_sessions`: "v2_workout_sessions_member_update"; `public.v2_workout_sessions`: "v2_workout_sessions_member_delete"; `public.exercise_sets`: "exercise_sets_session_scope".
- Drops policies: None.
- Explicit indexes (name → table): `idx_v2_workout_plans_user` → `public.v2_workout_plans`; `idx_v2_workout_plans_org` → `public.v2_workout_plans`; `idx_v2_workout_sessions_user_state` → `public.v2_workout_sessions`; `idx_v2_workout_sessions_started` → `public.v2_workout_sessions`; `idx_v2_workout_sessions_org` → `public.v2_workout_sessions`; `idx_v2_workout_sessions_single_active` → `public.v2_workout_sessions`; `idx_exercise_sets_session` → `public.exercise_sets`; `idx_exercise_sets_exercise` → `public.exercise_sets`.
- Explicit ACLs: `REVOKE ALL ON TABLE public.v2_workout_plans FROM PUBLIC, anon`; `REVOKE ALL ON TABLE public.v2_workout_sessions FROM PUBLIC, anon`; `REVOKE ALL ON TABLE public.exercise_sets FROM PUBLIC, anon`; `GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.v2_workout_plans TO authenticated`; `GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.v2_workout_sessions TO authenticated`; `GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.exercise_sets TO authenticated`; `GRANT ALL ON TABLE public.v2_workout_plans TO service_role`; `GRANT ALL ON TABLE public.v2_workout_sessions TO service_role`; `GRANT ALL ON TABLE public.exercise_sets TO service_role`.
- Prerequisites: profiles, organizations, exercises; is_org_member from 8B (or another reviewed compatible definition).
- Transactions: No executable top-level BEGIN/COMMIT; caller must supply any desired transaction/lock policy.
- Replay / data and destructive-operation assessment: Mostly guarded tables/policies/indexes; drops/recreates state trigger and replaces transition function. Incompatible existing exercise_sets or root v2_workout_sessions are not upgraded. Partial active-session unique index requires clean existing data. No row rewrite; direct table writes remain granted.

### phase_11_prelaunch_hardening.sql

- Identifier: `phase_11_prelaunch_hardening`.
- Creates tables: None.
- Targeted tables (including RLS): `public.profiles`.
- Functions: `public.reset_demo_account`, `public.handle_new_user`, `public.is_org_member`, `public.enforce_workout_session_state_transition`. Triggers: None. Views: None.
- Creates policies: None.
- Drops policies: None.
- Explicit indexes (name → table): None.
- Explicit ACLs: `REVOKE ALL ON FUNCTION public.reset_demo_account(UUID) FROM PUBLIC`; `REVOKE ALL ON FUNCTION public.reset_demo_account(UUID) FROM anon`; `REVOKE ALL ON FUNCTION public.reset_demo_account(UUID) FROM authenticated`; `GRANT EXECUTE ON FUNCTION public.reset_demo_account(UUID) TO service_role`; `REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC`; `REVOKE ALL ON FUNCTION public.handle_new_user() FROM anon`; `REVOKE ALL ON FUNCTION public.handle_new_user() FROM authenticated`; `GRANT EXECUTE ON FUNCTION public.handle_new_user() TO supabase_auth_admin, service_role, postgres`; `REVOKE ALL ON FUNCTION public.is_org_member(UUID) FROM PUBLIC`; `REVOKE ALL ON FUNCTION public.is_org_member(UUID) FROM anon`; `GRANT EXECUTE ON FUNCTION public.is_org_member(UUID) TO authenticated`; `GRANT EXECUTE ON FUNCTION public.is_org_member(UUID) TO service_role`.
- Prerequisites: 008 profiles.organization_id; 8B members/owner; 7A/7B billing and identity tables; 10A/10B; 9B map/profile_id and water compatibility at reset runtime; full integer legacy reset tables if mapped.
- Transactions: No executable top-level BEGIN/COMMIT; caller must supply any desired transaction/lock policy.
- Replay / data and destructive-operation assessment: Replaces four functions and tightens ACLs; drops fallback default and immediately nulls fallback organizations for nonmembers. Reset deletions are a function body, not migration-time execution. Signup replacement does not create its auth trigger. Mostly repeatable only with the same compatible shape; can overwrite newer function behavior.

### phase_12_legacy_routine_hardening.sql

- Identifier: `phase_12_legacy_routine_hardening`.
- Creates tables: None.
- Targeted tables (including RLS): None.
- Functions: `public.update_modified_column`, `public.update_updated_at_column`, `public.update_membership_statuses`, `public.is_admin`, `public.get_admin_role`. Triggers: None. Views: None.
- Creates policies: None.
- Drops policies: None.
- Explicit indexes (name → table): None.
- Explicit ACLs: `REVOKE ALL ON FUNCTION public.update_modified_column() FROM PUBLIC`; `REVOKE ALL ON FUNCTION public.update_modified_column() FROM anon`; `GRANT EXECUTE ON FUNCTION public.update_modified_column() TO authenticated`; `GRANT EXECUTE ON FUNCTION public.update_modified_column() TO service_role`; `GRANT EXECUTE ON FUNCTION public.update_modified_column() TO postgres`; `REVOKE ALL ON FUNCTION public.update_updated_at_column() FROM PUBLIC`; `REVOKE ALL ON FUNCTION public.update_updated_at_column() FROM anon`; `GRANT EXECUTE ON FUNCTION public.update_updated_at_column() TO authenticated`; `GRANT EXECUTE ON FUNCTION public.update_updated_at_column() TO service_role`; `GRANT EXECUTE ON FUNCTION public.update_updated_at_column() TO postgres`; `REVOKE ALL ON FUNCTION public.update_membership_statuses() FROM PUBLIC`; `REVOKE ALL ON FUNCTION public.update_membership_statuses() FROM anon`; `REVOKE ALL ON FUNCTION public.update_membership_statuses() FROM authenticated`; `GRANT EXECUTE ON FUNCTION public.update_membership_statuses() TO postgres`; `GRANT EXECUTE ON FUNCTION public.update_membership_statuses() TO service_role`; `REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC`; `REVOKE ALL ON FUNCTION public.is_admin() FROM anon`; `GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated`; `GRANT EXECUTE ON FUNCTION public.is_admin() TO service_role`; `GRANT EXECUTE ON FUNCTION public.is_admin() TO postgres`; `REVOKE ALL ON FUNCTION public.get_admin_role() FROM PUBLIC`; `REVOKE ALL ON FUNCTION public.get_admin_role() FROM anon`; `GRANT EXECUTE ON FUNCTION public.get_admin_role() TO authenticated`; `GRANT EXECUTE ON FUNCTION public.get_admin_role() TO service_role`; `GRANT EXECUTE ON FUNCTION public.get_admin_role() TO postgres`.
- Prerequisites: Timestamp functions; public.admins for SQL helper validation; memberships/user_workout_assignments/user_diet_assignments at maintenance-function runtime; auth.jwt; native roles.
- Transactions: No executable top-level BEGIN/COMMIT; caller must supply any desired transaction/lock policy.
- Replay / data and destructive-operation assessment: CREATE OR REPLACE plus ACL changes is repeatable for compatible signatures, with ownership/ACL persistence caveats. Converts admin checks to invoker and pins search paths. Membership updates are defined in a routine, not executed now. Missing legacy self-select ACL/RLS must be reviewed.

### phase_12b_consumer_analytics_persistence.sql

- Identifier: `phase_12b_consumer_analytics_persistence`.
- Creates tables: None.
- Targeted tables (including RLS): `public.ai_usage_analytics`.
- Functions: None. Triggers: None. Views: None.
- Creates policies: `public.ai_usage_analytics`: "Users view own consumer AI usage analytics"; `public.ai_usage_analytics`: "Users insert own consumer AI usage analytics".
- Drops policies: None.
- Explicit indexes (name → table): `idx_ai_usage_analytics_consumer_user` → `public.ai_usage_analytics`.
- Explicit ACLs: None.
- Prerequisites: 009 ai_usage_analytics.
- Transactions: No executable top-level BEGIN/COMMIT; caller must supply any desired transaction/lock policy.
- Replay / data and destructive-operation assessment: Drops usage organization_id NOT NULL; creates partial consumer index and two guarded owner SELECT/INSERT policies. Mostly repeatable, but IF NOT EXISTS does not verify policy definitions. Consumer INSERT allows user-authored analytics; agent-memory org requirement remains unchanged.

### phase_13b_foreign_key_indexes.sql

- Identifier: `phase_13b_foreign_key_indexes`.
- Creates tables: None.
- Targeted tables (including RLS): None.
- Functions: None. Triggers: None. Views: None.
- Creates policies: None.
- Drops policies: None.
- Explicit indexes (name → table): `idx_ai_messages_conversation_id` → `public.ai_messages`; `idx_ai_tool_executions_conversation_id` → `public.ai_tool_executions`; `idx_organization_locations_organization_id` → `public.organization_locations`; `idx_organization_roles_organization_id` → `public.organization_roles`; `idx_org_audit_logs_org_created` → `public.organization_audit_logs`; `idx_trainer_assignments_member_user_id` → `public.trainer_member_assignments`; `idx_trainer_assignments_trainer_user_id` → `public.trainer_member_assignments`; `idx_attendance_logs_location_id` → `public.attendance_logs`; `idx_org_members_location_id` → `public.organization_members`; `idx_org_staff_location_id` → `public.organization_staff`; `idx_ai_tool_executions_user_id` → `public.ai_tool_executions`; `idx_ai_agent_memories_organization_id` → `public.ai_agent_memories`; `idx_v2_workout_sessions_plan_id` → `public.v2_workout_sessions`; `idx_invoices_subscription_id` → `public.invoices`; `idx_org_invoices_subscription_id` → `public.organization_invoices`; `idx_org_subs_plan_id` → `public.organization_subscriptions`.
- Explicit ACLs: None.
- Prerequisites: 4F/006 runtime; 008/8B org tables; 8F assignments; 010 attendance; 009 memories; 10B sessions; 7A invoices; 8H organization subscriptions/invoices.
- Transactions: No executable top-level BEGIN/COMMIT; caller must supply any desired transaction/lock policy.
- Replay / data and destructive-operation assessment: 16 ordinary CREATE INDEX IF NOT EXISTS statements; no table or policy changes. Repeat skips by name, not indexed expression or predicate. Not CONCURRENTLY despite the non-blocking wording in comments; future lock/time/disk gates required.

### phase_15a_authorization_security.sql

- Identifier: `phase_15a_authorization_security`.
- Creates tables: None.
- Targeted tables (including RLS): None.
- Functions: `public.is_striva_platform_admin`, `public.has_organization_management_access`, `public.get_platform_subscription_counts`. Triggers: None. Views: None.
- Creates policies: `public.ai_conversations`: "Users manage own consumer conversations"; `public.ai_conversations`: "Authorized staff manage organization advisor conversations"; `public.organization_billing_accounts`: "Owners view organization billing account"; `public.organization_subscriptions`: "Owners view organization subscription"; `public.organization_invoices`: "Owners and managers view organization invoices"; `public.organization_payment_events`: "Super admins view organization payment events".
- Drops policies: `public.organization_members`: "Staff managers manage organization members"; `public.organization_invitations`: "Managers manage organization invitations"; `public.ai_conversations`: "Members manage own conversations"; `public.ai_conversations`: "Users manage own consumer conversations"; `public.ai_conversations`: "Authorized staff manage organization advisor conversations"; `public.organization_billing_accounts`: "Owners view organization billing account"; `public.organization_subscriptions`: "Owners view organization subscription"; `public.organization_invoices`: "Owners and managers view organization invoices"; `public.organization_payment_events`: "Super admins view organization payment events".
- Explicit indexes (name → table): None.
- Explicit ACLs: `REVOKE ALL ON FUNCTION public.is_striva_platform_admin() FROM PUBLIC, anon`; `GRANT EXECUTE ON FUNCTION public.is_striva_platform_admin() TO authenticated`; `REVOKE ALL ON FUNCTION public.has_organization_management_access(uuid, boolean) FROM PUBLIC, anon`; `GRANT EXECUTE ON FUNCTION public.has_organization_management_access(uuid, boolean) TO authenticated`; `REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.organization_members, public.organization_invitations FROM PUBLIC, anon, authenticated`; `REVOKE UPDATE ON public.ai_conversations, public.ai_messages FROM PUBLIC, anon, authenticated`; `GRANT UPDATE (title, status, ended_at, updated_at) ON public.ai_conversations TO authenticated`; `GRANT UPDATE (content, tool_calls, tool_call_id) ON public.ai_messages TO authenticated`; `REVOKE ALL ON FUNCTION public.get_platform_subscription_counts() FROM PUBLIC, anon`; `GRANT EXECUTE ON FUNCTION public.get_platform_subscription_counts() TO authenticated`.
- Prerequisites: 8B org/member/invitation contracts; 8J conversation scope/organization; 8H billing tables; 7A subscriptions; auth.users.raw_app_meta_data.
- Transactions: `BEGIN;` → `COMMIT;`.
- Replay / data and destructive-operation assessment: Single internal transaction. Non-replayable CREATE FUNCTION declarations; drops/recreates named conversation/financial policies, removes membership/invitation mutation policies, revokes browser writes and narrows conversation/message UPDATE columns. Other differently named permissive policies would survive.

### phase_15b_consumer_billing_integrity.sql

- Identifier: `phase_15b_consumer_billing_integrity`.
- Creates tables: `public.consumer_checkouts`.
- Targeted tables (including RLS): `public.subscriptions`, `public.invoices`, `public.payment_events`, `public.consumer_checkouts`.
- Functions: `public.reserve_consumer_checkout`, `public.bind_legacy_consumer_checkout`, `public.apply_consumer_billing_event`. Triggers: None. Views: None.
- Creates policies: None.
- Drops policies: None.
- Explicit indexes (name → table): `consumer_checkouts_one_open_per_user` → `public.consumer_checkouts`; `consumer_checkouts_user_id_idx` → `public.consumer_checkouts`.
- Explicit ACLs: `REVOKE ALL ON public.consumer_checkouts, public.payment_events FROM PUBLIC, anon, authenticated`; `REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.subscriptions, public.invoices FROM PUBLIC, anon, authenticated`; `GRANT SELECT, INSERT, UPDATE ON public.consumer_checkouts, public.payment_events TO service_role`; `GRANT SELECT, INSERT, UPDATE ON public.subscriptions, public.invoices TO service_role`; `REVOKE ALL ON FUNCTION public.reserve_consumer_checkout(uuid, uuid, public.billing_interval, text, integer, integer, text) FROM PUBLIC, anon, authenticated`; `REVOKE ALL ON FUNCTION public.bind_legacy_consumer_checkout(uuid, uuid, text, text, integer, integer, text) FROM PUBLIC, anon, authenticated`; `REVOKE ALL ON FUNCTION public.apply_consumer_billing_event(text, text, uuid, integer, text, integer, timestamptz, jsonb, text) FROM PUBLIC, anon, authenticated`; `GRANT EXECUTE ON FUNCTION public.reserve_consumer_checkout(uuid, uuid, public.billing_interval, text, integer, integer, text) TO service_role`; `GRANT EXECUTE ON FUNCTION public.bind_legacy_consumer_checkout(uuid, uuid, text, text, integer, integer, text) TO service_role`; `GRANT EXECUTE ON FUNCTION public.apply_consumer_billing_event(text, text, uuid, integer, text, integer, timestamptz, jsonb, text) TO service_role`.
- Prerequisites: 7A enums/subscriptions/invoices/payment_events; 7B Razorpay columns; profiles/auth; compatible existing invoice/provider IDs.
- Transactions: `BEGIN;` → `COMMIT;`.
- Replay / data and destructive-operation assessment: Single internal transaction. Non-replayable unguarded ALTER/constraints/tables/indexes/functions. Adds consumer_checkouts, verified billing fields and service-only invoker RPC ACLs. No external provider call; existing duplicate IDs/bad periods can fail constraints.

### phase_15c1_billing_state_corrections.sql

- Identifier: `phase_15c1_billing_state_corrections`.
- Creates tables: None.
- Targeted tables (including RLS): `public.subscriptions`, `public.consumer_checkouts`.
- Functions: `public.apply_consumer_billing_event`. Triggers: None. Views: None.
- Creates policies: None.
- Drops policies: None.
- Explicit indexes (name → table): `payment_events_reversal_review_idx` → `public.payment_events`.
- Explicit ACLs: `REVOKE ALL ON FUNCTION public.apply_consumer_billing_event(text, text, uuid, integer, text, integer, timestamptz, jsonb, text, timestamptz, text) FROM PUBLIC, anon, authenticated`; `GRANT EXECUTE ON FUNCTION public.apply_consumer_billing_event(text, text, uuid, integer, text, integer, timestamptz, jsonb, text, timestamptz, text) TO service_role`.
- Prerequisites: 15B nine-argument billing RPC and new billing columns/ledger.
- Transactions: `BEGIN;` → `COMMIT;`.
- Replay / data and destructive-operation assessment: Single internal transaction. Non-replayable columns/index/function replacement. Immediately rewrites matching historical payment-event outcomes/payloads for review or cancellation replay; drops old nine-argument signature and creates eleven-argument signature. Dependent callers/objects require coordination.

### phase_15c2_consumer_reversal_policy.sql

- Identifier: `phase_15c2_consumer_reversal_policy`.
- Creates tables: `public.consumer_payment_reversals`, `public.consumer_processed_refunds`, `public.consumer_payment_disputes`, `public.consumer_reversal_review_audit`.
- Targeted tables (including RLS): `public.consumer_payment_reversals`, `public.consumer_processed_refunds`, `public.consumer_payment_disputes`, `public.consumer_reversal_review_audit`, `public.consumer_checkouts`.
- Functions: `public.remember_consumer_checkout_end`, `public.apply_consumer_reversal`, `public.paid_coverage`. Triggers: `remember_consumer_checkout_end`. Views: `public.consumer_reversal_reviews`.
- Creates policies: `public.consumer_payment_reversals`: consumer_reversal_service_read; `public.consumer_processed_refunds`: consumer_refund_service_read; `public.consumer_payment_disputes`: consumer_dispute_service_read; `public.consumer_reversal_review_audit`: consumer_reversal_audit_service_read.
- Drops policies: None.
- Explicit indexes (name → table): `consumer_processed_refunds_payment_idx` → `public.consumer_processed_refunds`; `consumer_payment_disputes_payment_idx` → `public.consumer_payment_disputes`; `consumer_reversal_review_audit_event_idx` → `public.consumer_reversal_review_audit`; `consumer_verified_invoices_user_idx` → `public.invoices`.
- Explicit ACLs: `REVOKE ALL ON public.consumer_payment_reversals, public.consumer_processed_refunds, public.consumer_payment_disputes, public.consumer_reversal_review_audit FROM PUBLIC, anon, authenticated, service_role`; `GRANT SELECT ON public.consumer_payment_reversals, public.consumer_processed_refunds, public.consumer_payment_disputes, public.consumer_reversal_review_audit TO service_role`; `REVOKE ALL ON FUNCTION public.remember_consumer_checkout_end() FROM PUBLIC, anon, authenticated`; `REVOKE ALL ON FUNCTION public.apply_consumer_reversal(text, text, jsonb, uuid, text, boolean) FROM PUBLIC, anon, authenticated`; `GRANT EXECUTE ON FUNCTION public.apply_consumer_reversal(text, text, jsonb, uuid, text, boolean) TO service_role`; `REVOKE ALL ON public.consumer_reversal_reviews FROM PUBLIC, anon, authenticated, service_role`; `GRANT SELECT ON public.consumer_reversal_reviews TO service_role`; `REVOKE ALL ON FUNCTION public.paid_coverage(public.subscriptions) FROM PUBLIC, anon`; `GRANT EXECUTE ON FUNCTION public.paid_coverage(public.subscriptions) TO authenticated, service_role`.
- Prerequisites: 15B invoice unique razorpay_payment_id and events; 15C1 ended_at/checkout/eleven-argument billing state; native roles and auth metadata.
- Transactions: `BEGIN;` → `COMMIT;`.
- Replay / data and destructive-operation assessment: Single internal transaction. Non-replayable tables/columns/indexes/functions/trigger/view/policies. Backfills checkout provider_ended_at. Reversal service tables are SELECT-only to service_role; definer RPC owns writes. paid_coverage is also authenticated-executable with row authorization. Preserve generated cutoff/audit histories; no automatic down migration.

### phase_16b_core_mvp.sql

- Identifier: `phase_16b_core_mvp`.
- Creates tables: `public.ai_consumer_quotas`.
- Targeted tables (including RLS): `public.v2_workout_sessions`, `public.ai_consumer_quotas`, `public.v2_fitness_profiles`.
- Functions: `public.ensure_consumer_profile`, `public.consume_consumer_ai_quota`, `public.log_consumer_workout_set`, `public.complete_consumer_workout`. Triggers: None. Views: None.
- Creates policies: `public.ai_consumer_quotas`: ai_consumer_quotas_service_access.
- Drops policies: None.
- Explicit indexes (name → table): `idx_water_logs_profile_created` → `public.water_logs`; `idx_workout_sessions_completed_history` → `public.v2_workout_sessions`.
- Explicit ACLs: `REVOKE ALL ON public.ai_consumer_quotas FROM PUBLIC, anon, authenticated`; `GRANT SELECT, INSERT, UPDATE ON public.ai_consumer_quotas TO service_role`; `REVOKE ALL ON FUNCTION public.ensure_consumer_profile(uuid) FROM PUBLIC, anon, authenticated`; `GRANT EXECUTE ON FUNCTION public.ensure_consumer_profile(uuid) TO service_role`; `REVOKE ALL ON FUNCTION public.consume_consumer_ai_quota(uuid) FROM PUBLIC, anon, authenticated`; `GRANT EXECUTE ON FUNCTION public.consume_consumer_ai_quota(uuid) TO service_role`; `REVOKE ALL ON FUNCTION public.log_consumer_workout_set(uuid,uuid,uuid,integer,integer,numeric,numeric) FROM PUBLIC, anon, authenticated`; `GRANT EXECUTE ON FUNCTION public.log_consumer_workout_set(uuid,uuid,uuid,integer,integer,numeric,numeric) TO service_role`; `REVOKE ALL ON FUNCTION public.complete_consumer_workout(uuid,uuid,text) FROM PUBLIC, anon, authenticated`; `GRANT EXECUTE ON FUNCTION public.complete_consumer_workout(uuid,uuid,text) TO service_role`.
- Prerequisites: 4A modern identity tables; 10B direct-session exercise_sets and sessions; exercises; 9B-compatible water_logs(profile_id,created_at); native Auth and service role. Earlier authorization hardening is an acceptance dependency.
- Transactions: `BEGIN;` → `COMMIT;`.
- Replay / data and destructive-operation assessment: Single internal transaction. Mostly guarded additive shape, replaceable functions; not convergent on pre-existing wrong columns/constraints/policies/owners. Adds snapshots/targets/quotas and indexes, four service-only definer RPCs. Default [] does not convert older workouts. Quota FK can block profile deletion; no down migration.

### phase_4a_identity_bridge.sql

- Identifier: `phase_4a_identity_bridge`.
- Creates tables: `public.profiles`, `public.v2_fitness_profiles`, `public.user_preferences`, `public.member_settings`.
- Targeted tables (including RLS): `public.profiles`, `public.v2_fitness_profiles`, `public.user_preferences`, `public.member_settings`.
- Functions: `update_modified_column`, `public.handle_new_user`. Triggers: `on_auth_user_created`, `update_profiles_modtime`, `update_fitness_profiles_modtime`, `update_user_preferences_modtime`, `update_member_settings_modtime`. Views: None.
- Creates policies: `public.profiles`: "Users can read own profile"; `public.profiles`: "Users can update own profile"; `public.v2_fitness_profiles`: "Users can read own fitness profile"; `public.v2_fitness_profiles`: "Users can update own fitness profile"; `public.user_preferences`: "Users can read own preferences"; `public.user_preferences`: "Users can update own preferences"; `public.member_settings`: "Users can read own settings"; `public.member_settings`: "Users can update own settings".
- Drops policies: None.
- Explicit indexes (name → table): None.
- Explicit ACLs: None.
- Prerequisites: Native Auth/users; modern identity branch; initializes timestamp helper used by other phases.
- Transactions: No executable top-level BEGIN/COMMIT; caller must supply any desired transaction/lock policy.
- Replay / data and destructive-operation assessment: Guarded enum/table/policy/trigger creation and ON CONFLICT backfill. Drops/recreates auth signup trigger; replaces handle_new_user. Not shape-convergent: existing integer fitness table remains separate; old enum preferences stay enum. Global trigger-name checks can skip modern fitness timestamp trigger. Backfills real rows only when executed; not done here.

### phase_4b_exercise_domain.sql

- Identifier: `phase_4b_exercise_domain`.
- Creates tables: `public.exercise_categories`, `public.muscle_groups`, `public.equipment`, `public.movement_patterns`, `public.exercise_types`, `public.exercise_tags`, `public.exercises`, `public.exercise_muscles`, `public.exercise_equipment`, `public.exercise_tags_map`, `public.exercise_variations`, `public.exercise_alternatives`.
- Targeted tables (including RLS): `public.exercise_categories`, `public.muscle_groups`, `public.equipment`, `public.movement_patterns`, `public.exercise_types`, `public.exercise_tags`, `public.exercises`, `public.exercise_muscles`, `public.exercise_equipment`, `public.exercise_tags_map`, `public.exercise_variations`, `public.exercise_alternatives`.
- Functions: None. Triggers: None. Views: None.
- Creates policies: `public.exercise_categories`: "Public read access to exercise categories"; `public.muscle_groups`: "Public read access to muscle groups"; `public.equipment`: "Public read access to equipment"; `public.movement_patterns`: "Public read access to movement patterns"; `public.exercise_types`: "Public read access to exercise types"; `public.exercise_tags`: "Public read access to exercise tags"; `public.exercises`: "Public read access to exercises"; `public.exercise_muscles`: "Public read access to exercise_muscles"; `public.exercise_equipment`: "Public read access to exercise_equipment"; `public.exercise_tags_map`: "Public read access to exercise_tags_map"; `public.exercise_variations`: "Public read access to exercise_variations"; `public.exercise_alternatives`: "Public read access to exercise_alternatives".
- Drops policies: None.
- Explicit indexes (name → table): `idx_exercises_slug` → `public.exercises`; `idx_exercises_category` → `public.exercises`; `idx_exercises_pattern` → `public.exercises`; `idx_exercises_type` → `public.exercises`; `idx_exercise_muscles_primary` → `public.exercise_muscles`.
- Explicit ACLs: None.
- Prerequisites: Native Auth; modern catalogue branch.
- Transactions: No executable top-level BEGIN/COMMIT; caller must supply any desired transaction/lock policy.
- Replay / data and destructive-operation assessment: Mostly guarded enum/tables/indexes; public-read policies are one DO block with duplicate_object handler, so one duplicate rolls back/skips other creations in that block. Seeds four lookup families with conflict-ignore. Conflicts with 002 variation columns/metadata; no actual exercise catalogue rows supplied.

### phase_4d_progress_analytics.sql

- Identifier: `phase_4d_progress_analytics`.
- Creates tables: `public.progress_statistics`, `public.progress_snapshots`, `public.achievements`, `public.user_achievements`, `public.user_milestones`.
- Targeted tables (including RLS): `public.progress_statistics`, `public.progress_snapshots`, `public.achievements`, `public.user_achievements`, `public.user_milestones`.
- Functions: None. Triggers: `update_progress_stats_modtime`. Views: None.
- Creates policies: `public.progress_statistics`: "Members Read Own Stats"; `public.progress_snapshots`: "Members Read Own Snapshots"; `public.achievements`: "Public Read Achievements"; `public.user_achievements`: "Members Read Own Unlocked Achievements"; `public.user_milestones`: "Members Read Own Milestones".
- Drops policies: None.
- Explicit indexes (name → table): None.
- Explicit ACLs: None.
- Prerequisites: 4A/001 timestamp helper; native Auth.
- Transactions: No executable top-level BEGIN/COMMIT; caller must supply any desired transaction/lock policy.
- Replay / data and destructive-operation assessment: Guarded alternative to 004; trigger/policy checks by name cannot verify shape. Original snapshot_date contract remains. No data rewrite; no explicit grants.

### phase_4e_intelligence.sql

- Identifier: `phase_4e_intelligence`.
- Creates tables: `public.ai_memory`, `public.recovery_logs`, `public.user_goals`, `public.recommendations`.
- Targeted tables (including RLS): `public.ai_memory`, `public.recovery_logs`, `public.user_goals`, `public.recommendations`.
- Functions: None. Triggers: `update_ai_memory_modtime`, `update_recovery_logs_modtime`, `update_user_goals_modtime`. Views: None.
- Creates policies: `public.ai_memory`: "Members manage own memory"; `public.recovery_logs`: "Members manage own recovery"; `public.user_goals`: "Members manage own goals"; `public.recommendations`: "Members read own recommendations".
- Drops policies: None.
- Explicit indexes (name → table): None.
- Explicit ACLs: None.
- Prerequisites: 4A/001 timestamp helper; native Auth.
- Transactions: No executable top-level BEGIN/COMMIT; caller must supply any desired transaction/lock policy.
- Replay / data and destructive-operation assessment: Guarded alternative to 005 but omits nutrition_logs. Creates guarded timestamp triggers as defined; no conversion. Cannot alone satisfy 010 nutrition index.

### phase_4f_ai_runtime.sql

- Identifier: `phase_4f_ai_runtime`.
- Creates tables: `public.ai_conversations`, `public.ai_messages`, `public.ai_tool_executions`.
- Targeted tables (including RLS): `public.ai_conversations`, `public.ai_messages`, `public.ai_tool_executions`.
- Functions: None. Triggers: `update_ai_conversations_modtime`. Views: None.
- Creates policies: `public.ai_conversations`: "Members manage own conversations"; `public.ai_messages`: "Members manage own messages"; `public.ai_tool_executions`: "Members read own tool executions".
- Drops policies: None.
- Explicit indexes (name → table): None.
- Explicit ACLs: None.
- Prerequisites: 4A/001 timestamp helper; native Auth.
- Transactions: No executable top-level BEGIN/COMMIT; caller must supply any desired transaction/lock policy.
- Replay / data and destructive-operation assessment: Guarded alternative to 006. Owner conversation/message policies plus own tool-audit SELECT. Trigger and policy name guards do not verify definitions; no explicit grants. Must precede 8J.

### phase_7a_billing.sql

- Identifier: `phase_7a_billing`.
- Creates tables: `public.subscriptions`, `public.invoices`, `public.payment_events`, `public.feature_usage`.
- Targeted tables (including RLS): `public.subscriptions`, `public.invoices`, `public.payment_events`, `public.feature_usage`.
- Functions: None. Triggers: `update_subscriptions_modtime`, `update_feature_usage_modtime`. Views: None.
- Creates policies: `public.subscriptions`: "Users read own subscription"; `public.invoices`: "Users read own invoices"; `public.feature_usage`: "Users read own feature usage".
- Drops policies: None.
- Explicit indexes (name → table): `idx_subscriptions_user_id` → `public.subscriptions`; `idx_subscriptions_tier` → `public.subscriptions`; `idx_subscriptions_status` → `public.subscriptions`; `idx_invoices_user_id` → `public.invoices`; `idx_payment_events_event_id` → `public.payment_events`; `idx_feature_usage_user_feature` → `public.feature_usage`.
- Explicit ACLs: None.
- Prerequisites: profiles; timestamp helper; native auth.
- Transactions: No executable top-level BEGIN/COMMIT; caller must supply any desired transaction/lock policy.
- Replay / data and destructive-operation assessment: Guarded four enums/tables/triggers/policies, free subscription backfill ON CONFLICT. Shape is assumed; no payment_events browser policy and no explicit table grants. Reapplying earlier definitions is not a billing-state reconciliation.

### phase_7b_trial_foundation.sql

- Identifier: `phase_7b_trial_foundation`.
- Creates tables: None.
- Targeted tables (including RLS): `public.subscriptions`.
- Functions: `public.handle_new_user`. Triggers: `on_auth_user_created`. Views: None.
- Creates policies: None.
- Drops policies: None.
- Explicit indexes (name → table): `idx_subscriptions_trial_ends_at` → `public.subscriptions`; `idx_subscriptions_provider` → `public.subscriptions`; `idx_subscriptions_razorpay_sub_id` → `public.subscriptions`.
- Explicit ACLs: None.
- Prerequisites: 7A subscription enums/table; 4A modern identity and its profile preferences/settings; native auth.
- Transactions: No executable top-level BEGIN/COMMIT; caller must supply any desired transaction/lock policy.
- Replay / data and destructive-operation assessment: Guarded columns/check/indexes; replaces signup function and drops/recreates auth trigger. Adds trial/Razorpay fields and fills null provider. New signups get trial/demo behavior; does not backfill all existing profiles into a trial. Public function search path is later hardened by 11.

### phase_8b_organization_staff_foundation.sql

- Identifier: `phase_8b_organization_staff_foundation`.
- Creates tables: `public.organization_members`.
- Targeted tables (including RLS): `public.organizations`, `public.organization_invitations`, `public.organization_members`, `public.organization_locations`, `public.organization_branding`, `public.organization_settings`, `public.organization_audit_logs`.
- Functions: `public.is_org_member`. Triggers: None. Views: None.
- Creates policies: `public.organizations`: "Members view assigned organization"; `public.organizations`: "Owners update organization"; `public.organization_members`: "Members view tenant memberships"; `public.organization_members`: "Staff managers manage organization members"; `public.organization_locations`: "Members view organization locations"; `public.organization_locations`: "Managers manage organization locations"; `public.organization_branding`: "Members view organization branding"; `public.organization_branding`: "Managers update organization branding"; `public.organization_settings`: "Staff view organization settings"; `public.organization_settings`: "Owners update organization settings"; `public.organization_invitations`: "Staff view organization invitations"; `public.organization_invitations`: "Managers manage organization invitations"; `public.organization_audit_logs`: "Managers view organization audit logs"; `public.organization_audit_logs`: "System insert audit logs".
- Drops policies: `public.organizations`: "Tenant organization access policy"; `public.organization_locations`: "Tenant locations access policy"; `public.organization_branding`: "Tenant branding access policy"; `public.organization_settings`: "Tenant settings access policy"; `public.organization_staff`: "Tenant staff access policy"; `public.organization_invitations`: "Tenant invitations access policy"; `public.organization_audit_logs`: "Tenant audit logs access policy".
- Explicit indexes (name → table): `idx_organizations_owner_id` → `public.organizations`; `idx_org_members_org_user` → `public.organization_members`; `idx_org_members_user_role` → `public.organization_members`; `idx_org_members_org_role` → `public.organization_members`; `idx_organization_invitations_token` → `public.organization_invitations`; `idx_organization_invitations_org` → `public.organization_invitations`.
- Explicit ACLs: None.
- Prerequisites: 008 org/staff/locations/invitations; native Auth; profiles for subsequent 8D link.
- Transactions: No executable top-level BEGIN/COMMIT; caller must supply any desired transaction/lock policy.
- Replay / data and destructive-operation assessment: Partially guarded table/columns/indexes but unguarded policies. Backfills organization_staff to organization_members with DO UPDATE role/location; repeat can overwrite intervening membership choices. Drops seven older tenant policies and creates membership/owner policies. Recursive management policy needs 9A; 15A later removes browser mutations.

### phase_8d_member_management.sql

- Identifier: `phase_8d_member_management`.
- Creates tables: None.
- Targeted tables (including RLS): `public.organization_members`.
- Functions: None. Triggers: None. Views: None.
- Creates policies: None.
- Drops policies: None.
- Explicit indexes (name → table): `idx_org_members_org_status` → `public.organization_members`; `idx_org_members_org_created` → `public.organization_members`; `idx_org_members_org_role_created` → `public.organization_members`.
- Explicit ACLs: None.
- Prerequisites: 8B organization_members; profiles populated for every member user_id.
- Transactions: No executable top-level BEGIN/COMMIT; caller must supply any desired transaction/lock policy.
- Replay / data and destructive-operation assessment: Guarded extra profile FK and three indexes; global constraint-name test can miss a wrong-table collision. Existing orphan members fail validation. Re-enables RLS; no new policy or ACL.

### phase_8f_trainer_assignments.sql

- Identifier: `phase_8f_trainer_assignments`.
- Creates tables: `public.trainer_member_assignments`.
- Targeted tables (including RLS): `public.trainer_member_assignments`.
- Functions: None. Triggers: None. Views: None.
- Creates policies: `public.trainer_member_assignments`: "View organization trainer assignments"; `public.trainer_member_assignments`: "Manage organization trainer assignments".
- Drops policies: None.
- Explicit indexes (name → table): `idx_unique_active_member_trainer_assignment` → `public.trainer_member_assignments`; `idx_trainer_assignments_org_trainer` → `public.trainer_member_assignments`; `idx_trainer_assignments_org_member` → `public.trainer_member_assignments`.
- Explicit ACLs: None.
- Prerequisites: 008 org; profiles; 8B is_org_member and owner/membership tables.
- Transactions: No executable top-level BEGIN/COMMIT; caller must supply any desired transaction/lock policy.
- Replay / data and destructive-operation assessment: Guarded table/indexes, two unguarded policies: not replayable unchanged. Unique active assignment requires no duplicate active member rows. Management expression has no membership-active check; service enforcement alone does not prove direct API safety.

### phase_8h_organization_billing.sql

- Identifier: `phase_8h_organization_billing`.
- Creates tables: `public.organization_billing_accounts`, `public.organization_subscription_plans`, `public.organization_subscriptions`, `public.organization_invoices`, `public.organization_payment_events`.
- Targeted tables (including RLS): `public.organization_billing_accounts`, `public.organization_subscription_plans`, `public.organization_subscriptions`, `public.organization_invoices`, `public.organization_payment_events`.
- Functions: None. Triggers: None. Views: None.
- Creates policies: `public.organization_billing_accounts`: "Owners view organization billing account"; `public.organization_subscription_plans`: "Authenticated users view subscription plans"; `public.organization_subscriptions`: "Owners view organization subscription"; `public.organization_invoices`: "Owners and managers view organization invoices"; `public.organization_payment_events`: "Super admins view organization payment events".
- Drops policies: None.
- Explicit indexes (name → table): `idx_org_billing_accounts_org` → `public.organization_billing_accounts`; `idx_org_sub_plans_code` → `public.organization_subscription_plans`; `idx_org_sub_plans_active` → `public.organization_subscription_plans`; `idx_org_subs_org` → `public.organization_subscriptions`; `idx_org_subs_status` → `public.organization_subscriptions`; `idx_org_subs_razorpay_sub_id` → `public.organization_subscriptions`; `idx_org_invoices_org` → `public.organization_invoices`; `idx_org_invoices_status` → `public.organization_invoices`; `idx_org_invoices_number` → `public.organization_invoices`; `idx_org_invoices_issued` → `public.organization_invoices`; `idx_org_pay_events_event_id` → `public.organization_payment_events`; `idx_org_pay_events_org` → `public.organization_payment_events`; `idx_org_pay_events_status` → `public.organization_payment_events`.
- Explicit ACLs: None.
- Prerequisites: 008/8B org/member/owner; auth users; independent organization billing objects.
- Transactions: No executable top-level BEGIN/COMMIT; caller must supply any desired transaction/lock policy.
- Replay / data and destructive-operation assessment: Guarded tables/indexes/configuration seeds but five unguarded policies: not replayable unchanged. Seeds disabled/unconfigured plan prices; no provider calls. Historical role policies are superseded in part by 15A; do not reapply after that hardening.

### phase_8i_1_recipient_read_state.sql

- Identifier: `phase_8i_1_recipient_read_state`.
- Creates tables: `public.organization_notification_reads`.
- Targeted tables (including RLS): `public.organization_notification_reads`.
- Functions: None. Triggers: None. Views: None.
- Creates policies: `public.organization_notification_reads`: "Users view own notification read state"; `public.organization_notification_reads`: "Users mark notifications read for themselves".
- Drops policies: None.
- Explicit indexes (name → table): `idx_org_notif_reads_user` → `public.organization_notification_reads`; `idx_org_notif_reads_org` → `public.organization_notification_reads`.
- Explicit ACLs: None.
- Prerequisites: 8I organization_notifications first; organizations and Auth users.
- Transactions: No executable top-level BEGIN/COMMIT; caller must supply any desired transaction/lock policy.
- Replay / data and destructive-operation assessment: Guarded tables/indexes/policies. Lexical order wrongly puts this before its parent migration; explicit order required. Recipient reads table does not itself constrain a notification/organization pair by composite FK.

### phase_8i_organization_notifications.sql

- Identifier: `phase_8i_organization_notifications`.
- Creates tables: `public.organization_notifications`.
- Targeted tables (including RLS): `public.organization_notifications`.
- Functions: None. Triggers: None. Views: None.
- Creates policies: `public.organization_notifications`: "Authorized tenant members read organization notifications"; `public.organization_notifications`: "Recipients update read state of organization notifications".
- Drops policies: None.
- Explicit indexes (name → table): `idx_org_notifications_org` → `public.organization_notifications`; `idx_org_notifications_recipient` → `public.organization_notifications`; `idx_org_notifications_role` → `public.organization_notifications`; `idx_org_notifications_read` → `public.organization_notifications`; `idx_org_notifications_created` → `public.organization_notifications`; `idx_org_notifications_dedup` → `public.organization_notifications`; `uq_org_notifications_active_dedup` → `public.organization_notifications`.
- Explicit ACLs: None.
- Prerequisites: 008/8B org/member/owner; auth users.
- Transactions: No executable top-level BEGIN/COMMIT; caller must supply any desired transaction/lock policy.
- Replay / data and destructive-operation assessment: Guarded table/index/policy blocks; partial unique unread dedup index needs clean data. Update policy allows more than read-state columns unless grants constrain it. Old membership roles lack active-status check. No email/provider operations.

### phase_8j_b2b_trinetra.sql

- Identifier: `phase_8j_b2b_trinetra`.
- Creates tables: None.
- Targeted tables (including RLS): `public.ai_conversations`.
- Functions: None. Triggers: None. Views: None.
- Creates policies: `public.ai_conversations`: "Users manage own consumer conversations"; `public.ai_conversations`: "Authorized staff manage organization advisor conversations".
- Drops policies: `public.ai_conversations`: "Members manage own conversations".
- Explicit indexes (name → table): `idx_ai_conversations_org_scope` → `public.ai_conversations`; `idx_ai_conversations_user_org_scope` → `public.ai_conversations`; `idx_ai_conversations_scope` → `public.ai_conversations`.
- Explicit ACLs: None.
- Prerequisites: 4F or 006 conversation tables; 008/8B org/owner/staff.
- Transactions: No executable top-level BEGIN/COMMIT; caller must supply any desired transaction/lock policy.
- Replay / data and destructive-operation assessment: Guarded columns/check/indexes but consumer CREATE POLICY unguarded, so not replayable unchanged. Drops original conversation policy; advisor policy has historical metadata/staff authorization later replaced by 15A. Reapplying after 15A can reopen the older boundary.

### phase_9a_rls_recursion_fix.sql

- Identifier: `phase_9a_rls_recursion_fix`.
- Creates tables: None.
- Targeted tables (including RLS): None.
- Functions: `public.is_org_manager`. Triggers: None. Views: None.
- Creates policies: `public.organization_members`: "Staff managers manage organization members".
- Drops policies: `public.organization_members`: "Staff managers manage organization members".
- Explicit indexes (name → table): None.
- Explicit ACLs: `REVOKE ALL ON FUNCTION public.is_org_manager(UUID) FROM PUBLIC`; `REVOKE ALL ON FUNCTION public.is_org_manager(UUID) FROM anon`; `GRANT EXECUTE ON FUNCTION public.is_org_manager(UUID) TO authenticated`; `GRANT EXECUTE ON FUNCTION public.is_org_manager(UUID) TO service_role`.
- Prerequisites: 8B organization_members management policy, org owner/membership tables; privileged migration executor.
- Transactions: No executable top-level BEGIN/COMMIT; caller must supply any desired transaction/lock policy.
- Replay / data and destructive-operation assessment: Replaceable definer helper with fixed search path; checks actual owner/BYPASSRLS/table owner/FORCE RLS before policy replacement. Guarded DROP/CREATE policy is replayable if ownership gate passes. Its role check omits inactive status; 15A later removes mutation policy, which this migration would recreate if run afterward.

### phase_9b_legacy_identity_bridge.sql

- Identifier: `phase_9b_legacy_identity_bridge`.
- Creates tables: `public.legacy_user_id_map`.
- Targeted tables (including RLS): `public.legacy_user_id_map`, `public.water_logs`.
- Functions: `public.sync_water_logs_compatibility`. Triggers: `trg_sync_water_logs_compatibility`. Views: None.
- Creates policies: `public.legacy_user_id_map`: "Users view own legacy mapping"; `public.legacy_user_id_map`: "Service role manages legacy mapping"; `public.water_logs`: "Members manage own water logs"; `public.water_logs`: "Service role manages water logs".
- Drops policies: `public.legacy_user_id_map`: "Users view own legacy mapping"; `public.legacy_user_id_map`: "Service role manages legacy mapping"; `public.water_logs`: "Members manage own water logs"; `public.water_logs`: "Service role manages water logs".
- Explicit indexes (name → table): `idx_legacy_user_map_profile` → `public.legacy_user_id_map`; `idx_legacy_user_map_email` → `public.legacy_user_id_map`; `idx_water_logs_profile_id` → `public.water_logs`; `idx_water_logs_created_at` → `public.water_logs`.
- Explicit ACLs: `REVOKE ALL ON TABLE public.legacy_user_id_map FROM PUBLIC`; `REVOKE ALL ON TABLE public.legacy_user_id_map FROM anon`; `GRANT SELECT ON TABLE public.legacy_user_id_map TO authenticated`; `GRANT ALL ON TABLE public.legacy_user_id_map TO service_role`; `REVOKE ALL ON TABLE public.water_logs FROM PUBLIC`; `REVOKE ALL ON TABLE public.water_logs FROM anon`; `GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.water_logs TO authenticated`; `GRANT ALL ON TABLE public.water_logs TO service_role`; `GRANT USAGE, SELECT ON SEQUENCE public.water_logs_id_seq TO authenticated`; `GRANT USAGE, SELECT ON SEQUENCE public.water_logs_id_seq TO service_role`.
- Prerequisites: Integer public.users(id,google_id,email); profiles and native auth metadata; integer water_logs(intake_amount,user_id,created_at) and water_logs_id_seq; verified historical records.
- Transactions: No executable top-level BEGIN/COMMIT; caller must supply any desired transaction/lock policy.
- Replay / data and destructive-operation assessment: Data-specific migration, not a generic bootstrap: requires exactly two mappings (IDs 148/151), at least 13 hydration rows and fixed unmapped counts for IDs 153/147. Adds/backfills profile_id/amount_ml, relaxes user_id NOT NULL, replaces water/map RLS and compatibility trigger. Conflicts with 011 map. Guards do not make data assertions portable. Rollback/destructive SQL in header comments is not executed.

## Appendix B — Older/supplemental source SQL inventory

These thirteen files are outside the canonical DDL directory and are not approved migration inputs. The ten legacy SQL files use guarded tables/columns/indexes but have no explicit functions/triggers, RLS/policies, grants/revokes, top-level transaction boundaries, DROP TABLE or DELETE FROM. Duplicate prefixes 003/004/005 are not unique migration IDs. No guarded operation proves shape convergence.

### schema.sql

- Identifier: `schema` (historical source, not an asserted applied version).
- Creates tables: `users`, `progress`, `daily_plans`, `fitness_profiles`, `workout_plans`, `workout_sessions`, `workout_progress`, `chatbot_generated_plans`, `workout_logs`, `progress_logs`, `user_stats`.
- Explicit indexes: None.
- Functions: None.
- Dependencies / replay / destructive-operation / security assessment: MySQL-only legacy base (AUTO_INCREMENT/ENGINE); not PostgreSQL input. Integer user/plan/session IDs. Unguarded creation. No functions/triggers, RLS/policies, ACLs, transaction wrapper or data deletion.

### schema-postgres.sql

- Identifier: `schema-postgres` (historical source, not an asserted applied version).
- Creates tables: `allowed_users`, `users`, `progress`, `daily_plans`, `fitness_profiles`, `workout_plans`, `workout_sessions`, `workout_progress`, `chatbot_generated_plans`, `workout_logs`, `progress_logs`, `user_stats`, `meal_plans`, `nutrition_logs`, `user_streaks`, `user_badges`, `push_subscriptions`, `user_notification_settings`, `user_progress`, `admins`, `membership_plans`, `memberships`, `template_workout_plans`, `template_diet_plans`, `user_workout_assignments`, `user_diet_assignments`, `pt_assignments`.
- Explicit indexes: None.
- Functions: `update_updated_at_column`.
- Dependencies / replay / destructive-operation / security assessment: Legacy PostgreSQL integer base; supplies users/admins/memberships/assignments referenced later. Guarded tables do not reconcile shape. Seeds a static allowed-user list (identities not copied or printed). update_updated_at_column plus three replacement timestamp triggers: trg_fitness_profiles_updated_at, trg_user_stats_updated_at, trg_memberships_updated_at. No RLS/policies/ACL/transaction setup or table/row deletion. Conflicts with UUID domain branches; not approved bootstrap input.

### v2_additive_migration.sql

- Identifier: `v2_additive_migration` (historical source, not an asserted applied version).
- Creates tables: `public.profiles`, `public.v2_fitness_profiles`, `public.user_preferences`, `public.member_settings`, `public.exercise_categories`, `public.muscle_groups`, `public.equipment`, `public.movement_patterns`, `public.exercise_types`, `public.exercise_tags`, `public.exercises`, `public.exercise_muscles`, `public.exercise_equipment`, `public.exercise_tags_map`, `public.exercise_variations`, `public.exercise_alternatives`, `public.programs`, `public.program_versions`, `public.workout_blocks`, `public.workout_weeks`, `public.workout_days`, `public.workout_day_exercises`, `public.v2_workout_sessions`, `public.exercise_sessions`, `public.exercise_sets`, `public.workout_events`, `public.progress_statistics`, `public.progress_snapshots`, `public.achievements`, `public.user_achievements`, `public.user_milestones`, `public.ai_memory`, `public.recovery_logs`, `public.v2_nutrition_logs`, `public.user_goals`, `public.recommendations`, `public.ai_conversations`, `public.ai_messages`, `public.ai_tool_executions`.
- Explicit indexes: None.
- Functions: `public.handle_new_user`, `update_modified_column`.
- Dependencies / replay / destructive-operation / security assessment: Monolithic UUID alternative: modern fitness name but old catalogue variation columns, programme hierarchy, indirect exercise sets, UUID session day FK and aggregate v2_nutrition_logs. Tables are guarded; enums/triggers/policies are unguarded. Not replayable or compatible with 10A/10B. Two functions, fourteen triggers, RLS on created tables and 43 policies; no explicit grants/revokes, top-level transaction, table drop or row deletion. Signup inserts are function-body behavior. Native Auth/roles required.
- Triggers: `on_auth_user_created`, `update_profiles_modtime`, `update_fitness_profiles_modtime`, `update_user_preferences_modtime`, `update_member_settings_modtime`, `update_exercises_modtime`, `update_programs_modtime`, `update_workout_sessions_modtime`, `update_progress_stats_modtime`, `update_ai_memory_modtime`, `update_recovery_logs_modtime`, `update_nutrition_logs_modtime`, `update_user_goals_modtime`, `update_ai_conversations_modtime`.
- Policies: `public.profiles`: "Users can read own profile"; `public.profiles`: "Users can update own profile"; `public.v2_fitness_profiles`: "Users can read own fitness profile"; `public.v2_fitness_profiles`: "Users can update own fitness profile"; `public.user_preferences`: "Users can read own preferences"; `public.user_preferences`: "Users can update own preferences"; `public.member_settings`: "Users can read own settings"; `public.member_settings`: "Users can update own settings"; `public.exercise_categories`: "Public Read Access"; `public.muscle_groups`: "Public Read Access"; `public.equipment`: "Public Read Access"; `public.movement_patterns`: "Public Read Access"; `public.exercise_types`: "Public Read Access"; `public.exercise_tags`: "Public Read Access"; `public.exercises`: "Public Read Access"; `public.exercise_muscles`: "Public Read Access"; `public.exercise_equipment`: "Public Read Access"; `public.exercise_tags_map`: "Public Read Access"; `public.exercise_variations`: "Public Read Access"; `public.exercise_alternatives`: "Public Read Access"; `public.program_versions`: "Public Read Published Versions"; `public.programs`: "Public Read Programs"; `public.workout_blocks`: "Public Read Blocks"; `public.workout_weeks`: "Public Read Weeks"; `public.workout_days`: "Public Read Days"; `public.workout_day_exercises`: "Public Read Day Exercises"; `public.v2_workout_sessions`: "Members Manage Own Sessions"; `public.exercise_sessions`: "Members Manage Own Exercise Sessions"; `public.exercise_sets`: "Members Manage Own Sets"; `public.workout_events`: "Members Manage Own Events"; `public.progress_statistics`: "Members Read Own Stats"; `public.progress_snapshots`: "Members Read Own Snapshots"; `public.achievements`: "Public Read Achievements"; `public.user_achievements`: "Members Read Own Unlocked Achievements"; `public.user_milestones`: "Members Read Own Milestones"; `public.ai_memory`: "Members manage own memory"; `public.recovery_logs`: "Members manage own recovery"; `public.v2_nutrition_logs`: "Members manage own nutrition"; `public.user_goals`: "Members manage own goals"; `public.recommendations`: "Members read own recommendations"; `public.ai_conversations`: "Members manage own conversations"; `public.ai_messages`: "Members manage own messages"; `public.ai_tool_executions`: "Members read own tool executions".

### legacy/migrations/002_create_fitness_profiles.sql

- Identifier: `002_create_fitness_profiles` (historical source, not an asserted applied version).
- Creates tables: `fitness_profiles`.
- Explicit indexes: None.
- Functions: None.
- Dependencies / replay / destructive-operation / security assessment: Legacy integer fitness_profiles.user_id FK users; users required first. Guarded table; incompatible with 001 UUID fitness_profiles.

### legacy/migrations/003_create_ai_plan_tables.sql

- Identifier: `003_create_ai_plan_tables` (historical source, not an asserted applied version).
- Creates tables: `chatbot_generated_workouts`, `chatbot_generated_diets`, `user_fitness_plans`, `user_meal_tracking`, `user_progress`.
- Explicit indexes: None.
- Functions: None.
- Dependencies / replay / destructive-operation / security assessment: Legacy users required. Five AI-plan/meal/progress tables referenced by reset and macro changes. Guarded creation cannot reconcile existing JSON/column shapes.

### legacy/migrations/003_create_workout_tables.sql

- Identifier: `003_create_workout_tables` (historical source, not an asserted applied version).
- Creates tables: `workout_plans`, `workout_logs`.
- Explicit indexes: None.
- Functions: None.
- Dependencies / replay / destructive-operation / security assessment: Legacy users required; workout_logs references integer workout_plans. Guarded table creation; existing root definitions are not upgraded.

### legacy/migrations/004_create_activity_tables.sql

- Identifier: `004_create_activity_tables` (historical source, not an asserted applied version).
- Creates tables: `activity_logs`, `activity_tracking_state`.
- Explicit indexes: `idx_user_created` on `activity_logs`.
- Functions: None.
- Dependencies / replay / destructive-operation / security assessment: Legacy users required; two activity tables and idx_user_created. No UUID bridge or tenant enforcement.

### legacy/migrations/004_create_progress_dashboard.sql

- Identifier: `004_create_progress_dashboard` (historical source, not an asserted applied version).
- Creates tables: `progress_logs`, `user_stats`.
- Explicit indexes: None.
- Functions: None.
- Dependencies / replay / destructive-operation / security assessment: Legacy users required; progress_logs/user_stats overlap root PostgreSQL definitions. Guarded creation leaves pre-existing shapes unchanged.

### legacy/migrations/005_create_water_tables.sql

- Identifier: `005_create_water_tables` (historical source, not an asserted applied version).
- Creates tables: `water_logs`, `water_goals`, `daily_hydration_progress`.
- Explicit indexes: `idx_user_date` on `water_logs`; `idx_user_active` on `water_goals`.
- Functions: None.
- Dependencies / replay / destructive-operation / security assessment: Legacy users required; integer water_logs with intake_amount and implicit serial water_logs_id_seq, water_goals, daily_hydration_progress and two hydration indexes. Supplies historical shape for 9B, without its verified records.

### legacy/migrations/005_nutrition_system.sql

- Identifier: `005_nutrition_system` (historical source, not an asserted applied version).
- Creates tables: `nutrition_logs`, `meal_plans`.
- Explicit indexes: None.
- Functions: None.
- Dependencies / replay / destructive-operation / security assessment: Legacy users required; integer per-food nutrition_logs/meal_plans. Conflicts with 005 UUID daily nutrition_logs. Provides date for 010 if this compatible branch is selected.

### legacy/migrations/006_workout_tracker_redesign.sql

- Identifier: `006_workout_tracker_redesign` (historical source, not an asserted applied version).
- Creates tables: `workout_sessions`, `workout_progress`, `chatbot_generated_plans`.
- Explicit indexes: None.
- Functions: None.
- Dependencies / replay / destructive-operation / security assessment: Requires integer users/workout_plans; alters workout_plans with guarded calorie/difficulty columns and creates integer sessions/progress/generated plans. Different session FKs/fields from 003/10B; no conversion.

### legacy/migrations/007_create_progress_tables.sql

- Identifier: `007_create_progress_tables` (historical source, not an asserted applied version).
- Creates tables: `weekly_progress`, `daily_fitness_stats`.
- Explicit indexes: None.
- Functions: None.
- Dependencies / replay / destructive-operation / security assessment: Legacy users required; weekly_progress/daily_fitness_stats with per-user/date uniqueness. Distinct from UUID progress_statistics/progress_snapshots.

### legacy/migrations/008_add_macros_to_user_progress.sql

- Identifier: `008_add_macros_to_user_progress` (historical source, not an asserted applied version).
- Creates tables: `ai_chat_logs`.
- Explicit indexes: `idx_acl_user_date` on `ai_chat_logs`; `idx_acl_user_type_key` on `ai_chat_logs`.
- Functions: None.
- Dependencies / replay / destructive-operation / security assessment: Requires integer users and user_progress from legacy AI-plan/root schema; alters protein/carbs/fats with guards; creates ai_chat_logs and two indexes.

Nine ignored backup files are additional snapshot/data artifacts, not nine migrations. Section 6.1 describes schema observations. Auth/data contents were not inspected; all nine hashes are below. No snapshot was generated/restored.

## Appendix C — SHA-256 preservation manifest

Pre-report fingerprints below are compared with a final reread, recorded after Appendix D. Canonical/supplemental sources were captured before report creation; ignored backups and the ignored legacy runner were captured on discovery, also before report creation. No environment-file digest is disclosed.

### Canonical migrations (37)

| File | SHA-256 (before; final comparison must match) |
| --- | --- |
| `001_identity_domain.sql` | `b9937034fdd7546e2aa630ac3d5ad1641a32acacc48d6f9b53311f1c482ac92f` |
| `002_exercise_library.sql` | `e288ff8c918e0d285029b47da45361d9586a8cd2a7ab56c32ae57923aa832464` |
| `003_workout_engine.sql` | `fbde23392b7467ef37998452f4b032e08f9f137dba805d83f9b615c485879295` |
| `004_progress_analytics.sql` | `51bed413062fb238ef55ae5b82075bc036f28b1a6ddbe735aa4ba755bd337c98` |
| `005_intelligence_domain.sql` | `057275f4399a86dbd894b82ad4fe3da826ef819d55b5d254e5f762e25630e90c` |
| `006_ai_runtime.sql` | `f060a38741e901dc5fc5c666bdfd888be1bc00e7dbf6e90a82ab7a52801bec68` |
| `008_multi_tenant_saas_foundation.sql` | `c2f5ef4f0be3687a7ca68467e56d6e8750ed5b7c4ec6e4816b49ad2ccc0bab8e` |
| `009_ai_memory_and_usage.sql` | `bdfbe1e9faece81723c44de1000a6f239e2f1a99a7ce5f4f3616a342ad6b0ecc` |
| `010_analytics_and_attendance.sql` | `39b835b00e4d3a3ddab3c7865f1ead89fabc114a9f932c44e0ff2739af5ec99c` |
| `011_phase3_tenant_rls_consolidation.sql` | `e9e46c6ccaadc0277c778032fe44b72785c2f93a0987c3d34daaa3674a7571e1` |
| `phase_10a_nutrition_core_schema.sql` | `ebb3d52296ce395a3b3d29b7b9b4a7e1d132639c1cbcf959e295526416b2ce40` |
| `phase_10b_workout_core_schema.sql` | `498378123444bc865b6bfdf8b8f0b449dfb637e5fbcf79858dac6084538a477f` |
| `phase_11_prelaunch_hardening.sql` | `60a21ec0fe50a7755f00295e4a336a715963d4f0e1d3c4a8b3b37c616a6c1701` |
| `phase_12b_consumer_analytics_persistence.sql` | `008d7973c251f276a88ff04c26c76298a027b06e70fbaf09d2cf08ae40fe7703` |
| `phase_12_legacy_routine_hardening.sql` | `a53f714c7adbcebd81bf08daa8c16557f073cd9a1c990f0324c314f07b9396de` |
| `phase_13b_foreign_key_indexes.sql` | `3f42636fcaf2333d50fe479bce1bbd695f88b17b515754fcaa5965ca8459ee3f` |
| `phase_15a_authorization_security.sql` | `dc3fc950422c9ad4025d82b4f6492333a17becb953965d27fec7392ae8b56bbb` |
| `phase_15b_consumer_billing_integrity.sql` | `1d4f357d444a0fdbce2f4f84d6f7db0d44be7c93e87d10c356beb95364266c1f` |
| `phase_15c1_billing_state_corrections.sql` | `0f6b53e234d4793ac7b1d37295d86ef68131cabf6b51440cb8d77392af2d120f` |
| `phase_15c2_consumer_reversal_policy.sql` | `fab2d4bf6ed077fb2d5caa09948fb061b04ac6c2bd05696a607899387915ea7c` |
| `phase_16b_core_mvp.sql` | `a706aa4ca4360afd99e212957b6b446d7425a92d7c9622991cd7722922afc8c1` |
| `phase_4a_identity_bridge.sql` | `1cd937dfd35a0ac94f0b09b9a00b54f807516f33d6eacb540defd5d72e56dc58` |
| `phase_4b_exercise_domain.sql` | `ee32d56dd736283e71c8f0e67e9a662925de2972823d6cbe94edcceaa0ffde3a` |
| `phase_4d_progress_analytics.sql` | `6d34f0965843c291e1af87e1556b78b97c7f6f9bdec2b89098e5dd8216deffb6` |
| `phase_4e_intelligence.sql` | `fdef7c5078b3fae516e9e72f42c43bf8f5b8f67b933e4584d000d7c38760870f` |
| `phase_4f_ai_runtime.sql` | `21a417eedd31b479df76b9cdd5da38a05aea54637d6b11c701df6399364b88ec` |
| `phase_7a_billing.sql` | `86669dc17dc7b2785d246bb1d392fd2a43f6c93c081a53df11b9100abdb56ddf` |
| `phase_7b_trial_foundation.sql` | `9eac8afd22023d17f17f6eea094b4e0e4108d6b1e86f02e11d354095fd13aec0` |
| `phase_8b_organization_staff_foundation.sql` | `e04751e671f165732a9ed485dbb92909df63e7e4f93f15f35a18ba1bb9c93232` |
| `phase_8d_member_management.sql` | `7a1767ee48c489d51f6b4f68e9e869fccb0756e573da709dbf338402a343e95e` |
| `phase_8f_trainer_assignments.sql` | `2985a5c4eb8ececf59855c8a845e8b95a7b6d1fdcc6ca5246b55c6adb9562c95` |
| `phase_8h_organization_billing.sql` | `8b580737a2a347203a4c414bf9632df2bfd5aaf098698acdd39eb8f4aa11880a` |
| `phase_8i_1_recipient_read_state.sql` | `5a96619162d7f2e6539e6b0df012d412e220415d61cc078d8098660e01d9af8d` |
| `phase_8i_organization_notifications.sql` | `69d84f02b076f326d0c069fa9ddbbb20322bb478b9a8501e48af20c601a94a0e` |
| `phase_8j_b2b_trinetra.sql` | `3700b4859639a868bd6f1dd212f5d9c2feeee0521d4ceff44f43e3f5eae95cd6` |
| `phase_9a_rls_recursion_fix.sql` | `5d939b33ca6e9ed8adf7a80b8ed811ecc4887101940dab62ef64efbe55d8ee30` |
| `phase_9b_legacy_identity_bridge.sql` | `301cbcab819a5fee42702d4e64d9fa0dd2c9f0398a136a3e9d8e332f9a280330` |

### Supplemental source SQL (13)

| File | SHA-256 (before; final comparison must match) |
| --- | --- |
| `legacy/migrations/002_create_fitness_profiles.sql` | `0dd094c2ebb1cb55396282ddafe6a1e2260ee5682c82b5bdb785faed392e1a64` |
| `legacy/migrations/003_create_ai_plan_tables.sql` | `469d1c6339cf7269451ace45c40e453d59bf9a92b62fa7fc17781e7c595be71e` |
| `legacy/migrations/003_create_workout_tables.sql` | `16d5ab93adaab0a7ae569032def29d7791d0bef0f2d606e22394b513335cb11b` |
| `legacy/migrations/004_create_activity_tables.sql` | `f2d716112e697329d23644440831ebdaec87a885027602637e02ad2420436efc` |
| `legacy/migrations/004_create_progress_dashboard.sql` | `fb5ff1225390547044a24122c9977fdaf6045647c3d4688cc456539fb4d4e0c4` |
| `legacy/migrations/005_create_water_tables.sql` | `cf2094c7191ab0de77a66269927f857f84e6f73d88a28baa8056e8cb735a0ca7` |
| `legacy/migrations/005_nutrition_system.sql` | `417e021d6a58d3a6c1360fbe8d05503f1bad2a8c93800e924641c22e6ae0dc2f` |
| `legacy/migrations/006_workout_tracker_redesign.sql` | `53133cd1b2dc52a3a0780ac859e89f82a1fe4e3df6330b6d7203926c7c0f4efa` |
| `legacy/migrations/007_create_progress_tables.sql` | `2a476d705ad176687950ee91555d9c15dbb70608dd00dd92c55f592b71482317` |
| `legacy/migrations/008_add_macros_to_user_progress.sql` | `e722ac78471aa14336bbd40f1d41635772278ceed130381590a1c31210b75a29` |
| `schema.sql` | `f81032abdec017a75b70ce7db46409c8bd9c99ff27eca57692f922ac04437560` |
| `schema-postgres.sql` | `915f4324eaa482cec2f6b6cced8d7886062e0a6c81c908e7071ba5f5cde2ab38` |
| `v2_additive_migration.sql` | `26a05985d02dd5b5071e2f3832a2f833994c2780fff8b9defdff68ddd9fc6573` |

### Existing ignored backup artifacts (9)

| File under scratch/backups | SHA-256 (before; final comparison must match) |
| --- | --- |
| `striva_staging_baseline_25_auth.sql` | `75571544be589c99960ab622115ccd6ff98af68d7649c7eb43ae6816b1cf381c` |
| `striva_staging_baseline_25_data.sql` | `706f57b5bfc7c2bd351209e301b488d00b2262805fc216dd5b909fa70d3686a5` |
| `striva_staging_baseline_25_schema.sql` | `c3453c263596db44959715a55e40b856adc831eb3955f376bf5efb4930b78f14` |
| `striva_staging_baseline_26_auth.sql` | `405b34ee5face3a113958417b05f0bdfac1f0a0812e94ca110f55da21c7e91df` |
| `striva_staging_baseline_26_data.sql` | `48047912c9c61daee163960b4a8d877574da5dac2faf0a733892a4f27df08347` |
| `striva_staging_baseline_26_schema.sql` | `de41041ebf640e24752986e672d6819ac804d2979cae4e951267f1c3a0e28a24` |
| `striva_staging_baseline_28_auth.sql` | `7406da6c99a46bdfbba6f4d45df0886b796103a9c31d5332622dd6460436917b` |
| `striva_staging_baseline_28_data.sql` | `8fd6f2e3a1aaf4f18b81bd1212f6bc9766e4ef429a25ed6d775adbac4d33e679` |
| `striva_staging_baseline_28_schema.sql` | `e48aec899d02fc64affe42fd41c4a35c6faf48f614597e919c5f005554b376ca` |

### Migration runners

| File | SHA-256 (before; final comparison must match) |
| --- | --- |
| `backend/scripts/apply_staging_migrations.js` | `99380d09aadbeccf9335bc6188f0da6f8beecc8328b9fd4d714029e7adf5b3d1` |
| `legacy/migrations/run_migration.js` (ignored) | `47a8820fcb54db60338be1754b6575134f953ba1e3f437ec4ccdceb9bc752b4f` |

## Appendix D — Pre-existing working-tree state

Before this report: **1,111 tracked files; 79 nonignored untracked files; 144 modified tracked files; 223 porcelain entries** using --untracked-files=all. No staged changes were present. Five canonical SQL files (15A/15B/15C1/15C2/16B), the staging runner, later reports/tests/source and Phase 16A/16B evidence were already untracked. They are pre-existing work, not outputs of this phase.

Exact paths/statuses captured before report creation follow. All must persist unchanged, with only this report added at completion.

~~~text
 M .env.example
 M .gitignore
 M backend/.env.example
 M backend/src/app/app.ts
 M backend/src/config/env.ts
 M backend/src/database/supabase.ts
 M backend/src/logger/index.ts
 M backend/src/middleware/auth.middleware.ts
 M backend/src/middleware/auth.ts
 M backend/src/middleware/billing.ts
 M backend/src/middleware/entitlement.middleware.ts
 M backend/src/middleware/errorHandler.ts
 M backend/src/middleware/rbac.middleware.ts
 M backend/src/middleware/tenant.middleware.ts
 M backend/src/modules/admin/controllers/AdminController.ts
 M backend/src/modules/admin/routes.ts
 M backend/src/modules/ai/advisor/orgAdvisor.controller.ts
 M backend/src/modules/ai/advisor/orgAdvisor.routes.ts
 M backend/src/modules/ai/agents/AgentRunner.ts
 M backend/src/modules/ai/controllers/AIController.ts
 M backend/src/modules/ai/core/ContextBuilder.ts
 M backend/src/modules/ai/core/ConversationManager.ts
 M backend/src/modules/ai/core/ToolExecutor.ts
 M backend/src/modules/ai/safety/RateLimitGuard.ts
 M backend/src/modules/ai/tools/impl/TrinetraTools.ts
 M backend/src/modules/analytics/analytics.routes.ts
 M backend/src/modules/attendance/attendance.controller.ts
 M backend/src/modules/billing/controllers/BillingController.ts
 M backend/src/modules/billing/domain/BillingSchemas.ts
 M backend/src/modules/billing/organization/orgBilling.controller.ts
 M backend/src/modules/billing/organization/orgBilling.service.ts
 M backend/src/modules/billing/providers/IPaymentProvider.ts
 M backend/src/modules/billing/providers/RazorpayProvider.ts
 M backend/src/modules/billing/repositories/SubscriptionRepository.ts
 M backend/src/modules/billing/routes.ts
 M backend/src/modules/billing/services/BillingService.ts
 M backend/src/modules/billing/services/EntitlementService.ts
 M backend/src/modules/exercise/controllers/AdminExerciseController.ts
 M backend/src/modules/exercise/routes.ts
 M backend/src/modules/identity/domain/IdentitySchemas.ts
 M backend/src/modules/identity/repositories/IIdentityRepository.ts
 M backend/src/modules/identity/repositories/IdentityRepository.ts
 M backend/src/modules/identity/routes.ts
 M backend/src/modules/identity/services/IdentityService.ts
 M backend/src/modules/integrations/integration.routes.ts
 M backend/src/modules/intelligence/routes.ts
 M backend/src/modules/intelligence/services/ContextBuilderService.ts
 M backend/src/modules/nutrition/controllers/NutritionController.ts
 M backend/src/modules/nutrition/domain/NutritionSchemas.ts
 M backend/src/modules/nutrition/repositories/NutritionRepository.ts
 M backend/src/modules/nutrition/routes.ts
 M backend/src/modules/nutrition/services/NutritionService.ts
 M backend/src/modules/organization/organization.controller.ts
 M backend/src/modules/organization/organization.repository.ts
 M backend/src/modules/organization/organization.routes.ts
 M backend/src/modules/organization/organization.service.ts
 M backend/src/modules/progress/controllers/ProgressController.ts
 M backend/src/modules/progress/repositories/ProgressRepository.ts
 M backend/src/modules/progress/services/ProgressAnalyticsService.ts
 M backend/src/modules/trainer/trainer.controller.ts
 M backend/src/modules/workout/controllers/AdminWorkoutController.ts
 M backend/src/modules/workout/controllers/WorkoutController.ts
 M backend/src/modules/workout/domain/WorkoutSchemas.ts
 M backend/src/modules/workout/repositories/V2WorkoutSessionRepository.ts
 M backend/src/modules/workout/repositories/WorkoutPlanRepository.ts
 M backend/src/modules/workout/routes.ts
 M backend/src/modules/workout/services/WorkoutExecutionService.ts
 M backend/tests/security/admin_auth.security.test.ts
 M backend/tests/security/ai_chatbot_audit_remediation.security.test.ts
 M backend/tests/security/consumer_ai_analytics_api.security.test.ts
 M backend/tests/security/cross_user_isolation.security.test.ts
 M backend/tests/security/db5k_staging_target_guard.security.test.ts
 M backend/tests/security/entitlement.security.test.ts
 M backend/tests/security/global_trial_subscription_lifecycle.security.test.ts
 M backend/tests/security/monetization_lifecycle.security.test.ts
 M backend/tests/security/phase4_tenant_auth.security.test.ts
 M backend/tests/security/phase5_domain_apis.security.test.ts
 M backend/tests/security/phase6c_trinetra_tools.security.test.ts
 M backend/tests/security/phase6d_safety_analytics.security.test.ts
 M backend/tests/security/phase8b_organization_staff.security.test.ts
 M backend/tests/security/phase8c_gym_owner_shell.security.test.ts
 M backend/tests/security/phase8d_member_management.security.test.ts
 M backend/tests/security/phase8e_attendance_operations.security.test.ts
 M backend/tests/security/phase8f_trainer_management.security.test.ts
 M backend/tests/security/phase8g_owner_analytics.security.test.ts
 M backend/tests/security/phase8h_organization_billing.security.test.ts
 M backend/tests/security/phase8i_notifications_attention.security.test.ts
 M backend/tests/security/phase8j_b2b_trinetra.security.test.ts
 M backend/tests/security/phase8k_final_e2e_verification.security.test.ts
 M backend/tests/security/phase9a_rls_recursion_fix.security.test.ts
 M backend/tests/security/razorpay.security.test.ts
 M backend/tests/security/razorpay_hardening.security.test.ts
 M backend/tests/security/single_plan_pricing.security.test.ts
 M backend/tests/unit/db4_nutrition_workout_contracts.unit.test.ts
 M backend/tests/unit/db4l_remediation_regression.unit.test.ts
 M backend/tests/unit/db4n_acceptance_remediation.unit.test.ts
 M backend/tests/unit/landing_page_and_routing.unit.test.ts
 M backend/tests/unit/member_dashboard_resilience.unit.test.ts
 M backend/tests/unit/trinetra_runtime.unit.test.ts
 M backend/vitest.config.ts
 M docs/STRIVA_V2_API_SPEC.md
 M index.html
 M src/api/billingApi.ts
 M src/api/entitlementApi.ts
 M src/components/Login.tsx
 M src/context/AuthContext.tsx
 M src/design-system/billing/SubscriptionRequired.tsx
 M src/design-system/billing/TrialCountdownBanner.tsx
 M src/design-system/dashboard/StatusSummary.tsx
 M src/design-system/nutrition/LogMealModal.tsx
 M src/design-system/nutrition/MinimalHydrationSection.tsx
 M src/design-system/nutrition/MinimalNutritionHero.tsx
 M src/design-system/nutrition/NutritionLayout.tsx
 M src/design-system/profile/AccountSettingsSection.tsx
 M src/design-system/profile/FitnessProfileSection.tsx
 M src/design-system/profile/MinimalProfileHero.tsx
 M src/design-system/profile/ProfileGoals.tsx
 M src/design-system/profile/ProfileLayout.tsx
 M src/design-system/profile/ProfilePreferences.tsx
 M src/design-system/progress/ProgressHero.tsx
 M src/design-system/progress/ProgressLayout.tsx
 M src/design-system/progress/ProgressTrend.tsx
 M src/design-system/shell/CommandPalette.tsx
 M src/design-system/shell/ProfileMenu.tsx
 M src/design-system/shell/Sidebar.tsx
 M src/design-system/workout/WorkoutLayout.tsx
 M src/features/billing/pages/BillingDashboard.tsx
 M src/features/billing/pages/CheckoutSuccessPage.tsx
 M src/features/billing/pages/PricingPage.tsx
 M src/features/coach/hooks/useTrinetraCoach.ts
 M src/features/dashboard/components/DashboardHeader.tsx
 M src/features/owner/hooks/useOwnerAccess.ts
 M src/features/owner/hooks/useOwnerOverview.ts
 M src/features/owner/layout/OwnerLayout.tsx
 M src/hooks/useEntitlement.ts
 M src/hooks/useStrivaApi.ts
 M src/layouts/MemberLayout.tsx
 M src/lib/supabase.ts
 M src/pages/AuthCallback.tsx
 M src/pages/LandingPage.tsx
 M src/router/index.tsx
 M src/v3/pages/V3ProfilePage.tsx
 M src/v3/pages/V3WorkoutPage.tsx
 M vite.config.ts
?? backend/scripts/apply_staging_migrations.js
?? backend/scripts/reconcile_consumer_subscription.ts
?? backend/src/config/productMode.ts
?? backend/src/modules/ai/services/AIQuotaService.ts
?? backend/src/modules/billing/services/ConsumerReversalService.ts
?? backend/src/shared/time/calendarDay.ts
?? backend/supabase/migrations/phase_15a_authorization_security.sql
?? backend/supabase/migrations/phase_15b_consumer_billing_integrity.sql
?? backend/supabase/migrations/phase_15c1_billing_state_corrections.sql
?? backend/supabase/migrations/phase_15c2_consumer_reversal_policy.sql
?? backend/supabase/migrations/phase_16b_core_mvp.sql
?? backend/tests/integration/phase15a_authorization_postgres.integration.test.ts
?? backend/tests/integration/phase15b_consumer_billing_postgres.integration.test.ts
?? backend/tests/integration/phase15c1_oauth.browser.mjs
?? backend/tests/integration/phase16a_mvp.browser.mjs
?? backend/tests/integration/phase16b_core.browser.mjs
?? backend/tests/integration/phase16b_core_postgres.integration.test.ts
?? backend/tests/security/phase15a_authorization.security.test.ts
?? backend/tests/security/phase15b_consumer_billing.security.test.ts
?? backend/tests/security/phase16a_mvp_product_mode.security.test.ts
?? backend/tests/support/phase16bDatabase.ts
?? backend/tests/unit/phase16b_calendar_progress.unit.test.ts
?? docs/reports/CODEX_PROJECT_HANDOVER_AUDIT.md
?? docs/reports/PHASE-15A-AUTHORIZATION-SECURITY-REMEDIATION.md
?? docs/reports/PHASE-15B-CONSUMER-BILLING-INTEGRITY.md
?? docs/reports/PHASE-15C-RAZORPAY-SANDBOX-VALIDATION.md
?? docs/reports/PHASE-15C1-BILLING-STATE-CORRECTIONS.md
?? docs/reports/PHASE-15C2-REVERSAL-POLICY-IMPLEMENTATION.md
?? docs/reports/PHASE-16A-MVP-PRODUCT-MODE.md
?? docs/reports/PHASE-16B-CORE-MVP-COMPLETION.md
?? docs/reports/PHASE-16C-RELEASE-READINESS.md
?? docs/reports/PHASE-16D-0-ENVIRONMENT-PREPARATION.md
?? docs/reports/PHASE-16D-0.1-TOOLING-DOCKER-READINESS.md
?? docs/reports/phase16a-evidence/backend-tests.txt
?? docs/reports/phase16a-evidence/backend-typecheck.txt
?? docs/reports/phase16a-evidence/browser-fixture-build.txt
?? docs/reports/phase16a-evidence/browser-secret-scan.json
?? docs/reports/phase16a-evidence/browser-tests.txt
?? docs/reports/phase16a-evidence/dashboard-desktop.png
?? docs/reports/phase16a-evidence/diff-check.txt
?? docs/reports/phase16a-evidence/frontend-typecheck-before.txt
?? docs/reports/phase16a-evidence/frontend-typecheck.txt
?? docs/reports/phase16a-evidence/login-mobile.png
?? docs/reports/phase16a-evidence/nutrition-mobile.png
?? docs/reports/phase16a-evidence/phase16a-focused-tests.txt
?? docs/reports/phase16a-evidence/preservation-baseline.json
?? docs/reports/phase16a-evidence/preservation-verification.json
?? docs/reports/phase16a-evidence/production-build.txt
?? docs/reports/phase16a-evidence/typecheck-comparison.json
?? docs/reports/phase16a-evidence/unit-security-tests.txt
?? docs/reports/phase16a-evidence/working-tree-before.txt
?? docs/reports/phase16b-evidence/SHA256.json
?? docs/reports/phase16b-evidence/backend-build.txt
?? docs/reports/phase16b-evidence/backend-typecheck.txt
?? docs/reports/phase16b-evidence/baseline.json
?? docs/reports/phase16b-evidence/browser-build.txt
?? docs/reports/phase16b-evidence/browser-secret-scan.json
?? docs/reports/phase16b-evidence/browser-tests.txt
?? docs/reports/phase16b-evidence/changed-files.json
?? docs/reports/phase16b-evidence/diff-check.txt
?? docs/reports/phase16b-evidence/format.txt
?? docs/reports/phase16b-evidence/frontend-build.txt
?? docs/reports/phase16b-evidence/frontend-typecheck.txt
?? docs/reports/phase16b-evidence/postgres-browser-tests.txt
?? docs/reports/phase16b-evidence/postgres-init.txt
?? docs/reports/phase16b-evidence/postgres-start.txt
?? docs/reports/phase16b-evidence/postgres-stop.txt
?? docs/reports/phase16b-evidence/postgres-tests.txt
?? docs/reports/phase16b-evidence/preservation-and-changes.json
?? docs/reports/phase16b-evidence/production-build.txt
?? docs/reports/phase16b-evidence/progress-mobile.png
?? docs/reports/phase16b-evidence/typecheck-comparison.json
?? docs/reports/phase16b-evidence/unit-security-tests.txt
?? docs/reports/phase16b-evidence/working-tree-before.txt
?? docs/reports/phase16b-evidence/workout-completed-desktop.png
?? docs/reports/phase16b-evidence/workout-mobile.png
?? src/design-system/billing/ConsumerBillingRoute.tsx
?? src/design-system/profile/NutritionTargetsForm.tsx
?? src/lib/authReturn.ts
~~~

## Final preservation results and decision

| Check | Before | After / result |
| --- | --- | --- |
| Physical repository files, including ignored files but excluding .git internals | 51,936 | 51,937; exactly one new report |
| Tracked files | 1,111 | 1,111; none added to the index |
| Nonignored untracked files | 79 | 80; this report is the only addition |
| Modified tracked files | 144 | 144; same paths/status |
| Porcelain status entries, expanded untracked paths | 223 | 224; all original 223 preserved |
| Preservation content set, including two private .env files | 1,192 | 1,193 including this report; all original 1,192 file fingerprints match via a SHA-256 aggregate of sorted path/content-hash pairs |
| Canonical migration hashes | 37 captured | 37/37 unchanged; no missing/extra canonical SQL |
| Supplemental source SQL hashes | 13 captured | 13/13 unchanged |
| Existing ignored backup SQL hashes | 9 captured | 9/9 unchanged |
| Migration runners | Both captured (legacy runner separately because ignored) | Both unchanged |
| Phase 16A/16B/16C/16D reports and nonignored evidence | Included in preservation set | Original bytes unchanged |
| Docker Desktop/backend/dockerd process inspection | No matching process | No matching process at final inspection; no startup command issued |
| Database/provider operations | None authorized | None performed; no SQL executed, no runner/test/application startup |
| Commits/pushes and canonical/config/environment changes | Prohibited | None performed |

The content comparison excluded the new report itself. Private environment contents and their individual hashes were not printed. Ignored dependency/build files were counted, not all content-hashed; the preservation claim for those directories is limited accordingly. The extra ignored SQL artifacts and legacy runner were individually hash-checked.

A Windows Docker service CIM read was denied by the environment. No privilege escalation, service change or repair was attempted; service/engine health is not inferred from that failed read. The process observations plus the absence of startup actions do not constitute a native engine health check. Docker remains under the user's keep-stopped decision.

**Final decision: NO-GO for the actual disposable native Supabase setup now.** The migration history is mapped sufficiently to prepare a reviewed baseline, but is not yet a safe, approved execution manifest. Next phase: authorize offline canonical baseline/manifest and isolated executor preparation/review, then separately resolve Docker readiness and approve environment creation and local migration execution. Stop here; no production release or database validation has occurred.


