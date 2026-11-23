# STRIVA V2 — Phase 16D-1.1: Canonical baseline design specification

Date: 19 November 2026 (Asia/Calcutta). Status: design for review; no executable SQL authored.

## 1. Executive verdict

**NO-GO for authoring the whole B1 baseline as an approved, coherent artifact yet.** Most objects are specified below, but retained admin membership assignment has no compatible source schema, programme lifecycle rules need approval, and consumer long-term memory requires an explicit scope/API decision. These are named gaps, not permission to invent successful database objects. A reviewer may approve bounded authoring of resolved sections separately; this report does not grant that approval.

**Docker remains stopped.** No application, PostgreSQL, WSL or Supabase was started. No database connection, SQL execution, provider request, migration/snapshot generation, installation, commit or push occurred. This report is the only permitted output.

The product is the all-users-free STRIVA V2 MVP. Consumer entitlements must not depend on a paid subscription. Existing-account repair must preserve UUIDs and values; I6 repairs four personal rows, not a missing subscription. An account without financial history still receives free consumer access and must not be assigned fabricated paid coverage. Billing tables, signed event history and reversal implementation remain retained; a free mode does not cancel provider obligations. Organization/owner permissions remain separately authorized, irrespective of consumer access.

### 1.1 Checkpoint vocabulary and scope

To avoid applying Phase 16B twice, keep the checkpoint proposed in [Phase 16D-1](PHASE-16D-1-MIGRATION-BASELINE-RECONCILIATION.md):

- **B0:** genuine native Supabase platform, including its own Auth objects/roles, not an emulation.
- **B1:** new reviewed, schema-only application checkpoint through Phase 12B. Proposed inventory: **103 application tables, one nutrition view, seven used enums, eleven existing function contracts**, and a separately specified private validation ledger. This is a design inventory, not a count of created objects.
- **I1–I6:** unchanged source migrations 13B → 15A → 15B → 15C1 → 15C2 → 16B. They add six tables, a reversal review view, functions, profile fields and session snapshots. They are specified separately in the inventory so quotas/reversals are covered without pretending they already exist in B1.
- **S1:** mandatory reviewed additive authorization/integrity corrections after I6; no intermediate checkpoint is accepted for user/application traffic.
- **S2:** consumer memory and remaining API contract reconciliation, subject to the decisions below. No S1/S2 SQL exists from this phase.

The 103-table inventory deliberately retains the source-defined integer compatibility/reset tables. These are isolated by grants/RLS, not presented as accepted legacy product features. It adds the six programme planning tables actually required by retained routes. The backup-only _migrations and session tables are not adopted; there is no evidence that the mounted V2 app needs that session store. Public _migrations is not the proposed validation ledger.

This is **not a production upgrade or data conversion design**. It must never replace an existing user database. A future production effort needs its own catalog/data assessment, UUID/legacy preservation and conversion decisions, backup/recovery and approval.

### 1.2 Evidence and confidence

Sources: all 37 canonical migrations and 13 supplemental SQL sources; existing baseline-28 schema definitions as secondary comparison only; [Phase 16C](PHASE-16C-RELEASE-READINESS.md); [Phase 16D-0](PHASE-16D-0-ENVIRONMENT-PREPARATION.md); [Phase 16D-0.1](PHASE-16D-0.1-TOOLING-DOCKER-READINESS.md); workout/exercise/identity/nutrition/progress/admin/organization/AI repositories, services, validators, routes and middleware.

The object appendix lists column/type/default/nullability/key contracts from selected source definitions and explicit additive changes. Source defaults are documentary fragments, not runnable migration scripts. Constraint/index/trigger lists must be checked by a reviewer; static parsing is an inventory aid, not SQL validation. Rules marked “required correction” are proposed design requirements, not current behavior. No shared-project state or successful native execution is inferred.

## 2. B0 native platform contract

| Area | Required contract and acceptance |
| --- | --- |
| PostgreSQL | Native Supabase-supported PostgreSQL **15 or later**, required by Phase 10A's security_invoker view. Pin the exact supported image/version/digest in a later approved runtime manifest before setup; do not guess it from CLI 3.2.0. No standalone PostgreSQL instance substitutes for B0. |
| Toolchain | Portable Supabase CLI 3.2.0 and Node.js 24.22.3 from Phase 16D-0.1, invoked by verified absolute path. Do not change system Node/npm, PATH or repository dependencies. Tool verification is not engine readiness. |
| Native Auth | Supabase-managed auth.users with UUID PK, email, raw_user_meta_data, raw_app_meta_data and native auth.uid(), auth.role(), auth.jwt(). Native GoTrue must own account/session/JWT behavior. No fake Auth tables, SQL-generated Auth substitutes or mock claims qualify. |
| Native roles | Existing postgres, anon, authenticated, service_role, authenticator, supabase_auth_admin and relevant platform roles. Inspect real inheritance, role switching and BYPASSRLS. Do not create lookalike roles to pass tests. |
| Schemas/ownership | Preserve platform Auth/storage/realtime/public schema ownership as supplied by the pinned platform; record it. Proposed B1 object/function owner is the existing native postgres role. This is an explicit privileged-owner choice for the lab, not an assertion about the shared database. Browser/backend roles never own B1 objects. |
| Definer boundary | Every adopted definer must have owner postgres, pinned pg_catalog,pg_temp search path, schema-qualified application/Auth references and narrowly enumerated EXECUTE ACLs. Verify owner privileges and membership RLS recursion/FORCE RLS interaction. CREATE OR REPLACE cannot be treated as an ownership reset. |
| Extensions | Reviewed selected DDL needs UUID generation via gen_random_uuid; confirm availability. No vector extension is required by text/JSON memory. Retain native platform extensions; do not copy hosted extension statements, create extra extensions or move native functions merely to satisfy an imported dump. Any additional dependency must be named/reviewed first. |
| Schema access | public application API exposure only as explicitly intended; app_private validation ledger is unexposed. Native Auth schema is not exposed as application tables. Grant only required schema USAGE; deny browser CREATE on application schemas. Do not revoke unrelated native platform privileges globally. |
| Default ACLs | Do not inherit broad backup-25 defaults. For the actual B1 object creator and application schema, new tables/sequences/functions must not automatically grant browser writes or PUBLIC EXECUTE. Apply explicit per-object grants. Inspect default ACLs for every actual creator role; changing postgres defaults alone does not cover other creators. Leave native Auth/storage ACLs intact. |
| Auth trigger | Exactly one adopted on_auth_user_created AFTER INSERT trigger on native auth.users → public.handle_new_user(), latest Phase 11 behavior and pinned security. Do not assume a public-schema snapshot includes this Auth trigger. Check execute rights for its owner/native Auth execution path. No duplicate old signup trigger. |
| Local email/providers | Future setup uses local captured email and synthetic .test identities. External SMTP, Google, Groq, Razorpay and wearable operations disabled/blocked. No original Auth/data backups or environment credentials copied. Email-only signup is the current supported contract; null-email/phone-only behavior must fail explicitly rather than invent a fake email. |
| PostgREST | Real JWT role selection, current schema cache and named RPC arguments/defaults; one correct overload per API contract; correct composite return serialization, native errors and FK embedding. Prove exercises lookup embeddings, programmes → versions and sessions → sets. No compatibility transport counts as acceptance. |
| Views | public.v2_daily_nutrition_summary has security_invoker=true; authenticated SELECT also requires underlying table SELECT/RLS. The service-only reversal view arriving in I5 is not browser-readable. Test both through PostgREST. |
| Isolation | Fresh run identity, separate lab/ports 46310–46330, loopback-only host exposure, local Linux context, no hosted URL fallback or production key. Engine/WSL startup still requires the separate Docker readiness decision. No network/container was created here. |

**B0 evidence required later:** versions/digests, schema owners, roles/inheritance, platform functions, effective grants/default ACLs, Auth-trigger catalog row and native sign-up transaction, PostgREST schema/RPC metadata and redacted API tests. None exists from this phase.

## 3. B1 object contract conventions

Appendix A is the per-table specification: canonical name, selected source, all intended source columns/types/defaults, inline and table keys, explicit indexes, triggers/dependencies, access class, required corrections and acceptance. Appendix B covers functions, views, enums and sequences. Appendix C covers later incremental objects. No user-owned table is exempt from RLS merely because service_role is the current backend client.

### 3.1 Access classes applied to every table entry

All classes revoke PUBLIC/anon application table access. Every B1 data table enables RLS. A browser role receives only the named operations/columns below; everything else is denied. Proposed service grants are a ceiling subject to the later migration-specific revocations (particularly reversal tables). Platform postgres executes migrations; it is never an application credential.

| Class | RLS / authenticated grants | Service role and acceptance |
| --- | --- | --- |
| P — personal identity | SELECT own id; UPDATE only full_name/avatar_url/timezone on profiles, own nonidentity fitness/preference/settings fields on those tables. No id/email/organization_id mutation or self INSERT/DELETE. | Provision/repair via trusted service; actual native signup inserts personal rows atomically. Foreign user reads/updates and tenant reassignment denied. |
| C — exercise catalogue | SELECT authenticated. No anon read by default; no browser mutations. | CRUD through platform-admin service boundary; exercise metadata and junction operations must be transactional in a future application correction. Test native embeddings and draft/admin authorization separately. |
| G — programmes | SELECT only published versions and their programme/ancestor-descendant chain. No draft exposure through direct leaf-table reads. No browser mutations. | Create/publish only after fresh Platform Super Admin authorization. Preserve six-table structure; reject published-version content edits. Programme immutable-write implementation remains an approval gate. |
| W — modern workouts | SELECT own rows only by default. No ordinary organization peer access. No authenticated INSERT/UPDATE/DELETE/TRUNCATE. No raw staff-fitness SELECT grant is proposed; authorized owner/member-detail APIs remain service-mediated and must enforce explicit role/assignment rules. | Backend currently uses supabaseAdmin, so raw browser mutation revocation is compatible with that wiring. DB guards must still enforce ownership/closed-state/snapshot/slot/completion invariants on service writes and RPCs. Test backend and direct JWT paths. |
| N — modern meals | Owner SELECT/INSERT/UPDATE/DELETE with auth.uid=user_id and immutable owner. Source numeric/meal constraints apply. | Domain service CRUD; second user excluded from rows and invoker summary. Multiple meals per date allowed. |
| H — hydration | Owner UUID SELECT and constrained writes; no client authority over integer legacy identity. Column grants exclude legacy user_id; guard reconciles both identity/amount representations. | UUID-owned writes through domain service; legacy-only rows retained but unmapped data not exposed. Contradictory identities/amounts rejected by mandatory correction. |
| O — organizations | Own membership status may be readable for navigation; private org data needs ownership or active authorized membership. Roster/locations/settings/trainer/attendance visibility is role-specific, not all-member access. No browser role/member/invitation mutation. | Organization services derive verified membership/owner; service CRUD validated by server. Inline policies must match helper active-status checks. Forged tenant headers/body never establish authorization. |
| OS — org confidential | Invitations/token fields, audit/system records and other sensitive operational rows have no raw browser write/read grant except specifically authorized, redacted read operations. | Owner/manager DTOs via authorized service; audit events append-only, no simulated authorization through user metadata. |
| OB — org billing | Authorized owner reads accounts/subscriptions; active owner/manager reads invoices; fresh platform admin alone reads payment events. organization_subscription_plans is authenticated-readable. No browser mutation. | Retain source objects/prices and existing implementation; external operations remain blocked in lab. 15A is authoritative for final reporting policy. |
| B — consumer billing | Own subscription/invoice/feature-usage reads; no browser writes. payment_events entirely service-only. | Retain free/trial/historical schema; free mode bypasses payment enforcement, not ownership checks. No outbound operations or fabricated paid coverage. |
| A — conversation | Own consumer reads; own advisor rows additionally require active management rights. Browser writes denied in final accepted schema; title/rename/delete remain supported through authenticated backend endpoints. | Server appends role/tool messages. Message access inherits parent; owner/scope/tenant cannot be reassigned. Tool audit append must match authenticated principal and parent. |
| M — memory | Own ai_memory reads; agent memory additionally requires matching authorized organization. No browser writes. | Service-only writes; B1 ai_agent_memories remains organization-scoped. Consumer scope must be explicitly reconciled before personal memory acceptance. |
| U — AI accounting | Own appropriate consumer SELECT; no browser INSERT/UPDATE/DELETE. No arbitrary org-accounting access. | Actual measured usage and tool status written by service; unavailable token counts remain unknown, never invented. Audit immutable except reviewed operational retention. |
| R — derived progress | Own SELECT (achievements catalogue is authenticated-readable); no browser-authoritative counters/achievements/snapshots. | Service derives/upserts from owned source records; snapshot date contract kept. No client-forged progress. |
| L — integer compatibility | No browser grants or policies granting row access. RLS enabled; service may operate only retained domain/reset/import paths with explicit mapping and authorization. | Keep source IDs/columns/FKs; fixture data synthetic only. Serial sequences granted to service where insert is needed. These objects do not authorize platform/admin roles. |
| LA — legacy admins | Legacy is_admin/get_admin_role invoker helpers require self-row SELECT limited to email/role, with verified JWT email match. No mutation grants. This does not confer platform rights. | Service manages only after explicit admin authorization. Native test self-read recursion/privileges; fresh Auth app metadata is the platform role source. |
| Q — quota (I6 only) | No browser table or RPC access, including own row. | Table SELECT/INSERT/UPDATE and only approved quota RPC execution for service_role; native concurrent cap tests required. |

**Historical source ACLs/policies are not copied wholesale.** B1 uses these proposed least-privilege contracts; I2 may temporarily grant message UPDATE columns and I6 does not fix workout policies. S1 must explicitly reconcile the complete final policy/ACL set after all increments. No application is permitted between those gates.

### 3.2 Exact organization read visibility

These rules specify class O/OS/OB grants; no broad ALL policy or session-GUC tenant context is an accepted substitute. “Owner” means organizations.owner_id equals the verified Auth UUID, even without a membership row; membership-based roles additionally require status=active.

| Object | Proposed authenticated SELECT visibility |
| --- | --- |
| organizations, organization_locations, organization_branding | Owning organization or active member of that exact organization; no unrelated tenant or inactive member. |
| organization_settings, organization_staff | Owner or active owner/manager role in the same organization; raw roster is not a trainer/ordinary-member data source. |
| organization_members | Own status row, or same-org owner/active owner-manager roster access. Trainer/ordinary peer roster visibility not granted. |
| organization_roles | Global catalog rows with NULL organization, plus own-org roles for owner/active manager. Catalog values confer no role. |
| organization_permissions | Read-only static permission catalogue for authenticated users; no authorization inferred solely from a row. |
| organization_invitations, organization_audit_logs | No raw authenticated table SELECT; authorized owner/manager service DTOs only, with tokens/sensitive audit metadata redacted as appropriate. |
| organization_notifications | Parent org owner or active authorized recipient/role in that org; inactive direct recipient denied; manager/ordinary role cannot read billing-type notices outside permitted financial roles. |
| organization_notification_reads | Own read row plus eligibility for its actual parent notification and exact matching org; owning org need not have a duplicate membership row. |
| attendance_logs | Own user rows plus same-org owner/active manager visibility. No trainer/ordinary-peer raw attendance read. |
| trainer_member_assignments | Same-org owner/active manager, or the active assigned trainer/member reading their own relation. No unrelated peer assignments. |
| organization_billing_accounts, organization_subscriptions | Owner or active owner role; manager alone denied. |
| organization_invoices | Same-org owner or active owner/manager. |
| organization_subscription_plans | Authenticated read-only plan catalogue; no entitlement or checkout mutation authority. |
| organization_payment_events | Fresh verified Platform Super Admin only, via I2 helper or authorized backend. |

For derived org/attendance/location/trainer references, S1 must reject cross-org pairs even when both individual FK IDs exist. No new raw owner read of personal profiles/workouts is inferred from org membership; retained owner APIs must authorize service queries explicitly. All browser writes remain denied except own eligible notification-read insertion under the approved class rule; this exception includes parent/recipient/org checks, not arbitrary notification mutation.

Normalize organization role aliases consistently with tenant.middleware.ts: organization owner/gym owner/owner → Organization Owner; gym manager/gym_manager/manager → Gym Manager; front desk/front_desk → Front Desk; trainer, nutritionist, member and demo user retain their named local roles. Unknown roles receive no extra capability. A membership row saying Platform Super Admin must never create platform authority; only fresh native server-managed Auth metadata can do that. Demo users remain excluded from administration as in current RBAC. Active owner-without-membership access is explicit ownership, not a fallback tenant.

Retained attendance /members/search and /today routes also admit active Front Desk and Trainer callers with their controller-defined scope. Keep these service-mediated operational APIs and their role/assignment tests; denying broad raw table access does not remove them. Never infer organization-wide fitness or financial access from an operational attendance role. AttendanceRepository and OwnerAnalyticsService currently default to the anonymous client, as do the retained intelligence adapters: their client binding must be corrected separately to use verified JWT access or explicitly authorized service queries. Broad anonymous table grants are not an acceptable compatibility fix.

### 3.3 Retention, keys and numeric semantics

One primary key per table; maintain the selected integer versus UUID types. Never cast legacy user IDs to UUIDs or reassign an identity to make a FK fit. New fixtures resolve native Auth UUID → profiles, with any integer mapping explicitly synthetic. Serial/identity sequences are separate grant-bearing objects.

Preserve existing source precision: workout weight NUMERIC(6,2), RPE NUMERIC(3,1), meal macros NUMERIC(6,2), source billing amounts/types and enums. Normalize/reject excessive input precision consistently in later API work before idempotent comparison. No automatic financial/unit conversion is inferred. New constraints on a production database would need data-aware forward migration, not dropping conflicting records.

## 4. Selected schema branches and conflict decisions

| Object / conflict | Selected contract | Excluded alternative / required consequence |
| --- | --- | --- |
| exercise_sets | Phase 10B direct session_id/exercise_id, explicit set slot and numeric/status fields. I6 RPC composite return must match this table. | Exclude 003/root indirect exercise_session_id shape. Add slot uniqueness and closed-session guards in S1; no old rows are dropped by this design. |
| v2_workout_sessions | Phase 10B UUID plan_id, textual day_id/state, owner UUID and optional org; I6 adds bounded snapshot. | Root additive UUID day_id FK is excluded. Modern plans/programmes remain distinct; no implicit programme-to-personal-plan conversion. |
| legacy_user_id_map | Phase 9B profile_id UUID unique + integer FK users + verification fields; empty on bootstrap. | Exclude 011 supabase_uuid shape and 9B's record-specific inserts/count assertions. No fabricated ledger entry says 9B ran. |
| water_logs | Integer legacy storage plus profile_id/amount_ml compatibility and serial sequence. | Do not replace with simplified UUID harness water table. Source OR access/contradiction behavior must be corrected; legacy-only rows retained. |
| fitness_profiles | Retained integer compatibility table from schema-postgres.sql, class L. | 001 UUID fitness_profiles excluded. Modern personal fitness is v2_fitness_profiles from 4A, including primary_goal. |
| user_preferences | UUID id/profile FK; unit_system **text**, permitted metric/imperial; notification booleans and timestamps. | Do not import enum-typed 001 preference field. Add a source-validator-aligned CHECK in reviewed B1 contract; unused preferred_unit enum is not required. |
| exercise variations | 4B directed exercise_id/variation_id pair, composite PK and two catalogue FKs. | Exclude 002 base_exercise_id/variation_exercise_id. Required proposed checks reject self-variation/self-alternative. |
| exercises metadata | 4B metadata/created_by/is_verified plus the three existing 002 nullable fields estimated_calories NUMERIC(5,2), estimated_met NUMERIC(5,2), image_url TEXT. | Current ExerciseSchemas still accepts these fields. A pure 4B copy would break retained admin payloads. Select a documented composite source contract, not the old relationship schema. |
| nutrition_logs | Integer legacy per-food schema with date, retained/quarantined. | Exclude 005 UUID aggregate table at that name. It supplies 010's index prerequisite without pretending it is the modern meal domain. |
| v2_nutrition_logs | 10A multiple meal rows per user/date, bounded macros/calories, food_name/meal_type and invoker summary view. | Exclude root additive one-row aggregate model/daily uniqueness. No read-error fallback produces fake meals. |
| progress_snapshots | 4D UUID, type enum, snapshot_date DATE, data JSONB, created_at; UNIQUE(user_id,type,snapshot_date). | Do not invent recorded_at as a success shim. Mounted snapshots/history endpoints must later order by snapshot_date, created_at and id. Source repair is outside this report. |
| AI memory | ai_memory stays distinct legacy personal context; ai_agent_memories retains 009 organization contract at B1. | Consumer calls may not omit org filtering and see their own organization memories. Required S2 must choose explicit consumer scope and compatible upsert/API strategy. |
| AI usage | ai_usage_analytics from 009/12B is the actual AIUsageRepository sink; organization_id nullable for consumers. Separate ai_tool_executions stores tools. | Do not invent an ai_usage alias/table or nullable agent-memory fixture. AGENTS names ai_usage; record this naming/contract discrepancy for review while preserving actual accounting. Authoritative writes are service-only. |
| Workout events | Current mounted lifecycle/history uses v2 sessions/sets and in-process event subscriber. | No mounted writer uses 003 workout_events/exercise_sessions; deprecated repository is explicitly unreferenced in V2 routing. Exclude incompatible execution/event tables from B1, keep source untouched. Durable event sourcing is unimplemented, not silently claimed. |
| Optional workouts table | 008's conditional ALTER has no selected definition/current mounted requirement. | No empty placeholder table. If a retained caller is discovered, stop and specify it before extending the manifest. |

**Backup drift that changes this design:** baseline-28 v2_fitness_profiles lacks primary_goal despite 4A and IdentitySchemas requiring it. The backup also omits programme tables and 002's retained exercise metadata. B1 selects the inspected source/application contracts above; a raw dump restore is not equivalent.

### 4.1 Hydration correction contract

At accepted final state, new UUID writes require a real profiles.id. If an integer ID is supplied by a trusted server path, its unique map must resolve to the identical UUID; otherwise reject. Never choose whichever identity passes an OR policy. If one amount representation is omitted, derive it; if both exist and differ, reject. Amount must be positive and match HTTP/domain bounds; current source constraints and tool schemas need parity review. Do not silently change an approved quota or nutrition limit.

Clients cannot assign/update the integer bridge or map rows. Historical unmapped integer rows remain quarantined; no inferred email-only mapping. Changing a row owner or retroactively mapping an unmapped row requires a separately authorized operation, not normal meal/water editing. Test mapping deletion/profile deletion and FK actions explicitly; ON DELETE SET NULL plus remaining legacy identity must not expose a different user's row.

### 4.2 Workout invariant correction contract

S1 must revoke authenticated raw plan/session/set mutations while preserving backend service calls, then enforce invariants even for service DML:

- A referenced plan and session have the same owner; org scopes are consistent. No fabricated composite FK to UUID programmes/day strings.
- Lock the parent session for every set INSERT/UPDATE/DELETE and completion. Closed sessions' prescriptions, owner/plan/organization and set rows are immutable. An identical retry may return the saved row; it cannot change history.
- Snapshot entries are objects with distinct catalogue UUIDs, names and integer bounded targets, not merely an array length check. Validate start prescriptions against the owned plan.
- Unique slot (session_id, exercise_id, set_number), treating NULL exercise_id consistently (PostgreSQL 15 NULLS NOT DISTINCT semantics or equivalent reviewed index). Existing duplicates require preservation-safe remediation in a future production plan.
- Completion checks required saved sets and terminal-state transition atomically. Decide source [] compatibility explicitly: retain snapshot-free historical sessions, require at least one saved set for completing one through the accepted API/DB contract, or abandon it. This is a proposed strengthening of I6, whose empty snapshot RPC alone can complete without sets.
- Existing PATCH set correction remains a supported route only for an open owned session and normalized numeric inputs. It must share locking/validation; closed-history corrections are excluded pending an explicit audited workflow. No success response after a denied mutation.

Catalogue deletion must also respect these invariants: proposed S1 behavior rejects physical exercise deletion while any retained set or active snapshot references it, returning a visible conflict from the admin API. The selected SET NULL FK is not permission to mutate closed history or collapse several deleted exercises into one NULL slot. No unimplemented archive column/UI is invented. Unreferenced catalogue rows may still be deleted. Account/profile/session cascade and retention exceptions require U4/U7 approval; the default is fail closed rather than silently bypassing guards. Native acceptance must test both allowed deletes and these denied cascade paths.

Trigger/function names for new enforcement must be proposed and reviewed in S1 authoring; no existing function is claimed to implement these rules. Test guards with direct service writes as well as JWT calls and the I6 RPCs.

## 5. Retained programme API contract

Owning sources: WorkoutProgramRepository, WorkoutProgramService, AdminWorkoutController, WorkoutSchemas, workout/routes.ts and app mounts. Current mounted routes are GET /api/v1/workouts/programs, POST /api/v1/admin/workouts/programs and POST /api/v1/admin/workouts/programs/:programId/versions/:versionId/publish.

The repository creates programmes with title/description/author_id, queries programs embedding program_versions!inner filtered is_published=true, and publishes a version matching both program ID and version ID. These six source-defined planning tables are retained in B1:

| Table | Identity/relationship and required contract |
| --- | --- |
| programs | UUID PK; title TEXT required, description TEXT optional, author_id UUID→auth.users SET NULL, timestamps. Server assigns authenticated author; body cannot choose a role/tenant. |
| program_versions | UUID PK; program_id UUID→programs CASCADE; version_number INT default 1; is_published BOOLEAN default false; created_at. UNIQUE(program_id,version_number). Proposed required NOT NULL parent/publication flag and positive version. |
| workout_blocks | UUID PK; version_id UUID→versions CASCADE; name TEXT, order_index INT required, created_at. Require parent and unique order within version in reviewed contract. |
| workout_weeks | UUID PK; block_id UUID→blocks CASCADE; week_number INT required, created_at. Require parent and unique positive week within block. |
| workout_days | UUID PK; week_id UUID→weeks CASCADE; name TEXT/day_number INT required, created_at. Require parent and unique positive day within week. |
| workout_day_exercises | UUID PK; day_id UUID→days CASCADE; exercise_id UUID→exercises RESTRICT; order_index INT, target_sets INT default 3, target_reps TEXT, target_weight TEXT, target_rest_seconds INT, target_tempo TEXT, notes TEXT, created_at. Text prescription ranges remain text. Proposed parent/exercise requirements, unique order per day and positive set/nonnegative rest constraints need approval. |

These proposed integrity constraints go beyond the original nullable FKs and are explicit design corrections. No source definition already guarantees them. They do not imply a conversion to PlanScheduleSchema's numeric target_reps.

Access: authenticated users see only a published version, its parent programme and descendants of a published version. Draft versions/blocks/weeks/days/exercises cannot be fetched through a direct table query. All catalogue writes require the server's fresh platform-admin check; a programme author, owner or manager is not automatically a global catalogue admin. Published content is immutable, while publishing an already-published unchanged version is idempotent. Do not add the unrelated execution tables from 003.

Required indexes: program_versions(program_id,is_published), each child FK, unique parent/order or parent/number keys above, workout_day_exercises(exercise_id), plus programs timestamp trigger. The publication guard must cover every descendant mutation and prohibit deleting a published version's contents via cascade. Reviewed trigger implementation is a missing requirement, not an existing acceptance claim.

**Missing requirements / gates:** no mounted version-creation/editor endpoint exists; fixture construction may later be a separately authorized synthetic setup operation, not a new product API. createProgram currently creates no version. publishVersion returns success even if zero rows match; future application work must distinguish missing/mismatched IDs. Define validation of an empty/incomplete version before publishing, unpublish/archive/version-replacement semantics, and catalogue deletion recovery. Programme design is not fully approval-ready until those choices are signed off. Do not remove discovery/publish endpoints to bypass them.

Acceptance: synthetic draft/published versions, every hierarchy level and exercise FK; nested discovery returns published versions only; foreign/ordinary/admin-role cases; mismatched IDs fail; duplicate version/order and bad parent rejected; published descendants immutable; no direct authenticated draft read; fresh-demoted admin denied.

## 6. Security disposition matrix

“B1” is a proposed secure baseline contract; “S1/S2” are mandatory separately reviewed additive/app corrections. No P0 is accepted as a harmless baseline exception. Existing source findings remain open until native tests prove closure.

| Finding | Affected/current behavior | Required behavior / correction location | Test and acceptance |
| --- | --- | --- | --- |
| M1 / P0 | Indirect vs direct exercise_sets and root session variants | B1 selects 10B shape; old branch excluded, future real-data bridge separately reviewed | Exact columns/FKs/composite RPC return; no old execution-table collision or discarded rows. |
| M2 / P0 | Map/naming/prerequisite conflicts and record-specific history | B1 schema-only manifest with empty map; all source dispositions; no 9B record assertions | Deterministic native bootstrap; no invented history/identities; all required refs exist. |
| M3 / P0 | Incomplete runner, nested COMMIT and filename-only ledger | New reviewed isolated orchestrator/ledger protocol in section 8; existing runners unchanged | Crash/commit-ack/retry proof; atomic DDL+applied ledger; source digest/predecessor match. |
| A1 / P0 | is_org_member/is_org_manager and inline policies omit active status | B1 helpers require active relevant membership or explicit owner; no GUC tenant authority; S1 re-audits every policy | Deactivated/ordinary peers, owner-without-membership, manager/trainer/demoted users direct JWT: no unauthorized org row. |
| A2 / P0 | Sets ALL policy permits peer DELETE; generic member plan/session reads | B1 owner-only W grants; S1 operation-specific policies and explicit staff-role/assignment read predicate | Ordinary/inactive peer DELETE/SELECT denied; owner accepted; cross-org manager denied. |
| A3 / P1 launch | Direct workout DML bypasses snapshot/completion/slot/closed-state rules | B1 deny browser mutations; S1 constraints/guards across service DML and RPCs | Duplicate slots, forged snapshot/completion, closed-row edits/deletes all fail atomically; retries deterministic. |
| A4 / P1 launch | PATCH set path has no parent lock/closed-state check | S1 DB enforcement plus separately approved repository correction | Completion vs PATCH race serializes; closed history unchanged; endpoint returns denial, not success. |
| A5 / P1 launch | Water identity OR policy + inconsistent dual identity | B1 H contract; replace compatibility validation/policies through reviewed B1/S1 definitions | Own legacy ID + foreign UUID, reversed pair, conflicting amounts and identity reassignment rejected. |
| A6 / P1 | Consumer can insert accounting if effective grants allow; message payload can be forged | B1 U/A service-authoritative writes; S1 removes grants reintroduced by increments | Native authenticated usage INSERT and assistant/system/tool impersonation denied; real service usage/audit succeeds. |
| A7 / P1 | Harness signup differs; settings-only repair detection missing | B1 exact Auth trigger/latest signup body; I6 repair; application detection correction separately | Native fresh/old UUID, missing each personal row/subscription, email collision/null cases; rollback atomic; values/UUID preserved. |
| A8 / P1 launch | Unsigned integration webhook accepts body user and triggers sync | Application remediation outside SQL: disable unused ingress or verified signature/replay/trusted mapping | No provider calls here; future tests deny forged/unsigned/replayed callback and cross-user sync. B1 does not fix HTTP ingress. |
| R1 / P1 | All history loaded; runner rejects >20 rows | App correction: bounded context tail separate from paginated display history | Long conversation >30 exchanges remains usable; failed request/retry does not poison persisted history. |
| R2 / P1 | Premature clean stream EOF leaves UI generating | Frontend terminal-event/error/cancel handling and discoverable saved conversation | Truncated/done/error/abort cases leave terminal UI and visible recovery without duplicate tool mutation. |
| R3 / P1 | Org-only memory rejects consumer writes; missing filter retrieves org memory | S2 explicit consumer scope/uniqueness/upsert and mandatory filters; app failure propagation | Same user in two orgs + consumer context: zero cross-scope recall; persisted consumer candidate survives refresh or is clearly excluded from claims. |
| D1 / P0 added boundary | Definer owners/default ACLs unverified | B0/B1 owners postgres; pinned paths; explicit native-role ACL/inheritance and recursion checks; S1 final reconciliation | Native pg_proc/roles/RLS evidence plus direct forbidden EXECUTE denied; no extra grants survive replacement. |
| D2 / P0 added integrity | Session can reference another user's plan; no same-scope DB relation | S1 owner/scope comparison guard for INSERT/UPDATE, independent of caller's table-read rights | Service and authenticated attempts to pair different users/orgs fail; valid same-owner plan accepted. |
| D3 / P0 added boundary | Public-schema dump omits auth.users trigger | B1 one explicit adopted native Auth trigger; remove competing old attachment in fresh specification only | Native sign-up produces exactly one personal set/subscription; duplicate failure rolls back Auth insertion. |
| D4 / P0 role boundary | Metadata/legacy is_admin sources can be confused with server role; programme/admin service uses bypass client | Current server-managed raw_app_meta_data + verified membership; I2 final financial/admin helpers; never user_metadata/is_admin boolean | User-edited metadata, tenant header/body, stale demoted admin and ordinary programme author denied. |
| D5 / P0 quota boundary | I6 functions accept a service-supplied UUID | I6 service-only EXECUTE/table ACL; S1 final overload/owner audit; server derives UUID | anon/authenticated guessed UUID calls fail; only verified service path consumes correct account. |
| D6 / P0 API grant boundary | Backups/defaults may grant broad PUBLIC/API access | B0 explicit per-creator defaults; B1 classes; S1 final table/column/sequence/function grants, schema cache | PostgREST both anon/user JWT deny unauthorized operations; service-only objects never exposed by accidental EXECUTE. |
| D8 / P1 retained client binding | Intelligence adapters, default AttendanceRepository and OwnerAnalyticsService use anonymous clients without per-request JWT binding | Separate app correction binds verified JWT or uses validated domain-service service access; preserve authorized owner/Front Desk/Trainer operations, never grant anon private rows | Native anonymous reads denied; authenticated retained APIs persist/read only authorized scope or return explicit errors, never silent empty success. |
| D7 / P1 admin contract | user_memberships absent; membership plans integer vs UUID DTO; repository suppresses missing-table error | Pending retained-admin contract decision; no fake table/view or success fallback in B1 | Assign-plan must persist valid relation or surface explicit failure; chosen IDs/schema/response agree. |

### 6.1 Other Phase 16C launch findings kept open

| Finding area | Design disposition / acceptance |
| --- | --- |
| COST1 / P1 distributed AI cost/reliability | I6's source cap remains 100 per anchored 24-hour window; no value changed. Shared minute/failure/concurrency controls, global spend breaker and monitoring need separate approved operational/app work. Test across two instances/restart; quota alone is insufficient for open registration. |
| F1 / P0 recurring subscriptions / retained B2B payments | Keep financial records/provider IDs and disabled consumer enforcement. Owner manually reviews recurring obligations, event gaps, B2B route availability and webhook/reconciliation plan. No provider call, cancellation or payment setting change authorized. |
| Tool boundary and validation | Twelve registered tools remain; goals/recovery/update-goal direct DB access, mutation-bound parity, goal identity/idempotency and timezone attribution require domain-service work. Native tool audit failure after a successful mutation must produce visible recovery, not a duplicate retry. |
| Older plans/precision/deleted exercises | Preserve incompatible JSON and offer explicit replacement; no automatic conversion claimed. Test malformed exercises field, old [] snapshots, numeric rounding and deleted catalogue FK behavior. Define recovery before accepting in-progress sessions. |
| Nutrition/diet scope | Logging/targets accepted target; diet-plan builder remains unimplemented. Quarantined legacy meal_plans is not evidence of current planning UX. Meal history pagination is P2 only with explicit scope agreement. |
| Progress/date and owner profile contracts | Fix recorded_at query; retain primary_goal in modern schema. Integer fitness fallback cannot use UUID id or modern columns. Never invent UUID columns in legacy fitness just to satisfy the fallback. |
| API docs / TypeScript / tests | Consolidate mounted route/payload/error contracts; root compiler diagnostics and test-provider isolation remain Phase 16C repair work. No build/typecheck/test was rerun in this read-only design phase. |
| Mobile/error/operations | Native 320/390/768px journeys, long labels/auth expiry/slow writes/stream failures and visible rename/delete errors remain required; old screenshots are not current acceptance. Retain monitoring/recovery signoffs. |
| P2 scope | Richer editors/conversion assistance, charts/achievements aggregation, unit conversion, notifications, wearables and 2FA need explicit scope approval. Presence of a table does not establish those features. |

## 7. Migration provenance and source-to-checkpoint rules

Appendix D maps **every one of the 37 canonical and 13 supplemental SQL sources** to exactly one permitted disposition. “Replaced by a reviewed contract” means inspected and specified by this design for reviewer consideration, not approved or applied. Source fragments can be selected while incompatible tables/policies/assertions are explicitly excluded.

B1 receives a new unique canonical identifier/hash when separately authorized and authored. The manifest records source filenames/hashes, selected object signatures, exclusions and transformation rationale. **Do not insert historical _migrations/Supabase ledger rows to claim these fifty files executed.** A B1 checkpoint row records only the actual B1 artifact. The original SQL/checksums stay unchanged.

The three schema backups are comparison evidence, not additional migrations or automatic baseline inputs. Their real Auth/data partners are never restored/copied into the lab. Their omissions/drift are evidence against raw replay, not permission to overwrite records.

## 8. Incremental preconditions/postconditions and transaction design

### 8.1 Required unchanged order

| Step/source | Preconditions | Expected postconditions / abort criteria |
| --- | --- | --- |
| I1 phase_13b_foreign_key_indexes.sql | Approved B1; all 16 indexed relation/column signatures present, including both billing domains. No conflicting same-name index definitions. | Exact 16 index definitions/predicates; ordinary indexes, not CONCURRENTLY. Reject name-only “already exists” drift. No data deletion. |
| I2 phase_15a_authorization_security.sql | Org/member/invitation, scope-aware conversations, both billing domains and subscriptions. Its three function names absent from B1; do not precreate fake compatible stubs. | Fresh server-managed platform role/active management helper; narrow advisor/financial policies, revoked membership/invitation mutation, column-specific conversation/message UPDATE and admin counts function. S1 must still remove unsafe remaining message-write grants/policies. |
| I3 phase_15b_consumer_billing_integrity.sql | 7A/7B columns/enums; invoice/payment fields have compatible type and no duplicate new names; service privileges. | consumer_checkouts, verified subscription/receipt fields/checks/unique references, digest/outcome ledger fields; service-only invoker RPCs including nine-argument apply function. Billing provider still disabled. |
| I4 phase_15c1_billing_state_corrections.sql | I3's nine-argument function exists, eleven-argument function absent; compatible subscription/checkouts/event ledger. | Old signature dropped/new eleven-argument signature only; ended/transition fields and review index; synthetic matching event statuses/payloads rewritten as source specifies. Do not silently omit the data rewrite when testing upgrades. |
| I5 phase_15c2_consumer_reversal_policy.sql | I4 state, unique invoice payment ID FK target, signed-event ledger and privileged definer owner. | Four reversal/refund/dispute/audit tables; generated cutoff, checkout backfill/trigger, service-only review view, service write RPC and row-authorized authenticated paid_coverage computed field. Service tables are SELECT-only outside definer writes. |
| I6 phase_16b_core_mvp.sql | B1 identity/modern execution/water compatibility; no wrong existing snapshot/target/quota objects; correct table composite types. | Snapshot/target columns/constraints, two indexes, quota table, four service-only definer RPCs. No quota changes/refunds or historical plan conversion. Quota profile FK remains NO ACTION until explicit retention decision. |
| S1 | All six increments catalog-verified | Reviewed ACL/RLS/identity/workout corrections in section 6; no reintroduced unsafe policy/grant. Required before application acceptance. |
| S2 | Approved memory/admin/programme/API decisions | Explicit scoped memory/repository/query fixes; all retained route contracts pass without mock objects or fake success. |

Internal BEGIN/COMMIT exists in I2–I6, not I1. B1 must declare exactly one transaction owner. Current runners are **unchanged and not approved for this chain**.

### 8.2 Proposed isolated executor protocol — design only

Use a dedicated, identity-verified local connection in a later authorized executor; never load repository .env or fall back to port 5432/hosted URLs. Validate exact lab database/run/port/platform signatures before any write.

Preferred design for review: a **transaction-neutral execution stream** derived from each hash-pinned canonical file. A parser validates exactly the approved top-level BEGIN and terminal COMMIT pair; for I2–I6 only, the execution stream omits those two boundary tokens. It must not remove PL/pgSQL BEGIN/END, commented examples, dollar-quoted bodies or any SQL operation. This derivation is documented with original and stream hashes, not an edit to canonical SQL or a competing authoritative migration. No stream or parser was generated in this phase.

The isolated executor then owns one transaction per artifact: acquire/hold a **session advisory lock** for the chain; verify predecessor, input hash and expected catalog; begin transaction; execute reviewed stream; validate catalog postconditions; insert the applied ledger row **inside that same transaction**; commit; confirm committed ledger/catalog. Session lock persists across per-file commits and is released on disconnect. Set approved lock/statement timeouts; never hold unrelated workloads or silently wait forever.

Proposed unexposed ledger contract: app_private.striva_validation_migrations, owned by postgres, RLS and no PUBLIC/anon/authenticated/service application DML. Columns run_id TEXT, version TEXT, source_sha256 TEXT(64-character check), stream_sha256 TEXT(64-character check), ordinal INTEGER, predecessor_sha256 TEXT nullable for B1, contract_revision TEXT, applied_at TIMESTAMPTZ, tool_versions JSONB. PK(run_id,version); UNIQUE(run_id,ordinal). It is **new proposed operational design**, not an existing table. Only the privileged executor writes it. A separate redacted external journal records attempts/failures; an applied DB row is never written before successful DDL.

On interruption before commit, no applied row or partial DDL should survive. Lost commit acknowledgement requires read-only ledger/catalog reconciliation on the same verified lab target: matching committed row and postconditions means already applied; absent row with pristine expected prior state permits retry; any partial/drift state aborts for review. Never fabricate/repair a ledger entry to bypass drift or rerun unguarded SQL on uncertainty. Prove each case with a disposable crash test later.

If reviewers reject stream derivation, select a different explicitly safe file-owned protocol and acknowledge its commit/ledger crash window. Raw nested BEGIN/COMMIT or an autocommitted post-file ledger insertion cannot be described as atomic tracking. Do not add this design to the current staging/legacy runner without separate authorization.

## 9. Unresolved decisions and authoring gates

| ID | Missing decision/evidence | Recommended disposition / authoring consequence |
| --- | --- | --- |
| U1 | Retained /admin/assign-plan uses UUID plan/user DTO and upserts absent user_memberships; existing membership_plans/memberships use integers and different fields | Preserve endpoint and historical tables. Choose a separate explicit modern admin-membership contract plus API mapping, or approve a preservation-safe API alignment. No canonical/snapshot definition for user_memberships was found. This blocks complete B1 approval; do not invent a UUID table or alias integer memberships. |
| U2 | Programme publication completeness, immutability, order uniqueness and replacement workflow | Approve the concrete six-table/role rules in section 5 and define empty-version/missing-ID behavior before authoring guards. Retain routes. No synthetic fixture is a substitute for the missing product lifecycle decision. |
| U3 | Consumer long-term memory and existing upsert conflict target | Recommend explicit consumer scope with nullable organization_id + scope consistency and separate consumer/org uniqueness, with a reviewed RPC/upsert strategy and mandatory runtime filters. Existing four-column onConflict cannot blindly infer a partial unique index. No executable schema or successful persistence claimed. Decide S2 and acceptance/excluded claims. |
| U4 | Quota account deletion/retention | Keep I6 FK semantics unchanged in source; propose reviewed cleanup/cascade decision later. Test deletion with used quota; no implicit quota reset or raised cap. |
| U5 | Native image/role/schema-owner details, Docker readiness | Exact versions/digests/default ACLs pending native inspection after separate startup approval. Minimum PostgreSQL/design boundary is specified; tooling install alone is not readiness. |
| U6 | Demo reset positive acceptance | Phase 11 reset is hardcoded to one existing demo email. Do not copy that identity into synthetic fixtures or grant browser EXECUTE. Retain function and test denial; approve a trusted synthetic-demo eligibility design before claiming positive native reset acceptance. |
| U7 | Cross-domain guards and data lifecycle | Approve S1 closed-history/NULL exercise uniqueness, delete/recovery behavior, plan/org ownership and notification parent-org consistency. Guards must not break I6 idempotency or permitted FK actions. |
| U8 | Legacy owner fallback and catalogue mutation payloads | Correct UUID lookup into integer fitness fallback; retain modern primary_goal. Exercise admin service passes junction-array DTO fields into base INSERT/UPDATE without junction transaction handling. Do not add fake array columns; approve application mapping/transaction work. |
| U9 | Definition of complete accounting | Decide AGENTS' ai_usage naming versus actual ai_usage_analytics, nullable real usage on provider failures, audit/retention and authoritative write acceptance. No invented token counts or table alias. |
| U10 | Financial operational obligations | Owner checklist from Phase 16C remains open; preserve records/schema and disabled consumer enforcement. Owner/B2B payment operations remain separately considered and blocked in lab. No provider-side inference. |

## 10. Reviewer approval checklist

- [ ] Approve B1 pre-15 versus final post-I6/S1/S2 checkpoints and exact object/access manifest.
- [ ] Resolve U1 with an actual retained-admin contract; no false missing-table success or silent route removal.
- [ ] Approve programme integrity/lifecycle and admin authorization; retain all mounted programme APIs.
- [ ] Approve composite exercise metadata and primary_goal source-over-backup choices.
- [ ] Approve helper owner/path/ACLs, active-role boundaries and operation-specific policies for every class.
- [ ] Approve S1 invariant enforcement across authenticated, service, RPC and PATCH paths; no P0 exemption.
- [ ] Approve hydration identity/amount reconciliation and preservation of unmapped integer rows.
- [ ] Decide memory scope/upsert/API and explicitly limit claims until accepted.
- [ ] Approve exact default ACL/schema/API grants, Auth attachment, native signup/repair and null-email behavior.
- [ ] Approve source provenance, B1 new identifier/hash, no fabricated legacy ledger entries, executor transaction derivation and crash-retry tests.
- [ ] Approve synthetic fixture schema/users separately; no original backups/credentials/provider operations.
- [ ] Resolve quota deletion, demo reset, legacy profile/admin mismatch and accounting naming/retention.
- [ ] Require native catalog/Auth/PostgREST/API acceptance evidence later; static design/harness results cannot substitute.
- [ ] Authorize only resolved SQL-authoring scope next, with canonical directory and immutable historical files. No execution/startup approval is implied.
- [ ] Resolve Docker restart-risk/resource gates independently before any engine or native setup phase.

## 11. Preservation verification approach

Captured the existing working tree and a SHA-256 aggregate of sorted path/content-hash pairs for all tracked/nonignored untracked files plus two existing environment files, without printing environment contents or individual digests. Additionally captured all 59 SQL sources/backups and both runners (61 source artifacts). Physical counts include ignored dependency/build files but exclude .git internals.

Before this report: **1,193 preservation-set files; 51,937 physical files; 224 expanded status entries (144 modified tracked, 80 nonignored untracked); 1,111 tracked files.** Existing Phase 16D-1 and all earlier reports/evidence are pre-existing material. No staged change was present.

Only static file reads/searches/hashing and pure filesystem parsing were performed. No repository/test module was imported. A non-existent workout index path was observed during static inspection; the real routes/repository wiring was then read. No repair/source change followed. Final comparison results are appended after the object/provenance inventories.

## Appendix A — B1 table-by-table object specification

103 selected application table contracts follow. All names are in public unless explicitly qualified. Source column clauses are shown as inline documentary fragments, not executable SQL. “No explicit index” means PK/UNIQUE indexes still apply. No trigger means none selected from source; proposed required guards are identified separately. Class rules in section 3 apply to every entry and supersede unsafe historical ACLs/policies.

### public.achievements

- Checkpoint: B1. Owner: native postgres. Access class **R**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/phase_4d_progress_analytics.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `key TEXT UNIQUE NOT NULL`
  - `name TEXT NOT NULL`
  - `description TEXT`
  - `icon_url TEXT`
  - `created_at TIMESTAMPTZ DEFAULT now() NOT NULL`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `key TEXT UNIQUE NOT NULL`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: Native scalar/default functions and any declared enum.
- Required correction/decision: Use explicit class contract rather than historical permissive/default access; no extra relationships inferred.
- Acceptance: Source-derived totals and snapshot dates, duplicate-key handling and foreign row denial; browser-forged counters denied.

### public.activity_logs

- Checkpoint: B1. Owner: native postgres. Access class **L**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `legacy/migrations/004_create_activity_tables.sql`.
- Columns/types/defaults and source constraints:
  - `id SERIAL PRIMARY KEY`
  - `user_id INT NOT NULL`
  - `activity_type VARCHAR(50) NOT NULL`
  - `activity_title VARCHAR(255) NOT NULL`
  - `activity_description TEXT`
  - `metadata_json JSONB DEFAULT NULL`
  - `created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP`
  - `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE`
- Keys/uniqueness/FKs: `id SERIAL PRIMARY KEY`; `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE`.
- Explicit indexes: `idx_user_created` `(user_id, created_at DESC)`.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `users`.
- Required correction/decision: Retain the chosen root or unique legacy definition; do not merge competing PK/column definitions or copy data.
- Acceptance: Synthetic integer FK/uniques and authorized service/reset/maintenance only; all raw browser access denied; no cast to UUID.

### public.activity_tracking_state

- Checkpoint: B1. Owner: native postgres. Access class **L**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `legacy/migrations/004_create_activity_tables.sql`.
- Columns/types/defaults and source constraints:
  - `user_id INT PRIMARY KEY`
  - `latest_activity_id INT DEFAULT 0`
  - `unread_activity_count INT DEFAULT 0`
  - `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE`
- Keys/uniqueness/FKs: `user_id INT PRIMARY KEY`; `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `users`.
- Required correction/decision: Retain the chosen root or unique legacy definition; do not merge competing PK/column definitions or copy data.
- Acceptance: Synthetic integer FK/uniques and authorized service/reset/maintenance only; all raw browser access denied; no cast to UUID.

### public.admins

- Checkpoint: B1. Owner: native postgres. Access class **LA**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `schema-postgres.sql`.
- Columns/types/defaults and source constraints:
  - `id SERIAL PRIMARY KEY`
  - `email VARCHAR(255) UNIQUE NOT NULL`
  - `name VARCHAR(255)`
  - `role VARCHAR(50) NOT NULL CHECK (role IN ('super_admin', 'admin', 'trainer'))`
  - `added_at TIMESTAMPTZ DEFAULT NOW()`
- Keys/uniqueness/FKs: `id SERIAL PRIMARY KEY`; `email VARCHAR(255) UNIQUE NOT NULL`; `role VARCHAR(50) NOT NULL CHECK (role IN ('super_admin', 'admin', 'trainer'))`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: Native scalar/default functions and any declared enum.
- Required correction/decision: Legacy roles cannot confer fresh Platform Super Admin; native server-managed metadata remains authority.
- Acceptance: Invoker helper verified self-row read; no self-promotion/platform authority; service-controlled writes.

### public.ai_agent_memories

- Checkpoint: B1. Owner: native postgres. Access class **M**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/009_ai_memory_and_usage.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`
  - `organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE`
  - `agent_id TEXT NOT NULL`
  - `memory_key TEXT NOT NULL`
  - `memory_value TEXT NOT NULL`
  - `expires_at TIMESTAMPTZ`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
  - `updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
  - `CONSTRAINT uq_ai_agent_memories_key UNIQUE (user_id, organization_id, agent_id, memory_key)`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`; `organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE`; `CONSTRAINT uq_ai_agent_memories_key UNIQUE (user_id, organization_id, agent_id, memory_key)`.
- Explicit indexes: `idx_ai_agent_memories_lookup` `(user_id, organization_id, agent_id)`; `idx_ai_agent_memories_expires` `(expires_at)`.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `auth.users`, `public.organizations`.
- Required correction/decision: Organization NOT NULL/key includes user/org/agent/key. Consumer scope/upsert remains U3; no fallback tenant or unfiltered retrieval.
- Acceptance: Owner and exact org/consumer scope; foreign context denied; persistence failure visible.

### public.ai_chat_logs

- Checkpoint: B1. Owner: native postgres. Access class **L**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `legacy/migrations/008_add_macros_to_user_progress.sql`.
- Columns/types/defaults and source constraints:
  - `id SERIAL PRIMARY KEY`
  - `user_id INT NOT NULL`
  - `date DATE NOT NULL`
  - `data_type VARCHAR(50) NOT NULL`
  - `data_key VARCHAR(255) DEFAULT NULL`
  - `data_json JSONB NOT NULL`
  - `source VARCHAR(50) DEFAULT 'chat'`
  - `created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP`
  - `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE`
- Keys/uniqueness/FKs: `id SERIAL PRIMARY KEY`; `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE`.
- Explicit indexes: `idx_acl_user_date` `(user_id, date)`; `idx_acl_user_type_key` `(user_id, date, data_type, data_key)`.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `users`.
- Required correction/decision: Retain the chosen root or unique legacy definition; do not merge competing PK/column definitions or copy data.
- Acceptance: Synthetic integer FK/uniques and authorized service/reset/maintenance only; all raw browser access denied; no cast to UUID.

### public.ai_conversations

- Checkpoint: B1. Owner: native postgres. Access class **A**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/phase_4f_ai_runtime.sql`; `backend/supabase/migrations/phase_8j_b2b_trinetra.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE`
  - `title TEXT`
  - `started_at TIMESTAMPTZ DEFAULT now() NOT NULL`
  - `ended_at TIMESTAMPTZ`
  - `status TEXT DEFAULT 'ACTIVE'`
  - `created_at TIMESTAMPTZ DEFAULT now() NOT NULL`
  - `updated_at TIMESTAMPTZ DEFAULT now() NOT NULL`
  - `organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE`
  - `scope TEXT DEFAULT 'consumer' CHECK (scope IN ('consumer', 'organization_advisor'))`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE`; `organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE`; `scope TEXT DEFAULT 'consumer' CHECK (scope IN ('consumer', 'organization_advisor'))`.
- Explicit indexes: `idx_ai_conversations_org_scope` `(organization_id, scope)`; `idx_ai_conversations_user_org_scope` `(user_id, organization_id, scope)`; `idx_ai_conversations_scope` `(scope)`.
- Triggers: `update_ai_conversations_modtime` (BEFORE UPDATE ON public.ai_conversations FOR EACH ROW) → `update_modified_column`.
- Dependencies: `auth.users`, `public.organizations`.
- Required correction/decision: Consumer requires NULL org; advisor requires active authorized management. Scope/owner/org immutable through browser.
- Acceptance: Owner and consumer/advisor scope; foreign IDs and forged role/tool payload denied; server persistence round-trip.

### public.ai_memory

- Checkpoint: B1. Owner: native postgres. Access class **M**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/phase_4e_intelligence.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE`
  - `category TEXT NOT NULL`
  - `key TEXT NOT NULL`
  - `value JSONB NOT NULL`
  - `is_active BOOLEAN DEFAULT true`
  - `created_at TIMESTAMPTZ DEFAULT now() NOT NULL`
  - `updated_at TIMESTAMPTZ DEFAULT now() NOT NULL`
  - `UNIQUE (user_id, category, key)`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE`; `UNIQUE (user_id, category, key)`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: `update_ai_memory_modtime` (BEFORE UPDATE ON public.ai_memory FOR EACH ROW) → `update_modified_column`.
- Dependencies: `auth.users`.
- Required correction/decision: Use explicit class contract rather than historical permissive/default access; no extra relationships inferred.
- Acceptance: Owner and exact org/consumer scope; foreign context denied; persistence failure visible.

### public.ai_messages

- Checkpoint: B1. Owner: native postgres. Access class **A**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/phase_4f_ai_runtime.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `conversation_id UUID REFERENCES public.ai_conversations(id) ON DELETE CASCADE`
  - `role TEXT NOT NULL`
  - `content TEXT`
  - `tool_calls JSONB`
  - `tool_call_id TEXT`
  - `created_at TIMESTAMPTZ DEFAULT now() NOT NULL`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `conversation_id UUID REFERENCES public.ai_conversations(id) ON DELETE CASCADE`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `public.ai_conversations`.
- Required correction/decision: Server-written role/content/tool fields; S1 removes I2's unsafe authenticated column UPDATE grants.
- Acceptance: Owner and consumer/advisor scope; foreign IDs and forged role/tool payload denied; server persistence round-trip.

### public.ai_tool_executions

- Checkpoint: B1. Owner: native postgres. Access class **U**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/phase_4f_ai_runtime.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `conversation_id UUID REFERENCES public.ai_conversations(id) ON DELETE CASCADE`
  - `user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE`
  - `tool_name TEXT NOT NULL`
  - `input_payload JSONB`
  - `output_payload JSONB`
  - `status TEXT NOT NULL`
  - `error_message TEXT`
  - `latency_ms INT`
  - `created_at TIMESTAMPTZ DEFAULT now() NOT NULL`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `conversation_id UUID REFERENCES public.ai_conversations(id) ON DELETE CASCADE`; `user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `public.ai_conversations`, `auth.users`.
- Required correction/decision: Standalone NULL parent allowed. Non-null parent must match principal; service-only append and visible post-mutation audit failure.
- Acceptance: Actual service accounting/audit accepted; forged usage/tool record denied; failure evidence retained.

### public.ai_usage_analytics

- Checkpoint: B1. Owner: native postgres. Access class **U**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/009_ai_memory_and_usage.sql`; `backend/supabase/migrations/phase_12b_consumer_analytics_persistence.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`
  - `organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE`
  - `agent_id TEXT NOT NULL`
  - `session_id TEXT`
  - `provider TEXT NOT NULL`
  - `model TEXT NOT NULL`
  - `request_timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()`
  - `duration_ms INT NOT NULL DEFAULT 0`
  - `prompt_tokens INT`
  - `completion_tokens INT`
  - `total_tokens INT`
  - `tool_calls_count INT NOT NULL DEFAULT 0`
  - `tools_called JSONB DEFAULT '[]'::jsonb`
  - `success BOOLEAN NOT NULL DEFAULT TRUE`
  - `error_category TEXT`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`; `organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE`.
- Explicit indexes: `idx_ai_usage_analytics_org_created` `(organization_id, created_at)`; `idx_ai_usage_analytics_user` `(user_id, created_at)`; `idx_ai_usage_analytics_agent` `(agent_id, created_at)`; `idx_ai_usage_analytics_consumer_user` `(user_id, created_at) WHERE organization_id IS NULL`.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `auth.users`, `public.organizations`.
- Required correction/decision: 12B nullable org; session_id TEXT; actual tokens may be NULL. Service-authoritative writes; caller INSERT revoked.
- Acceptance: Actual service accounting/audit accepted; forged usage/tool record denied; failure evidence retained.

### public.allowed_users

- Checkpoint: B1. Owner: native postgres. Access class **L**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `schema-postgres.sql`.
- Columns/types/defaults and source constraints:
  - `id SERIAL PRIMARY KEY`
  - `email VARCHAR(255) UNIQUE NOT NULL`
  - `created_at TIMESTAMPTZ DEFAULT NOW()`
- Keys/uniqueness/FKs: `id SERIAL PRIMARY KEY`; `email VARCHAR(255) UNIQUE NOT NULL`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: Native scalar/default functions and any declared enum.
- Required correction/decision: Retain empty schema only; no real-address seeds or consumer registration allowlist.
- Acceptance: Synthetic integer FK/uniques and authorized service/reset/maintenance only; all raw browser access denied; no cast to UUID.

### public.attendance_logs

- Checkpoint: B1. Owner: native postgres. Access class **O**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/010_analytics_and_attendance.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE`
  - `user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`
  - `location_id UUID REFERENCES public.organization_locations(id) ON DELETE SET NULL`
  - `check_in_time TIMESTAMPTZ NOT NULL DEFAULT NOW()`
  - `check_out_time TIMESTAMPTZ`
  - `duration_minutes INT`
  - `status VARCHAR(50) NOT NULL DEFAULT 'completed'`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE`; `user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`; `location_id UUID REFERENCES public.organization_locations(id) ON DELETE SET NULL`.
- Explicit indexes: `idx_attendance_logs_org_checkin` `(organization_id, check_in_time)`; `idx_attendance_logs_user` `(user_id, check_in_time)`.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `public.organizations`, `auth.users`, `public.organization_locations`.
- Required correction/decision: S1 same-org membership/location and role checks; self attendance does not grant peer reads.
- Acceptance: Active owner/manager/assigned trainer/self visibility as approved; inactive/ordinary peer/foreign tenant and forged headers denied.

### public.chatbot_generated_diets

- Checkpoint: B1. Owner: native postgres. Access class **L**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `legacy/migrations/003_create_ai_plan_tables.sql`.
- Columns/types/defaults and source constraints:
  - `id SERIAL PRIMARY KEY`
  - `user_id INT NOT NULL`
  - `plan_id VARCHAR(50) DEFAULT NULL`
  - `generated_by_ai SMALLINT DEFAULT 1`
  - `title VARCHAR(255) DEFAULT 'AI Diet Plan'`
  - `meals JSONB NOT NULL`
  - `calories_target INT DEFAULT 0`
  - `protein INT DEFAULT 0`
  - `carbs INT DEFAULT 0`
  - `fats INT DEFAULT 0`
  - `created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP`
  - `updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP`
  - `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE`
- Keys/uniqueness/FKs: `id SERIAL PRIMARY KEY`; `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `users`.
- Required correction/decision: Retain the chosen root or unique legacy definition; do not merge competing PK/column definitions or copy data.
- Acceptance: Synthetic integer FK/uniques and authorized service/reset/maintenance only; all raw browser access denied; no cast to UUID.

### public.chatbot_generated_plans

- Checkpoint: B1. Owner: native postgres. Access class **L**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `schema-postgres.sql`.
- Columns/types/defaults and source constraints:
  - `id SERIAL PRIMARY KEY`
  - `user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE`
  - `raw_json TEXT NOT NULL`
  - `created_at TIMESTAMPTZ DEFAULT NOW()`
- Keys/uniqueness/FKs: `id SERIAL PRIMARY KEY`; `user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `users`.
- Required correction/decision: Retain the chosen root or unique legacy definition; do not merge competing PK/column definitions or copy data.
- Acceptance: Synthetic integer FK/uniques and authorized service/reset/maintenance only; all raw browser access denied; no cast to UUID.

### public.chatbot_generated_workouts

- Checkpoint: B1. Owner: native postgres. Access class **L**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `legacy/migrations/003_create_ai_plan_tables.sql`.
- Columns/types/defaults and source constraints:
  - `id SERIAL PRIMARY KEY`
  - `user_id INT NOT NULL`
  - `plan_id VARCHAR(50) DEFAULT NULL`
  - `generated_by_ai SMALLINT DEFAULT 1`
  - `title VARCHAR(255) DEFAULT 'AI Workout Plan'`
  - `exercises JSONB NOT NULL`
  - `duration VARCHAR(50) DEFAULT NULL`
  - `difficulty VARCHAR(50) DEFAULT 'Moderate'`
  - `calories_estimate INT DEFAULT 0`
  - `created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP`
  - `updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP`
  - `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE`
- Keys/uniqueness/FKs: `id SERIAL PRIMARY KEY`; `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `users`.
- Required correction/decision: Retain the chosen root or unique legacy definition; do not merge competing PK/column definitions or copy data.
- Acceptance: Synthetic integer FK/uniques and authorized service/reset/maintenance only; all raw browser access denied; no cast to UUID.

### public.daily_fitness_stats

- Checkpoint: B1. Owner: native postgres. Access class **L**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `legacy/migrations/007_create_progress_tables.sql`.
- Columns/types/defaults and source constraints:
  - `user_id INT PRIMARY KEY`
  - `daily_progress_percentage INT DEFAULT 0`
  - `active_minutes INT DEFAULT 0`
  - `completed_goals INT DEFAULT 0`
  - `updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP`
  - `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE`
- Keys/uniqueness/FKs: `user_id INT PRIMARY KEY`; `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `users`.
- Required correction/decision: Retain the chosen root or unique legacy definition; do not merge competing PK/column definitions or copy data.
- Acceptance: Synthetic integer FK/uniques and authorized service/reset/maintenance only; all raw browser access denied; no cast to UUID.

### public.daily_hydration_progress

- Checkpoint: B1. Owner: native postgres. Access class **L**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `legacy/migrations/005_create_water_tables.sql`.
- Columns/types/defaults and source constraints:
  - `user_id INT NOT NULL`
  - `date DATE NOT NULL`
  - `total_consumed INT DEFAULT 0`
  - `daily_goal INT DEFAULT 2000`
  - `completion_percentage INT DEFAULT 0`
  - `last_updated TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP`
  - `PRIMARY KEY (user_id, date)`
  - `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE`
- Keys/uniqueness/FKs: `PRIMARY KEY (user_id, date)`; `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `users`.
- Required correction/decision: Retain the chosen root or unique legacy definition; do not merge competing PK/column definitions or copy data.
- Acceptance: Synthetic integer FK/uniques and authorized service/reset/maintenance only; all raw browser access denied; no cast to UUID.

### public.daily_plans

- Checkpoint: B1. Owner: native postgres. Access class **L**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `schema-postgres.sql`.
- Columns/types/defaults and source constraints:
  - `id SERIAL PRIMARY KEY`
  - `user_id INT REFERENCES users(id) ON DELETE CASCADE`
  - `date DATE`
  - `workout_plan TEXT`
  - `diet_plan TEXT`
  - `completed SMALLINT DEFAULT 0`
  - `UNIQUE (user_id, date)`
- Keys/uniqueness/FKs: `id SERIAL PRIMARY KEY`; `user_id INT REFERENCES users(id) ON DELETE CASCADE`; `UNIQUE (user_id, date)`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `users`.
- Required correction/decision: Retain the chosen root or unique legacy definition; do not merge competing PK/column definitions or copy data.
- Acceptance: Synthetic integer FK/uniques and authorized service/reset/maintenance only; all raw browser access denied; no cast to UUID.

### public.equipment

- Checkpoint: B1. Owner: native postgres. Access class **C**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/phase_4b_exercise_domain.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `name TEXT UNIQUE NOT NULL`
  - `description TEXT`
  - `created_at TIMESTAMPTZ DEFAULT now() NOT NULL`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `name TEXT UNIQUE NOT NULL`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: Native scalar/default functions and any declared enum.
- Required correction/decision: Use explicit class contract rather than historical permissive/default access; no extra relationships inferred.
- Acceptance: Lookup/junction embeddings and FK actions; browser mutation denied; platform admin payload maps to real columns.

### public.exercise_alternatives

- Checkpoint: B1. Owner: native postgres. Access class **C**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/phase_4b_exercise_domain.sql`.
- Columns/types/defaults and source constraints:
  - `exercise_id UUID REFERENCES public.exercises(id) ON DELETE CASCADE`
  - `alternative_id UUID REFERENCES public.exercises(id) ON DELETE CASCADE`
  - `PRIMARY KEY (exercise_id, alternative_id)`
- Keys/uniqueness/FKs: `exercise_id UUID REFERENCES public.exercises(id) ON DELETE CASCADE`; `alternative_id UUID REFERENCES public.exercises(id) ON DELETE CASCADE`; `PRIMARY KEY (exercise_id, alternative_id)`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `public.exercises`.
- Required correction/decision: Directed exercise_id/alternative_id; proposed no-self CHECK; no invented symmetric edge.
- Acceptance: Lookup/junction embeddings and FK actions; browser mutation denied; platform admin payload maps to real columns.

### public.exercise_categories

- Checkpoint: B1. Owner: native postgres. Access class **C**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/phase_4b_exercise_domain.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `name TEXT UNIQUE NOT NULL`
  - `description TEXT`
  - `created_at TIMESTAMPTZ DEFAULT now() NOT NULL`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `name TEXT UNIQUE NOT NULL`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: Native scalar/default functions and any declared enum.
- Required correction/decision: Use explicit class contract rather than historical permissive/default access; no extra relationships inferred.
- Acceptance: Lookup/junction embeddings and FK actions; browser mutation denied; platform admin payload maps to real columns.

### public.exercise_equipment

- Checkpoint: B1. Owner: native postgres. Access class **C**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/phase_4b_exercise_domain.sql`.
- Columns/types/defaults and source constraints:
  - `exercise_id UUID REFERENCES public.exercises(id) ON DELETE CASCADE`
  - `equipment_id UUID REFERENCES public.equipment(id) ON DELETE CASCADE`
  - `PRIMARY KEY (exercise_id, equipment_id)`
- Keys/uniqueness/FKs: `exercise_id UUID REFERENCES public.exercises(id) ON DELETE CASCADE`; `equipment_id UUID REFERENCES public.equipment(id) ON DELETE CASCADE`; `PRIMARY KEY (exercise_id, equipment_id)`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `public.exercises`, `public.equipment`.
- Required correction/decision: Use explicit class contract rather than historical permissive/default access; no extra relationships inferred.
- Acceptance: Lookup/junction embeddings and FK actions; browser mutation denied; platform admin payload maps to real columns.

### public.exercise_muscles

- Checkpoint: B1. Owner: native postgres. Access class **C**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/phase_4b_exercise_domain.sql`.
- Columns/types/defaults and source constraints:
  - `exercise_id UUID REFERENCES public.exercises(id) ON DELETE CASCADE`
  - `muscle_group_id UUID REFERENCES public.muscle_groups(id) ON DELETE CASCADE`
  - `is_primary BOOLEAN DEFAULT false`
  - `PRIMARY KEY (exercise_id, muscle_group_id)`
- Keys/uniqueness/FKs: `exercise_id UUID REFERENCES public.exercises(id) ON DELETE CASCADE`; `muscle_group_id UUID REFERENCES public.muscle_groups(id) ON DELETE CASCADE`; `PRIMARY KEY (exercise_id, muscle_group_id)`.
- Explicit indexes: `idx_exercise_muscles_primary` `(muscle_group_id) WHERE is_primary = true`.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `public.exercises`, `public.muscle_groups`.
- Required correction/decision: Use explicit class contract rather than historical permissive/default access; no extra relationships inferred.
- Acceptance: Lookup/junction embeddings and FK actions; browser mutation denied; platform admin payload maps to real columns.

### public.exercise_sets

- Checkpoint: B1. Owner: native postgres. Access class **W**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/phase_10b_workout_core_schema.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `session_id UUID NOT NULL REFERENCES public.v2_workout_sessions(id) ON DELETE CASCADE`
  - `exercise_id UUID REFERENCES public.exercises(id) ON DELETE SET NULL`
  - `set_number INTEGER NOT NULL DEFAULT 1 CHECK (set_number >= 1)`
  - `weight_kg NUMERIC(6,2) NOT NULL DEFAULT 0.00 CHECK (weight_kg >= 0.00 AND weight_kg <= 1000.00)`
  - `reps INTEGER NOT NULL DEFAULT 0 CHECK (reps >= 0 AND reps <= 1000)`
  - `rpe NUMERIC(3,1) CHECK (rpe IS NULL OR (rpe >= 1.0 AND rpe <= 10.0))`
  - `tempo VARCHAR(32)`
  - `rest_time_seconds INTEGER CHECK (rest_time_seconds IS NULL OR rest_time_seconds >= 0)`
  - `status VARCHAR(32) NOT NULL DEFAULT 'completed' CHECK (status IN ('planned', 'completed', 'skipped'))`
  - `completed_at TIMESTAMPTZ DEFAULT now()`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `session_id UUID NOT NULL REFERENCES public.v2_workout_sessions(id) ON DELETE CASCADE`; `exercise_id UUID REFERENCES public.exercises(id) ON DELETE SET NULL`; `set_number INTEGER NOT NULL DEFAULT 1 CHECK (set_number >= 1)`; `weight_kg NUMERIC(6,2) NOT NULL DEFAULT 0.00 CHECK (weight_kg >= 0.00 AND weight_kg <= 1000.00)`; `reps INTEGER NOT NULL DEFAULT 0 CHECK (reps >= 0 AND reps <= 1000)`; `rpe NUMERIC(3,1) CHECK (rpe IS NULL OR (rpe >= 1.0 AND rpe <= 10.0))`; `rest_time_seconds INTEGER CHECK (rest_time_seconds IS NULL OR rest_time_seconds >= 0)`; `status VARCHAR(32) NOT NULL DEFAULT 'completed' CHECK (status IN ('planned', 'completed', 'skipped'))`.
- Explicit indexes: `idx_exercise_sets_session` `(session_id)`; `idx_exercise_sets_exercise` `(exercise_id)`.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `public.v2_workout_sessions`, `public.exercises`.
- Required correction/decision: S1 NULL-aware slot uniqueness, parent locks and closed-history guards; normalize numeric precision before I6 idempotent comparison.
- Acceptance: Own history/session→sets embedding; cross-owner/plan/org, duplicate slot, closed-state, race and retry cases in section 4.2.

### public.exercise_tags

- Checkpoint: B1. Owner: native postgres. Access class **C**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/phase_4b_exercise_domain.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `name TEXT UNIQUE NOT NULL`
  - `created_at TIMESTAMPTZ DEFAULT now() NOT NULL`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `name TEXT UNIQUE NOT NULL`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: Native scalar/default functions and any declared enum.
- Required correction/decision: Use explicit class contract rather than historical permissive/default access; no extra relationships inferred.
- Acceptance: Lookup/junction embeddings and FK actions; browser mutation denied; platform admin payload maps to real columns.

### public.exercise_tags_map

- Checkpoint: B1. Owner: native postgres. Access class **C**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/phase_4b_exercise_domain.sql`.
- Columns/types/defaults and source constraints:
  - `exercise_id UUID REFERENCES public.exercises(id) ON DELETE CASCADE`
  - `tag_id UUID REFERENCES public.exercise_tags(id) ON DELETE CASCADE`
  - `PRIMARY KEY (exercise_id, tag_id)`
- Keys/uniqueness/FKs: `exercise_id UUID REFERENCES public.exercises(id) ON DELETE CASCADE`; `tag_id UUID REFERENCES public.exercise_tags(id) ON DELETE CASCADE`; `PRIMARY KEY (exercise_id, tag_id)`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `public.exercises`, `public.exercise_tags`.
- Required correction/decision: Use explicit class contract rather than historical permissive/default access; no extra relationships inferred.
- Acceptance: Lookup/junction embeddings and FK actions; browser mutation denied; platform admin payload maps to real columns.

### public.exercise_types

- Checkpoint: B1. Owner: native postgres. Access class **C**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/phase_4b_exercise_domain.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `name TEXT UNIQUE NOT NULL`
  - `description TEXT`
  - `created_at TIMESTAMPTZ DEFAULT now() NOT NULL`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `name TEXT UNIQUE NOT NULL`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: Native scalar/default functions and any declared enum.
- Required correction/decision: Use explicit class contract rather than historical permissive/default access; no extra relationships inferred.
- Acceptance: Lookup/junction embeddings and FK actions; browser mutation denied; platform admin payload maps to real columns.

### public.exercise_variations

- Checkpoint: B1. Owner: native postgres. Access class **C**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/phase_4b_exercise_domain.sql`.
- Columns/types/defaults and source constraints:
  - `exercise_id UUID REFERENCES public.exercises(id) ON DELETE CASCADE`
  - `variation_id UUID REFERENCES public.exercises(id) ON DELETE CASCADE`
  - `PRIMARY KEY (exercise_id, variation_id)`
- Keys/uniqueness/FKs: `exercise_id UUID REFERENCES public.exercises(id) ON DELETE CASCADE`; `variation_id UUID REFERENCES public.exercises(id) ON DELETE CASCADE`; `PRIMARY KEY (exercise_id, variation_id)`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `public.exercises`.
- Required correction/decision: Directed exercise_id/variation_id; proposed no-self CHECK; old base_exercise_id names excluded.
- Acceptance: Lookup/junction embeddings and FK actions; browser mutation denied; platform admin payload maps to real columns.

### public.exercises

- Checkpoint: B1. Owner: native postgres. Access class **C**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/phase_4b_exercise_domain.sql`; `backend/supabase/migrations/002_exercise_library.sql (three nullable metadata fields only; no old variations/policies)`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `name TEXT UNIQUE NOT NULL`
  - `slug TEXT UNIQUE NOT NULL`
  - `description TEXT`
  - `instructions TEXT[]`
  - `difficulty exercise_difficulty DEFAULT 'beginner'`
  - `category_id UUID REFERENCES public.exercise_categories(id) ON DELETE SET NULL`
  - `movement_pattern_id UUID REFERENCES public.movement_patterns(id) ON DELETE SET NULL`
  - `exercise_type_id UUID REFERENCES public.exercise_types(id) ON DELETE SET NULL`
  - `video_url TEXT`
  - `thumbnail_url TEXT`
  - `is_verified BOOLEAN DEFAULT false`
  - `created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL`
  - `created_at TIMESTAMPTZ DEFAULT now() NOT NULL`
  - `updated_at TIMESTAMPTZ DEFAULT now() NOT NULL`
  - `estimated_calories NUMERIC(5,2)`
  - `estimated_met NUMERIC(5,2)`
  - `image_url TEXT`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `name TEXT UNIQUE NOT NULL`; `slug TEXT UNIQUE NOT NULL`; `category_id UUID REFERENCES public.exercise_categories(id) ON DELETE SET NULL`; `movement_pattern_id UUID REFERENCES public.movement_patterns(id) ON DELETE SET NULL`; `exercise_type_id UUID REFERENCES public.exercise_types(id) ON DELETE SET NULL`; `created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL`.
- Explicit indexes: `idx_exercises_slug` `(slug)`; `idx_exercises_category` `(category_id)`; `idx_exercises_pattern` `(movement_pattern_id)`; `idx_exercises_type` `(exercise_type_id)`.
- Triggers: `update_exercises_modtime` (BEFORE UPDATE ON public.exercises FOR EACH ROW) → `update_modified_column`.
- Dependencies: `public.exercise_categories`, `public.movement_patterns`, `public.exercise_types`, `auth.users`.
- Required correction/decision: 4B plus 002 nullable estimated_calories, estimated_met and image_url. Junction array DTOs must not become fake columns; app transaction/mapping required.
- Acceptance: Lookup/junction embeddings and FK actions; browser mutation denied; platform admin payload maps to real columns.

### public.feature_usage

- Checkpoint: B1. Owner: native postgres. Access class **B**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/phase_7a_billing.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`
  - `feature_key TEXT NOT NULL`
  - `usage_count INT DEFAULT 0 NOT NULL`
  - `reset_at TIMESTAMPTZ DEFAULT (now() + INTERVAL '1 day') NOT NULL`
  - `created_at TIMESTAMPTZ DEFAULT now() NOT NULL`
  - `updated_at TIMESTAMPTZ DEFAULT now() NOT NULL`
  - `UNIQUE (user_id, feature_key)`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`; `UNIQUE (user_id, feature_key)`.
- Explicit indexes: `idx_feature_usage_user_feature` `(user_id, feature_key)`.
- Triggers: `update_feature_usage_modtime` (BEFORE UPDATE ON public.feature_usage FOR EACH ROW) → `update_modified_column`.
- Dependencies: `auth.users`.
- Required correction/decision: Use explicit class contract rather than historical permissive/default access; no extra relationships inferred.
- Acceptance: Own subscription/invoice/usage read; foreign data/writes denied; free access independent of financial status.

### public.fitness_profiles

- Checkpoint: B1. Owner: native postgres. Access class **L**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `schema-postgres.sql`.
- Columns/types/defaults and source constraints:
  - `id SERIAL PRIMARY KEY`
  - `user_id INT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE`
  - `goal VARCHAR(100) DEFAULT NULL`
  - `weight_kg NUMERIC(5,2) DEFAULT NULL`
  - `height_cm NUMERIC(5,2) DEFAULT NULL`
  - `age SMALLINT DEFAULT NULL`
  - `diet_type VARCHAR(100) DEFAULT NULL`
  - `activity_level VARCHAR(100) DEFAULT NULL`
  - `workout_days SMALLINT DEFAULT NULL`
  - `notes TEXT DEFAULT NULL`
  - `updated_at TIMESTAMPTZ DEFAULT NOW()`
- Keys/uniqueness/FKs: `id SERIAL PRIMARY KEY`; `user_id INT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: `trg_fitness_profiles_updated_at` (BEFORE UPDATE ON fitness_profiles FOR EACH ROW) → `update_updated_at_column`.
- Dependencies: `users`.
- Required correction/decision: Integer legacy storage has no level/primary_goal; UUID owner fallback is an app defect, not a reason for fake hybrid columns.
- Acceptance: Synthetic integer FK/uniques and authorized service/reset/maintenance only; all raw browser access denied; no cast to UUID.

### public.invoices

- Checkpoint: B1. Owner: native postgres. Access class **B**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/phase_7a_billing.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`
  - `subscription_id UUID REFERENCES public.subscriptions(id) ON DELETE SET NULL`
  - `stripe_invoice_id TEXT UNIQUE`
  - `amount_paid NUMERIC(10,2) DEFAULT 0 NOT NULL`
  - `currency TEXT DEFAULT 'usd' NOT NULL`
  - `status invoice_status DEFAULT 'paid' NOT NULL`
  - `invoice_pdf TEXT`
  - `paid_at TIMESTAMPTZ DEFAULT now()`
  - `created_at TIMESTAMPTZ DEFAULT now() NOT NULL`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`; `subscription_id UUID REFERENCES public.subscriptions(id) ON DELETE SET NULL`; `stripe_invoice_id TEXT UNIQUE`.
- Explicit indexes: `idx_invoices_user_status` `(user_id, status, paid_at)`; `idx_invoices_user_id` `(user_id)`.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `auth.users`, `public.subscriptions`.
- Required correction/decision: Preserve source amount/currency semantics; I3 verified receipts/periods. No inferred unit conversion.
- Acceptance: Own subscription/invoice/usage read; foreign data/writes denied; free access independent of financial status.

### public.legacy_user_id_map

- Checkpoint: B1. Owner: native postgres. Access class **L**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/phase_9b_legacy_identity_bridge.sql`.
- Columns/types/defaults and source constraints:
  - `legacy_integer_id INT PRIMARY KEY REFERENCES public.users(id) ON DELETE RESTRICT`
  - `profile_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE`
  - `email TEXT NOT NULL`
  - `verification_method TEXT NOT NULL DEFAULT 'oauth_sub_and_email'`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
  - `updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
- Keys/uniqueness/FKs: `legacy_integer_id INT PRIMARY KEY REFERENCES public.users(id) ON DELETE RESTRICT`; `profile_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE`.
- Explicit indexes: `idx_legacy_user_map_profile` `(profile_id)`; `idx_legacy_user_map_email` `(LOWER(email))`.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `public.users`, `public.profiles`.
- Required correction/decision: Empty bootstrap; verified 1:1 service mappings only. No historical 9B seed/assertion or email-only inference. Integer user delete RESTRICT.
- Acceptance: Synthetic integer FK/uniques and authorized service/reset/maintenance only; all raw browser access denied; no cast to UUID.

### public.meal_plans

- Checkpoint: B1. Owner: native postgres. Access class **L**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `schema-postgres.sql`.
- Columns/types/defaults and source constraints:
  - `id SERIAL PRIMARY KEY`
  - `user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE`
  - `date DATE NOT NULL`
  - `calories_target INT DEFAULT 0`
  - `meals JSONB DEFAULT NULL`
  - `created_at TIMESTAMPTZ DEFAULT NOW()`
  - `UNIQUE (user_id, date)`
- Keys/uniqueness/FKs: `id SERIAL PRIMARY KEY`; `user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE`; `UNIQUE (user_id, date)`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `users`.
- Required correction/decision: Retain the chosen root or unique legacy definition; do not merge competing PK/column definitions or copy data.
- Acceptance: Synthetic integer FK/uniques and authorized service/reset/maintenance only; all raw browser access denied; no cast to UUID.

### public.member_settings

- Checkpoint: B1. Owner: native postgres. Access class **P**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/phase_4a_identity_bridge.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE`
  - `theme TEXT DEFAULT 'system'`
  - `start_of_week INT DEFAULT 1`
  - `created_at TIMESTAMPTZ DEFAULT now() NOT NULL`
  - `updated_at TIMESTAMPTZ DEFAULT now() NOT NULL`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: `update_member_settings_modtime` (BEFORE UPDATE ON public.member_settings FOR EACH ROW) → `update_modified_column`.
- Dependencies: `public.profiles`.
- Required correction/decision: Native test each field/default and settings-only repair detection; missing detection requires app correction.
- Acceptance: Native signup/repair; own field read/update; foreign UUID and identity/tenant reassignment denied; each missing auxiliary row tested.

### public.membership_plans

- Checkpoint: B1. Owner: native postgres. Access class **L**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `schema-postgres.sql`.
- Columns/types/defaults and source constraints:
  - `id SERIAL PRIMARY KEY`
  - `name VARCHAR(255) NOT NULL`
  - `price NUMERIC(10,2) DEFAULT 0`
  - `duration_days INT NOT NULL`
  - `features JSONB DEFAULT '[]'`
  - `created_at TIMESTAMPTZ DEFAULT NOW()`
- Keys/uniqueness/FKs: `id SERIAL PRIMARY KEY`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: Native scalar/default functions and any declared enum.
- Required correction/decision: Integer legacy catalogue conflicts with UUID admin DTO; U1 blocks complete authoring. No fake UUID alias.
- Acceptance: Synthetic integer FK/uniques and authorized service/reset/maintenance only; all raw browser access denied; no cast to UUID.

### public.memberships

- Checkpoint: B1. Owner: native postgres. Access class **L**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `schema-postgres.sql`.
- Columns/types/defaults and source constraints:
  - `id SERIAL PRIMARY KEY`
  - `user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE`
  - `plan_id INT NOT NULL REFERENCES membership_plans(id) ON DELETE CASCADE`
  - `admission_date DATE NOT NULL`
  - `expiry_date DATE NOT NULL`
  - `status VARCHAR(50) NOT NULL CHECK (status IN ('active', 'expired', 'due_soon'))`
  - `assigned_by INT DEFAULT NULL REFERENCES admins(id) ON DELETE SET NULL`
  - `created_at TIMESTAMPTZ DEFAULT NOW()`
  - `updated_at TIMESTAMPTZ DEFAULT NOW()`
- Keys/uniqueness/FKs: `id SERIAL PRIMARY KEY`; `user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE`; `plan_id INT NOT NULL REFERENCES membership_plans(id) ON DELETE CASCADE`; `status VARCHAR(50) NOT NULL CHECK (status IN ('active', 'expired', 'due_soon'))`; `assigned_by INT DEFAULT NULL REFERENCES admins(id) ON DELETE SET NULL`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: `trg_memberships_updated_at` (BEFORE UPDATE ON memberships FOR EACH ROW) → `update_updated_at_column`.
- Dependencies: `users`, `membership_plans`, `admins`.
- Required correction/decision: Integer maintenance model is not missing user_memberships; preserve distinct contract.
- Acceptance: Synthetic integer FK/uniques and authorized service/reset/maintenance only; all raw browser access denied; no cast to UUID.

### public.movement_patterns

- Checkpoint: B1. Owner: native postgres. Access class **C**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/phase_4b_exercise_domain.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `name TEXT UNIQUE NOT NULL`
  - `description TEXT`
  - `created_at TIMESTAMPTZ DEFAULT now() NOT NULL`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `name TEXT UNIQUE NOT NULL`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: Native scalar/default functions and any declared enum.
- Required correction/decision: Use explicit class contract rather than historical permissive/default access; no extra relationships inferred.
- Acceptance: Lookup/junction embeddings and FK actions; browser mutation denied; platform admin payload maps to real columns.

### public.muscle_groups

- Checkpoint: B1. Owner: native postgres. Access class **C**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/phase_4b_exercise_domain.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `name TEXT UNIQUE NOT NULL`
  - `description TEXT`
  - `created_at TIMESTAMPTZ DEFAULT now() NOT NULL`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `name TEXT UNIQUE NOT NULL`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: Native scalar/default functions and any declared enum.
- Required correction/decision: Use explicit class contract rather than historical permissive/default access; no extra relationships inferred.
- Acceptance: Lookup/junction embeddings and FK actions; browser mutation denied; platform admin payload maps to real columns.

### public.nutrition_logs

- Checkpoint: B1. Owner: native postgres. Access class **L**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `schema-postgres.sql`.
- Columns/types/defaults and source constraints:
  - `id SERIAL PRIMARY KEY`
  - `user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE`
  - `date DATE NOT NULL`
  - `food_item VARCHAR(500) DEFAULT NULL`
  - `calories INT DEFAULT 0`
  - `protein INT DEFAULT 0`
  - `protein_g NUMERIC(6,1) DEFAULT 0`
  - `carbs INT DEFAULT 0`
  - `carbs_g NUMERIC(6,1) DEFAULT 0`
  - `fats INT DEFAULT 0`
  - `fat_g NUMERIC(6,1) DEFAULT 0`
  - `logged_at TIMESTAMPTZ DEFAULT NOW()`
- Keys/uniqueness/FKs: `id SERIAL PRIMARY KEY`; `user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE`.
- Explicit indexes: `idx_nutrition_logs_user_date` `(user_id, date)`.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `users`.
- Required correction/decision: Retain the chosen root or unique legacy definition; do not merge competing PK/column definitions or copy data.
- Acceptance: Synthetic integer FK/uniques and authorized service/reset/maintenance only; all raw browser access denied; no cast to UUID.

### public.organization_audit_logs

- Checkpoint: B1. Owner: native postgres. Access class **OS**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/008_multi_tenant_saas_foundation.sql`; `backend/supabase/migrations/phase_8b_organization_staff_foundation.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE`
  - `user_id UUID`
  - `action VARCHAR(100) NOT NULL`
  - `entity_type VARCHAR(100) NOT NULL`
  - `entity_id VARCHAR(255)`
  - `metadata JSONB DEFAULT '{}'::jsonb`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `public.organizations`.
- Required correction/decision: Use explicit class contract rather than historical permissive/default access; no extra relationships inferred.
- Acceptance: Token/audit confidentiality and service-only writes; unauthorized known-ID fetch denied.

### public.organization_billing_accounts

- Checkpoint: B1. Owner: native postgres. Access class **OB**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/phase_8h_organization_billing.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE`
  - `billing_name VARCHAR(255)`
  - `billing_email VARCHAR(255)`
  - `tax_id VARCHAR(50)`
  - `billing_address JSONB NOT NULL DEFAULT '{}'::jsonb`
  - `currency VARCHAR(10) NOT NULL DEFAULT 'INR'`
  - `status VARCHAR(50) NOT NULL DEFAULT 'pending_setup'`
  - `tax_status VARCHAR(50) NOT NULL DEFAULT 'unconfigured'`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
  - `updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
  - `CONSTRAINT uq_org_billing_accounts_org UNIQUE (organization_id)`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE`; `CONSTRAINT uq_org_billing_accounts_org UNIQUE (organization_id)`.
- Explicit indexes: `idx_org_billing_accounts_org` `(organization_id)`.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `public.organizations`.
- Required correction/decision: Use explicit class contract rather than historical permissive/default access; no extra relationships inferred.
- Acceptance: Object-specific owner/manager/platform read matrix; browser mutation denied; zero provider operation.

### public.organization_branding

- Checkpoint: B1. Owner: native postgres. Access class **O**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/008_multi_tenant_saas_foundation.sql`; `backend/supabase/migrations/phase_8b_organization_staff_foundation.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `organization_id UUID UNIQUE NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE`
  - `logo_url TEXT`
  - `primary_color VARCHAR(50) DEFAULT '#F97316'`
  - `secondary_color VARCHAR(50) DEFAULT '#6366F1'`
  - `business_name VARCHAR(255) NOT NULL`
  - `theme_mode VARCHAR(20) DEFAULT 'dark'`
  - `timezone VARCHAR(100) DEFAULT 'UTC'`
  - `currency VARCHAR(10) DEFAULT 'USD'`
  - `country VARCHAR(100) DEFAULT 'USA'`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
  - `updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `organization_id UUID UNIQUE NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `public.organizations`.
- Required correction/decision: Use explicit class contract rather than historical permissive/default access; no extra relationships inferred.
- Acceptance: Active owner/manager/assigned trainer/self visibility as approved; inactive/ordinary peer/foreign tenant and forged headers denied.

### public.organization_invitations

- Checkpoint: B1. Owner: native postgres. Access class **OS**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/008_multi_tenant_saas_foundation.sql`; `backend/supabase/migrations/phase_8b_organization_staff_foundation.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE`
  - `email VARCHAR(255) NOT NULL`
  - `role_key VARCHAR(50) NOT NULL DEFAULT 'Member'`
  - `token VARCHAR(255) UNIQUE NOT NULL`
  - `status VARCHAR(50) NOT NULL DEFAULT 'pending'`
  - `expires_at TIMESTAMPTZ NOT NULL`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
  - `invited_by UUID REFERENCES auth.users(id) ON DELETE SET NULL`
  - `location_id UUID REFERENCES public.organization_locations(id) ON DELETE SET NULL`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE`; `token VARCHAR(255) UNIQUE NOT NULL`; `invited_by UUID REFERENCES auth.users(id) ON DELETE SET NULL`; `location_id UUID REFERENCES public.organization_locations(id) ON DELETE SET NULL`.
- Explicit indexes: `idx_organization_invitations_token` `(token)`; `idx_organization_invitations_org` `(organization_id)`.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `public.organizations`, `auth.users`, `public.organization_locations`.
- Required correction/decision: No raw browser token exposure; server derives org/role, validates active manager/owner.
- Acceptance: Token/audit confidentiality and service-only writes; unauthorized known-ID fetch denied.

### public.organization_invoices

- Checkpoint: B1. Owner: native postgres. Access class **OB**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/phase_8h_organization_billing.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE`
  - `subscription_id UUID REFERENCES public.organization_subscriptions(id) ON DELETE SET NULL`
  - `invoice_number VARCHAR(100) UNIQUE NOT NULL`
  - `amount_paise INT NOT NULL DEFAULT 0`
  - `subtotal_paise INT NOT NULL DEFAULT 0`
  - `discount_paise INT NOT NULL DEFAULT 0`
  - `tax_paise INT NOT NULL DEFAULT 0`
  - `tax_details JSONB NOT NULL DEFAULT '{}'::jsonb`
  - `currency VARCHAR(10) NOT NULL DEFAULT 'INR'`
  - `status VARCHAR(50) NOT NULL DEFAULT 'unpaid'`
  - `type VARCHAR(50) NOT NULL DEFAULT 'receipt'`
  - `line_items JSONB NOT NULL DEFAULT '[]'::jsonb`
  - `razorpay_payment_id VARCHAR(255)`
  - `razorpay_order_id VARCHAR(255)`
  - `razorpay_invoice_id VARCHAR(255)`
  - `issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
  - `paid_at TIMESTAMPTZ`
  - `due_at TIMESTAMPTZ`
  - `notes TEXT`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
  - `CONSTRAINT chk_org_invoice_status CHECK (status IN ('unpaid', 'paid', 'void', 'failed'))`
  - `CONSTRAINT chk_org_invoice_type CHECK (type IN ('receipt', 'tax_invoice'))`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE`; `subscription_id UUID REFERENCES public.organization_subscriptions(id) ON DELETE SET NULL`; `invoice_number VARCHAR(100) UNIQUE NOT NULL`; `CONSTRAINT chk_org_invoice_status CHECK (status IN ('unpaid', 'paid', 'void', 'failed'))`; `CONSTRAINT chk_org_invoice_type CHECK (type IN ('receipt', 'tax_invoice'))`.
- Explicit indexes: `idx_org_invoices_org` `(organization_id)`; `idx_org_invoices_status` `(status)`; `idx_org_invoices_number` `(invoice_number)`; `idx_org_invoices_issued` `(issued_at)`.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `public.organizations`, `public.organization_subscriptions`.
- Required correction/decision: Use explicit class contract rather than historical permissive/default access; no extra relationships inferred.
- Acceptance: Object-specific owner/manager/platform read matrix; browser mutation denied; zero provider operation.

### public.organization_locations

- Checkpoint: B1. Owner: native postgres. Access class **O**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/008_multi_tenant_saas_foundation.sql`; `backend/supabase/migrations/phase_8b_organization_staff_foundation.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE`
  - `name VARCHAR(255) NOT NULL`
  - `address TEXT`
  - `city VARCHAR(100)`
  - `state VARCHAR(100)`
  - `country VARCHAR(100) DEFAULT 'USA'`
  - `timezone VARCHAR(100) DEFAULT 'America/New_York'`
  - `is_primary BOOLEAN DEFAULT FALSE`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `public.organizations`.
- Required correction/decision: Use explicit class contract rather than historical permissive/default access; no extra relationships inferred.
- Acceptance: Active owner/manager/assigned trainer/self visibility as approved; inactive/ordinary peer/foreign tenant and forged headers denied.

### public.organization_members

- Checkpoint: B1. Owner: native postgres. Access class **O**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/phase_8b_organization_staff_foundation.sql`; `backend/supabase/migrations/phase_8d_member_management.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE`
  - `user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`
  - `role VARCHAR(50) NOT NULL DEFAULT 'Member'`
  - `location_id UUID REFERENCES public.organization_locations(id) ON DELETE SET NULL`
  - `status VARCHAR(50) NOT NULL DEFAULT 'active'`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
  - `updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
  - `CONSTRAINT uq_organization_members_org_user UNIQUE (organization_id, user_id)`
  - `CONSTRAINT fk_org_members_profile FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE`; `user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`; `location_id UUID REFERENCES public.organization_locations(id) ON DELETE SET NULL`; `CONSTRAINT uq_organization_members_org_user UNIQUE (organization_id, user_id)`; `CONSTRAINT fk_org_members_profile FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE`.
- Explicit indexes: `idx_org_members_org_user` `(organization_id, user_id)`; `idx_org_members_user_role` `(user_id, role)`; `idx_org_members_org_role` `(organization_id, role)`; `idx_org_members_org_status` `(organization_id, status)`; `idx_org_members_org_created` `(organization_id, created_at DESC)`; `idx_org_members_org_role_created` `(organization_id, role, created_at DESC)`.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `public.organizations`, `auth.users`, `public.organization_locations`, `public.profiles`.
- Required correction/decision: Auth+profile FKs and org/user uniqueness. Own membership status may be read without conferring inactive org access; no self role/status mutation.
- Acceptance: Active owner/manager/assigned trainer/self visibility as approved; inactive/ordinary peer/foreign tenant and forged headers denied.

### public.organization_notification_reads

- Checkpoint: B1. Owner: native postgres. Access class **O**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/phase_8i_1_recipient_read_state.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `notification_id UUID NOT NULL REFERENCES public.organization_notifications(id) ON DELETE CASCADE`
  - `organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE`
  - `user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`
  - `read_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
  - `CONSTRAINT uq_notification_user_read UNIQUE (notification_id, user_id)`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `notification_id UUID NOT NULL REFERENCES public.organization_notifications(id) ON DELETE CASCADE`; `organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE`; `user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`; `CONSTRAINT uq_notification_user_read UNIQUE (notification_id, user_id)`.
- Explicit indexes: `idx_org_notif_reads_user` `(user_id, notification_id)`; `idx_org_notif_reads_org` `(organization_id, user_id)`.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `public.organization_notifications`, `public.organizations`, `auth.users`.
- Required correction/decision: S1 parent notification/org consistency, eligible recipient and active scope; composite parent unique/FK or equivalent guard must be reviewed.
- Acceptance: Active owner/manager/assigned trainer/self visibility as approved; inactive/ordinary peer/foreign tenant and forged headers denied.

### public.organization_notifications

- Checkpoint: B1. Owner: native postgres. Access class **O**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/phase_8i_organization_notifications.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE`
  - `recipient_user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE`
  - `recipient_role VARCHAR(50) DEFAULT 'Organization Owner'`
  - `type VARCHAR(100) NOT NULL`
  - `severity VARCHAR(20) NOT NULL DEFAULT 'info'`
  - `title VARCHAR(255) NOT NULL`
  - `message TEXT NOT NULL`
  - `resource_type VARCHAR(100)`
  - `resource_id VARCHAR(255)`
  - `action_path VARCHAR(255)`
  - `action_label VARCHAR(100)`
  - `is_read BOOLEAN NOT NULL DEFAULT false`
  - `read_at TIMESTAMPTZ`
  - `deduplication_key VARCHAR(255)`
  - `metadata JSONB NOT NULL DEFAULT '{}'::jsonb`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
  - `updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
  - `CONSTRAINT chk_org_notification_severity CHECK (severity IN ('info', 'warning', 'critical'))`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE`; `recipient_user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE`; `CONSTRAINT chk_org_notification_severity CHECK (severity IN ('info', 'warning', 'critical'))`.
- Explicit indexes: `idx_org_notifications_org` `(organization_id)`; `idx_org_notifications_recipient` `(recipient_user_id)`; `idx_org_notifications_role` `(organization_id, recipient_role)`; `idx_org_notifications_read` `(organization_id, is_read)`; `idx_org_notifications_created` `(created_at DESC)`; `idx_org_notifications_dedup` `(organization_id, deduplication_key)`; `uq_org_notifications_active_dedup` UNIQUE `(organization_id, deduplication_key) WHERE is_read = false AND deduplication_key IS NOT NULL`.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `public.organizations`, `auth.users`.
- Required correction/decision: Active recipient/role authorization; manager billing restriction; recipient-read table authoritative, is_read retained for compatibility/dedup.
- Acceptance: Active owner/manager/assigned trainer/self visibility as approved; inactive/ordinary peer/foreign tenant and forged headers denied.

### public.organization_payment_events

- Checkpoint: B1. Owner: native postgres. Access class **OB**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/phase_8h_organization_billing.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE`
  - `event_id VARCHAR(255) UNIQUE NOT NULL`
  - `event_type VARCHAR(100) NOT NULL`
  - `provider VARCHAR(50) NOT NULL DEFAULT 'razorpay'`
  - `payload JSONB NOT NULL DEFAULT '{}'::jsonb`
  - `status VARCHAR(50) NOT NULL DEFAULT 'pending'`
  - `error_message TEXT`
  - `processed_at TIMESTAMPTZ`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
  - `CONSTRAINT chk_org_payment_event_status CHECK (status IN ('pending', 'processed', 'ignored', 'failed'))`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE`; `event_id VARCHAR(255) UNIQUE NOT NULL`; `CONSTRAINT chk_org_payment_event_status CHECK (status IN ('pending', 'processed', 'ignored', 'failed'))`.
- Explicit indexes: `idx_org_pay_events_event_id` `(event_id)`; `idx_org_pay_events_org` `(organization_id)`; `idx_org_pay_events_status` `(status)`.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `public.organizations`.
- Required correction/decision: Use explicit class contract rather than historical permissive/default access; no extra relationships inferred.
- Acceptance: Object-specific owner/manager/platform read matrix; browser mutation denied; zero provider operation.

### public.organization_permissions

- Checkpoint: B1. Owner: native postgres. Access class **O**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/008_multi_tenant_saas_foundation.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `role_key VARCHAR(50) NOT NULL`
  - `permission_key VARCHAR(100) NOT NULL`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: Native scalar/default functions and any declared enum.
- Required correction/decision: No source FK/uniqueness; permission metadata alone never authorizes caller.
- Acceptance: Active owner/manager/assigned trainer/self visibility as approved; inactive/ordinary peer/foreign tenant and forged headers denied.

### public.organization_roles

- Checkpoint: B1. Owner: native postgres. Access class **O**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/008_multi_tenant_saas_foundation.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE`
  - `role_key VARCHAR(50) NOT NULL`
  - `name VARCHAR(100) NOT NULL`
  - `description TEXT`
  - `is_custom BOOLEAN DEFAULT FALSE`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `public.organizations`.
- Required correction/decision: No source unique org/role_key; nullable org is global catalogue metadata only, not membership.
- Acceptance: Active owner/manager/assigned trainer/self visibility as approved; inactive/ordinary peer/foreign tenant and forged headers denied.

### public.organization_settings

- Checkpoint: B1. Owner: native postgres. Access class **O**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/008_multi_tenant_saas_foundation.sql`; `backend/supabase/migrations/phase_8b_organization_staff_foundation.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `organization_id UUID UNIQUE NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE`
  - `max_locations INT DEFAULT 5`
  - `allow_guest_passes BOOLEAN DEFAULT TRUE`
  - `require_2fa BOOLEAN DEFAULT FALSE`
  - `auto_dunning_enabled BOOLEAN DEFAULT TRUE`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `organization_id UUID UNIQUE NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `public.organizations`.
- Required correction/decision: Retained auto_dunning_enabled default does not authorize a scheduler/provider call; lab has no outbound operations.
- Acceptance: Active owner/manager/assigned trainer/self visibility as approved; inactive/ordinary peer/foreign tenant and forged headers denied.

### public.organization_staff

- Checkpoint: B1. Owner: native postgres. Access class **O**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/008_multi_tenant_saas_foundation.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE`
  - `location_id UUID REFERENCES public.organization_locations(id) ON DELETE SET NULL`
  - `user_id UUID NOT NULL`
  - `role_key VARCHAR(50) NOT NULL DEFAULT 'Trainer'`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE`; `location_id UUID REFERENCES public.organization_locations(id) ON DELETE SET NULL`.
- Explicit indexes: `idx_organization_staff_org_role` `(organization_id, role_key)`.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `public.organizations`, `public.organization_locations`.
- Required correction/decision: Historical roster without declared user FK, not an alternate authorization source; no staff fallback restoring inactive rights.
- Acceptance: Active owner/manager/assigned trainer/self visibility as approved; inactive/ordinary peer/foreign tenant and forged headers denied.

### public.organization_subscription_plans

- Checkpoint: B1. Owner: native postgres. Access class **OB**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/phase_8h_organization_billing.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `plan_code VARCHAR(100) UNIQUE NOT NULL`
  - `name VARCHAR(255) NOT NULL`
  - `description TEXT`
  - `interval VARCHAR(20) NOT NULL DEFAULT 'monthly'`
  - `amount_paise INT DEFAULT NULL`
  - `currency VARCHAR(10) NOT NULL DEFAULT 'INR'`
  - `is_configured BOOLEAN NOT NULL DEFAULT false`
  - `is_active BOOLEAN NOT NULL DEFAULT false`
  - `max_locations INT NOT NULL DEFAULT 1`
  - `max_staff INT NOT NULL DEFAULT 5`
  - `max_members INT NOT NULL DEFAULT 200`
  - `features JSONB NOT NULL DEFAULT '{}'::jsonb`
  - `razorpay_plan_id VARCHAR(255) DEFAULT NULL`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
  - `updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `plan_code VARCHAR(100) UNIQUE NOT NULL`.
- Explicit indexes: `idx_org_sub_plans_code` `(plan_code)`; `idx_org_sub_plans_active` `(is_active)`.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: Native scalar/default functions and any declared enum.
- Required correction/decision: Use explicit class contract rather than historical permissive/default access; no extra relationships inferred.
- Acceptance: Object-specific owner/manager/platform read matrix; browser mutation denied; zero provider operation.

### public.organization_subscriptions

- Checkpoint: B1. Owner: native postgres. Access class **OB**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/phase_8h_organization_billing.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE`
  - `plan_id UUID REFERENCES public.organization_subscription_plans(id) ON DELETE SET NULL`
  - `status VARCHAR(50) NOT NULL DEFAULT 'none'`
  - `billing_interval VARCHAR(20) NOT NULL DEFAULT 'monthly'`
  - `currency VARCHAR(10) NOT NULL DEFAULT 'INR'`
  - `amount_paise INT NOT NULL DEFAULT 0`
  - `current_period_start TIMESTAMPTZ`
  - `current_period_end TIMESTAMPTZ`
  - `cancel_at_period_end BOOLEAN NOT NULL DEFAULT false`
  - `cancelled_at TIMESTAMPTZ`
  - `grace_period_ends_at TIMESTAMPTZ`
  - `razorpay_customer_id VARCHAR(255)`
  - `razorpay_subscription_id VARCHAR(255) UNIQUE`
  - `razorpay_order_id VARCHAR(255)`
  - `razorpay_payment_id VARCHAR(255)`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
  - `updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
  - `CONSTRAINT uq_org_subscriptions_org UNIQUE (organization_id)`
  - `CONSTRAINT chk_org_sub_status CHECK (status IN ('none', 'pending_checkout', 'active', 'past_due', 'grace_period', 'cancelled', 'expired'))`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE`; `plan_id UUID REFERENCES public.organization_subscription_plans(id) ON DELETE SET NULL`; `razorpay_subscription_id VARCHAR(255) UNIQUE`; `CONSTRAINT uq_org_subscriptions_org UNIQUE (organization_id)`; `CONSTRAINT chk_org_sub_status CHECK (status IN ('none', 'pending_checkout', 'active', 'past_due', 'grace_period', 'cancelled', 'expired'))`.
- Explicit indexes: `idx_org_subs_org` `(organization_id)`; `idx_org_subs_status` `(status)`; `idx_org_subs_razorpay_sub_id` `(razorpay_subscription_id)`.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `public.organizations`, `public.organization_subscription_plans`.
- Required correction/decision: Use explicit class contract rather than historical permissive/default access; no extra relationships inferred.
- Acceptance: Object-specific owner/manager/platform read matrix; browser mutation denied; zero provider operation.

### public.organizations

- Checkpoint: B1. Owner: native postgres. Access class **O**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/008_multi_tenant_saas_foundation.sql`; `backend/supabase/migrations/phase_8b_organization_staff_foundation.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `name VARCHAR(255) NOT NULL`
  - `slug VARCHAR(255) UNIQUE NOT NULL`
  - `status VARCHAR(50) NOT NULL DEFAULT 'active'`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
  - `updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
  - `owner_id UUID REFERENCES auth.users(id) ON DELETE SET NULL`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `slug VARCHAR(255) UNIQUE NOT NULL`; `owner_id UUID REFERENCES auth.users(id) ON DELETE SET NULL`.
- Explicit indexes: `idx_organizations_owner_id` `(owner_id)`.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `auth.users`.
- Required correction/decision: Use explicit class contract rather than historical permissive/default access; no extra relationships inferred.
- Acceptance: Active owner/manager/assigned trainer/self visibility as approved; inactive/ordinary peer/foreign tenant and forged headers denied.

### public.payment_events

- Checkpoint: B1. Owner: native postgres. Access class **B**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/phase_7a_billing.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `event_id TEXT UNIQUE NOT NULL`
  - `event_type TEXT NOT NULL`
  - `payload JSONB NOT NULL DEFAULT '{}'::jsonb`
  - `status TEXT DEFAULT 'PENDING' NOT NULL`
  - `error_message TEXT`
  - `processed_at TIMESTAMPTZ`
  - `created_at TIMESTAMPTZ DEFAULT now() NOT NULL`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `event_id TEXT UNIQUE NOT NULL`.
- Explicit indexes: `idx_payment_events_event_id` `(event_id)`.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: Native scalar/default functions and any declared enum.
- Required correction/decision: Entirely service-only; preserve signed receipts/dedupe/state and later extensions. No provider operation.
- Acceptance: Own subscription/invoice/usage read; foreign data/writes denied; free access independent of financial status.

### public.profiles

- Checkpoint: B1. Owner: native postgres. Access class **P**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/phase_4a_identity_bridge.sql`; `backend/supabase/migrations/008_multi_tenant_saas_foundation.sql`; `backend/supabase/migrations/phase_11_prelaunch_hardening.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE`
  - `email TEXT UNIQUE NOT NULL`
  - `full_name TEXT`
  - `avatar_url TEXT`
  - `timezone TEXT DEFAULT 'UTC'`
  - `created_at TIMESTAMPTZ DEFAULT now() NOT NULL`
  - `updated_at TIMESTAMPTZ DEFAULT now() NOT NULL`
  - `organization_id UUID`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE`; `email TEXT UNIQUE NOT NULL`.
- Explicit indexes: `idx_profiles_org_created` `(organization_id, created_at)`.
- Triggers: `update_profiles_modtime` (BEFORE UPDATE ON public.profiles FOR EACH ROW) → `update_modified_column`.
- Dependencies: `auth.users`.
- Required correction/decision: organization_id nullable, no fallback/default, not authorization. No declared source FK on this pointer. Browser cannot change id/email/org.
- Acceptance: Native signup/repair; own field read/update; foreign UUID and identity/tenant reassignment denied; each missing auxiliary row tested.

### public.program_versions

- Checkpoint: B1. Owner: native postgres. Access class **G**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/003_workout_engine.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `program_id UUID REFERENCES public.programs(id) ON DELETE CASCADE`
  - `version_number INT NOT NULL DEFAULT 1`
  - `is_published BOOLEAN DEFAULT false`
  - `created_at TIMESTAMPTZ DEFAULT now() NOT NULL`
  - `UNIQUE (program_id, version_number)`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `program_id UUID REFERENCES public.programs(id) ON DELETE CASCADE`; `UNIQUE (program_id, version_number)`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `public.programs`.
- Required correction/decision: Section 5 published-only tree, proposed required parent/order constraints and immutability approval.
- Acceptance: Published-only discovery/direct reads; draft concealment; mismatched IDs fail; published subtree immutable.

### public.programs

- Checkpoint: B1. Owner: native postgres. Access class **G**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/003_workout_engine.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `title TEXT NOT NULL`
  - `description TEXT`
  - `author_id UUID REFERENCES auth.users(id) ON DELETE SET NULL`
  - `created_at TIMESTAMPTZ DEFAULT now() NOT NULL`
  - `updated_at TIMESTAMPTZ DEFAULT now() NOT NULL`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `author_id UUID REFERENCES auth.users(id) ON DELETE SET NULL`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: `update_programs_modtime` (BEFORE UPDATE ON public.programs FOR EACH ROW) → `update_modified_column`.
- Dependencies: `auth.users`.
- Required correction/decision: Section 5 published-only tree, proposed required parent/order constraints and immutability approval.
- Acceptance: Published-only discovery/direct reads; draft concealment; mismatched IDs fail; published subtree immutable.

### public.progress

- Checkpoint: B1. Owner: native postgres. Access class **L**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `schema-postgres.sql`.
- Columns/types/defaults and source constraints:
  - `id SERIAL PRIMARY KEY`
  - `user_id INT REFERENCES users(id) ON DELETE CASCADE`
  - `date DATE`
  - `workout_name VARCHAR(255)`
  - `calories INT DEFAULT 0`
  - `protein INT DEFAULT 0`
  - `water INT DEFAULT 0`
  - `carbs INT DEFAULT 0`
  - `fats INT DEFAULT 0`
- Keys/uniqueness/FKs: `id SERIAL PRIMARY KEY`; `user_id INT REFERENCES users(id) ON DELETE CASCADE`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `users`.
- Required correction/decision: Retain the chosen root or unique legacy definition; do not merge competing PK/column definitions or copy data.
- Acceptance: Synthetic integer FK/uniques and authorized service/reset/maintenance only; all raw browser access denied; no cast to UUID.

### public.progress_logs

- Checkpoint: B1. Owner: native postgres. Access class **L**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `schema-postgres.sql`.
- Columns/types/defaults and source constraints:
  - `id SERIAL PRIMARY KEY`
  - `user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE`
  - `date DATE NOT NULL`
  - `weight_kg NUMERIC(5,2) DEFAULT NULL`
  - `body_fat_pct NUMERIC(4,1) DEFAULT NULL`
  - `chest_cm NUMERIC(5,1) DEFAULT NULL`
  - `waist_cm NUMERIC(5,1) DEFAULT NULL`
  - `hips_cm NUMERIC(5,1) DEFAULT NULL`
  - `notes TEXT DEFAULT NULL`
  - `logged_at TIMESTAMPTZ DEFAULT NOW()`
  - `UNIQUE (user_id, date)`
- Keys/uniqueness/FKs: `id SERIAL PRIMARY KEY`; `user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE`; `UNIQUE (user_id, date)`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `users`.
- Required correction/decision: Retain the chosen root or unique legacy definition; do not merge competing PK/column definitions or copy data.
- Acceptance: Synthetic integer FK/uniques and authorized service/reset/maintenance only; all raw browser access denied; no cast to UUID.

### public.progress_snapshots

- Checkpoint: B1. Owner: native postgres. Access class **R**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/phase_4d_progress_analytics.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE`
  - `type snapshot_type NOT NULL`
  - `snapshot_date DATE NOT NULL`
  - `data JSONB NOT NULL DEFAULT '{}'::jsonb`
  - `created_at TIMESTAMPTZ DEFAULT now() NOT NULL`
  - `UNIQUE (user_id, type, snapshot_date)`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE`; `UNIQUE (user_id, type, snapshot_date)`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `auth.users`.
- Required correction/decision: Use snapshot_date/created_at; no invented recorded_at. Mounted query correction outside this phase.
- Acceptance: Source-derived totals and snapshot dates, duplicate-key handling and foreign row denial; browser-forged counters denied.

### public.progress_statistics

- Checkpoint: B1. Owner: native postgres. Access class **R**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/phase_4d_progress_analytics.sql`.
- Columns/types/defaults and source constraints:
  - `user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE`
  - `workout_count INT DEFAULT 0`
  - `lifetime_volume_kg NUMERIC(12,2) DEFAULT 0`
  - `total_training_time_seconds INT DEFAULT 0`
  - `current_streak INT DEFAULT 0`
  - `longest_streak INT DEFAULT 0`
  - `last_workout_date TIMESTAMPTZ`
  - `updated_at TIMESTAMPTZ DEFAULT now() NOT NULL`
- Keys/uniqueness/FKs: `user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: `update_progress_stats_modtime` (BEFORE UPDATE ON public.progress_statistics FOR EACH ROW) → `update_modified_column`.
- Dependencies: `auth.users`.
- Required correction/decision: Derived cache distinct from source-based modern lifetime aggregates; legacy records not automatically merged.
- Acceptance: Source-derived totals and snapshot dates, duplicate-key handling and foreign row denial; browser-forged counters denied.

### public.pt_assignments

- Checkpoint: B1. Owner: native postgres. Access class **L**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `schema-postgres.sql`.
- Columns/types/defaults and source constraints:
  - `id SERIAL PRIMARY KEY`
  - `client_id INT UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE`
  - `trainer_id INT NOT NULL REFERENCES admins(id) ON DELETE CASCADE`
  - `assigned_by INT NOT NULL REFERENCES admins(id) ON DELETE CASCADE`
  - `assigned_at TIMESTAMPTZ DEFAULT NOW()`
- Keys/uniqueness/FKs: `id SERIAL PRIMARY KEY`; `client_id INT UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE`; `trainer_id INT NOT NULL REFERENCES admins(id) ON DELETE CASCADE`; `assigned_by INT NOT NULL REFERENCES admins(id) ON DELETE CASCADE`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `users`, `admins`.
- Required correction/decision: Retain the chosen root or unique legacy definition; do not merge competing PK/column definitions or copy data.
- Acceptance: Synthetic integer FK/uniques and authorized service/reset/maintenance only; all raw browser access denied; no cast to UUID.

### public.push_subscriptions

- Checkpoint: B1. Owner: native postgres. Access class **L**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `schema-postgres.sql`.
- Columns/types/defaults and source constraints:
  - `id SERIAL PRIMARY KEY`
  - `user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE`
  - `endpoint TEXT NOT NULL UNIQUE`
  - `p256dh TEXT NOT NULL`
  - `auth TEXT NOT NULL`
- Keys/uniqueness/FKs: `id SERIAL PRIMARY KEY`; `user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE`; `endpoint TEXT NOT NULL UNIQUE`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `users`.
- Required correction/decision: Private compatibility data, never copied or used for real notifications.
- Acceptance: Synthetic integer FK/uniques and authorized service/reset/maintenance only; all raw browser access denied; no cast to UUID.

### public.recommendations

- Checkpoint: B1. Owner: native postgres. Access class **M**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/phase_4e_intelligence.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE`
  - `type TEXT NOT NULL`
  - `message TEXT NOT NULL`
  - `is_read BOOLEAN DEFAULT false`
  - `created_at TIMESTAMPTZ DEFAULT now() NOT NULL`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `auth.users`.
- Required correction/decision: Use explicit class contract rather than historical permissive/default access; no extra relationships inferred.
- Acceptance: Owner and exact org/consumer scope; foreign context denied; persistence failure visible.

### public.recovery_logs

- Checkpoint: B1. Owner: native postgres. Access class **M**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/phase_4e_intelligence.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE`
  - `date DATE NOT NULL`
  - `sleep_hours NUMERIC(4,2)`
  - `stress_level INT CHECK (stress_level >= 1 AND stress_level <= 10)`
  - `soreness_level INT CHECK (soreness_level >= 1 AND soreness_level <= 10)`
  - `energy_level INT CHECK (energy_level >= 1 AND energy_level <= 10)`
  - `readiness_score INT CHECK (readiness_score >= 0 AND readiness_score <= 100)`
  - `created_at TIMESTAMPTZ DEFAULT now() NOT NULL`
  - `updated_at TIMESTAMPTZ DEFAULT now() NOT NULL`
  - `UNIQUE (user_id, date)`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE`; `stress_level INT CHECK (stress_level >= 1 AND stress_level <= 10)`; `soreness_level INT CHECK (soreness_level >= 1 AND soreness_level <= 10)`; `energy_level INT CHECK (energy_level >= 1 AND energy_level <= 10)`; `readiness_score INT CHECK (readiness_score >= 0 AND readiness_score <= 100)`; `UNIQUE (user_id, date)`.
- Explicit indexes: `idx_recovery_logs_user_date` `(user_id, date)`.
- Triggers: `update_recovery_logs_modtime` (BEFORE UPDATE ON public.recovery_logs FOR EACH ROW) → `update_modified_column`.
- Dependencies: `auth.users`.
- Required correction/decision: Use explicit class contract rather than historical permissive/default access; no extra relationships inferred.
- Acceptance: Owner and exact org/consumer scope; foreign context denied; persistence failure visible.

### public.subscriptions

- Checkpoint: B1. Owner: native postgres. Access class **B**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/phase_7a_billing.sql`; `backend/supabase/migrations/phase_7b_trial_foundation.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`
  - `tier subscription_tier DEFAULT 'free' NOT NULL`
  - `interval billing_interval DEFAULT 'monthly' NOT NULL`
  - `status subscription_status DEFAULT 'active' NOT NULL`
  - `stripe_customer_id TEXT UNIQUE`
  - `stripe_subscription_id TEXT UNIQUE`
  - `current_period_start TIMESTAMPTZ DEFAULT now() NOT NULL`
  - `current_period_end TIMESTAMPTZ DEFAULT (now() + INTERVAL '1 month') NOT NULL`
  - `cancel_at_period_end BOOLEAN DEFAULT false NOT NULL`
  - `canceled_at TIMESTAMPTZ`
  - `created_at TIMESTAMPTZ DEFAULT now() NOT NULL`
  - `updated_at TIMESTAMPTZ DEFAULT now() NOT NULL`
  - `UNIQUE (user_id)`
  - `trial_started_at TIMESTAMPTZ`
  - `trial_ends_at TIMESTAMPTZ`
  - `provider TEXT DEFAULT 'razorpay' NOT NULL`
  - `razorpay_customer_id TEXT`
  - `razorpay_subscription_id TEXT`
  - `razorpay_payment_id TEXT`
  - `CONSTRAINT subscriptions_razorpay_customer_id_key UNIQUE (razorpay_customer_id)`
  - `CONSTRAINT subscriptions_razorpay_subscription_id_key UNIQUE (razorpay_subscription_id)`
  - `CONSTRAINT chk_subscriptions_trial_dates CHECK (trial_ends_at IS NULL OR trial_started_at IS NULL OR trial_ends_at >= trial_started_at)`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`; `stripe_customer_id TEXT UNIQUE`; `stripe_subscription_id TEXT UNIQUE`; `UNIQUE (user_id)`; `CONSTRAINT subscriptions_razorpay_customer_id_key UNIQUE (razorpay_customer_id)`; `CONSTRAINT subscriptions_razorpay_subscription_id_key UNIQUE (razorpay_subscription_id)`; `CONSTRAINT chk_subscriptions_trial_dates CHECK (trial_ends_at IS NULL OR trial_started_at IS NULL OR trial_ends_at >= trial_started_at)`.
- Explicit indexes: `idx_subscriptions_status_created` `(status, created_at)`; `idx_subscriptions_user_id` `(user_id)`; `idx_subscriptions_tier` `(tier)`; `idx_subscriptions_status` `(status)`; `idx_subscriptions_trial_ends_at` `(trial_ends_at)`; `idx_subscriptions_provider` `(provider)`; `idx_subscriptions_razorpay_sub_id` `(razorpay_subscription_id)`.
- Triggers: `update_subscriptions_modtime` (BEFORE UPDATE ON public.subscriptions FOR EACH ROW) → `update_modified_column`.
- Dependencies: `auth.users`.
- Required correction/decision: Historical fields/trials preserved; mvp_free access independent of payment status. I3/I4 extend schema without re-enabling billing.
- Acceptance: Own subscription/invoice/usage read; foreign data/writes denied; free access independent of financial status.

### public.template_diet_plans

- Checkpoint: B1. Owner: native postgres. Access class **L**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `schema-postgres.sql`.
- Columns/types/defaults and source constraints:
  - `id SERIAL PRIMARY KEY`
  - `name VARCHAR(255) NOT NULL`
  - `description TEXT DEFAULT NULL`
  - `created_by INT NOT NULL REFERENCES admins(id) ON DELETE CASCADE`
  - `tier VARCHAR(50) NOT NULL CHECK (tier IN ('premium', 'pt_only'))`
  - `created_at TIMESTAMPTZ DEFAULT NOW()`
- Keys/uniqueness/FKs: `id SERIAL PRIMARY KEY`; `created_by INT NOT NULL REFERENCES admins(id) ON DELETE CASCADE`; `tier VARCHAR(50) NOT NULL CHECK (tier IN ('premium', 'pt_only'))`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `admins`.
- Required correction/decision: Retain the chosen root or unique legacy definition; do not merge competing PK/column definitions or copy data.
- Acceptance: Synthetic integer FK/uniques and authorized service/reset/maintenance only; all raw browser access denied; no cast to UUID.

### public.template_workout_plans

- Checkpoint: B1. Owner: native postgres. Access class **L**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `schema-postgres.sql`.
- Columns/types/defaults and source constraints:
  - `id SERIAL PRIMARY KEY`
  - `name VARCHAR(255) NOT NULL`
  - `description TEXT DEFAULT NULL`
  - `created_by INT NOT NULL REFERENCES admins(id) ON DELETE CASCADE`
  - `tier VARCHAR(50) NOT NULL CHECK (tier IN ('premium', 'pt_only'))`
  - `created_at TIMESTAMPTZ DEFAULT NOW()`
- Keys/uniqueness/FKs: `id SERIAL PRIMARY KEY`; `created_by INT NOT NULL REFERENCES admins(id) ON DELETE CASCADE`; `tier VARCHAR(50) NOT NULL CHECK (tier IN ('premium', 'pt_only'))`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `admins`.
- Required correction/decision: Retain the chosen root or unique legacy definition; do not merge competing PK/column definitions or copy data.
- Acceptance: Synthetic integer FK/uniques and authorized service/reset/maintenance only; all raw browser access denied; no cast to UUID.

### public.trainer_member_assignments

- Checkpoint: B1. Owner: native postgres. Access class **O**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/phase_8f_trainer_assignments.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE`
  - `trainer_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE`
  - `member_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE`
  - `status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'paused'))`
  - `assigned_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())`
  - `updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE`; `trainer_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE`; `member_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE`; `status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'paused'))`.
- Explicit indexes: `idx_unique_active_member_trainer_assignment` UNIQUE `(organization_id, member_user_id) WHERE status = 'active'`; `idx_trainer_assignments_org_trainer` `(organization_id, trainer_user_id, status)`; `idx_trainer_assignments_org_member` `(organization_id, member_user_id, status)`.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `public.organizations`, `public.profiles`.
- Required correction/decision: One active assignment per member/org; S1 validates trainer/member authorization and same-org references.
- Acceptance: Active owner/manager/assigned trainer/self visibility as approved; inactive/ordinary peer/foreign tenant and forged headers denied.

### public.user_achievements

- Checkpoint: B1. Owner: native postgres. Access class **R**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/phase_4d_progress_analytics.sql`.
- Columns/types/defaults and source constraints:
  - `user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE`
  - `achievement_id UUID REFERENCES public.achievements(id) ON DELETE CASCADE`
  - `unlocked_at TIMESTAMPTZ DEFAULT now() NOT NULL`
  - `PRIMARY KEY (user_id, achievement_id)`
- Keys/uniqueness/FKs: `user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE`; `achievement_id UUID REFERENCES public.achievements(id) ON DELETE CASCADE`; `PRIMARY KEY (user_id, achievement_id)`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `auth.users`, `public.achievements`.
- Required correction/decision: Use explicit class contract rather than historical permissive/default access; no extra relationships inferred.
- Acceptance: Source-derived totals and snapshot dates, duplicate-key handling and foreign row denial; browser-forged counters denied.

### public.user_badges

- Checkpoint: B1. Owner: native postgres. Access class **L**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `schema-postgres.sql`.
- Columns/types/defaults and source constraints:
  - `id SERIAL PRIMARY KEY`
  - `user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE`
  - `badge_key VARCHAR(100) NOT NULL`
  - `earned_at TIMESTAMPTZ DEFAULT NOW()`
  - `UNIQUE (user_id, badge_key)`
- Keys/uniqueness/FKs: `id SERIAL PRIMARY KEY`; `user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE`; `UNIQUE (user_id, badge_key)`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `users`.
- Required correction/decision: Retain the chosen root or unique legacy definition; do not merge competing PK/column definitions or copy data.
- Acceptance: Synthetic integer FK/uniques and authorized service/reset/maintenance only; all raw browser access denied; no cast to UUID.

### public.user_diet_assignments

- Checkpoint: B1. Owner: native postgres. Access class **L**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `schema-postgres.sql`.
- Columns/types/defaults and source constraints:
  - `id SERIAL PRIMARY KEY`
  - `user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE`
  - `plan_id INT NOT NULL REFERENCES template_diet_plans(id) ON DELETE CASCADE`
  - `assigned_by INT NOT NULL REFERENCES admins(id) ON DELETE CASCADE`
  - `assigned_at TIMESTAMPTZ DEFAULT NOW()`
  - `active BOOLEAN DEFAULT TRUE`
- Keys/uniqueness/FKs: `id SERIAL PRIMARY KEY`; `user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE`; `plan_id INT NOT NULL REFERENCES template_diet_plans(id) ON DELETE CASCADE`; `assigned_by INT NOT NULL REFERENCES admins(id) ON DELETE CASCADE`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `users`, `template_diet_plans`, `admins`.
- Required correction/decision: Retain the chosen root or unique legacy definition; do not merge competing PK/column definitions or copy data.
- Acceptance: Synthetic integer FK/uniques and authorized service/reset/maintenance only; all raw browser access denied; no cast to UUID.

### public.user_fitness_plans

- Checkpoint: B1. Owner: native postgres. Access class **L**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `legacy/migrations/003_create_ai_plan_tables.sql`.
- Columns/types/defaults and source constraints:
  - `id SERIAL PRIMARY KEY`
  - `user_id INT NOT NULL`
  - `workout_plan_id INT DEFAULT NULL`
  - `diet_plan_id INT DEFAULT NULL`
  - `active SMALLINT DEFAULT 1`
  - `created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP`
  - `updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP`
  - `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE`
  - `FOREIGN KEY (workout_plan_id) REFERENCES chatbot_generated_workouts(id) ON DELETE SET NULL`
  - `FOREIGN KEY (diet_plan_id) REFERENCES chatbot_generated_diets(id) ON DELETE SET NULL`
- Keys/uniqueness/FKs: `id SERIAL PRIMARY KEY`; `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE`; `FOREIGN KEY (workout_plan_id) REFERENCES chatbot_generated_workouts(id) ON DELETE SET NULL`; `FOREIGN KEY (diet_plan_id) REFERENCES chatbot_generated_diets(id) ON DELETE SET NULL`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `users`, `chatbot_generated_workouts`, `chatbot_generated_diets`.
- Required correction/decision: Retain the chosen root or unique legacy definition; do not merge competing PK/column definitions or copy data.
- Acceptance: Synthetic integer FK/uniques and authorized service/reset/maintenance only; all raw browser access denied; no cast to UUID.

### public.user_goals

- Checkpoint: B1. Owner: native postgres. Access class **M**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/phase_4e_intelligence.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE`
  - `goal_type TEXT NOT NULL`
  - `target_value NUMERIC(10,2)`
  - `current_value NUMERIC(10,2)`
  - `target_date DATE`
  - `status TEXT DEFAULT 'ACTIVE'`
  - `created_at TIMESTAMPTZ DEFAULT now() NOT NULL`
  - `updated_at TIMESTAMPTZ DEFAULT now() NOT NULL`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: `update_user_goals_modtime` (BEFORE UPDATE ON public.user_goals FOR EACH ROW) → `update_modified_column`.
- Dependencies: `auth.users`.
- Required correction/decision: Use explicit class contract rather than historical permissive/default access; no extra relationships inferred.
- Acceptance: Owner and exact org/consumer scope; foreign context denied; persistence failure visible.

### public.user_meal_tracking

- Checkpoint: B1. Owner: native postgres. Access class **L**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `legacy/migrations/003_create_ai_plan_tables.sql`.
- Columns/types/defaults and source constraints:
  - `id SERIAL PRIMARY KEY`
  - `user_id INT NOT NULL`
  - `date DATE NOT NULL`
  - `meal_type VARCHAR(50) DEFAULT NULL`
  - `food_item VARCHAR(255) DEFAULT NULL`
  - `calories INT DEFAULT 0`
  - `protein INT DEFAULT 0`
  - `carbs INT DEFAULT 0`
  - `fats INT DEFAULT 0`
  - `created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP`
  - `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE`
- Keys/uniqueness/FKs: `id SERIAL PRIMARY KEY`; `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `users`.
- Required correction/decision: Retain the chosen root or unique legacy definition; do not merge competing PK/column definitions or copy data.
- Acceptance: Synthetic integer FK/uniques and authorized service/reset/maintenance only; all raw browser access denied; no cast to UUID.

### public.user_milestones

- Checkpoint: B1. Owner: native postgres. Access class **R**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/phase_4d_progress_analytics.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE`
  - `type TEXT NOT NULL`
  - `description TEXT NOT NULL`
  - `date TIMESTAMPTZ DEFAULT now() NOT NULL`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `auth.users`.
- Required correction/decision: Use explicit class contract rather than historical permissive/default access; no extra relationships inferred.
- Acceptance: Source-derived totals and snapshot dates, duplicate-key handling and foreign row denial; browser-forged counters denied.

### public.user_notification_settings

- Checkpoint: B1. Owner: native postgres. Access class **L**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `schema-postgres.sql`.
- Columns/types/defaults and source constraints:
  - `id SERIAL PRIMARY KEY`
  - `user_id INT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE`
  - `daily_reminder SMALLINT DEFAULT 1`
  - `reminder_time TIME DEFAULT '08:00:00'`
  - `streak_alerts SMALLINT DEFAULT 1`
  - `badge_alerts SMALLINT DEFAULT 1`
  - `weekly_summary SMALLINT DEFAULT 1`
- Keys/uniqueness/FKs: `id SERIAL PRIMARY KEY`; `user_id INT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `users`.
- Required correction/decision: Retain the chosen root or unique legacy definition; do not merge competing PK/column definitions or copy data.
- Acceptance: Synthetic integer FK/uniques and authorized service/reset/maintenance only; all raw browser access denied; no cast to UUID.

### public.user_preferences

- Checkpoint: B1. Owner: native postgres. Access class **P**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/phase_4a_identity_bridge.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE`
  - `unit_system TEXT DEFAULT 'metric'`
  - `push_notifications_enabled BOOLEAN DEFAULT true`
  - `email_notifications_enabled BOOLEAN DEFAULT true`
  - `weekly_reports_enabled BOOLEAN DEFAULT true`
  - `created_at TIMESTAMPTZ DEFAULT now() NOT NULL`
  - `updated_at TIMESTAMPTZ DEFAULT now() NOT NULL`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: `update_user_preferences_modtime` (BEFORE UPDATE ON public.user_preferences FOR EACH ROW) → `update_modified_column`.
- Dependencies: `public.profiles`.
- Required correction/decision: Required proposed CHECK restricts TEXT unit_system to metric/imperial. Decide NULL legacy preference policy without overwriting data.
- Acceptance: Native signup/repair; own field read/update; foreign UUID and identity/tenant reassignment denied; each missing auxiliary row tested.

### public.user_progress

- Checkpoint: B1. Owner: native postgres. Access class **L**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `schema-postgres.sql`; `legacy/migrations/008_add_macros_to_user_progress.sql`.
- Columns/types/defaults and source constraints:
  - `id SERIAL PRIMARY KEY`
  - `user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE`
  - `date DATE NOT NULL`
  - `activity_minutes INT DEFAULT 0`
  - `calories_burned INT DEFAULT 0`
  - `water_litres NUMERIC(4,2) DEFAULT 0`
  - `protein_g NUMERIC(6,1) DEFAULT 0`
  - `carbs_g NUMERIC(6,1) DEFAULT 0`
  - `fat_g NUMERIC(6,1) DEFAULT 0`
  - `UNIQUE (user_id, date)`
  - `protein NUMERIC(7,2) DEFAULT 0`
  - `carbs NUMERIC(7,2) DEFAULT 0`
  - `fats NUMERIC(7,2) DEFAULT 0`
- Keys/uniqueness/FKs: `id SERIAL PRIMARY KEY`; `user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE`; `UNIQUE (user_id, date)`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `users`.
- Required correction/decision: Root schema plus protein/carbs/fats NUMERIC(7,2) accumulators from legacy 008; _g fields remain separate.
- Acceptance: Synthetic integer FK/uniques and authorized service/reset/maintenance only; all raw browser access denied; no cast to UUID.

### public.user_stats

- Checkpoint: B1. Owner: native postgres. Access class **L**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `schema-postgres.sql`.
- Columns/types/defaults and source constraints:
  - `user_id INT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE`
  - `total_workouts INT DEFAULT 0`
  - `current_streak INT DEFAULT 0`
  - `longest_streak INT DEFAULT 0`
  - `last_workout_date DATE DEFAULT NULL`
  - `updated_at TIMESTAMPTZ DEFAULT NOW()`
- Keys/uniqueness/FKs: `user_id INT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: `trg_user_stats_updated_at` (BEFORE UPDATE ON user_stats FOR EACH ROW) → `update_updated_at_column`.
- Dependencies: `users`.
- Required correction/decision: Retain the chosen root or unique legacy definition; do not merge competing PK/column definitions or copy data.
- Acceptance: Synthetic integer FK/uniques and authorized service/reset/maintenance only; all raw browser access denied; no cast to UUID.

### public.user_streaks

- Checkpoint: B1. Owner: native postgres. Access class **L**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `schema-postgres.sql`.
- Columns/types/defaults and source constraints:
  - `id SERIAL PRIMARY KEY`
  - `user_id INT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE`
  - `current_streak INT DEFAULT 0`
  - `longest_streak INT DEFAULT 0`
  - `last_active_date DATE DEFAULT NULL`
- Keys/uniqueness/FKs: `id SERIAL PRIMARY KEY`; `user_id INT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `users`.
- Required correction/decision: Retain the chosen root or unique legacy definition; do not merge competing PK/column definitions or copy data.
- Acceptance: Synthetic integer FK/uniques and authorized service/reset/maintenance only; all raw browser access denied; no cast to UUID.

### public.user_workout_assignments

- Checkpoint: B1. Owner: native postgres. Access class **L**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `schema-postgres.sql`.
- Columns/types/defaults and source constraints:
  - `id SERIAL PRIMARY KEY`
  - `user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE`
  - `plan_id INT NOT NULL REFERENCES template_workout_plans(id) ON DELETE CASCADE`
  - `assigned_by INT NOT NULL REFERENCES admins(id) ON DELETE CASCADE`
  - `assigned_at TIMESTAMPTZ DEFAULT NOW()`
  - `active BOOLEAN DEFAULT TRUE`
- Keys/uniqueness/FKs: `id SERIAL PRIMARY KEY`; `user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE`; `plan_id INT NOT NULL REFERENCES template_workout_plans(id) ON DELETE CASCADE`; `assigned_by INT NOT NULL REFERENCES admins(id) ON DELETE CASCADE`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `users`, `template_workout_plans`, `admins`.
- Required correction/decision: Retain the chosen root or unique legacy definition; do not merge competing PK/column definitions or copy data.
- Acceptance: Synthetic integer FK/uniques and authorized service/reset/maintenance only; all raw browser access denied; no cast to UUID.

### public.users

- Checkpoint: B1. Owner: native postgres. Access class **L**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `schema-postgres.sql`.
- Columns/types/defaults and source constraints:
  - `id SERIAL PRIMARY KEY`
  - `google_id VARCHAR(255) UNIQUE`
  - `name VARCHAR(255)`
  - `email VARCHAR(255)`
  - `avatar TEXT`
  - `profile_context TEXT`
  - `chat_id VARCHAR(255)`
  - `password VARCHAR(255)`
  - `phone VARCHAR(50) UNIQUE`
  - `is_admin BOOLEAN DEFAULT FALSE`
  - `water_goal INT DEFAULT 2000`
  - `calorie_goal INT DEFAULT 0`
  - `protein_goal INT DEFAULT 0`
  - `carb_goal INT DEFAULT 0`
  - `fat_goal INT DEFAULT 0`
  - `created_at TIMESTAMPTZ DEFAULT NOW()`
  - `last_login TIMESTAMPTZ DEFAULT NOW()`
- Keys/uniqueness/FKs: `id SERIAL PRIMARY KEY`; `google_id VARCHAR(255) UNIQUE`; `phone VARCHAR(50) UNIQUE`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: Native scalar/default functions and any declared enum.
- Required correction/decision: Private legacy password/is_admin/Google fields never native Auth or role authority. No real credentials copied.
- Acceptance: Synthetic integer FK/uniques and authorized service/reset/maintenance only; all raw browser access denied; no cast to UUID.

### public.v2_fitness_profiles

- Checkpoint: B1. Owner: native postgres. Access class **P**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/phase_4a_identity_bridge.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE`
  - `level fitness_level DEFAULT 'beginner'`
  - `height_cm NUMERIC(5,2)`
  - `target_weight_kg NUMERIC(5,2)`
  - `primary_goal TEXT`
  - `medical_conditions TEXT[]`
  - `created_at TIMESTAMPTZ DEFAULT now() NOT NULL`
  - `updated_at TIMESTAMPTZ DEFAULT now() NOT NULL`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: `update_fitness_profiles_modtime` (BEFORE UPDATE ON public.v2_fitness_profiles FOR EACH ROW) → `update_modified_column`.
- Dependencies: `public.profiles`.
- Required correction/decision: Keep primary_goal TEXT despite backup omission. I6 targets/age/frequency are absent at B1; see Appendix C.
- Acceptance: Native signup/repair; own field read/update; foreign UUID and identity/tenant reassignment denied; each missing auxiliary row tested.

### public.v2_nutrition_logs

- Checkpoint: B1. Owner: native postgres. Access class **N**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/phase_10a_nutrition_core_schema.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE`
  - `date DATE NOT NULL DEFAULT CURRENT_DATE`
  - `meal_type VARCHAR(32) NOT NULL DEFAULT 'snack' CHECK (meal_type IN ('breakfast', 'lunch', 'dinner', 'snack'))`
  - `food_name TEXT NOT NULL CHECK (char_length(trim(food_name)) >= 1)`
  - `calories INTEGER NOT NULL DEFAULT 0 CHECK (calories >= 0 AND calories <= 20000)`
  - `protein_g NUMERIC(6,2) NOT NULL DEFAULT 0.00 CHECK (protein_g >= 0.00 AND protein_g <= 1000.00)`
  - `carbs_g NUMERIC(6,2) NOT NULL DEFAULT 0.00 CHECK (carbs_g >= 0.00 AND carbs_g <= 1000.00)`
  - `fats_g NUMERIC(6,2) NOT NULL DEFAULT 0.00 CHECK (fats_g >= 0.00 AND fats_g <= 1000.00)`
  - `notes TEXT`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`
  - `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE`; `meal_type VARCHAR(32) NOT NULL DEFAULT 'snack' CHECK (meal_type IN ('breakfast', 'lunch', 'dinner', 'snack'))`; `food_name TEXT NOT NULL CHECK (char_length(trim(food_name)) >= 1)`; `calories INTEGER NOT NULL DEFAULT 0 CHECK (calories >= 0 AND calories <= 20000)`; `protein_g NUMERIC(6,2) NOT NULL DEFAULT 0.00 CHECK (protein_g >= 0.00 AND protein_g <= 1000.00)`; `carbs_g NUMERIC(6,2) NOT NULL DEFAULT 0.00 CHECK (carbs_g >= 0.00 AND carbs_g <= 1000.00)`; `fats_g NUMERIC(6,2) NOT NULL DEFAULT 0.00 CHECK (fats_g >= 0.00 AND fats_g <= 1000.00)`.
- Explicit indexes: `idx_v2_nutrition_logs_user_date` `(user_id, date)`; `idx_v2_nutrition_logs_user_created` `(user_id, created_at DESC)`.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `public.profiles`.
- Required correction/decision: Use explicit class contract rather than historical permissive/default access; no extra relationships inferred.
- Acceptance: Multiple meals/date, numeric bounds and invoker summary match; foreign UUID denied.

### public.v2_workout_plans

- Checkpoint: B1. Owner: native postgres. Access class **W**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/phase_10b_workout_core_schema.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE`
  - `organization_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL`
  - `title VARCHAR(255) NOT NULL DEFAULT 'Workout Plan' CHECK (char_length(trim(title)) >= 1)`
  - `description TEXT`
  - `schedule JSONB NOT NULL DEFAULT '{}'::jsonb`
  - `is_active BOOLEAN NOT NULL DEFAULT true`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`
  - `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE`; `organization_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL`; `title VARCHAR(255) NOT NULL DEFAULT 'Workout Plan' CHECK (char_length(trim(title)) >= 1)`.
- Explicit indexes: `idx_v2_workout_plans_user` `(user_id, is_active)`; `idx_v2_workout_plans_org` `(organization_id)`.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `public.profiles`, `public.organizations`.
- Required correction/decision: Preserve legacy JSON shapes; new writes match current validator. No implicit programme schedule conversion.
- Acceptance: Own history/session→sets embedding; cross-owner/plan/org, duplicate slot, closed-state, race and retry cases in section 4.2.

### public.v2_workout_sessions

- Checkpoint: B1. Owner: native postgres. Access class **W**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/phase_10b_workout_core_schema.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE`
  - `plan_id UUID REFERENCES public.v2_workout_plans(id) ON DELETE SET NULL`
  - `day_id VARCHAR(64)`
  - `title VARCHAR(255) NOT NULL DEFAULT 'Workout Session' CHECK (char_length(trim(title)) >= 1)`
  - `state VARCHAR(32) NOT NULL DEFAULT 'started' CHECK (state IN ('planned', 'ready', 'started', 'paused', 'completed', 'abandoned', 'cancelled'))`
  - `started_at TIMESTAMPTZ DEFAULT now()`
  - `completed_at TIMESTAMPTZ`
  - `notes TEXT`
  - `organization_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`
  - `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE`; `plan_id UUID REFERENCES public.v2_workout_plans(id) ON DELETE SET NULL`; `title VARCHAR(255) NOT NULL DEFAULT 'Workout Session' CHECK (char_length(trim(title)) >= 1)`; `state VARCHAR(32) NOT NULL DEFAULT 'started' CHECK (state IN ('planned', 'ready', 'started', 'paused', 'completed', 'abandoned', 'cancelled'))`; `organization_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL`.
- Explicit indexes: `idx_v2_workout_sessions_user_state` `(user_id, state)`; `idx_v2_workout_sessions_started` `(user_id, started_at DESC)`; `idx_v2_workout_sessions_org` `(organization_id)`; `idx_v2_workout_sessions_single_active` UNIQUE `(user_id) WHERE state IN ('started', 'paused')`.
- Triggers: `trg_enforce_workout_session_state_transition` (BEFORE UPDATE OF state ON public.v2_workout_sessions FOR EACH ROW) → `public.enforce_workout_session_state_transition`.
- Dependencies: `public.profiles`, `public.v2_workout_plans`, `public.organizations`.
- Required correction/decision: Snapshot arrives only at I6; S1 same-owner/scope plan relation, protected closed history and DB completion gate mandatory.
- Acceptance: Own history/session→sets embedding; cross-owner/plan/org, duplicate slot, closed-state, race and retry cases in section 4.2.

### public.water_goals

- Checkpoint: B1. Owner: native postgres. Access class **L**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `legacy/migrations/005_create_water_tables.sql`.
- Columns/types/defaults and source constraints:
  - `id SERIAL PRIMARY KEY`
  - `user_id INT NOT NULL`
  - `daily_goal INT NOT NULL`
  - `generated_by_ai SMALLINT DEFAULT 0`
  - `goal_reason VARCHAR(255) DEFAULT NULL`
  - `created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP`
  - `updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP`
  - `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE`
- Keys/uniqueness/FKs: `id SERIAL PRIMARY KEY`; `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE`.
- Explicit indexes: `idx_user_active` `(user_id, created_at DESC)`.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `users`.
- Required correction/decision: Retain the chosen root or unique legacy definition; do not merge competing PK/column definitions or copy data.
- Acceptance: Synthetic integer FK/uniques and authorized service/reset/maintenance only; all raw browser access denied; no cast to UUID.

### public.water_logs

- Checkpoint: B1. Owner: native postgres. Access class **H**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `legacy/migrations/005_create_water_tables.sql`; `backend/supabase/migrations/phase_9b_legacy_identity_bridge.sql`.
- Columns/types/defaults and source constraints:
  - `id SERIAL PRIMARY KEY`
  - `user_id INT`
  - `intake_amount INT NOT NULL`
  - `intake_type VARCHAR(50) DEFAULT 'water'`
  - `source VARCHAR(50) DEFAULT 'manual'`
  - `created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP`
  - `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE`
  - `profile_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL`
  - `amount_ml INT`
- Keys/uniqueness/FKs: `id SERIAL PRIMARY KEY`; `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE`; `profile_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL`.
- Explicit indexes: `idx_water_logs_profile_id` `(profile_id)`; `idx_water_logs_created_at` `(created_at)`; `idx_user_date` `(user_id, created_at)`.
- Triggers: `trg_sync_water_logs_compatibility` (BEFORE INSERT OR UPDATE ON public.water_logs FOR EACH ROW) → `public.sync_water_logs_compatibility`.
- Dependencies: `users`, `public.profiles`.
- Required correction/decision: Source intake_amount NOT NULL retained; user_id nullable, UUID/amount mirror columns added. S1 validation replaces inconsistent OR identity behavior.
- Acceptance: Mapped/unmapped users; conflicting identity/amount rejected; UUID-only write backfills compatibility; legacy-only rows quarantined.

### public.weekly_progress

- Checkpoint: B1. Owner: native postgres. Access class **L**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `legacy/migrations/007_create_progress_tables.sql`.
- Columns/types/defaults and source constraints:
  - `id SERIAL PRIMARY KEY`
  - `user_id INT NOT NULL`
  - `date DATE NOT NULL`
  - `workouts_completed INT DEFAULT 0`
  - `exercises_completed INT DEFAULT 0`
  - `calories_burned INT DEFAULT 0`
  - `workout_duration INT DEFAULT 0`
  - `hydration_completion INT DEFAULT 0`
  - `diet_completion INT DEFAULT 0`
  - `streak_value INT DEFAULT 0`
  - `created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP`
  - `CONSTRAINT uq_wp_user_date UNIQUE (user_id, date)`
  - `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE`
- Keys/uniqueness/FKs: `id SERIAL PRIMARY KEY`; `CONSTRAINT uq_wp_user_date UNIQUE (user_id, date)`; `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `users`.
- Required correction/decision: Retain the chosen root or unique legacy definition; do not merge competing PK/column definitions or copy data.
- Acceptance: Synthetic integer FK/uniques and authorized service/reset/maintenance only; all raw browser access denied; no cast to UUID.

### public.workout_blocks

- Checkpoint: B1. Owner: native postgres. Access class **G**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/003_workout_engine.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `version_id UUID REFERENCES public.program_versions(id) ON DELETE CASCADE`
  - `name TEXT NOT NULL`
  - `order_index INT NOT NULL`
  - `created_at TIMESTAMPTZ DEFAULT now() NOT NULL`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `version_id UUID REFERENCES public.program_versions(id) ON DELETE CASCADE`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `public.program_versions`.
- Required correction/decision: Section 5 published-only tree, proposed required parent/order constraints and immutability approval.
- Acceptance: Published-only discovery/direct reads; draft concealment; mismatched IDs fail; published subtree immutable.

### public.workout_day_exercises

- Checkpoint: B1. Owner: native postgres. Access class **G**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/003_workout_engine.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `day_id UUID REFERENCES public.workout_days(id) ON DELETE CASCADE`
  - `exercise_id UUID REFERENCES public.exercises(id) ON DELETE RESTRICT`
  - `order_index INT NOT NULL`
  - `target_sets INT NOT NULL DEFAULT 3`
  - `target_reps TEXT`
  - `target_weight TEXT`
  - `target_rest_seconds INT`
  - `target_tempo TEXT`
  - `notes TEXT`
  - `created_at TIMESTAMPTZ DEFAULT now() NOT NULL`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `day_id UUID REFERENCES public.workout_days(id) ON DELETE CASCADE`; `exercise_id UUID REFERENCES public.exercises(id) ON DELETE RESTRICT`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `public.workout_days`, `public.exercises`.
- Required correction/decision: Section 5 published-only tree, proposed required parent/order constraints and immutability approval.
- Acceptance: Published-only discovery/direct reads; draft concealment; mismatched IDs fail; published subtree immutable.

### public.workout_days

- Checkpoint: B1. Owner: native postgres. Access class **G**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/003_workout_engine.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `week_id UUID REFERENCES public.workout_weeks(id) ON DELETE CASCADE`
  - `name TEXT NOT NULL`
  - `day_number INT NOT NULL`
  - `created_at TIMESTAMPTZ DEFAULT now() NOT NULL`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `week_id UUID REFERENCES public.workout_weeks(id) ON DELETE CASCADE`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `public.workout_weeks`.
- Required correction/decision: Section 5 published-only tree, proposed required parent/order constraints and immutability approval.
- Acceptance: Published-only discovery/direct reads; draft concealment; mismatched IDs fail; published subtree immutable.

### public.workout_logs

- Checkpoint: B1. Owner: native postgres. Access class **L**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `schema-postgres.sql`.
- Columns/types/defaults and source constraints:
  - `id SERIAL PRIMARY KEY`
  - `user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE`
  - `plan_id INT DEFAULT NULL REFERENCES workout_plans(id) ON DELETE SET NULL`
  - `date DATE NOT NULL`
  - `exercise_name VARCHAR(255) DEFAULT NULL`
  - `workout_name VARCHAR(255) DEFAULT NULL`
  - `sets_done SMALLINT DEFAULT NULL`
  - `reps_done VARCHAR(50) DEFAULT NULL`
  - `weight_used NUMERIC(6,2) DEFAULT NULL`
  - `difficulty SMALLINT DEFAULT NULL`
  - `duration_minutes INT DEFAULT NULL`
  - `notes TEXT DEFAULT NULL`
  - `logged_at TIMESTAMPTZ DEFAULT NOW()`
- Keys/uniqueness/FKs: `id SERIAL PRIMARY KEY`; `user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE`; `plan_id INT DEFAULT NULL REFERENCES workout_plans(id) ON DELETE SET NULL`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `users`, `workout_plans`.
- Required correction/decision: Retain the chosen root or unique legacy definition; do not merge competing PK/column definitions or copy data.
- Acceptance: Synthetic integer FK/uniques and authorized service/reset/maintenance only; all raw browser access denied; no cast to UUID.

### public.workout_plans

- Checkpoint: B1. Owner: native postgres. Access class **L**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `schema-postgres.sql`.
- Columns/types/defaults and source constraints:
  - `id SERIAL PRIMARY KEY`
  - `user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE`
  - `date DATE NOT NULL`
  - `focus VARCHAR(100) DEFAULT NULL`
  - `duration VARCHAR(50) DEFAULT NULL`
  - `exercises JSONB NOT NULL`
  - `calories_estimate INT DEFAULT 0`
  - `difficulty VARCHAR(50) DEFAULT 'Moderate'`
  - `raw_prompt TEXT DEFAULT NULL`
  - `created_at TIMESTAMPTZ DEFAULT NOW()`
  - `UNIQUE (user_id, date)`
- Keys/uniqueness/FKs: `id SERIAL PRIMARY KEY`; `user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE`; `UNIQUE (user_id, date)`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `users`.
- Required correction/decision: Integer date-based plan distinct from modern plans and catalogue programmes.
- Acceptance: Synthetic integer FK/uniques and authorized service/reset/maintenance only; all raw browser access denied; no cast to UUID.

### public.workout_progress

- Checkpoint: B1. Owner: native postgres. Access class **L**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `schema-postgres.sql`.
- Columns/types/defaults and source constraints:
  - `id SERIAL PRIMARY KEY`
  - `session_id INT NOT NULL REFERENCES workout_sessions(id) ON DELETE CASCADE`
  - `exercise_name VARCHAR(255) NOT NULL`
  - `sets_completed SMALLINT DEFAULT 0`
  - `reps_done VARCHAR(50) DEFAULT NULL`
  - `weight_used NUMERIC(6,2) DEFAULT NULL`
  - `is_completed BOOLEAN DEFAULT FALSE`
  - `logged_at TIMESTAMPTZ DEFAULT NOW()`
- Keys/uniqueness/FKs: `id SERIAL PRIMARY KEY`; `session_id INT NOT NULL REFERENCES workout_sessions(id) ON DELETE CASCADE`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `workout_sessions`.
- Required correction/decision: Retain the chosen root or unique legacy definition; do not merge competing PK/column definitions or copy data.
- Acceptance: Synthetic integer FK/uniques and authorized service/reset/maintenance only; all raw browser access denied; no cast to UUID.

### public.workout_sessions

- Checkpoint: B1. Owner: native postgres. Access class **L**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `schema-postgres.sql`.
- Columns/types/defaults and source constraints:
  - `id SERIAL PRIMARY KEY`
  - `user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE`
  - `plan_id INT NOT NULL REFERENCES workout_plans(id) ON DELETE CASCADE`
  - `status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'completed', 'cancelled'))`
  - `start_time TIMESTAMPTZ DEFAULT NOW()`
  - `end_time TIMESTAMPTZ DEFAULT NULL`
  - `completed_exercises JSONB DEFAULT NULL`
  - `progress_percentage INT DEFAULT 0`
  - `calories_burned INT DEFAULT 0`
  - `created_at TIMESTAMPTZ DEFAULT NOW()`
- Keys/uniqueness/FKs: `id SERIAL PRIMARY KEY`; `user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE`; `plan_id INT NOT NULL REFERENCES workout_plans(id) ON DELETE CASCADE`; `status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'completed', 'cancelled'))`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `users`, `workout_plans`.
- Required correction/decision: Integer status/start_time/plan contract; deprecated UUID execution repository is not mounted.
- Acceptance: Synthetic integer FK/uniques and authorized service/reset/maintenance only; all raw browser access denied; no cast to UUID.

### public.workout_weeks

- Checkpoint: B1. Owner: native postgres. Access class **G**, including RLS/grants/revokes/service boundary in section 3.1.
- Selected sources: `backend/supabase/migrations/003_workout_engine.sql`.
- Columns/types/defaults and source constraints:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `block_id UUID REFERENCES public.workout_blocks(id) ON DELETE CASCADE`
  - `week_number INT NOT NULL`
  - `created_at TIMESTAMPTZ DEFAULT now() NOT NULL`
- Keys/uniqueness/FKs: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`; `block_id UUID REFERENCES public.workout_blocks(id) ON DELETE CASCADE`.
- Explicit indexes: None separate; PK/UNIQUE indexes still apply.
- Triggers: None selected; proposed required guards remain separate reviewed work.
- Dependencies: `public.workout_blocks`.
- Required correction/decision: Section 5 published-only tree, proposed required parent/order constraints and immutability approval.
- Acceptance: Published-only discovery/direct reads; draft concealment; mismatched IDs fail; published subtree immutable.

## Appendix B — B1 functions, views, enums, sequences and excluded objects

### Existing function contracts selected for B1 (11)

All adopted function owners are native postgres and search_path is pinned to pg_catalog,pg_temp with schema-qualified references. Contract signatures below are descriptive fragments. New S1/S2 guard functions are not claimed to exist; names/signatures require the separately reviewed authoring design. No fake placeholder function may be created to make a later migration succeed.

#### public.update_modified_column

- Source: `backend/supabase/migrations/phase_12_legacy_routine_hardening.sql`.
- Signature/security declaration from source: `() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, pg_temp `.
- Intended owner/ACL/security: INVOKER; postgres owner; EXECUTE authenticated/service_role/postgres only, PUBLIC/anon revoked. Trigger context only; no exposed business mutation.
- Dependencies: Native trigger row context/scalar functions.
- Acceptance: Trigger timestamp/state behavior and direct forbidden EXECUTE denial; owning table invariants unchanged.

#### public.handle_new_user

- Source: `backend/supabase/migrations/phase_11_prelaunch_hardening.sql`.
- Signature/security declaration from source: `() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp`.
- Intended owner/ACL/security: DEFINER; postgres owner; EXECUTE supabase_auth_admin/service_role/postgres only, PUBLIC/anon/authenticated revoked. Native Auth AFTER INSERT attachment mandatory.
- Dependencies: `public.profiles`, `public.v2_fitness_profiles`, `public.user_preferences`, `public.member_settings`, `public.subscriptions`.
- Acceptance: Native email signup creates personal rows and source subscription atomically; preserves identity; no duplicate trigger; null/colliding email fails explicitly.

#### public.is_org_member

- Source: `backend/supabase/migrations/phase_11_prelaunch_hardening.sql`.
- Signature/security declaration from source: `(target_org_id UUID) RETURNS BOOLEAN LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp`.
- Intended owner/ACL/security: DEFINER STABLE; postgres owner; EXECUTE authenticated/service_role; revoke PUBLIC/anon. Proposed B1 corrected owner-or-active-member semantics; no role escalation.
- Dependencies: `public.organization_members`, `public.organizations`.
- Acceptance: Active/inactive/owner-without-member/foreign organization/role checks through native policies; no recursive RLS or spoofed metadata.

#### public.is_org_manager

- Source: `backend/supabase/migrations/phase_9a_rls_recursion_fix.sql`.
- Signature/security declaration from source: `(target_org_id UUID) RETURNS BOOLEAN LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp`.
- Intended owner/ACL/security: DEFINER STABLE; postgres owner; EXECUTE authenticated/service_role; revoke PUBLIC/anon. Proposed active authorized manager/owner semantics; validate RLS-bypass/recursion gate.
- Dependencies: `public.organizations`, `public.organization_members`.
- Acceptance: Active/inactive/owner-without-member/foreign organization/role checks through native policies; no recursive RLS or spoofed metadata.

#### public.sync_water_logs_compatibility

- Source: `backend/supabase/migrations/phase_9b_legacy_identity_bridge.sql`.
- Signature/security declaration from source: `() RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp`.
- Intended owner/ACL/security: DEFINER; postgres owner; trigger-only invocation, revoke PUBLIC/anon/authenticated direct EXECUTE in secure contract. Reviewed correction rejects conflicting identities/amounts.
- Dependencies: `public.legacy_user_id_map`.
- Acceptance: Map/amount consistency and permitted UUID-only fills; contradictory pair denied through direct service/JWT writes.

#### public.enforce_workout_session_state_transition

- Source: `backend/supabase/migrations/phase_11_prelaunch_hardening.sql`.
- Signature/security declaration from source: `() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp`.
- Intended owner/ACL/security: INVOKER; postgres owner; trigger use only; no PUBLIC/anon business EXECUTE. Source rejects reopening terminal state; S1 adds missing invariants.
- Dependencies: Native trigger row context/scalar functions.
- Acceptance: Trigger timestamp/state behavior and direct forbidden EXECUTE denial; owning table invariants unchanged.

#### public.reset_demo_account

- Source: `backend/supabase/migrations/phase_11_prelaunch_hardening.sql`.
- Signature/security declaration from source: `(target_user_id UUID) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp`.
- Intended owner/ACL/security: DEFINER; postgres owner; service_role EXECUTE only, PUBLIC/anon/authenticated revoked. Existing demo eligibility is not a generic synthetic fixture contract; U6.
- Dependencies: `public.profiles`, `public.exercise_sets`, `public.v2_workout_sessions`, `public.v2_workout_plans`, `public.v2_nutrition_logs`, `public.legacy_user_id_map`, `public.water_logs`, `public.user_fitness_plans`, `public.chatbot_generated_plans`, `public.chatbot_generated_workouts`, `public.chatbot_generated_diets`, `public.workout_logs`, `public.workout_sessions`, `public.workout_plans`, `public.progress_logs`, `public.user_progress`, `public.user_meal_tracking`, `public.daily_plans`, `public.progress`.
- Acceptance: Unauthenticated/ordinary/cross-user and noneligible targets denied; positive synthetic eligibility remains U6.

#### public.update_updated_at_column

- Source: `backend/supabase/migrations/phase_12_legacy_routine_hardening.sql`.
- Signature/security declaration from source: `() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, pg_temp `.
- Intended owner/ACL/security: INVOKER; postgres owner; EXECUTE authenticated/service_role/postgres only, PUBLIC/anon revoked; trigger context.
- Dependencies: Native trigger row context/scalar functions.
- Acceptance: Trigger timestamp/state behavior and direct forbidden EXECUTE denial; owning table invariants unchanged.

#### public.update_membership_statuses

- Source: `backend/supabase/migrations/phase_12_legacy_routine_hardening.sql`.
- Signature/security declaration from source: `() RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, pg_temp `.
- Intended owner/ACL/security: INVOKER; postgres owner; EXECUTE service_role/postgres only; PUBLIC/anon/authenticated revoked. Required underlying legacy UPDATE rights; no scheduling/cron implicitly enabled.
- Dependencies: `public.memberships`, `public.user_workout_assignments`, `public.membership_plans`, `public.user_diet_assignments`.
- Acceptance: Synthetic expired/expiring membership and assignment maintenance, invoker privilege denial, no cross-schema unintended write.

#### public.is_admin

- Source: `backend/supabase/migrations/phase_12_legacy_routine_hardening.sql`.
- Signature/security declaration from source: `() RETURNS boolean LANGUAGE sql SECURITY INVOKER STABLE SET search_path = pg_catalog, pg_temp `.
- Intended owner/ACL/security: INVOKER STABLE; postgres owner; EXECUTE authenticated/service_role/postgres, PUBLIC/anon revoked. Legacy admins self-read/RLS required. Result never authorizes platform operations.
- Dependencies: `public.admins`.
- Acceptance: Self legacy admin row only, verified JWT email; lack of table grant surfaces denial; legacy result cannot confer platform authority.

#### public.get_admin_role

- Source: `backend/supabase/migrations/phase_12_legacy_routine_hardening.sql`.
- Signature/security declaration from source: `() RETURNS character varying LANGUAGE sql SECURITY INVOKER STABLE SET search_path = pg_catalog, pg_temp `.
- Intended owner/ACL/security: INVOKER STABLE; postgres owner; same helper ACL/self-read boundary as is_admin; no platform metadata authority.
- Dependencies: `public.admins`.
- Acceptance: Self legacy admin row only, verified JWT email; lack of table grant surfaces denial; legacy result cannot confer platform authority.

### public.v2_daily_nutrition_summary (B1 view)

- Source: phase_10a_nutrition_core_schema.sql; owner postgres; security_invoker=true.
- Columns: user_id UUID; date DATE; total_calories INTEGER; total_protein_g/total_carbs_g/total_fats_g NUMERIC(8,2); meal_count INTEGER; first_logged_at/last_logged_at TIMESTAMPTZ.
- Grouping/dependency: v2_nutrition_logs by user_id/date; counts/sums actual meal rows. No artificial per-day table uniqueness. No view PK/FK, separate index or trigger; underlying meal-table indexes apply.
- ACL: revoke PUBLIC/anon; authenticated SELECT with underlying N SELECT/RLS; service SELECT (and source view grants subject to explicit final least privilege). No client writes to aggregate view.
- Acceptance: two same-day meals sum/count correctly; another user's totals invisible via native view; roundtrip numeric result types and overflow/large aggregation behavior tested if needed.

### Used enum inventory (7)

- `public.fitness_level`: 'beginner', 'intermediate', 'advanced', 'elite'; selected source `phase_4a_identity_bridge.sql`; owner postgres, schema USAGE/native type-use privileges only as required by granted tables/functions. Acceptance: exact labels, API enum serialization and invalid-label rejection.
- `public.exercise_difficulty`: 'beginner', 'intermediate', 'advanced'; selected source `phase_4b_exercise_domain.sql`; owner postgres, schema USAGE/native type-use privileges only as required by granted tables/functions. Acceptance: exact labels, API enum serialization and invalid-label rejection.
- `public.snapshot_type`: 'daily', 'weekly', 'monthly'; selected source `phase_4d_progress_analytics.sql`; owner postgres, schema USAGE/native type-use privileges only as required by granted tables/functions. Acceptance: exact labels, API enum serialization and invalid-label rejection.
- `public.subscription_tier`: 'free', 'pro', 'elite'; selected source `phase_7a_billing.sql`; owner postgres, schema USAGE/native type-use privileges only as required by granted tables/functions. Acceptance: exact labels, API enum serialization and invalid-label rejection.
- `public.billing_interval`: 'monthly', 'yearly'; selected source `phase_7a_billing.sql`; owner postgres, schema USAGE/native type-use privileges only as required by granted tables/functions. Acceptance: exact labels, API enum serialization and invalid-label rejection.
- `public.subscription_status`: 'active', 'past_due', 'canceled', 'trialing', 'incomplete'; selected source `phase_7a_billing.sql`; owner postgres, schema USAGE/native type-use privileges only as required by granted tables/functions. Acceptance: exact labels, API enum serialization and invalid-label rejection.
- `public.invoice_status`: 'paid', 'open', 'void', 'uncollectible'; selected source `phase_7a_billing.sql`; owner postgres, schema USAGE/native type-use privileges only as required by granted tables/functions. Acceptance: exact labels, API enum serialization and invalid-label rejection.

Unused preferred_unit, workout_state and set_status SQL enums from excluded branches are not required: preferences and current workout states/status use text. Retained TypeScript validators still constrain values. No duplicate types are created under another schema.

### Serial/identity sequence inventory

Source SERIAL semantics select INTEGER storage and a sequence per id. Owner postgres. Grant service_role USAGE/SELECT only where its allowed insert paths require it; no browser sequence grant except narrowly needed public.water_logs_id_seq for authorized hydration inserts. No blanket grant on all sequences. Every legacy table remains RLS-protected even if a sequence is readable. Sequence values are not identity/tenant authorization.

- `public.activity_logs_id_seq` → `public.activity_logs.id`; source `legacy/migrations/004_create_activity_tables.sql`; acceptance: authorized synthetic insert gets unique integer, unauthorized table insert still denied.
- `public.admins_id_seq` → `public.admins.id`; source `schema-postgres.sql`; acceptance: authorized synthetic insert gets unique integer, unauthorized table insert still denied.
- `public.ai_chat_logs_id_seq` → `public.ai_chat_logs.id`; source `legacy/migrations/008_add_macros_to_user_progress.sql`; acceptance: authorized synthetic insert gets unique integer, unauthorized table insert still denied.
- `public.allowed_users_id_seq` → `public.allowed_users.id`; source `schema-postgres.sql`; acceptance: authorized synthetic insert gets unique integer, unauthorized table insert still denied.
- `public.chatbot_generated_diets_id_seq` → `public.chatbot_generated_diets.id`; source `legacy/migrations/003_create_ai_plan_tables.sql`; acceptance: authorized synthetic insert gets unique integer, unauthorized table insert still denied.
- `public.chatbot_generated_plans_id_seq` → `public.chatbot_generated_plans.id`; source `schema-postgres.sql`; acceptance: authorized synthetic insert gets unique integer, unauthorized table insert still denied.
- `public.chatbot_generated_workouts_id_seq` → `public.chatbot_generated_workouts.id`; source `legacy/migrations/003_create_ai_plan_tables.sql`; acceptance: authorized synthetic insert gets unique integer, unauthorized table insert still denied.
- `public.daily_plans_id_seq` → `public.daily_plans.id`; source `schema-postgres.sql`; acceptance: authorized synthetic insert gets unique integer, unauthorized table insert still denied.
- `public.fitness_profiles_id_seq` → `public.fitness_profiles.id`; source `schema-postgres.sql`; acceptance: authorized synthetic insert gets unique integer, unauthorized table insert still denied.
- `public.meal_plans_id_seq` → `public.meal_plans.id`; source `schema-postgres.sql`; acceptance: authorized synthetic insert gets unique integer, unauthorized table insert still denied.
- `public.membership_plans_id_seq` → `public.membership_plans.id`; source `schema-postgres.sql`; acceptance: authorized synthetic insert gets unique integer, unauthorized table insert still denied.
- `public.memberships_id_seq` → `public.memberships.id`; source `schema-postgres.sql`; acceptance: authorized synthetic insert gets unique integer, unauthorized table insert still denied.
- `public.nutrition_logs_id_seq` → `public.nutrition_logs.id`; source `schema-postgres.sql`; acceptance: authorized synthetic insert gets unique integer, unauthorized table insert still denied.
- `public.progress_id_seq` → `public.progress.id`; source `schema-postgres.sql`; acceptance: authorized synthetic insert gets unique integer, unauthorized table insert still denied.
- `public.progress_logs_id_seq` → `public.progress_logs.id`; source `schema-postgres.sql`; acceptance: authorized synthetic insert gets unique integer, unauthorized table insert still denied.
- `public.pt_assignments_id_seq` → `public.pt_assignments.id`; source `schema-postgres.sql`; acceptance: authorized synthetic insert gets unique integer, unauthorized table insert still denied.
- `public.push_subscriptions_id_seq` → `public.push_subscriptions.id`; source `schema-postgres.sql`; acceptance: authorized synthetic insert gets unique integer, unauthorized table insert still denied.
- `public.template_diet_plans_id_seq` → `public.template_diet_plans.id`; source `schema-postgres.sql`; acceptance: authorized synthetic insert gets unique integer, unauthorized table insert still denied.
- `public.template_workout_plans_id_seq` → `public.template_workout_plans.id`; source `schema-postgres.sql`; acceptance: authorized synthetic insert gets unique integer, unauthorized table insert still denied.
- `public.user_badges_id_seq` → `public.user_badges.id`; source `schema-postgres.sql`; acceptance: authorized synthetic insert gets unique integer, unauthorized table insert still denied.
- `public.user_diet_assignments_id_seq` → `public.user_diet_assignments.id`; source `schema-postgres.sql`; acceptance: authorized synthetic insert gets unique integer, unauthorized table insert still denied.
- `public.user_fitness_plans_id_seq` → `public.user_fitness_plans.id`; source `legacy/migrations/003_create_ai_plan_tables.sql`; acceptance: authorized synthetic insert gets unique integer, unauthorized table insert still denied.
- `public.user_meal_tracking_id_seq` → `public.user_meal_tracking.id`; source `legacy/migrations/003_create_ai_plan_tables.sql`; acceptance: authorized synthetic insert gets unique integer, unauthorized table insert still denied.
- `public.user_notification_settings_id_seq` → `public.user_notification_settings.id`; source `schema-postgres.sql`; acceptance: authorized synthetic insert gets unique integer, unauthorized table insert still denied.
- `public.user_progress_id_seq` → `public.user_progress.id`; source `schema-postgres.sql`; `legacy/migrations/008_add_macros_to_user_progress.sql`; acceptance: authorized synthetic insert gets unique integer, unauthorized table insert still denied.
- `public.user_streaks_id_seq` → `public.user_streaks.id`; source `schema-postgres.sql`; acceptance: authorized synthetic insert gets unique integer, unauthorized table insert still denied.
- `public.user_workout_assignments_id_seq` → `public.user_workout_assignments.id`; source `schema-postgres.sql`; acceptance: authorized synthetic insert gets unique integer, unauthorized table insert still denied.
- `public.users_id_seq` → `public.users.id`; source `schema-postgres.sql`; acceptance: authorized synthetic insert gets unique integer, unauthorized table insert still denied.
- `public.water_goals_id_seq` → `public.water_goals.id`; source `legacy/migrations/005_create_water_tables.sql`; acceptance: authorized synthetic insert gets unique integer, unauthorized table insert still denied.
- `public.water_logs_id_seq` → `public.water_logs.id`; source `legacy/migrations/005_create_water_tables.sql`; `backend/supabase/migrations/phase_9b_legacy_identity_bridge.sql`; acceptance: authorized synthetic insert gets unique integer, unauthorized table insert still denied.
- `public.weekly_progress_id_seq` → `public.weekly_progress.id`; source `legacy/migrations/007_create_progress_tables.sql`; acceptance: authorized synthetic insert gets unique integer, unauthorized table insert still denied.
- `public.workout_logs_id_seq` → `public.workout_logs.id`; source `schema-postgres.sql`; acceptance: authorized synthetic insert gets unique integer, unauthorized table insert still denied.
- `public.workout_plans_id_seq` → `public.workout_plans.id`; source `schema-postgres.sql`; acceptance: authorized synthetic insert gets unique integer, unauthorized table insert still denied.
- `public.workout_progress_id_seq` → `public.workout_progress.id`; source `schema-postgres.sql`; acceptance: authorized synthetic insert gets unique integer, unauthorized table insert still denied.
- `public.workout_sessions_id_seq` → `public.workout_sessions.id`; source `schema-postgres.sql`; acceptance: authorized synthetic insert gets unique integer, unauthorized table insert still denied.

I5 adds the source BIGINT generated identity sequence for consumer_reversal_review_audit.id; it is not a B1 sequence. Its service write restriction is not bypassed by sequence access; the definer owner handles audit insertion.

### Explicitly excluded or blocked object contracts

| Object | Disposition and reason |
| --- | --- |
| Original UUID public.workout_sessions, exercise_sessions and indirect exercise_sets | Excluded historical execution branch; no current mounted writer. Integer compatibility sessions retained under the original name, modern execution under v2 names. |
| public.workout_events | Excluded from B1; only deprecated unmounted writer expects old UUID session relation. Current event subscriber is in-process, not a durable events-table implementation. No events API deleted. |
| public._migrations | Historical ledger shape not adopted or populated. New private ledger in section 8 records actual artifacts only. |
| public.session | Backup-only session-store schema not adopted; no current native application requirement established. Reassess if a mounted dependency is found. |
| public.rls_auto_enable | Backup-only definer event-trigger function not adopted; no canonical source/attachment needed to enforce B1's explicit RLS. |
| public.get_auth_user_id | 011 alternative excluded; native auth.uid used. No unnecessary public-path definer helper. |
| public.user_memberships | **BLOCKED**, not specified as a successful table. Application requires user_id UUID, plan_id UUID and assigned_at timestamp plus user uniqueness; no compatible canonical/supplemental/backup definition exists. PK/FK/type/retention/tenant semantics must be resolved with integer membership_plans and AdminSchemas. No fake view/UUID cast. |
| public.ai_usage | No source object; actual sink ai_usage_analytics. Naming contract discrepancy needs explicit review, not an invented alias. |
| Optional public.workouts | No selected creation definition/current requirement; no placeholder generated. |

## Appendix C — Incremental/final target object specification

These objects/deltas are **not in pre-15 B1**. They arrive in I2–I6 in the exact order in section 8; owner postgres unless native platform owns an underlying prerequisite. All tables RLS enabled; no PUBLIC/anon access. Grants below retain the narrow source service boundaries. No billing/provider operation is implied by retaining SQL structures.

### phase_15b_consumer_billing_integrity.sql

#### public.consumer_checkouts

- Selected source: `phase_15b_consumer_billing_integrity.sql`; owner postgres; class service-only checkout.
- Columns/types/defaults/constraints:
  - `id uuid PRIMARY KEY`
  - `user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`
  - `tier public.subscription_tier NOT NULL CHECK (tier = 'pro')`
  - `interval public.billing_interval NOT NULL`
  - `plan_id text NOT NULL CHECK (plan_id ~ '^plan_[A-Za-z0-9]{8,40}$')`
  - `amount_paise integer NOT NULL CHECK ( (interval = 'monthly' AND amount_paise = 79900) OR (interval = 'yearly' AND amount_paise = 699900) )`
  - `currency text NOT NULL CHECK (currency = 'INR')`
  - `total_count integer NOT NULL CHECK (total_count > 0)`
  - `mode text NOT NULL CHECK (mode IN ('test', 'live'))`
  - `provider_subscription_id text UNIQUE CHECK (provider_subscription_id ~ '^sub_[A-Za-z0-9]{8,40}$')`
  - `state text NOT NULL CHECK (state IN ('creating', 'open', 'closed'))`
  - `created_at timestamptz NOT NULL DEFAULT now()`
  - `expires_at timestamptz NOT NULL`
  - `revision integer NOT NULL DEFAULT 0`
  - `last_event_at timestamptz`
  - `provider_state text`
  - `provider_paid_count integer NOT NULL DEFAULT 0`
  - `CHECK ((state = 'creating') = (provider_subscription_id IS NULL))`
  - `CHECK (expires_at > created_at)`
- Explicit indexes: `consumer_checkouts_one_open_per_user` UNIQUE `(user_id) WHERE state IN ('creating', 'open')`; `consumer_checkouts_user_id_idx` `(user_id)`.
- Triggers on this table: None; checkout-end trigger is on subscriptions.
- RLS/ACL: PUBLIC/anon/authenticated all revoked; service SELECT/INSERT/UPDATE; service bypass behavior verified natively.
- Function security/dependencies: referenced FKs above plus source functions below; table has no security mode of its own.
- Acceptance: Native uniqueness/FK/check/authorization and synthetic financial state transitions; direct browser mutations denied; signed-evidence handling and no provider calls.
#### Existing-table deltas

- `public.subscriptions`: `ADD COLUMN verified_paid_at timestamptz`; `ADD COLUMN razorpay_state text`; `ADD CONSTRAINT subscriptions_verified_charge_requires_provider_period CHECK ( verified_paid_at IS NULL OR ( provider = 'razorpay' AND razorpay_subscription_id IS NOT NULL AND razorpay_payment_id IS NOT NULL AND razorpay_state IS NOT NULL AND current_period_end > current_period_start ) )`.
- `public.invoices`: `ADD COLUMN razorpay_invoice_id text UNIQUE`; `ADD COLUMN razorpay_payment_id text UNIQUE`; `ADD COLUMN razorpay_subscription_id text`; `ADD COLUMN billing_period_start timestamptz`; `ADD COLUMN billing_period_end timestamptz`; `ADD CONSTRAINT invoices_razorpay_receipt_requires_verified_details CHECK ( razorpay_invoice_id IS NULL OR ( razorpay_payment_id IS NOT NULL AND razorpay_subscription_id IS NOT NULL AND status = 'paid' AND currency = 'INR' AND amount_paid > 0 AND paid_at IS NOT NULL AND billing_period_start IS NOT NULL AND billing_period_end > billing_period_start AND billing_period_end IS NOT NULL ) )`.
- `public.payment_events`: `ADD COLUMN payload_sha256 text`; `ADD COLUMN outcome text`.
- `public.consumer_checkouts`: `ENABLE ROW LEVEL SECURITY`.

#### Functions

- `public.reserve_consumer_checkout( p_id uuid, p_user_id uuid, p_interval public.billing_interval, p_plan_id text, p_amount_paise integer, p_total_count integer, p_mode text ) RETURNS public.consumer_checkouts LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp`: INVOKER, owner postgres, path pg_catalog/pg_temp; EXECUTE service_role only; revoke PUBLIC/anon/authenticated. Dependencies: public.consumer_checkouts, public.subscriptions. Test native signature/default/null arguments, expected return shape, authorized effects and denied callers.
- `public.bind_legacy_consumer_checkout( p_id uuid, p_user_id uuid, p_subscription_id text, p_plan_id text, p_amount_paise integer, p_total_count integer, p_mode text ) RETURNS public.consumer_checkouts LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp`: INVOKER, owner postgres, path pg_catalog/pg_temp; EXECUTE service_role only; revoke PUBLIC/anon/authenticated. Dependencies: public.consumer_checkouts, public.subscriptions. Test native signature/default/null arguments, expected return shape, authorized effects and denied callers.
- `public.apply_consumer_billing_event( p_event_id text, p_payload_sha256 text, p_checkout_id uuid, p_revision integer, p_provider_state text, p_paid_count integer, p_event_at timestamptz, p_charge jsonb, p_ignore_reason text DEFAULT NULL ) RETURNS text LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp`: INVOKER, owner postgres, path pg_catalog/pg_temp; EXECUTE service_role only; revoke PUBLIC/anon/authenticated. Dependencies: public.payment_events, public.consumer_checkouts, public.subscriptions, public.invoices. Test native signature/default/null arguments, expected return shape, authorized effects and denied callers.

### phase_15c1_billing_state_corrections.sql

#### Existing-table deltas

- `public.subscriptions`: `ADD COLUMN razorpay_ended_at timestamptz`.
- `public.consumer_checkouts`: `ADD COLUMN last_transition_at timestamptz`.

#### Functions

- `public.apply_consumer_billing_event( p_event_id text, p_payload_sha256 text, p_checkout_id uuid, p_revision integer, p_provider_state text, p_paid_count integer, p_event_at timestamptz, p_charge jsonb, p_ignore_reason text, p_provider_ended_at timestamptz, p_signed_state text ) RETURNS text LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp`: INVOKER, owner postgres, path pg_catalog/pg_temp; EXECUTE service_role only; revoke PUBLIC/anon/authenticated. Dependencies: public.payment_events, public.consumer_checkouts, public.subscriptions, public.invoices. Test native signature/default/null arguments, expected return shape, authorized effects and denied callers.

### phase_15c2_consumer_reversal_policy.sql

#### public.consumer_payment_reversals

- Selected source: `phase_15c2_consumer_reversal_policy.sql`; owner postgres; class service-only reversal.
- Columns/types/defaults/constraints:
  - `payment_id text PRIMARY KEY REFERENCES public.invoices(razorpay_payment_id)`
  - `refunded_paise bigint NOT NULL CHECK (refunded_paise >= 0)`
  - `refund_cutoff timestamptz`
  - `dispute_cutoff timestamptz`
  - `effective_termination_at timestamptz GENERATED ALWAYS AS (least(refund_cutoff, dispute_cutoff)) STORED`
- Explicit indexes: PK/UNIQUE indexes only.
- Triggers on this table: None; checkout-end trigger is on subscriptions.
- RLS/ACL: PUBLIC/anon/authenticated/service ALL initially revoked; service SELECT only with explicit SELECT policy. Writes only through privileged reversal RPC; audit sequence access does not confer table DML.
- Function security/dependencies: referenced FKs above plus source functions below; table has no security mode of its own.
- Acceptance: Native uniqueness/FK/check/authorization and synthetic financial state transitions; direct browser mutations denied; signed-evidence handling and no provider calls.
#### public.consumer_processed_refunds

- Selected source: `phase_15c2_consumer_reversal_policy.sql`; owner postgres; class service-only reversal.
- Columns/types/defaults/constraints:
  - `refund_id text PRIMARY KEY`
  - `payment_id text NOT NULL REFERENCES public.invoices(razorpay_payment_id)`
  - `amount_paise bigint NOT NULL CHECK (amount_paise > 0)`
  - `effective_epoch bigint`
  - `timestamp_source text CHECK (timestamp_source IN ('provider_processed_at', 'signed_processed_at', 'webhook_created_at'))`
  - `source_event_id text NOT NULL REFERENCES public.payment_events(event_id)`
  - `CHECK ((effective_epoch IS NULL) = (timestamp_source IS NULL))`
- Explicit indexes: `consumer_processed_refunds_payment_idx` `(payment_id)`.
- Triggers on this table: None; checkout-end trigger is on subscriptions.
- RLS/ACL: PUBLIC/anon/authenticated/service ALL initially revoked; service SELECT only with explicit SELECT policy. Writes only through privileged reversal RPC; audit sequence access does not confer table DML.
- Function security/dependencies: referenced FKs above plus source functions below; table has no security mode of its own.
- Acceptance: Native uniqueness/FK/check/authorization and synthetic financial state transitions; direct browser mutations denied; signed-evidence handling and no provider calls.
#### public.consumer_payment_disputes

- Selected source: `phase_15c2_consumer_reversal_policy.sql`; owner postgres; class service-only reversal.
- Columns/types/defaults/constraints:
  - `dispute_id text PRIMARY KEY`
  - `payment_id text NOT NULL REFERENCES public.invoices(razorpay_payment_id)`
  - `amount_paise bigint NOT NULL CHECK (amount_paise > 0)`
  - `status text NOT NULL CHECK (status IN ('open', 'under_review', 'action_required', 'won', 'lost'))`
  - `effective_epoch bigint NOT NULL`
  - `outcome_epoch bigint NOT NULL CHECK (outcome_epoch >= effective_epoch)`
  - `previous_final_epoch bigint CHECK (previous_final_epoch < outcome_epoch)`
  - `timestamp_source text NOT NULL CHECK (timestamp_source IN ('provider_resolved_at', 'signed_resolved_at', 'webhook_created_at'))`
  - `source_event_id text NOT NULL REFERENCES public.payment_events(event_id)`
- Explicit indexes: `consumer_payment_disputes_payment_idx` `(payment_id)`.
- Triggers on this table: None; checkout-end trigger is on subscriptions.
- RLS/ACL: PUBLIC/anon/authenticated/service ALL initially revoked; service SELECT only with explicit SELECT policy. Writes only through privileged reversal RPC; audit sequence access does not confer table DML.
- Function security/dependencies: referenced FKs above plus source functions below; table has no security mode of its own.
- Acceptance: Native uniqueness/FK/check/authorization and synthetic financial state transitions; direct browser mutations denied; signed-evidence handling and no provider calls.
#### public.consumer_reversal_review_audit

- Selected source: `phase_15c2_consumer_reversal_policy.sql`; owner postgres; class service-only reversal.
- Columns/types/defaults/constraints:
  - `id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY`
  - `event_id text NOT NULL REFERENCES public.payment_events(event_id)`
  - `operator_id uuid NOT NULL`
  - `reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 1 AND 1000)`
  - `outcome text NOT NULL`
  - `decided_at timestamptz NOT NULL DEFAULT now()`
- Explicit indexes: `consumer_reversal_review_audit_event_idx` `(event_id)`.
- Triggers on this table: None; checkout-end trigger is on subscriptions.
- RLS/ACL: PUBLIC/anon/authenticated/service ALL initially revoked; service SELECT only with explicit SELECT policy. Writes only through privileged reversal RPC; audit sequence access does not confer table DML.
- Function security/dependencies: referenced FKs above plus source functions below; table has no security mode of its own.
- Acceptance: Native uniqueness/FK/check/authorization and synthetic financial state transitions; direct browser mutations denied; signed-evidence handling and no provider calls.
#### Existing-table deltas

- `public.consumer_payment_reversals`: `ENABLE ROW LEVEL SECURITY`.
- `public.consumer_processed_refunds`: `ENABLE ROW LEVEL SECURITY`.
- `public.consumer_payment_disputes`: `ENABLE ROW LEVEL SECURITY`.
- `public.consumer_reversal_review_audit`: `ENABLE ROW LEVEL SECURITY`.
- `public.consumer_checkouts`: `ADD COLUMN provider_ended_at timestamptz`.

#### Functions

- `public.remember_consumer_checkout_end() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp`: INVOKER, owner postgres, path pg_catalog/pg_temp; trigger-only routine; revoke PUBLIC/anon/authenticated EXECUTE; invoker needs checkout UPDATE rights. Dependencies: public.consumer_checkouts. Test native signature/default/null arguments, expected return shape, authorized effects and denied callers.
- `public.apply_consumer_reversal( p_event_id text, p_digest text, p_evidence jsonb, p_operator uuid, p_reason text, p_dismiss boolean ) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp`: DEFINER, owner postgres, path pg_catalog/pg_temp; EXECUTE service_role only; revoke PUBLIC/anon/authenticated. Dependencies: public.payment_events, auth.users, public.consumer_reversal_review_audit, public.consumer_payment_disputes, public.consumer_checkouts, public.invoices, public.subscriptions, public.consumer_processed_refunds, public.consumer_payment_reversals. Test native signature/default/null arguments, expected return shape, authorized effects and denied callers.
- `public.paid_coverage(public.subscriptions) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp`: DEFINER, owner postgres, path pg_catalog/pg_temp; EXECUTE authenticated and service_role; revoke PUBLIC/anon. Dependencies: public.invoices, public.consumer_checkouts, public.consumer_payment_reversals. Test native signature/default/null arguments, expected return shape, authorized effects and denied callers.

#### Triggers

- `remember_consumer_checkout_end`: AFTER INSERT OR UPDATE OF razorpay_ended_at ON public.subscriptions FOR EACH ROW WHEN (NEW.razorpay_ended_at IS NOT NULL) → `public.remember_consumer_checkout_end`; source phase_15c2_consumer_reversal_policy.sql; positive cancellation cutoff and replacement-subscription behavior with synthetic records.

### phase_16b_core_mvp.sql

#### public.ai_consumer_quotas

- Selected source: `phase_16b_core_mvp.sql`; owner postgres; class Q.
- Columns/types/defaults/constraints:
  - `user_id uuid PRIMARY KEY REFERENCES public.profiles(id)`
  - `consumed integer NOT NULL CHECK (consumed BETWEEN 1 AND 100)`
  - `resets_at timestamptz NOT NULL`
- Explicit indexes: PK/UNIQUE indexes only.
- Triggers on this table: None; checkout-end trigger is on subscriptions.
- RLS/ACL: PUBLIC/anon/authenticated all revoked; service SELECT/INSERT/UPDATE and service-only policy. No browser EXECUTE.
- Function security/dependencies: referenced FKs above plus source functions below; table has no security mode of its own.
- Acceptance: 100 admitted uses, 101st denied, remaining/reset boundary, two-instance concurrency, RPC privilege denial and profile-deletion FK behavior.
#### Existing-table deltas

- `public.v2_workout_sessions`: `ADD COLUMN IF NOT EXISTS exercise_snapshot jsonb NOT NULL DEFAULT '[]'::jsonb`.
- `public.v2_workout_sessions`: `ADD CONSTRAINT workout_snapshot_bounded_array CHECK (jsonb_typeof(exercise_snapshot) = 'array' AND jsonb_array_length(exercise_snapshot) <= 50)`.
- `public.ai_consumer_quotas`: `ENABLE ROW LEVEL SECURITY`.
- `public.v2_fitness_profiles`: `ADD COLUMN IF NOT EXISTS calorie_target_kcal integer CHECK (calorie_target_kcal BETWEEN 1 AND 10000)`; `ADD COLUMN IF NOT EXISTS protein_target_g numeric CHECK (protein_target_g > 0 AND protein_target_g <= 1000)`; `ADD COLUMN IF NOT EXISTS carbs_target_g numeric CHECK (carbs_target_g > 0 AND carbs_target_g <= 2000)`; `ADD COLUMN IF NOT EXISTS fat_target_g numeric CHECK (fat_target_g > 0 AND fat_target_g <= 1000)`; `ADD COLUMN IF NOT EXISTS water_target_ml integer CHECK (water_target_ml BETWEEN 1 AND 10000)`; `ADD COLUMN IF NOT EXISTS age_years integer CHECK (age_years BETWEEN 13 AND 120)`; `ADD COLUMN IF NOT EXISTS training_frequency text CHECK (length(training_frequency) <= 100)`; `ADD COLUMN IF NOT EXISTS secondary_goal text CHECK (length(secondary_goal) <= 500)`.

#### Functions

- `public.ensure_consumer_profile(p_user_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp`: DEFINER, owner postgres, path pg_catalog/pg_temp; EXECUTE service_role only; revoke PUBLIC/anon/authenticated. Dependencies: auth.users, public.profiles, public.v2_fitness_profiles, public.user_preferences, public.member_settings. Test native signature/default/null arguments, expected return shape, authorized effects and denied callers.
- `public.consume_consumer_ai_quota(p_user_id uuid) RETURNS TABLE(allowed boolean, remaining integer, resets_at timestamptz) LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp`: DEFINER, owner postgres, path pg_catalog/pg_temp; EXECUTE service_role only; revoke PUBLIC/anon/authenticated. Dependencies: public.ai_consumer_quotas. Test native signature/default/null arguments, expected return shape, authorized effects and denied callers.
- `public.log_consumer_workout_set( p_user_id uuid, p_session_id uuid, p_exercise_id uuid, p_set_number integer, p_reps integer, p_weight_kg numeric, p_rpe numeric DEFAULT NULL ) RETURNS public.exercise_sets LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp`: DEFINER, owner postgres, path pg_catalog/pg_temp; EXECUTE service_role only; revoke PUBLIC/anon/authenticated. Dependencies: public.v2_workout_sessions, public.exercise_sets. Test native signature/default/null arguments, expected return shape, authorized effects and denied callers.
- `public.complete_consumer_workout(p_user_id uuid, p_session_id uuid, p_notes text DEFAULT NULL) RETURNS public.v2_workout_sessions LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp`: DEFINER, owner postgres, path pg_catalog/pg_temp; EXECUTE service_role only; revoke PUBLIC/anon/authenticated. Dependencies: public.v2_workout_sessions, public.exercise_sets. Test native signature/default/null arguments, expected return shape, authorized effects and denied callers.

### I2 authorization/reporting functions

- `public.is_striva_platform_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp`: source 15A, DEFINER/STABLE, owner postgres, path pg_catalog/pg_temp; revoke PUBLIC/anon, authenticated EXECUTE; verified server-managed role/membership. Dependencies auth.users. Acceptance: fresh demotion, owner/manager/inactive/foreign role and platform-only aggregate counts; no user_metadata authority.
- `public.has_organization_management_access(target_org_id uuid, allow_manager boolean) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp`: source 15A, DEFINER/STABLE, owner postgres, path pg_catalog/pg_temp; revoke PUBLIC/anon, authenticated EXECUTE; verified server-managed role/membership. Dependencies auth.users, public.organizations, public.organization_members. Acceptance: fresh demotion, owner/manager/inactive/foreign role and platform-only aggregate counts; no user_metadata authority.
- `public.get_platform_subscription_counts() RETURNS TABLE (tier text, "interval" text, status text, subscription_count bigint) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp`: source 15A, DEFINER/STABLE, owner postgres, path pg_catalog/pg_temp; revoke PUBLIC/anon, authenticated EXECUTE; verified server-managed role/membership. Dependencies public.subscriptions. Acceptance: fresh demotion, owner/manager/inactive/foreign role and platform-only aggregate counts; no user_metadata authority.

### public.consumer_reversal_reviews (I5 view)

Source 15C2; owner postgres; service SELECT only, PUBLIC/anon/authenticated all revoked. Columns event_id TEXT, event_type TEXT, payload JSONB, payload_sha256 TEXT, created_at TIMESTAMPTZ, status TEXT, outcome TEXT, error_message TEXT, processed_at TIMESTAMPTZ, dispute_status TEXT, decisions JSONB. Depends on payment_events, consumer_payment_disputes, consumer_payment_reversals and consumer_reversal_review_audit; no own PK/FK/index/trigger. Source predicate preserves outstanding refund/dispute/review states and ordered decisions. No security_invoker=true claim is made for this source view: browser grant denial is essential. Native test pending/final/reviewed synthetic states and denied authenticated fetch.

### Additional index ownership and final semantics

I1's 16 FK indexes remain exactly source-defined (Appendix D hash plus Phase 16D-1 full inventory). I5 adds consumer_verified_invoices_user_idx on invoices(user_id,billing_period_end) WHERE razorpay_invoice_id IS NOT NULL; I4 adds payment_events_reversal_review_idx on payment_events(created_at,event_id) WHERE status=REVIEW_REQUIRED. I6 adds water and completed-history indexes specified in its source. These are ordinary indexes with no independent grants. Validate expressions/columns/predicates, not only names.

Quota remains 100 uses per anchored rolling 24-hour window from first consumption. Quota consuming/refunding/global rate-limit policy changes are not authorized here. Four I6 RPC names/signatures remain source-compatible; S1 must preserve lawful retries while tightening DB writes. paid_coverage's authenticated access must enforce own subscription or service context and produce native PostgREST computed-field serialization; it never causes a payment.

## Appendix D — Complete source provenance map

Exactly one disposition per source. SHA-256 values are captured this phase before report creation; no canonical checksum changed. “Reviewed contract” is this proposed source-based design, still requiring owner/reviewer approval. Table/ACL selection does not imply historical execution. Phase 16A has no SQL migration and therefore no fabricated inventory row.

### Canonical SQL (37)

| Filename | Disposition | B1/incremental mapping and exclusions | Source SHA-256 |
| --- | --- | --- | --- |
| `001_identity_domain.sql` | Historical alternative excluded | Modern 4A personal identity chosen; integer fitness_profiles retained separately; no old enum preference or signup body. | `b9937034fdd7546e2aa630ac3d5ad1641a32acacc48d6f9b53311f1c482ac92f` |
| `002_exercise_library.sql` | Replaced by a reviewed contract | Only estimated_calories/estimated_met/image_url retained alongside 4B metadata; old variations and permissive catalogue policies excluded. | `e288ff8c918e0d285029b47da45361d9586a8cd2a7ab56c32ae57923aa832464` |
| `003_workout_engine.sql` | Replaced by a reviewed contract | Six programme planning tables retained with explicit published access/integrity decisions; old UUID execution/sets/events excluded. | `fbde23392b7467ef37998452f4b032e08f9f137dba805d83f9b615c485879295` |
| `004_progress_analytics.sql` | Historical alternative excluded | 4D guarded source supplies same modern progress family. | `51bed413062fb238ef55ae5b82075bc036f28b1a6ddbe735aa4ba755bd337c98` |
| `005_intelligence_domain.sql` | Historical alternative excluded | 4E context family selected; integer legacy nutrition_logs and 10A meals replace incompatible aggregate model. | `057275f4399a86dbd894b82ad4fe3da826ef819d55b5d254e5f762e25630e90c` |
| `006_ai_runtime.sql` | Historical alternative excluded | 4F selected; final server-written conversation/audit boundaries specified. | `f060a38741e901dc5fc5c666bdfd888be1bc00e7dbf6e90a82ab7a52801bec68` |
| `008_multi_tenant_saas_foundation.sql` | Replaced by a reviewed contract | Org storage/profile nullable pointer retained; hardcoded seeds/default and session-GUC authorization excluded. | `c2f5ef4f0be3687a7ca68467e56d6e8750ed5b7c4ec6e4816b49ad2ccc0bab8e` |
| `009_ai_memory_and_usage.sql` | Replaced by a reviewed contract | Org-scoped memory and nullable consumer usage via 12B; explicit service-authoritative accounting; S2 scope decision. | `bdfbe1e9faece81723c44de1000a6f239e2f1a99a7ce5f4f3616a342ad6b0ecc` |
| `010_analytics_and_attendance.sql` | Represented by B1 | Attendance and indexes with actual prerequisites; absent legacy started_at branch not invented. | `39b835b00e4d3a3ddab3c7865f1ead89fabc114a9f932c44e0ff2739af5ec99c` |
| `011_phase3_tenant_rls_consolidation.sql` | Historical alternative excluded | Incompatible supabase_uuid map and UUID predicates on integer legacy rows; no combined replay. | `e9e46c6ccaadc0277c778032fe44b72785c2f93a0987c3d34daaa3674a7571e1` |
| `phase_10a_nutrition_core_schema.sql` | Represented by B1 | Meal rows, source constraints/indexes and native invoker summary. | `ebb3d52296ce395a3b3d29b7b9b4a7e1d132639c1cbcf959e295526416b2ce40` |
| `phase_10b_workout_core_schema.sql` | Replaced by a reviewed contract | Direct-session table/FK/state/index shape, owner-only reads and denied browser mutation; S1 invariants mandatory. | `498378123444bc865b6bfdf8b8f0b449dfb637e5fbcf79858dac6084538a477f` |
| `phase_11_prelaunch_hardening.sql` | Replaced by a reviewed contract | Latest signup/reset/path contracts and no fallback default; active membership helper correction; synthetic demo positive test pending. | `60a21ec0fe50a7755f00295e4a336a715963d4f0e1d3c4a8b3b37c616a6c1701` |
| `phase_12b_consumer_analytics_persistence.sql` | Replaced by a reviewed contract | Nullable usage org/consumer index preserved; client-authoritative insert policy excluded. | `008d7973c251f276a88ff04c26c76298a027b06e70fbaf09d2cf08ae40fe7703` |
| `phase_12_legacy_routine_hardening.sql` | Represented by B1 | Pinned invoker timestamp/maintenance/admin functions, with explicit underlying table/self-read ACLs. | `a53f714c7adbcebd81bf08daa8c16557f073cd9a1c990f0324c314f07b9396de` |
| `phase_13b_foreign_key_indexes.sql` | Retained as a later incremental migration | I1 unchanged; all 16 exact index targets in B1. | `3f42636fcaf2333d50fe479bce1bbd695f88b17b515754fcaa5965ca8459ee3f` |
| `phase_15a_authorization_security.sql` | Retained as a later incremental migration | I2 unchanged; three new functions absent at B1; S1 reconciles all final grants. | `dc3fc950422c9ad4025d82b4f6492333a17becb953965d27fec7392ae8b56bbb` |
| `phase_15b_consumer_billing_integrity.sql` | Retained as a later incremental migration | I3 unchanged; billing schema retained without provider operations. | `1d4f357d444a0fdbce2f4f84d6f7db0d44be7c93e87d10c356beb95364266c1f` |
| `phase_15c1_billing_state_corrections.sql` | Retained as a later incremental migration | I4 unchanged; source signature replacement and synthetic event rewrites tested. | `0f6b53e234d4793ac7b1d37295d86ef68131cabf6b51440cb8d77392af2d120f` |
| `phase_15c2_consumer_reversal_policy.sql` | Retained as a later incremental migration | I5 unchanged; reversals/audit/review/computed coverage retained. | `fab2d4bf6ed077fb2d5caa09948fb061b04ac6c2bd05696a607899387915ea7c` |
| `phase_16b_core_mvp.sql` | Retained as a later incremental migration | I6 unchanged; no duplicate quota/snapshot/target definitions in B1. | `a706aa4ca4360afd99e212957b6b446d7425a92d7c9622991cd7722922afc8c1` |
| `phase_4a_identity_bridge.sql` | Represented by B1 | Modern identity incl primary_goal, text preferences and timestamp/Auth attachments; latest body from 11. | `1cd937dfd35a0ac94f0b09b9a00b54f807516f33d6eacb540defd5d72e56dc58` |
| `phase_4b_exercise_domain.sql` | Replaced by a reviewed contract | Modern variation/metadata/junctions plus three source-002 metadata fields; no real seed identities or old branch. | `ee32d56dd736283e71c8f0e67e9a662925de2972823d6cbe94edcceaa0ffde3a` |
| `phase_4d_progress_analytics.sql` | Represented by B1 | Date-based snapshots/statistics/achievements; app recorded_at query must change later. | `6d34f0965843c291e1af87e1556b78b97c7f6f9bdec2b89098e5dd8216deffb6` |
| `phase_4e_intelligence.sql` | Represented by B1 | Context/recovery/goals/recommendations storage; secure access classes supersede historical writes. | `fdef7c5078b3fae516e9e72f42c43bf8f5b8f67b933e4584d000d7c38760870f` |
| `phase_4f_ai_runtime.sql` | Replaced by a reviewed contract | Conversation/message/audit objects, server-authoritative writes and parent/scope validation. | `21a417eedd31b479df76b9cdd5da38a05aea54637d6b11c701df6399364b88ec` |
| `phase_7a_billing.sql` | Represented by B1 | Four consumer billing tables and enums retained; no historical subscriptions copied; trial/free semantics not payment gate. | `86669dc17dc7b2785d246bb1d392fd2a43f6c93c081a53df11b9100abdb56ddf` |
| `phase_7b_trial_foundation.sql` | Represented by B1 | Trial/provider columns/unique IDs/checks; latest signup body 11; no provider operation. | `9eac8afd22023d17f17f6eea094b4e0e4108d6b1e86f02e11d354095fd13aec0` |
| `phase_8b_organization_staff_foundation.sql` | Replaced by a reviewed contract | Org owner/member schema; active-role authorization; no roster backfill overwriting roles or recursive mutation policy. | `e04751e671f165732a9ed485dbb92909df63e7e4f93f15f35a18ba1bb9c93232` |
| `phase_8d_member_management.sql` | Represented by B1 | Profile FK and directory indexes; parent Auth profiles required. | `7a1767ee48c489d51f6b4f68e9e869fccb0756e573da709dbf338402a343e95e` |
| `phase_8f_trainer_assignments.sql` | Replaced by a reviewed contract | Assignment storage/unique active member; active-role and same-org authorization. | `2985a5c4eb8ececf59855c8a845e8b95a7b6d1fdcc6ca5246b55c6adb9562c95` |
| `phase_8h_organization_billing.sql` | Replaced by a reviewed contract | Financial storage retained, source configuration types/prices; owner/admin boundaries finalized by I2/S1. Outbound billing blocked. | `8b580737a2a347203a4c414bf9632df2bfd5aaf098698acdd39eb8f4aa11880a` |
| `phase_8i_1_recipient_read_state.sql` | Replaced by a reviewed contract | Per-recipient key/read storage plus eligibility/parent-org consistency correction. | `5a96619162d7f2e6539e6b0df012d412e220415d61cc078d8098660e01d9af8d` |
| `phase_8i_organization_notifications.sql` | Replaced by a reviewed contract | Notification/dedup storage with active recipient/role and restricted mutation. | `69d84f02b076f326d0c069fa9ddbbb20322bb478b9a8501e48af20c601a94a0e` |
| `phase_8j_b2b_trinetra.sql` | Replaced by a reviewed contract | Consumer/advisor scope columns/indexes; no old user-metadata/staff authorization; I2/S1 final policies. | `3700b4859639a868bd6f1dd212f5d9c2feeee0521d4ceff44f43e3f5eae95cd6` |
| `phase_9a_rls_recursion_fix.sql` | Replaced by a reviewed contract | Owned pinned helper/bypass gate retained, active status added; old broad management mutation policy excluded. | `5d939b33ca6e9ed8adf7a80b8ed811ecc4887101940dab62ef64efbe55d8ee30` |
| `phase_9b_legacy_identity_bridge.sql` | Replaced by a reviewed contract | Map/water schema/sequence/trigger contracts only, with contradiction correction; no record-specific seed/count assertion. | `301cbcab819a5fee42702d4e64d9fa0dd2c9f0398a136a3e9d8e332f9a280330` |

### Supplemental SQL (13)

| Filename | Disposition | Mapping and exclusions | Source SHA-256 |
| --- | --- | --- | --- |
| `legacy/migrations/002_create_fitness_profiles.sql` | Historical alternative excluded | Root integer fitness contract selected; no duplicate CREATE/column merge. | `0dd094c2ebb1cb55396282ddafe6a1e2260ee5682c82b5bdb785faed392e1a64` |
| `legacy/migrations/003_create_ai_plan_tables.sql` | Represented by B1 | Four unique plan/meal compatibility tables retained; duplicate user_progress uses root plus legacy 008. | `469d1c6339cf7269451ace45c40e453d59bf9a92b62fa7fc17781e7c595be71e` |
| `legacy/migrations/003_create_workout_tables.sql` | Historical alternative excluded | Root integer plans/logs chosen; no duplicate definition merge. | `16d5ab93adaab0a7ae569032def29d7791d0bef0f2d606e22394b513335cb11b` |
| `legacy/migrations/004_create_activity_tables.sql` | Represented by B1 | Two private integer activity tables and index. | `f2d716112e697329d23644440831ebdaec87a885027602637e02ad2420436efc` |
| `legacy/migrations/004_create_progress_dashboard.sql` | Historical alternative excluded | Root progress_logs and user_stats chosen; avoids competing PKs. | `fb5ff1225390547044a24122c9977fdaf6045647c3d4688cc456539fb4d4e0c4` |
| `legacy/migrations/005_create_water_tables.sql` | Represented by B1 | Integer water/log/goal/progress storage and sequences, adapted by reviewed 9B contract. | `cf2094c7191ab0de77a66269927f857f84e6f73d88a28baa8056e8cb735a0ca7` |
| `legacy/migrations/005_nutrition_system.sql` | Historical alternative excluded | Root integer per-food nutrition/meal definitions chosen; modern 10A remains separate. | `417e021d6a58d3a6c1360fbe8d05503f1bad2a8c93800e924641c22e6ae0dc2f` |
| `legacy/migrations/006_workout_tracker_redesign.sql` | Historical alternative excluded | Root already supplies selected integer tracker fields; no old UUID execution assumption. | `53133cd1b2dc52a3a0780ac859e89f82a1fe4e3df6330b6d7203926c7c0f4efa` |
| `legacy/migrations/007_create_progress_tables.sql` | Represented by B1 | Private weekly_progress/daily_fitness_stats compatibility storage. | `2a476d705ad176687950ee91555d9c15dbb70608dd00dd92c55f592b71482317` |
| `legacy/migrations/008_add_macros_to_user_progress.sql` | Represented by B1 | Three NUMERIC(7,2) accumulators and private ai_chat_logs/indexes. | `e722ac78471aa14336bbd40f1d41635772278ceed130381590a1c31210b75a29` |
| `schema.sql` | Historical alternative excluded | MySQL-only syntax and duplicate integer base; no PostgreSQL translation silently inferred. | `f81032abdec017a75b70ce7db46409c8bd9c99ff27eca57692f922ac04437560` |
| `schema-postgres.sql` | Replaced by a reviewed contract | 27 integer storage contracts retained, secure L/LA classes and later helpers; no allowed-user seeds or current Auth authority. | `915f4324eaa482cec2f6b6cced8d7886062e0a6c81c908e7071ba5f5cde2ab38` |
| `v2_additive_migration.sql` | Historical alternative excluded | Colliding UUID day/indirect sets and aggregate nutrition; programme schema sourced explicitly from 003. | `26a05985d02dd5b5071e2f3832a2f833994c2780fff8b9defdff68ddd9fc6573` |

No source is silently dropped or treated as applied. Pending *design decisions* U1–U10 are separate from classification of existing source files: user_memberships has no source to classify, and new S1/S2 work has no file/hash yet. Historical alternatives remain physically untouched.

## Appendix E — Exact incremental index manifest

Index owner follows its table (postgres). No independent user ACL; ordinary index DDL only. PK/UNIQUE constraints listed in table definitions additionally create indexes. Same-name/different-definition drift aborts application.

| Source | Index | Table | Uniqueness / definition |
| --- | --- | --- | --- |
| `phase_13b_foreign_key_indexes.sql` | `idx_ai_messages_conversation_id` | `public.ai_messages` | `(conversation_id, created_at ASC)` |
| `phase_13b_foreign_key_indexes.sql` | `idx_ai_tool_executions_conversation_id` | `public.ai_tool_executions` | `(conversation_id)` |
| `phase_13b_foreign_key_indexes.sql` | `idx_organization_locations_organization_id` | `public.organization_locations` | `(organization_id)` |
| `phase_13b_foreign_key_indexes.sql` | `idx_organization_roles_organization_id` | `public.organization_roles` | `(organization_id)` |
| `phase_13b_foreign_key_indexes.sql` | `idx_org_audit_logs_org_created` | `public.organization_audit_logs` | `(organization_id, created_at DESC)` |
| `phase_13b_foreign_key_indexes.sql` | `idx_trainer_assignments_member_user_id` | `public.trainer_member_assignments` | `(member_user_id)` |
| `phase_13b_foreign_key_indexes.sql` | `idx_trainer_assignments_trainer_user_id` | `public.trainer_member_assignments` | `(trainer_user_id)` |
| `phase_13b_foreign_key_indexes.sql` | `idx_attendance_logs_location_id` | `public.attendance_logs` | `(location_id) WHERE location_id IS NOT NULL` |
| `phase_13b_foreign_key_indexes.sql` | `idx_org_members_location_id` | `public.organization_members` | `(location_id) WHERE location_id IS NOT NULL` |
| `phase_13b_foreign_key_indexes.sql` | `idx_org_staff_location_id` | `public.organization_staff` | `(location_id) WHERE location_id IS NOT NULL` |
| `phase_13b_foreign_key_indexes.sql` | `idx_ai_tool_executions_user_id` | `public.ai_tool_executions` | `(user_id)` |
| `phase_13b_foreign_key_indexes.sql` | `idx_ai_agent_memories_organization_id` | `public.ai_agent_memories` | `(organization_id)` |
| `phase_13b_foreign_key_indexes.sql` | `idx_v2_workout_sessions_plan_id` | `public.v2_workout_sessions` | `(plan_id) WHERE plan_id IS NOT NULL` |
| `phase_13b_foreign_key_indexes.sql` | `idx_invoices_subscription_id` | `public.invoices` | `(subscription_id) WHERE subscription_id IS NOT NULL` |
| `phase_13b_foreign_key_indexes.sql` | `idx_org_invoices_subscription_id` | `public.organization_invoices` | `(subscription_id) WHERE subscription_id IS NOT NULL` |
| `phase_13b_foreign_key_indexes.sql` | `idx_org_subs_plan_id` | `public.organization_subscriptions` | `(plan_id) WHERE plan_id IS NOT NULL` |
| `phase_15b_consumer_billing_integrity.sql` | `consumer_checkouts_one_open_per_user` | `public.consumer_checkouts` | UNIQUE `(user_id) WHERE state IN ('creating', 'open')` |
| `phase_15b_consumer_billing_integrity.sql` | `consumer_checkouts_user_id_idx` | `public.consumer_checkouts` | `(user_id)` |
| `phase_15c1_billing_state_corrections.sql` | `payment_events_reversal_review_idx` | `public.payment_events` | `(created_at, event_id) WHERE status = 'REVIEW_REQUIRED'` |
| `phase_15c2_consumer_reversal_policy.sql` | `consumer_processed_refunds_payment_idx` | `public.consumer_processed_refunds` | `(payment_id)` |
| `phase_15c2_consumer_reversal_policy.sql` | `consumer_payment_disputes_payment_idx` | `public.consumer_payment_disputes` | `(payment_id)` |
| `phase_15c2_consumer_reversal_policy.sql` | `consumer_reversal_review_audit_event_idx` | `public.consumer_reversal_review_audit` | `(event_id)` |
| `phase_15c2_consumer_reversal_policy.sql` | `consumer_verified_invoices_user_idx` | `public.invoices` | `(user_id, billing_period_end) WHERE razorpay_invoice_id IS NOT NULL` |
| `phase_16b_core_mvp.sql` | `idx_water_logs_profile_created` | `public.water_logs` | `(profile_id, created_at)` |
| `phase_16b_core_mvp.sql` | `idx_workout_sessions_completed_history` | `public.v2_workout_sessions` | `(user_id, completed_at) WHERE state = 'completed'` |

B1 omits 010's conditional idx_workout_sessions_user_time: the selected integer legacy table has start_time/status, not started_at/state. It is not a missing unconditional migration prerequisite. Current V2 session indexes remain explicit in Appendix A and I1/I6.

## Final design decision (before preservation reread)

**NO-GO for complete B1 SQL authoring until U1/U2/U3 and the reviewer checklist are resolved.** The source-backed main consumer and historical compatibility shapes are mapped, but a coherent full retained-API contract cannot be claimed while admin membership storage/types, programme lifecycle and consumer memory remain unresolved. Do not create stubs, hybrid IDs or fake successful views to bypass these gaps.

A separately authorized next phase may close those design decisions and then author only the approved new canonical B1/S1/S2 and isolated executor artifacts. This report itself authorizes neither authoring nor execution. Docker stays stopped; production/shared data, provider operations, existing migrations/backups/runners/source/environment and all prior evidence remain unchanged.

## Final preservation verification

| Measurement | Before | After |
| --- | --- | --- |
| Physical repository files (ignored files included, .git internals excluded) | 51,937 | 51,938 |
| Preservation-set files (tracked/nonignored untracked plus two private environment files) | 1,193 | 1,194 including this report |
| Original preservation-set content | 1,193 path/content fingerprints | All 1,193 unchanged by SHA-256 aggregate comparison |
| Tracked files | 1,111 | 1,111 |
| Modified tracked files | 144 | 144; original paths/status unchanged |
| Nonignored untracked files | 80 | 81; only this report added |
| Expanded porcelain entries | 224 | 225; all original entries retained |
| Canonical SQL | 37 captured | 37/37 identical |
| Supplemental SQL | 13 captured | 13/13 identical |
| Ignored backup SQL | 9 captured | 9/9 identical |
| Migration runners | 2 captured | 2/2 identical |
| Docker Desktop/backend/dockerd processes | 0 observed | 0 observed; no startup action |

The new report is excluded from the original-content comparison. Individual environment contents/hashes were not printed. Ignored dependencies/build trees were counted, not exhaustively content-hashed; ignored backup SQL and the legacy runner were individually hashed. Earlier reports, Phase 16A/16B evidence and all tracked/nonignored changes are within the preserved original set.

Static document checks verified 103 distinct B1 table entries, eleven selected B1 functions, seven used enums, all fifty source dispositions and valid 64-character source digest rows. These checks do not validate SQL syntax, database behavior, RLS effectiveness, provider behavior or native Supabase compatibility. No executable migration, config, runner, source, dependency or environment file was written.

### Additional ignored evidence and runner fingerprints

The fifty migration/source fingerprints appear in Appendix D. These additional eleven artifacts complete the preservation manifest; before and final hashes match.

| File | SHA-256 before and after |
| --- | --- |
| `scratch/backups/striva_staging_baseline_25_auth.sql` | `75571544be589c99960ab622115ccd6ff98af68d7649c7eb43ae6816b1cf381c` |
| `scratch/backups/striva_staging_baseline_25_data.sql` | `706f57b5bfc7c2bd351209e301b488d00b2262805fc216dd5b909fa70d3686a5` |
| `scratch/backups/striva_staging_baseline_25_schema.sql` | `c3453c263596db44959715a55e40b856adc831eb3955f376bf5efb4930b78f14` |
| `scratch/backups/striva_staging_baseline_26_auth.sql` | `405b34ee5face3a113958417b05f0bdfac1f0a0812e94ca110f55da21c7e91df` |
| `scratch/backups/striva_staging_baseline_26_data.sql` | `48047912c9c61daee163960b4a8d877574da5dac2faf0a733892a4f27df08347` |
| `scratch/backups/striva_staging_baseline_26_schema.sql` | `de41041ebf640e24752986e672d6819ac804d2979cae4e951267f1c3a0e28a24` |
| `scratch/backups/striva_staging_baseline_28_auth.sql` | `7406da6c99a46bdfbba6f4d45df0886b796103a9c31d5332622dd6460436917b` |
| `scratch/backups/striva_staging_baseline_28_data.sql` | `8fd6f2e3a1aaf4f18b81bd1212f6bc9766e4ef429a25ed6d775adbac4d33e679` |
| `scratch/backups/striva_staging_baseline_28_schema.sql` | `e48aec899d02fc64affe42fd41c4a35c6faf48f614597e919c5f005554b376ca` |
| `backend/scripts/apply_staging_migrations.js` | `99380d09aadbeccf9335bc6188f0da6f8beecc8328b9fd4d714029e7adf5b3d1` |
| `legacy/migrations/run_migration.js` | `47a8820fcb54db60338be1754b6575134f953ba1e3f437ec4ccdceb9bc752b4f` |

**Final decision: NO-GO for complete B1 SQL authoring pending the unresolved design decisions and reviewer approval.** Recommended next phase is offline closure of the retained admin/programme/memory contracts and approval of bounded canonical SQL/executor authoring scope. Docker remains stopped. No native setup, migration execution, production action or release is authorized or claimed.



## 12. Current-source revalidation addendum

Date: 19 November 2026 (Asia/Calcutta). This report already existed at the start of this pass. Its preceding contents have been preserved; the earlier preservation tables describe that earlier preparation, not the measurements for this pass. This addendum records current static checks and makes the minimum security review gates explicit. It does not approve the proposed contracts or close findings without native evidence.

### 12.1 Inventory and provenance checks

| Static check | Observed result | Limit of evidence |
| --- | --- | --- |
| Canonical source coverage | 37 current SQL files, each mapped exactly once in Appendix D; all 37 recorded SHA-256 values match current files. | A checksum establishes source identity, not successful execution. |
| Supplemental coverage | 13 current SQL files, each mapped exactly once; all 13 recorded SHA-256 values match. | No source was imported into a database or restored. |
| Disposition totals | 14 represented by B1; 12 historical alternatives excluded; 18 replaced by a reviewed contract; 6 retained as later increments. Total 50. | The word reviewed describes this design proposal; reviewer approval remains outstanding. |
| B1 table specification | 103 distinct table sections; every section supplies checkpoint/access class, selected source, columns, keys, indexes, triggers, dependencies and acceptance. | Structural completeness of the report does not resolve U1-U10 or prove policy correctness. |
| Function/type inventory | 11 B1 function sections and 7 used enum entries. Literal backend/legacy source paths in the report resolve. | Owners, effective privileges and overload behavior still need a native catalog. |
| Foreign-key inventory closure | Public-table FK targets extracted from Appendix A are represented in the B1 table inventory; native auth.users is separately specified by B0. | This is a textual inventory check, not SQL parsing, FK validation or a dependency-order proof. |
| Phase 16C authorization IDs | All A1-A8 IDs from the release-readiness authorization matrix appear in section 6. Other migration, reliability, financial and operational findings remain mapped in sections 6-9. | An entry in the disposition matrix is not remediation evidence. |

### 12.2 Retained API evidence reconfirmed

The app mounts workout discovery at /api/v1/workouts and programme administration at /api/v1/admin/workouts. WorkoutProgramRepository still embeds program_versions through an inner join and filters published versions. Its publication update matches both IDs but does not check the affected-row count. WorkoutProgramService.createProgram inserts only the programme; it creates no version or descendant tree. The six planning definitions come from 003_workout_engine.sql, while its incompatible execution definitions remain excluded. A current search of all three backup schema artifacts found no creation definition for those six planning tables or user_memberships. The backup omission does not justify removing a retained route.

For U2, review must settle these observable outcomes before approving the publication guard: whether an empty or incomplete version is publishable; the missing/mismatched-ID error contract; whether published versions may be unpublished, archived or superseded; whether programme title/description count as immutable published content; and whether catalogue deletion is allowed when published content references an exercise. These are decisions to resolve, not successful schema behavior inferred from comments. Exercise RESTRICT relationships and published-subtree preservation must agree with the selected policy.

AdminRepository.assignPlan still upserts user_memberships on user_id with a UUID user/plan DTO and assigned_at; missing-table errors can be returned as success. Its membership-plan list reads the integer compatibility table while AdminSchemas expects UUID plan IDs. U1 therefore remains a genuine retained-API gap. Neither a fabricated UUID view nor the preserved integer memberships table resolves that mismatch by itself.

MemoryEngine still targets the four-column conflict key on ai_agent_memories. MemoryRetriever adds an organization filter only when a nonempty organization is supplied. The source table requires an organization, while the consumer call needs a distinct consumer scope. U3 remains unresolved: allowing NULL alone would not make ordinary unique-key upsert semantics or scope filtering correct. The separate ai_memory domain must not be silently substituted for agent memory. AIUsageRepository writes ai_usage_analytics; the AGENTS ai_usage naming discrepancy remains U9.

ProgressRepository still orders snapshot/history reads by recorded_at, while the selected snapshot schema supplies snapshot_date and created_at. This remains a required later application correction. No compatibility column or fake successful response was added.

### 12.3 Minimum security matrix with separate test and acceptance fields

This supplements section 6. Tests below are requirements for a later authorized environment; none was run here. B1 means the proposed fresh disposable checkpoint, never permission to rewrite an existing database. S1 means a separately authored additive correction after the unchanged incremental chain. Current source policies remain physically untouched.

| Finding ID | Affected object or policy | Current source behavior | Required secure behavior | Correction location | Required test | Acceptance criterion |
| --- | --- | --- | --- | --- | --- | --- |
| A1 | is_org_member, is_org_manager and dependent/inline organization policies | Phase 11/9A helpers do not consistently require active membership. | Exact-org active membership and permitted role, or explicit organization ownership; no client/GUC tenant authority. | Corrected B1 helpers/policies; S1 final policy audit after I2. | Deactivate each role, then repeat direct JWT reads and management operations; include owner without membership and foreign org. | Deactivated/foreign users gain no membership-derived access; legitimate owner access and recursion-safe evaluation succeed. |
| A2 | exercise_sets_session_scope | Phase 10B ALL policy permits an org peer through USING, including DELETE despite owner-only WITH CHECK. | No peer deletion; personal workout reads limited to owner; explicit authorized staff DTOs remain service-mediated. | B1 W grants/policies; S1 final grant/policy reconciliation. | Direct peer/inactive/foreign SELECT and DELETE; own reads; service-mediated authorized staff read. | Zero foreign rows disclosed or deleted; authorized owner and staff workflows remain usable. |
| A3/A4 | v2_workout_sessions, exercise_sets and completeSet PATCH path | Direct DML bypasses completion/slot/snapshot rules; PATCH lacks parent locking and closed-state enforcement. | One transactional invariant boundary, including service writes, valid retries and closed-history preservation. | B1 browser mutation denial; additive S1 guards plus separately scoped application correction. | Race PATCH/log/complete; duplicate slot and precision retry; direct forged completion/snapshot; closed-row update/delete. | Atomic rejection without changed history or duplicate slots; approved RPC retries remain deterministic. |
| D2 | v2_workout_sessions.plan_id and workout ownership/scope references | A simple plan FK proves existence, not common owner or organization. | Every attached plan/session pair has the approved common owner/scope; reassignment cannot evade checks. | S1 relational guards, specified against the B1 column contract. | Insert/update foreign-user and cross-org references through service and JWT paths; valid same-owner case. | Foreign references fail without side effects; valid same-owner relations persist. |
| A5 | water_logs, legacy_user_id_map, sync_water_logs_compatibility | Phase 9B fills missing identities but accepts conflicting supplied pairs; RLS uses OR identity access. | Resolve one consistent owner; browser cannot choose legacy identity; reject contradictions and preserve unmapped historical rows. | Corrected B1 H trigger/policies/column grants; S1 verifies no later widening. | Two mapped users and an unmapped UUID; reversed/conflicting pairs, ownership changes and inconsistent amounts. | No contamination or access through a second identity; consistent UUID writes and authorized compatibility fills succeed. |
| D1 | All adopted SECURITY DEFINER functions and replacements | Ownership follows creator or prior owner; pinned paths/revokes do not establish effective owner/inheritance by themselves. | Existing native privileged owner, pinned path, qualified dependencies and explicit minimum ACLs; no browser ownership. | B0/B1 ownership/default-ACL specification and S1 post-increment audit. | Inspect pg_proc, owners, proconfig, ACLs, native inheritance/BYPASSRLS and FORCE RLS; attempt untrusted-schema shadowing and forbidden execution. | No unexpected owner, executable overload, inherited access or path-dependent privilege escalation. |
| A7/D3 | handle_new_user and auth.users trigger | Earlier identity/trial migrations attach the trigger; Phase 11 replaces its body without attaching it; public schema dumps omit the Auth attachment. | Exactly one native AFTER INSERT attachment using the selected final signup body; atomic personal/subscription provisioning. | Explicit B1 attachment; I6 existing-user repair remains separate. | Real local signup, duplicate-trigger catalog check, email collision/null cases, each missing personal row on existing UUID. | Exactly one complete signup transaction; explicit failure rolls back; existing UUID/values preserved; missing subscription is not falsely claimed repaired by I6. |
| D4 | Platform roles, organization membership/invitations, legacy admin helpers and programme writes | Several historical policies use broad role assumptions; service clients bypass RLS and require server authorization. | Fresh server-managed platform metadata and verified active org roles; legacy admin/email rows and user-editable metadata confer no platform authority. | B1 access classes; I2 reviewed policies/helpers; S1 final ACL audit and application checks. | Forged user metadata, tenant selector, stale/demoted admin, ordinary programme author and manager promotion attempts. | No self-escalation or unauthorized catalogue/financial mutation; permitted role-specific operations succeed. |
| D5 | ai_consumer_quotas and consume_consumer_ai_quota | I6 uses a caller-supplied UUID behind service-only table/RPC grants. | Only trusted service execution with server-derived verified UUID; source cap/window preserved. | I6 unchanged; S1 audits all overloads, table ACLs and owner. | anon/authenticated guessed UUID RPC/table attempts; two-instance concurrent service requests and restart. | Browser access denied, no cross-account consumption, at most 100 accepted requests per anchored source window. |
| D6 | Schema/table/column/sequence/function/default ACLs and PostgREST | Historical artifacts/defaults may widen access; migration replacement does not automatically remove every prior ACL. | Explicit per-creator defaults and per-object least privileges, unexposed private ledger, no PUBLIC function execution by accident. | B0/B1 ACL manifest and S1 complete effective-grant audit after all increments. | Native anon/user/service REST and RPC requests; inherited and column grants; nutrition invoker view; schema-cache/embedding inspection. | Every unauthorized operation denied even when a permissive policy exists; intended reads/RPCs work with native role switching. |
| A6 | ai_usage_analytics and ai_messages | Phase 12B allows own usage INSERT if grants permit; I2 grants message payload UPDATE columns. | Authoritative accounting and assistant/tool messages are server-written; legitimate reads and backend rename/delete remain. | B1 U/A classes; S1 removes I2 message mutation grants and historical write policies. | Direct usage forgery and assistant/tool impersonation; verified service accounting with measured/unknown usage. | Forgery denied; actual usage/model/latency/tool status persists without fabricated counts. |
| M3 | Incremental execution and applied ledger | Current staging list omits required increments; nested transaction boundaries can defeat lock/ledger atomicity. | One transaction owner with hash-pinned artifacts and atomic DDL/applied record; reconcile uncertain commit read-only. | Separately reviewed executor/ledger design in section 8; current runners unchanged. | Interrupt before commit, lose commit acknowledgement, retry and introduce checksum/catalog drift. | No false applied rows or partial acceptance; committed work recognized; drift aborts without ledger fabrication. |

No P0 has been accepted. Outstanding programme lifecycle, admin storage and consumer-memory decisions continue to block a complete baseline contract. Frontend/compiler, webhook, distributed cost, mobile and financial obligations in section 6.1 remain open independently of database design.

### 12.4 Current-pass preservation verification

The initial fingerprint manifest covers 1,204 existing files, including this pre-existing report, all tracked/nonignored files, both environment files, all nine ignored SQL backup artifacts and both runners. Environment contents and digests were not displayed. Docker Desktop/backend/dockerd process count was zero at the initial check; no startup command was issued.

| Current-pass measurement | Result |
| --- | --- |
| Existing non-report files | 1,203 / 1,203 SHA-256 fingerprints unchanged; zero missing files. |
| Existing report contents | Original byte prefix preserved exactly; only this addendum appended. |
| New nonignored repository files | Zero. The requested report already existed. |
| Expanded Git status | Identical path/status list before and after; all pre-existing working-tree changes preserved. |
| Protected source artifacts | All 37 canonical SQL files, 13 supplemental SQL files, 9 ignored SQL backups and 2 runners unchanged. |
| Environment and application files | Unchanged within the captured preservation set; no values disclosed. |
| Docker process check | Zero Docker Desktop/backend/dockerd processes at initial and final checks. No Docker, WSL, Supabase, PostgreSQL or application startup was requested or performed. |
| Verification boundary | Static hashing, report structure, file searches and targeted source reads only. No database connection, SQL execution, generated executable migration, build/test run, dependency change, commit or push. |

**Final current-source decision: NO-GO. B1 is not yet sufficiently specified to begin a complete, separately authorized SQL-authoring phase.** Resolve U1 retained admin membership storage/API types, U2 programme publication/lifecycle behavior and U3 consumer memory scope/upsert semantics; then approve the security/ownership/grant manifest, remaining decisions and reviewer checklist. Native image details and Docker readiness remain independent later environment gates. This report is the deliverable; stop here without authoring B1 SQL or changing any other repository file.
