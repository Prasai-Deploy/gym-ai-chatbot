# STRIVA V2 — Phase 16D-1.2: Product contract decision closure

Date: 19 November 2026 (Asia/Calcutta). Scope: offline source inspection and this decision report only.

## 1. Executive verdict

**Only bounded sections are ready to submit for separate SQL-authoring approval. The complete B1/S1/S2 package is not yet approved or ready for unrestricted authoring.** This report supplies concrete recommended contracts for U1–U3 and decisions for U4–U10. It separates those product recommendations from implementation design, native acceptance evidence and owner approval. A recommendation being fully specified does not mean the owner has adopted it or that the application already implements it.

The recommended choices are:

- **U1:** retain the admin endpoint and its UUID request, using a separate, global, nonbilling administrative assignment domain. Preserve integer memberships and plans as historical compatibility structures. Do not synthesize integer users or return success after failed persistence.
- **U2:** create a programme and its first draft version atomically; require a complete hierarchy before publication; freeze published content; supersede it by publishing a higher version. Keep all three mounted programme routes.
- **U3:** preserve both memory domains. Give agent memory explicit consumer/organization scopes, a null-aware full unique key compatible with the existing four-column upsert target, and mandatory scope filters on every operation.
- Keep quota deletion fail-closed, retain historical financial records, define explicit cascade/closed-history exceptions, fix catalogue junction transactions and request-client binding, and keep unknown provider usage unknown.

The remaining complete-package gates are **adoption of the new administrative domain and lifecycle defaults, approval of the active-versus-compatibility object manifest, explicit adoption of the accounting-name transition required by AGENTS.md, and a reviewed enforcement/executor specification**. None requires starting Docker or contacting a database in this phase. Native image pinning, effective catalog evidence, runtime tests and provider obligations remain later gates; they are not fabricated as completed evidence.

### 1.1 Authority and checkpoints

The user's established product decisions are authoritative: free consumer access, preserved existing UUIDs/data, disabled consumer payment enforcement, preserved billing history, independently authorized organization/owner operations, and retained application APIs. All other choices below are **recommended decisions for review**, not newly granted permissions.

Use [Phase 16D-1.1](PHASE-16D-1.1-CANONICAL-BASELINE-DESIGN.md) for the source-derived column inventory and [Phase 16D-1](PHASE-16D-1-MIGRATION-BASELINE-RECONCILIATION.md) for provenance and branch conflicts. This report adds decisions; it does not rewrite either report or pretend its changes already exist in a schema.

| Checkpoint | Meaning in this report |
| --- | --- |
| B0 | Native Supabase platform and roles; no substitute Auth tables or fake roles. |
| B1 | Reviewed pre-increment application baseline. The earlier 103-table proposal is audited individually in section 6; its final inclusion manifest still needs approval. |
| I1–I6 | Preserve the original 13B → 15A → 15B → 15C1 → 15C2 → 16B source chain. Do not precreate its new objects or edit its transaction boundaries on disk. |
| S1 | Additive authorization, ownership, invariant, ACL and cascade enforcement after I6. No application traffic is accepted before S1. |
| S2 | Additive/admin/memory/accounting contract reconciliation plus the separately approved application changes. The two new U1 tables belong here by recommendation; they are not implied historical B1 objects. |

This is a disposable-lab design. It is not an existing-database conversion plan. Any production work must separately inventory real records, preserve identities and financial history, and approve a data-aware forward migration and recovery plan.

### 1.2 Evidence and confidence

Inspected the actual app mounts, admin/workout/exercise/identity/intelligence/AI routes, repositories, services, validators, owner/trainer DTOs, database-client wiring, selected canonical and legacy definitions, and the prior design/security reports. A textual search is supporting evidence, not a proof of complete reachability. Embedded PostgREST relationships, dynamic deletion arrays and SQL routine dependencies are counted explicitly below; a raw name match alone is not called a mounted consumer.

All 50 source hashes in the prior provenance map match the current files: 37 canonical and 13 supplemental. This establishes source identity only. No module was imported or executed. No database, application, build, test runner, provider or native Supabase behavior was exercised.

## 2. U1 — Retained admin membership assignment

### 2.1 Current behavior and alternatives

`AdminRepository.assignPlan` upserts `user_memberships` with UUID `user_id`, UUID `plan_id`, and `assigned_at`, on conflict with `user_id`. No selected source defines that table. Missing-table errors may become `ok(undefined)` and the controller then returns “Plan assigned successfully.” The repository's plan listing reads integer `membership_plans`, while `AdminSchemas.MembershipPlanSchema` expects UUID IDs and a description field absent from that source table.

`POST /api/v1/admin/assign-plan` currently requires a verified Platform Super Admin and has no organization selector. It does not pass the acting principal into the service/repository. The GET plan aliases use authentication, tenant resolution and admin authorization. `src/api/adminApi.ts` and `useAssignPlan` still consume the endpoint. Neither the route nor its error handling can be discarded to reduce the baseline.

The old `memberships` contract uses integer users, integer plans, DATE admission/expiry, an integer legacy admin FK and statuses active/expired/due_soon. It is not a native-UUID assignment contract. Trainer assignments use `trainerUserId`/`memberUserId`, an explicit verified organization and active-role checks. They represent a different relationship; assigning a membership plan must not create a trainer assignment, org membership, platform role or payment entitlement.

| Alternative | Preservation and implementation consequences | Decision |
| --- | --- | --- |
| A. Separate UUID administrative domain | Works for every native Auth/profile UUID without legacy mapping. Requires a real UUID plan catalogue and assignment lifecycle, new audited persistence, API mapping and explicit import crosswalk for any later adopted legacy plans. Existing financial/integer rows remain unchanged. | **Recommend A**, with the bounded semantics below. This is a proposed domain, not evidence of existing tables. |
| B. Align API/application with existing integer structures | Could accept integer plan IDs and resolve users through verified legacy_user_id_map, resolve a separate integer admin identity and translate DATE/status fields. Unmapped native users could not be assigned without creating legacy users; no trusted mapping for a modern administrator to admins exists. It changes the advertised UUID plan contract and still needs provenance/audit work. | Reject as the general retained MVP contract. It remains a possible explicitly scoped historical management adapter; never auto-create mappings or cast UUIDs to integers. |

### 2.2 Why two new storage objects are necessary

The existing endpoint promises durable assignment and UUID plan identity. Neither `memberships` nor `membership_plans` supplies that identity model; `user_memberships` is absent. The minimum coherent modern domain is therefore **one UUID catalogue plus one assignment-episode table**. Reusing workout programmes, trainer relationships or billing subscriptions would conflate different authorization and lifecycle rules.

Proposed canonical names for S2 are `public.membership_assignment_plans` and `public.user_memberships`. Names and fields here are design proposals requiring authoring approval. No table is created in this phase. No placeholder definition belongs in B1 merely to make the current call succeed.

| Object | Recommended complete storage contract |
| --- | --- |
| membership_assignment_plans | `id UUID` PK; `name TEXT` required/nonblank; `description TEXT` nullable; `duration_days INTEGER` required/positive; `price NUMERIC(10,2)` required/nonnegative, default zero, informational only; `is_active BOOLEAN` required/default true; `created_at/updated_at TIMESTAMPTZ` required/server time; optional `legacy_plan_id INTEGER` unique FK to preserved membership_plans, RESTRICT deletion. No implicit migration/copy of legacy rows. No currency/charge/receipt is inferred from this informational price. |
| user_memberships | `id UUID` PK; `user_id UUID` required FK to profiles, RESTRICT deletion; `plan_id UUID` required FK to membership_assignment_plans, RESTRICT deletion; `assigned_by UUID` nullable FK to native auth.users, SET NULL on actor removal; `assigned_by_subject UUID` required immutable audit copy of that verified actor; `status TEXT` required: active, expired, revoked or superseded; `assigned_at/started_at/expires_at TIMESTAMPTZ` required; `ended_at TIMESTAMPTZ` nullable; `ended_by UUID` nullable native Auth FK/SET NULL, `ended_by_subject UUID` nullable immutable actor copy; `end_reason TEXT` nullable; `superseded_by UUID` nullable self FK/RESTRICT; `plan_name_snapshot TEXT`, `duration_days_snapshot INTEGER` positive and `price_snapshot NUMERIC(10,2)` nonnegative required; `created_at/updated_at TIMESTAMPTZ` required. Audit subject copies are UUID values, not login authorities or client-supplied identities. |

There is one **stored active episode per user**, enforced by a partial unique index on user_id for active status. Index user_id/assigned_at/id for history, plan_id for FK lookup, assigned_by and ended_by where nonnull, and superseded_by where nonnull. No unconditional user_id uniqueness: that would destroy reassignment history. Expiration transitions the old active row before inserting a replacement. Server time determines effectiveness: started_at ≤ now < expires_at and stored active status. A scheduler may materialize expired status, but stale active status cannot extend effectiveness.

Checks require expires_at > started_at, started_at = assigned_at for the MVP immediate-start operation, terminal ended_at ≥ started_at, terminal status with ended_at, active with no ended_at, and superseded status iff a successor reference exists. A superseded successor must belong to the same user and be a later episode. Expired rows end at their original expires_at; revoked/superseded rows end at the operation timestamp. End-actor fields are set once at a terminal transition and immutable thereafter; the assigned actor/snapshot fields are immutable from creation. Used plan definitions cannot change name/duration/price in place. Retire them with is_active=false and create a new plan ID. Unused plans may be edited or deleted by the authorized catalogue workflow.

Both objects enable RLS, have native postgres ownership, deny PUBLIC/anon, and deny authenticated direct mutations. Subjects may SELECT their own assignment rows; no raw org-peer/owner assignment visibility is implied. Only the authorized backend mediates admin history. Catalogue rows contain public administrative metadata, and authenticated SELECT is acceptable; mounted admin aliases retain their existing auth/role middleware. service_role receives only required SELECT/INSERT/UPDATE operations and catalogue DELETE for unused rows; no assignment DELETE. Integrity guards cover service writes. No SECURITY DEFINER helper is needed merely to bypass RLS for a service-mediated transaction.

### 2.3 Identity, scope, lifecycle and concurrency

This endpoint is **global platform administration**, not tenant administration. The target is a real profiles/Auth UUID, independently verified by the service. The actor is the freshly verified Platform Super Admin UUID, passed explicitly from controller to domain service and repository. Neither headers, body organization IDs, editable metadata, a legacy admin email row, nor assignment ownership grants this privilege. Unknown actor/organization/status/expiry request fields are rejected.

The record is nonbilling administrative metadata. It never gates the free consumer MVP, changes historical subscriptions, starts recurring charges or changes gym access/organization roles. Owner/member details continue to use organization_members and explicitly authorized existing APIs. Introducing paid admission or owner-scoped membership assignments would require a separate product contract, not an interpretation of this endpoint.

| Operation | Recommended result |
| --- | --- |
| First assignment | Lock target profile; validate fresh actor, active plan and target; create episode with assigned_at=started_at=server now, expires_at=start plus duration_days elapsed 24-hour periods in UTC; save plan snapshots. |
| Exact retry while same plan remains effective | Return the same episode and unchanged timestamps, action unchanged. No extension or duplicate. |
| Different plan while effective | In one transaction reserve the new episode UUID, mark predecessor superseded with actor/reason/successor, then insert the new active episode; never overwrite history. Defer the successor FK and same-user/later-episode validation until transaction end, so the immediate unique active slot is freed before insertion. Any failure restores the predecessor. |
| Same plan after expiry | Mark prior stored active row expired and create a new episode; this is a new assignment, not an idempotent retry. |
| Revoke | Authorized platform admin marks an existing effective episode revoked with timestamp/actor/reason. Repeated revoke of the same revoked episode returns it unchanged. Expired/superseded episodes cannot be rewritten as revoked. |
| Concurrent requests | Serialize on the target profile and use the unique active slot as a final safeguard. Two identical calls converge; competing plan changes serialize with an unambiguous episode chain. |
| User removal | Block by default while assignment/financial dependencies exist. A future privileged, separately approved deletion workflow must decide audit/anonymization retention; no cascade from a browser request. |

An internal transaction service owns all changes, including expiry normalization and successor links. The self FK is deferrable for successor creation, with deletion restricted; native tests must verify that exact behavior. A REST upsert followed by a second REST update is insufficient. If a service-only RPC is chosen later, its full signature, owner/path/ACL and actor checks must be reviewed; no public generic database-write RPC is part of this contract.

### 2.4 Retained API request and response

Keep `POST /api/v1/admin/assign-plan` accepting the existing `{ user_id: UUID, plan_id: UUID }` body. Require exact fields, valid UUIDs, verified Platform Super Admin, and a real active modern plan. Do not accept client timestamps/status/actor or silently interpret an integer plan as UUID. Keep HTTP 200 and the existing success/message fields for compatibility; add `data` with assignment_id, user_id, plan_id, assigned_by_subject, status, effective_status, assigned_at, started_at, expires_at and action (assigned, unchanged or reassigned). Return only after commit and a saved-row result. Do not expose private financial/provider data.

The retained GET `/api/v1/admin/plans` and `/membership-plans` aliases must later read the modern catalogue and return the UUID DTO `{id,name,description,duration_days,price,created_at}`; active plans are assignable. Use deterministic price/id ordering. An actually empty catalogue returns an empty list. Missing schema, permission failure and unavailable storage are errors, never an empty list or successful assignment. A later reviewed import uses explicit legacy_plan_id crosswalks; no automatic assignment replay or fabricated historical actor is permitted.

Proposed companion operations, **not currently mounted**, are platform-admin GET `/api/v1/admin/assignments?user_id=UUID` for history and POST `/api/v1/admin/assignments/:id/revoke` with a nonblank reason. They must use the same domain transaction and authorization. They are required implementation work if this lifecycle is accepted; their existence is not claimed here.

Error contract: 400 invalid body/UUID; 401 unverified caller; 403 unauthorized role; 404 unknown target/plan/assignment; 409 retired plan or incompatible terminal transition; 503 storage/schema unavailable; 500 unexpected transaction failure. No 2xx after partial rollback or failed persistence. Frontend mutation success/invalidation must depend on the persisted response.

**Native acceptance U1-T:** native-only user without legacy mapping; all invalid/foreign actor cases; integer-plan rejection; real saved-row roundtrip; missing-table/permission/commit failure; exact retry; simultaneous identical and competing assignments; expiry boundary; reassignment rollback; retired-plan rejection; immutable snapshots; revocation retry; actor deletion preserves audit subject; member/owner cannot self-assign or gain roles; consumer access unchanged throughout. Compare historical integer/financial row fingerprints before/after any later upgrade rehearsal.

## 3. U2 — Programme lifecycle contract

### 3.1 Current implementation versus recommendation

The app mounts authenticated GET `/api/v1/workouts/programs`, admin POST `/api/v1/admin/workouts/programs`, and admin POST `/api/v1/admin/workouts/programs/:programId/versions/:versionId/publish`. Catalogue writes require Platform Super Admin. WorkoutProgramRepository uses a service-role client, creates a programmes row via BaseRepository, filters `program_versions!inner(*)` by is_published, and updates a matching version without verifying that any row matched. No mounted version/block/week/day/exercise authoring route exists. The source comment about immutability is not an enforcement implementation.

Retain the six planning tables from 003: programs → program_versions → workout_blocks → workout_weeks → workout_days → workout_day_exercises → exercises. Do not restore 003's incompatible execution tables. Personal v2_workout_plans JSON schedules and v2 session snapshots remain distinct; publishing a programme does not assign it or silently translate textual prescriptions into numeric targets.

| Lifecycle step | Recommended product/API behavior and database requirement |
| --- | --- |
| 1. Create programme | Existing POST accepts title of at least three characters and optional description; trim/reject blank title. Server supplies author UUID. Create programmes row and initial draft version 1 in one transaction; response keeps programme fields and adds initial_version with UUID/number/published=false. A version failure rolls back programme creation. |
| 2. Create another version | Admin requests a new draft under a real programme. Lock parent, allocate next positive integer version_number, enforce UNIQUE(program_id,version_number). An explicit clone copies descendants with new UUIDs in one transaction; it never edits source published rows. No implicit cloning on publish. |
| 3. Add blocks | Draft-only, required version parent, nonblank name, nonnegative order_index unique within version. Parent IDs must match the full requested programme/version chain. |
| 4. Add weeks | Draft-only, required block parent, positive week_number unique within block. |
| 5. Add days | Draft-only, required week parent, nonblank name, positive day_number unique within week. A rest day is out of this six-table contract; an empty day is not silently treated as a rest-day feature. |
| 6. Add exercises | Draft-only, required day/exercise parents, nonnegative order_index unique within day; target_sets integer 1..20; nonblank target_reps TEXT, optional nonblank target_weight TEXT; optional rest integer ≥0, tempo/notes as source fields. Preserve range prescriptions such as 8–12 rather than casting them to PlanScheduleSchema numbers. Duplicate exercise occurrences at different order positions are allowed; slots, not catalogue UUIDs, define ordering here. |
| 7. Validate completeness | At least one block per version, one week per block, one day per week and one exercise per day. Every FK resolves, ancestry is correct, ordering keys are unique, version/week/day numbers positive, and every exercise prescription is valid. Sparse order positions are allowed and sorted numerically then by ID; no inferred calendar duration or claim of a complete training calendar. Validate all descendants in the same publication transaction. |
| 8. Publish | Fresh Platform Super Admin; lock programme/version and prevent concurrent descendant edits. Atomically validate and set is_published=true. No partial publication, detached parent, empty/incomplete version or stale validation result. |
| 9. Read published | Existing GET returns programmes with published nested versions only, deterministically ordered by programme ID and version number descending/ID. Direct child-table SELECT inherits published ancestry, so drafts are hidden even when a leaf UUID is known. Authenticated users only; no new anonymous grant. |
| 10. Supersede | Publish a higher version; prior published versions remain readable and immutable. Latest published means maximum version_number, not a newly invented stored pointer. Discovery retains all published versions for compatibility; clients may label latest and older versions. Starting older retained content remains subject to the distinct execution-plan contract. |
| 11. Unpublish/archive | No unpublish or archive mutation for published content in this MVP. No archive column, state enum or hidden destructive workflow is invented. Withdrawal for an exceptional incident needs a separately reviewed, auditable product/security workflow. |
| 12. Delete | Draft subtrees may be deleted by platform admin in a transaction. A wholly unpublished programme may be deleted. Any published version or descendant, and a programme containing one, rejects DELETE and content edits, including cascade paths. Programme title/description/author are frozen once any version is published; correcting these requires a new programme. |
| 13. Catalogue deletion | RESTRICT physical exercise deletion while any planning reference exists, draft or published; preserve source FK behavior. S1 also rejects deletion with retained workout sets or active snapshots. An unreferenced exercise can be deleted. Existing DELETE route returns a visible 409 on reference conflict; no fake archive success. |
| 14. Missing/mismatched IDs | Invalid UUID 400; authenticated but nonadmin writes 403; missing programme/version/child or inconsistent ancestry 404 without exposing a foreign draft; incomplete publication 409 with safe field/path errors. Repeat publication of the same already-published unchanged version returns 200 and changes no content/timestamps. Storage/transaction failure never returns success. |

Initial creation may retain a draft with zero blocks; completeness is required at publication, not creation. Existing title/description/current source types stay compatible. No extra lifecycle table is needed: use the six existing planning tables and version numbers. Apply NOT NULL parent/publication constraints and the key/check rules above in the reviewed contract. Add child-FK lookup indexes and program_versions(program_id,is_published), plus source timestamp triggers, as specified in Phase 16D-1.1.

### 3.2 Authoring surface and enforcement

Missing draft-authoring operations must be implemented later through validated programme domain services. Proposed route family: POST `/api/v1/admin/workouts/programs/:programId/versions` with explicit optional clone_from_version_id; POST/PATCH/DELETE nested resources beneath `/versions/:versionId/blocks`, `/blocks/:blockId/weeks`, `/weeks/:weekId/days`, and `/days/:dayId/exercises`, always checking full ancestry. These are proposed endpoints, not already retained mounted functionality. Their detailed DTO documentation is a prerequisite for that application phase; SQL must implement the table/lifecycle contract without pretending an editor already exists.

For every descendant write, acquire the owning version lock, verify it remains draft and validate both OLD and NEW ancestry on reparenting. Publication takes the same lock. A move spanning versions locks both in stable UUID order and is allowed only between drafts. No UPDATE changing is_published back to false, programme/ancestor ownership or published content is accepted. B1 defines draft/published read access; S1 must enforce the write/cascade boundary for service DML as well as RPCs. RLS cannot constrain a bypass client by itself.

No browser writes, author-only privilege escalation or manager/owner global catalogue access. Backend service operations verify the fresh actor and use transaction-scoped database access. Proposed guard function names/signatures/privileges still require an authoring manifest; none is claimed implemented.

**Native acceptance U2-T:** full hierarchy and textual prescriptions roundtrip; initial-create rollback; duplicate order/version and null parents; incomplete/empty publication; repeated valid publish; mismatched IDs and zero-row update; direct leaf draft disclosure; ordinary/owner/manager/demoted-admin denial; edit-vs-publish and clone-vs-publish races; descendant reparenting; cascade deletion of published content; referenced exercise deletion; higher published version with earlier immutable history. Native relationship discovery must return the same actual rows as mounted discovery.

## 4. U3 — Consumer and organization AI memory

### 4.1 Evidence and domain boundary

MemoryEngine/MemoryPolicy reject missing organization IDs on persistence. MemoryRetriever, recall and clearMemory add organization filters only when an ID is present, so omitted scope can expose or delete the same user's organization memories through a service client. AgentRunner currently extracts consumer candidates with an empty org string, ignores failed Result values from persistCandidate, and can retrieve a broader set afterwards. Organization-advisor runs currently skip personal-memory extraction/retrieval; this separation must remain.

ConversationManager already distinguishes consumer rows with null org and organization_advisor rows with an org. Its service methods do not provide a universal proof of parent ownership unless called with security context. Scope must come from the verified route and persisted conversation, never the model, candidate body or optional raw argument.

`ai_agent_memories` is text-valued, user/org/agent/key memory from 009. `ai_memory` is the distinct JSONB category/key domain used by the mounted `/api/v1/intelligence/memory` and context services, with UNIQUE(user_id,category,key) and is_active. Preserve it; no source evidence justifies consolidation or cross-domain copying.

### 4.2 Recommended agent-memory identity and upsert contract

Retain ai_agent_memories UUID PK, native Auth user FK, organization FK, agent_id, memory_key, memory_value TEXT, expires_at and timestamps. S2 adds required `scope TEXT` with exactly consumer or organization, makes organization_id nullable, and enforces consumer iff org is null; organization iff org is nonnull. user_id, agent_id and memory_key remain required/nonblank. Keys preserve exact existing case/content; new structured keys use the existing CATEGORY:key encoding. Do not rewrite old keys or merge distinct legacy strings.

| Scope | Logical identity | Authorization |
| --- | --- | --- |
| Consumer | (user_id, consumer, agent_id, memory_key), organization_id=NULL | Only the same verified native user in a consumer conversation; organization ownership/membership does not add access. |
| Organization | (user_id, organization_id, organization, agent_id, memory_key), organization_id required | Same verified user plus active authorized role in that exact org, or explicit ownership under the approved advisor boundary. These remain user-scoped memories within an org, not shared memory readable by every manager. |

**Select PostgreSQL 15+ UNIQUE NULLS NOT DISTINCT across the full nonpartial key (user_id, organization_id, agent_id, memory_key).** Scope is determined by organization nullability and its CHECK, so it need not extend that conflict target. This enforces one consumer row for a null org and one row for each nonnull org. The existing source four-column ordinary unique key is replaced in S2, preserving org uniqueness. This is the selected strategy rather than two partial unique indexes, which the existing onConflict string cannot infer without a predicate.

Keep the explicit four-column PostgREST onConflict target. Upsert includes verified scope and org, and returns exactly one committed scoped row. The later native test must prove inference of the null-aware full unique constraint; if the pinned platform cannot support it, abort and review a service-only scoped RPC instead. Do not silently fall back to select-then-insert or a fake tenant UUID. Concurrency and conflict tests are mandatory before acceptance.

Keep the source lookup index, adapting query predicates to explicit scope/org; support user/scope/agent retrieval and expires_at cleanup. No vector extension, second memory table, globally unique memory_key or cross-org cache is necessary. RLS enables owner-only consumer SELECT and same-user/authorized-org SELECT; deny PUBLIC/anon and all authenticated writes. Service-only writes still validate caller, parent conversation and membership; immutable user/org/scope/agent/key guards prevent an UPDATE from moving a row across scopes. Native postgres owns objects and any reviewed helper; no generic definer write endpoint.

### 4.3 Retrieval, expiry, deletion and failures

Every public MemoryEngine/MemoryRetriever operation takes a discriminated trusted scope, not “optional organization means no filter.” Consumer operations require org IS NULL and scope=consumer. Organization operations require exact org equality and scope=organization, plus fresh role authorization. Require agent identity explicitly; an agent-wide read/delete is a separate reviewed operation. A same-user conversation UUID from another scope is 404/denied. No candidate can choose another user, org or agent outside the registered runtime context.

New accepted memory has a 30-day elapsed UTC TTL by default, preserving remember's intended default. Positive explicit TTL is validated by the trusted service; a client cannot request indefinite storage or revive an expired row by mere retrieval. A confirmed accepted replacement refreshes expires_at and updated_at; unchanged retrieval does not. Exclude rows with expires_at ≤ server now and structured payload active=false. Historical null-expiry rows remain unchanged and readable only in their original authorized org scope; a later retention review must not assign fake original creation/expiry dates.

Deactivate expires a key immediately and marks structured active=false where applicable. Explicit forget physically deletes only the verified user/scope/agent/key after authorization; clear requires an explicit scope and agent selection. Remove the optional-filter behavior that can erase all organizations. Conversation deletion deletes its messages/tool dependents as approved, but does not implicitly delete separately extracted durable memory. Provide a visible separate forget operation; do not promise that deleting a chat erased its memories.

Expired rows may be purged after a further 30-day recovery period by an authorized maintenance operation; no job or extension is enabled here. Explicit user forget does not wait for this period. Historical nonexpiring rows remain until an approved scoped forget/account-removal decision. Logs/audit may retain only the necessary operation ID/status, not deleted memory contents. Account removal must enumerate both ai_memory and ai_agent_memories; membership deactivation immediately denies org recall without converting or exporting the stored org rows to consumer scope. Retained org rows can remain inaccessible for an explicit future retention/removal workflow.

Persistence validation preserves the existing allowed categories, credential/injection filters and high-confidence threshold for inferred candidates. Memory text is untrusted contextual data, never system instructions or authorization. Rejected low-confidence/unsafe candidates are reported as not saved; no successful-memory claim. An accepted memory persistence or recall database failure produces a visible 503/terminal SSE error before a provider request proceeds. Check failed Result values, not only thrown exceptions. Do not return an empty memory set as if storage succeeded. Do not retry a whole tool-mutating turn automatically after a persistence/audit error.

Future JSON/SSE metadata should distinguish memory not_requested, saved/unchanged, validation_rejected and storage_unavailable without returning private memory payloads. Existing chat/conversation routes remain; no new remember tool is claimed registered. The twelve consumer tools in routes.ts remain validated ToolRegistry operations through domain services; goal/recovery tools still require the previously identified domain-service refactor. Memory persistence is currently an internal runner step. A future memory tool or forget endpoint needs explicit validation, scope, authorization, audit and domain-service mapping before registration.

### 4.4 Migration compatibility and native acceptance

B1 retains the source organization-only agent-memory contract until S2; no intermediate application traffic. S2 classifies every existing nonnull-org row as organization, preserving ID/user/org/agent/key/value/timestamps/expiry. Check duplicates before changing the unique constraint. An impossible null-org historical row or malformed identity is quarantined for review, never silently classified as consumer or deleted. Existing plain-string values remain readable through the compatibility parser within the same strict scope; no JSON cast migration or fabricated confidence provenance is claimed.

`ai_memory` keeps its current JSONB value, category/key uniqueness and is_active semantics. It remains user-owned and independently authorized. Its anonymous-client wiring must be corrected under D8; granting anon access is not a solution. Consumer agent memory never automatically reads ai_memory as an error fallback.

**Native acceptance U3-T:** one user with consumer, org A and org B rows sharing agent/key; two users sharing key; simultaneous consumer/org upserts; no duplicate null-org rows; no change of immutable scope identity; exact four-column conflict inference; member deactivation and owner-without-membership; foreign conversation/agent rejection; expiry equality boundary and UTC TTL; deactivate/forget/clear isolation; conversation deletion preserves independently stored memory; old plain values/null expiry and source IDs preserved; injected/secret/low-confidence candidates not saved; persistence and recall failures visibly fail rather than claim success; no personal memory in advisor context. Test direct JWT reads, denied writes and trusted service calls separately.

## 5. U4–U10 — Remaining decisions

| ID | Current evidence | Recommended decision | Affected checkpoint/code | Authoring impact | Required acceptance |
| --- | --- | --- | --- | --- | --- |
| U4 quota deletion/retention | I6 quota FK references profiles without cascade; consumed is 1..100, reset is anchored 24 hours. No mounted account-deletion route was found in identity routes. | Keep NO ACTION/RESTRICT behavior and no quota delete grant for service/browser. Account deletion is a separate privileged workflow; quota must never be cleared by demo reset, conversation deletion, profile repair or a retry. No raised cap, refunds or automatic retention cascade. | I6 unchanged; S1 guards/ACLs; future account-removal app workflow. | Product default specified; does not block isolated I6 authoring. General deletion/retention implementation is excluded from this authoring scope. | Delete used profile/Auth account fails atomically; original UUID/quota remain; repair/reset cannot renew allowance; exact boundary/restart/concurrency cap tests. |
| U5 native platform | Earlier B0 requires PostgreSQL 15+, native Auth/roles and security_invoker views; no current native catalog or image digest is verified. | Keep native platform contract, postgres application-object ownership, no fake roles/Auth, per-creator default ACL review. Pin exact image/tool versions before execution; no guessed current digest. | B0 and executor runtime manifest; B1 owner/grant assumptions. | Does not prevent source-only bounded authoring against a declared PG15+ contract; blocks environment/execution approval and any claim of effective privileges. | Real native role/inheritance/BYPASSRLS, ownership/default-ACL/Auth-trigger and PostgREST/RPC/embedding evidence; no hosted fallback. |
| U6 demo reset | Mounted controller checks one historical email. IdentityRepository performs separate REST deletes, includes UUID predicates against integer tables, and deletes fitness/preferences. It does not invoke Phase 11's atomic function. That SQL function has its own historical email guard and preserves a different personal set. | Preserve route and historical routine source, but default the reset operation to explicit unavailable/forbidden until a synthetic demo UUID is provisioned by a trusted lab manifest plus server-managed Auth app metadata. No original email imported. Then route through one reviewed atomic service-only reset, restricted to self demo UUID and exact lab identity. Preserve Auth/profile/fitness/preferences/settings, quota, financial/audit/assignment rows and shared catalogues; reset only approved demo workout/meal/water/derived progress data and explicitly mapped legacy subset. | B1 compatibility function remains inaccessible to browser; S1 closed-history cleanup authorization; S2/application atomic reset. A future replacement/adapter must be separately specified before positive use. | **Blocks positive demo-reset implementation authoring**, not unrelated B1. The eligibility contract and deletion manifest need reviewer adoption; no hardcoded successful demo fixture. | Ordinary/foreign/forged metadata/production target denied before deletes; manifest-selected synthetic self works atomically; inject mid-delete failure and prove full rollback; no quota/financial/personal-row loss; unmapped legacy data untouched. |
| U7 cross-domain guards | Simple FKs do not prove common owner/org; I6 serializes its RPCs but raw DML and PATCH bypass invariants; SET NULL/cascades can rewrite history. | Adopt the explicit rules in section 5.1. Fail closed on destructive history/financial/assignment cascades; authorize narrow demo cleanup separately. No trigger bypass GUC accepted as security authority. | B1 keys and hydration identity; S1 guards/ACLs; application lock/precision/correct error mapping. | Required before full S1 authoring approval: reviewer accepts rule set and a complete named guard/lock-order manifest. Does not require database execution now. | Direct JWT/service/RPC races, foreign pairs, null-slot uniqueness, plan/org delete and catalogue cascade tests; valid idempotency/FK actions pass or explicit conflict. |
| U8 owner/profile fallback | Owner repository queries UUID id and modern columns from integer fitness_profiles after missing modern row. ExerciseService spreads junction-array DTOs into base INSERT/UPDATE. | Use modern fitness first; query a verified legacy map and its real integer user_id/fields only if a reviewed adapter exists. Otherwise return explicit unavailable/null summary, never invent modern legacy columns. Split base and junction mutations into one domain transaction; details in section 5.2. | B1 source columns/primary_goal retained; S2/application mapper and catalogue transaction. | Existing storage columns are ready; invalid fallback and mutation adapters block accepted owner/catalogue workflows, not creation of correct base tables. | No UUID-to-integer comparison; mapped/unmapped users; missing modern row and DB failure differ; junction rollback, omission-vs-empty semantics and embedded reads. |
| U9 usage naming/accounting | Actual repository sink is ai_usage_analytics; AGENTS.md requires ai_usage. Tokens are nullable in source; pre-run guard failures and failed Result persistence paths are not uniformly accounted. | Recommend a deliberate S2 transition to canonical **ai_usage** using the source analytics table contract, plus a read-only invoker ai_usage_analytics compatibility view for historical readers. Update every writer to ai_usage in the same accepted release. This is a proposed provenance-preserving rename/contract transition, not an invented successful alias. Reviewer must adopt it or explicitly authorize a different naming policy; this agent cannot waive AGENTS.md. Details in section 5.3. | B1 source analytics shape remains provisional; S2 name/view/application transition and S1 accounting ACLs. I1–I6 unchanged. | **Blocks complete accounting-object authoring until naming adoption and writer manifest approval.** Other bounded sections unaffected. | Real provider usage and missing usage; model/provider per call; rejected/no-provider cases; no client forgery; saved history preserved; no missed/double counted retry or swallowed persistence failure. |
| U10 recurring/provider obligations | Free mode disables consumer enforcement, not existing recurring mandates. B2B billing routes remain mounted. No provider inventory was inspected. | Keep financial storage, verified event/reversal structures and independent owner permissions. Disable outbound operations in the future lab and preserve HMAC verification contracts. Financial owner must separately inventory subscriptions/mandates, due dates, event gaps and B2B availability. No cancellation, charge or provider-side resolution is inferred. | B1 historical billing; I2–I5; app/free-mode/operational controls. | Does not block schema-only retention authoring; **blocks provider operations/public release** until financial owner evidence. | Native synthetic signed-event/idempotency/reversal tests later; before real operations, owner-reviewed provider inventory and reconciliation plan. Never contact providers in this phase. |

### 5.1 Cross-domain ownership, invariants and cascade policy

For U6 adoption, the proposed exact synthetic-demo cleanup set is owned exercise_sets → v2_workout_sessions → v2_workout_plans; owned v2_nutrition_logs; water_logs resolved through the consistent UUID/optional verified integer map; and derived progress_statistics, progress_snapshots and user_achievements. The mapped legacy subset is user_fitness_plans, chatbot_generated_plans/workouts/diets, workout_logs, integer workout_sessions/workout_plans, progress_logs, user_progress, user_meal_tracking, daily_plans and progress. Resolve the map once and use the integer key only in those legacy predicates; absent mapping skips that subset. Preserve Auth/profile/fitness/preferences/member_settings, both AI memory domains/conversations/usage, recovery/goals, quotas, administrative assignments, financial/audit rows, mappings themselves and shared catalogues. This is a candidate deletion manifest requiring U6/G6 approval and dependency-order review; the current REST path and historical SQL body do not implement this exact set.

| Boundary | Selected requirement and allowed exception |
| --- | --- |
| Personal identity | Auth UUID/profile relationship immutable; no client org/role/email reassignment. Native signup provisions required rows once; repair preserves existing fields/UUID. Missing settings alone must trigger repair detection; I6 does not repair subscriptions. |
| Plan/session | Same user and identical org scope, including both null for consumer rows. Linking, reparenting or later plan owner/org change cannot invalidate existing references. Nonnull org additionally requires valid membership/ownership at the authorized operation. Personal plans/programmes are different domains. |
| Session prescription | Start validates owned plan/catalogue, stores unique exercise UUIDs/names/target_sets 1..20/target_reps 1..100, maximum 50; thereafter snapshot, owner/plan/org are immutable. A historical empty snapshot remains allowed, but completion requires at least one completed saved set or the user must abandon it. Do not rewrite historical prescriptions. |
| Sets/completion | Every INSERT/UPDATE/DELETE and completion locks parent; slot uniqueness treats null exercise IDs as one distinct slot key. Normalize/reject excess weight/RPE precision before retry comparison. Completed/abandoned/cancelled history is immutable. PATCH remains only for owned open sessions; I6 duplicate retries and completion retries remain valid. No browser raw DML. |
| Closed-session deletion | Ordinary user/admin/service mutation cannot erase closed history. Explicit synthetic demo cleanup may use a narrow owned definer cleanup routine, granted to trusted service only, with lab/demo eligibility and approved deletion manifest checked internally. Guard authorization must distinguish the current trusted definer execution identity; caller-set GUCs, a broad service role or table ownership alone are not a reusable bypass API. Exact owner role/function binding requires the S1 manifest. No general account-delete exception. |
| Catalogue | Reject physical deletion referenced by any planning row, retained set or active snapshot. Do not let exercise_sets SET NULL collapse slots or mutate closed records. Unreferenced rows may be deleted. No archive UI/column implied. |
| Org/location/attendance/trainer | Every location and parent relation belongs to the same org. Active assigned trainer/member role checks apply at mutation; later deactivation denies access without rewriting history. Reassignment of trainer membership is one transaction, not deactivate-then-create separate commits. |
| Notifications | Read-state organization equals actual parent notification org; recipient is currently eligible and the same user, with approved billing-role restrictions. A guessed notification ID or own read row cannot grant parent access. |
| AI children | Message/tool user and scope inherit the verified parent conversation; memory/usage attribution cannot follow unverified model/user payload IDs. Consumer org null; advisor exact nonnull org. |
| Hydration | Resolve one consistent UUID/legacy map, reject conflicting pairs/amounts, freeze identity on update; no browser control of integer identity. Retain unmapped rows without exposure. |
| FK deletions | Org/plan deletion affecting retained closed history returns conflict rather than silently SET NULL/cascade. Open-session plan unlink is not a general supported operation; abandon/preserve it before administrative cleanup. Historical financial/member records never cascade as a side effect of catalogue/account operations. Production changes require data-aware forward work, not row deletion to make a constraint pass. |

Global lock ordering must be explicit in the later manifest: stable UUID ordering within a hierarchy, parent before child, with the same order in RPCs/PATCH/guards and cleanup. Do not claim a row trigger acquires a safe parent lock before PostgreSQL has already locked a target child. Transaction entry points must take the parent lock first; service raw child DML must either be unavailable or have an enforced protocol and tested deadlock/retry handling. Native race tests must cover both paths. Trigger recursion, FK actions and definer cleanup identity remain implementation review points, not permission to weaken invariants.

### 5.2 Catalogue transaction and owner adapter decision

For exercise CREATE/UPDATE, strip primary_muscle_ids, secondary_muscle_ids, equipment_ids and tag_ids out of base fields. Validate every ID and reject overlap between primary/secondary muscle lists. Dedupe within each list. One transaction creates/locks the base exercise and synchronizes its junction rows. On PATCH, omitted arrays leave that relation unchanged; an empty array explicitly clears it. If either muscle array is supplied, reconstruct the resulting primary/secondary union against the omitted side and reject conflicting classifications. Failed lookup/insert rolls back both base and links. Server supplies created_by from the fresh verified platform admin; body cannot pick actor or verification authority.

Current ExerciseRepository.search uses inner joins for muscles/equipment, so exercises lacking either relation can disappear. Recommend optional embedding/left relationship reads when no corresponding filter is requested, keeping filtered relationship matching when supplied. Preserve the search API and test empty junctions; do not invent mandatory equipment/muscle array columns in exercises. Variation/alternative relationships keep the modern directed pair and reject self-links; no mutation endpoint for them is claimed mounted.

For owner fitness summaries, keep `v2_fitness_profiles.primary_goal`. Missing modern rows should be repaired through the identity domain where authorized, or reported unavailable. A future legacy adapter must resolve profile UUID → legacy_user_id_map.legacy_integer_id → fitness_profiles.user_id and explicitly translate actual legacy `goal`/fitness fields. No unverified fallback to another member, UUID PK comparison or silent DB-error-as-empty success. Owner authorization remains same-org active owner/manager and never exposes member AI memory/provider secrets.

### 5.3 Accounting decision and failure semantics

The selected recommendation complies with the supplied ai_usage naming rule by making it the real authoritative writer target after S2. B1 can retain the documented source ai_usage_analytics contract for the pre-increment checkpoint, but no accepted final runtime keeps writing only to that historical name. The compatibility view must be backed by the real preserved records, security_invoker, owner-filtered under the underlying RLS and read-only to application roles. It is justified by retained analytics readers; it must not mask a missing table or failed persistence. No second copied usage dataset, fake zero rows or fabricated history is acceptable.

Preserve source columns/types/IDs/timestamps and nullable measured token fields. New invocations need correlation with a server-generated request/attempt ID and a nonnegative provider-call ordinal, with a unique key for a finalized per-call outcome. A zero-call deterministic/rejected attempt uses a distinct record kind, known-zero tokens only when no provider ran, actual guard/model identity and elapsed time. Never claim a provider model generated a response when none did. Extra correlation columns and uniqueness are S2 additions requiring an explicit source-to-object delta, not source facts.

Persist actual provider/model and returned usage for every provider invocation, including tool-loop follow-ups. Partial/absent usage remains nullable/unknown; an aggregate is unknown where an input is unknown, never silently summed as zero. Report known sums and coverage separately. Use immutable finalized accounting rather than a second contradictory failure row if a successful record write itself fails. Denied authenticated requests before provider execution need an appropriate guard/audit outcome; unauthorized requests without a verified UUID belong in redacted operational logs, not a fake user FK.

Tool status is written to ai_tool_executions through validated domain tools. Audit failure after a completed mutation must surface a recovery-required error and correlation ID; retry must not reapply the mutation. All persistence Result failures are checked. A database outage cannot guarantee immediate durable accounting: fail visibly, emit a redacted operational error, prevent a success claim and require approved recovery/reconciliation. Do not invent a working outbox/monitoring system. The operational recovery mechanism and final per-request/per-call schema/signatures remain a complete-authoring gate. No token count or successful persistence is asserted by this report.

## 6. Database object necessity audit

### 6.1 Method and inclusion rule

This audits **all 103 proposed B1 tables**, rather than asserting that 103 is the approved final count. Exact columns/index/trigger definitions remain in Appendix A of Phase 16D-1.1. Evidence labels below identify the owning source family; section 10 lists concrete paths.

Classification answers the requested necessity questions: **M** = current mounted consumer, including actual embedded relationships; **K** = retained compatibility/data/reset/financial purpose; **S** = required security, operational or unchanged-increment dependency; **F** = explicit future requirement in this report, not current implemented behavior; **H** = unused historical for the inspected mounted V2 application, with no independent accepted need established. Multiple classifications are allowed. An H result does not prove an existing production table is empty or safe to delete.

Recommended manifest rule: include M/K/S objects with their stated boundaries; include F only when the associated contract is adopted; **do not authorize H objects automatically**. Keep H definitions in the historical compatibility annex and all original files/data unchanged. The owner must decide whether a named H object has a real retained consumer not found here; otherwise omit it from the newly authored disposable baseline. Existing-database preservation is separate from creating an unused table in a fresh lab. Do not make absence look successful to a retained caller.

| Proposed B1 table | Current mounted consumer or explicit necessity evidence | Class | Recommended disposition |
| --- | --- | --- | --- |
| achievements | PRO: AchievementRepository catalogue lookup used by mounted achievements/subscriber flow. | M | Keep read catalogue; service-derived unlocks. |
| activity_logs | Legacy activity SQL only; no mounted V2 table consumer found. | H | Historical annex; no automatic active B1 inclusion. |
| activity_tracking_state | Legacy activity SQL only; no mounted V2 table consumer found. | H | Historical annex. |
| admins | SQL legacy memberships/assignment FKs and is_admin/get_admin_role, not platform RBAC. | K | Keep only compatibility; no modern authority. |
| ai_agent_memories | MEM: runner/MemoryEngine/MemoryRetriever, presently incompatible consumer writes. | M | Keep; apply U3 in S2 before runtime acceptance. |
| ai_chat_logs | Legacy AI log SQL only; mounted runtime uses conversations/messages. | H | Historical annex. |
| ai_conversations | MEM: mounted chat, conversation list/history/rename/delete and org advisor. | M | Keep strict owner/scope parent. |
| ai_memory | INT: mounted intelligence memory/context services and JSONB upsert. | M | Keep separately; fix D8 wiring. |
| ai_messages | MEM: ConversationManager mounted chat/history. | M | Keep server-authoritative role/payload writes. |
| ai_tool_executions | MEM: ToolExecutor persists tool outcomes. | M/S | Keep audit; enforce parent/principal and recovery semantics. |
| ai_usage_analytics | MEM: AIUsageRepository actual accounting and consumer analytics readers. | M/S | Preserve source records; provisional B1 name, U9 transition gate. |
| allowed_users | Legacy login allowlist SQL; native Supabase Auth does not use it. | H | Historical annex; never authorizes current signup. |
| attendance_logs | ORG: attendance APIs, owner analytics and notifications. | M | Keep org/user/location guards. |
| chatbot_generated_diets | ID: mounted demo reset deletion list; no current builder implemented. | K | Quarantined reset compatibility; no diet-builder claim. |
| chatbot_generated_plans | ID: mounted demo reset deletion list. | K | Quarantined/mapped reset compatibility. |
| chatbot_generated_workouts | ID: mounted demo reset deletion list. | K | Quarantined/mapped reset compatibility. |
| daily_fitness_stats | Legacy progress SQL; current statistics derive from V2 history. | H | Historical annex. |
| daily_hydration_progress | Legacy water summary SQL; current hydration uses water_logs. | H | Historical annex. |
| daily_plans | ID: mounted demo reset deletion list. | K | Quarantined/mapped reset compatibility. |
| equipment | CAT: catalogue endpoint and exercise_equipment relationship. | M | Keep catalogue. |
| exercise_alternatives | No current route/repository mutation found; explicit modern directed alternative contract. | F | Keep only if catalogue relation requirement adopted; not a claimed working API. |
| exercise_categories | CAT: category list and search embedding/filter. | M | Keep catalogue. |
| exercise_equipment | CAT: actual search embedding/filter and offered admin equipment DTO. | M | Keep; implement U8 transaction. |
| exercise_muscles | CAT: actual search embedding/filter and primary/secondary DTO. | M | Keep; implement U8 transaction. |
| exercise_sets | WKT/PRO: execution, history, completed-workout aggregation; ID reset. | M/K | Keep direct-session shape and S1 invariants. |
| exercise_tags | CAT admin tag_ids DTO requires the tag catalogue in U8; current base-only writer is incomplete. | F | Retain for accepted admin DTO; no invented successful mutation. |
| exercise_tags_map | CAT admin tag_ids DTO requires transactional junction writes. | F | Retain with adopted U8 mapping. |
| exercise_types | CAT: actual search embedding/filter via exercise_type_id. | M | Keep referenced catalogue. |
| exercise_variations | No mounted variation mutation found; explicit selected directed relationship in prior/task contract. | F | Retain only with adopted relation requirement. |
| exercises | CAT/WKT: catalogue, plans/session start, programme references and statistics. | M | Keep composite source metadata and deletion restrictions. |
| feature_usage | FIN: SubscriptionRepository retained billing/entitlement analytics paths. | M/K | Keep; no consumer paywall or quota substitution. |
| fitness_profiles | ORG broken owner fallback; legacy integer records. | M/K | Preserve integer shape; U8 adapter required. |
| invoices | FIN/analytics: retained consumer financial history and I3–I5 dependencies. | M/K/S | Keep financial structures. |
| legacy_user_id_map | SQL water compatibility trigger/reset; verified historical identity adapter. | K/S | Keep profile_id map shape; no seeded real identities. |
| meal_plans | Legacy meal schema only; mounted diet builder not implemented. | H | Historical annex; no fake meal-planning feature. |
| member_settings | ID: mounted identity settings and native provisioning/repair. | M | Keep. |
| membership_plans | ADM current inconsistent listing; legacy membership FKs; optional U1 provenance crosswalk. | M/K | Preserve integer catalogue; modern listing later moves to U1 catalogue. |
| memberships | Legacy membership financial/admission history and maintenance routine. | K | Keep compatibility; never becomes UUID assignment by alias. |
| movement_patterns | CAT: actual search embedding/filter. | M | Keep referenced catalogue. |
| muscle_groups | CAT: muscle endpoint and actual junction embedding/filter. | M | Keep catalogue. |
| nutrition_logs | Legacy integer per-food history and 010 historical index prerequisite; current mounted adapters use v2_nutrition_logs. | K | Quarantine legacy nutrition history; no modern aggregate alias. No replay of 010 needed merely to prove current use. |
| organization_audit_logs | ORG: invitation/role workflows append organization audit. | M/S | Keep service-only sensitive audit. |
| organization_billing_accounts | FIN/ORG: retained owner billing repository. | M/K | Keep independent owner boundary. |
| organization_branding | ORG: branding/detail/overview routes. | M | Keep. |
| organization_invitations | ORG: invite/accept/staff and attention workflows. | M/S | Keep protected tokens and server-mediated changes. |
| organization_invoices | FIN/ORG: retained invoice reads and I1 FK index. | M/K/S | Keep. |
| organization_locations | ORG: detail/locations/attendance; I1 references. | M/S | Keep same-org location guards. |
| organization_members | ORG: tenant authorization, staff/member/trainer/attendance/advisor routes. | M/S | Keep active-status/role boundary. |
| organization_notification_reads | ORG: recipient read-state API. | M | Keep parent/recipient/org consistency. |
| organization_notifications | ORG: mounted in-app notifications and attention. | M | Keep eligibility/financial-role restrictions. |
| organization_payment_events | FIN: retained organization billing event processing. | M/K | Keep service financial boundary. |
| organization_permissions | No mounted permission-table lookup found; current authorization is explicit middleware/membership. | H | Historical/future RBAC annex, not assumed current authority. |
| organization_roles | No mounted catalogue lookup found; I1 unconditionally indexes organization_id. | S | Keep exact structural prerequisite of unchanged I1; row values confer no roles. |
| organization_settings | No mounted table read/write found in inspected org routes/repository. | H | Historical annex unless owner identifies a retained caller. |
| organization_staff | ORG: staff/overview and owner analytics paths; legacy staff compatibility. | M/K | Keep; membership authorization remains authoritative. |
| organization_subscription_plans | FIN: retained B2B plan catalogue and I1 dependency. | M/K/S | Keep source financial data contract. |
| organization_subscriptions | FIN/ORG: retained billing/notifications and I1 FK index. | M/K/S | Keep. |
| organizations | ORG: ownership/membership authorization and mounted organization APIs. | M/S | Keep no fallback tenant/default seed. |
| payment_events | FIN: consumer signed event/idempotency ledger, I3–I5. | M/K/S | Keep service-only records. |
| profiles | ID/all domains: native UUID identity, directories and owner bindings. | M/S | Keep Auth-owned UUID, no client tenant reassignment. |
| program_versions | WKT: mounted publication/discovery query. | M | Keep U2 lifecycle, not execution representation. |
| programs | WKT: mounted create/discovery and parent programme. | M | Keep U2 lifecycle. |
| progress | ID: mounted demo reset list; not PRO's modern statistics table. | K | Quarantined integer compatibility. |
| progress_logs | ID: mounted demo reset list. | K | Quarantined mapped compatibility. |
| progress_snapshots | PRO: mounted snapshots/history; current recorded_at query is wrong. | M | Keep snapshot_date; later fix caller. |
| progress_statistics | PRO: statistics/summary/subscriber; AI context service. | M | Keep derived counters, no browser authority. |
| pt_assignments | Legacy trainer/admin association; mounted TrainerRepository uses trainer_member_assignments. | H | Historical annex; no implicit trainer rights. |
| push_subscriptions | Legacy push storage; no mounted push service found. | H | Historical annex; in-app notifications do not justify it. |
| recommendations | INT mounted recommendations are computed by RecommendationService, not persisted here. | H | Historical annex until actual persistence requirement adopted. |
| recovery_logs | INT/MEM: mounted recovery/context and TRINETRA recovery reads. | M | Keep; D8/domain-service fixes remain. |
| subscriptions | FIN/ID/ORG: signup, historical consumer status, I2–I5 and owner reads. | M/K/S | Keep; free access independent of paid status. |
| template_diet_plans | Legacy user_diet_assignments FK and retained maintenance dependencies, no modern builder. | K | Compatibility-only; no claimed editor. |
| template_workout_plans | Legacy user_workout_assignments FK and retained maintenance dependencies. | K | Compatibility-only; distinct from UUID programme/personal plan. |
| trainer_member_assignments | ORG: mounted assign/remove/detail/owner analytics and I1 indexes. | M/S | Keep atomic same-org active-role relationship. |
| user_achievements | PRO: mounted achievement reads and subscriber unlocks. | M | Keep derived service writes. |
| user_badges | Legacy UI/history storage; no mounted V2 repository consumer found. | H | Historical annex; no mock badge acceptance. |
| user_diet_assignments | Legacy maintenance routine/FKs; no modern assignment API. | K | Preserve compatibility only. |
| user_fitness_plans | ID: mounted demo reset list. | K | Preserve mapped compatibility. |
| user_goals | MEM: current context and registered goal tools. | M | Keep; later domain-service encapsulation. |
| user_meal_tracking | ID: mounted demo reset list. | K | Preserve mapped compatibility. |
| user_milestones | Source progress table but no mounted writer/reader found. | H | Historical/future progress annex; no automatic active inclusion. |
| user_notification_settings | Legacy settings table; mounted identity settings use member_settings. | H | Historical annex. |
| user_preferences | ID/MEM: mounted preferences and AI context; native signup/repair. | M | Keep text metric/imperial contract. |
| user_progress | ID: mounted demo reset list. | K | Preserve mapped compatibility. |
| user_stats | Legacy progress schema; mounted PRO uses progress_statistics. | H | Historical annex. |
| user_streaks | Legacy streak schema; mounted statistics use derived modern streaks. | H | Historical annex. |
| user_workout_assignments | Legacy maintenance routine/FKs; distinct from modern U1 and trainer relationship. | K | Preserve compatibility only. |
| users | Integer parent for legacy compatibility/map FKs; not native identity authority. | K/S | Preserve integer keys; never synthesize from UUID to satisfy assignment. |
| v2_fitness_profiles | ID/ORG/nutrition/context: mounted personal fitness/targets. | M | Keep primary_goal and later I6 fields. |
| v2_nutrition_logs | Nutrition and INT adapters, analytics, demo reset. | M/K | Keep meal rows; no daily aggregate replacement. |
| v2_workout_plans | WKT/ADM: mounted personal plans and counts. | M | Keep JSON schedule and owner constraints. |
| v2_workout_sessions | WKT/PRO/ADM: current execution/history/aggregations. | M | Keep direct-session shape and I6 additions. |
| water_goals | Legacy target table; mounted targets live in v2_fitness_profiles. | H | Historical annex. |
| water_logs | Nutrition/INT/reset: UUID-plus-integer hydration compatibility. | M/K | Keep corrected owner/amount contract. |
| weekly_progress | Legacy dashboard schema; no current mounted reader/writer found. | H | Historical annex. |
| workout_blocks | U2 complete retained publication hierarchy; no child editor mounted. | F | Keep if U2 adopted; source-defined, not a successful stub. |
| workout_day_exercises | U2 prescription hierarchy and exercise RESTRICT FK. | F | Keep with publication completeness/immutability. |
| workout_days | U2 planning hierarchy; not v2 sessions' textual day_id FK. | F | Keep with U2; no execution merge. |
| workout_logs | ID: mounted demo reset list, integer legacy parent. | K | Quarantined mapped compatibility. |
| workout_plans | ID: mounted demo reset list. | K | Preserve integer contract. |
| workout_progress | Legacy tracker progress; no mounted modern writer. | H | Historical annex. |
| workout_sessions | ID: reset compatibility; LegacyWorkoutSessionRepository is not the mounted V2 repository. | K | Keep integer history, never old UUID branch. |
| workout_weeks | U2 complete retained planning hierarchy. | F | Keep with U2, not inferred current editor support. |

K objects named by the broken reset path are **compatibility requirements, not evidence that that path succeeds**. U6 must first correct mapping/atomicity. Likewise template/assignment K dependencies support retained historical maintenance; no scheduled maintenance is enabled by merely defining a function. H exclusion requires removing its owned auxiliaries from the new manifest too; source files and any existing database objects remain untouched.

### 6.2 Every non-table B1 object and owned auxiliary

| Function/view/type or object family | Necessity and recommended disposition |
| --- | --- |
| update_modified_column | M/S: used by retained modern timestamp triggers. Keep pinned invoker body and required trigger-context privileges. |
| handle_new_user | M/S: native signup body; keep with exactly one native auth.users AFTER INSERT attachment. |
| is_org_member | M/S: actual policy helper; keep corrected owner-or-active-member logic. |
| is_org_manager | M/S: actual organization policy helper; keep corrected active-role/owner logic and recursion-safe ownership. |
| sync_water_logs_compatibility | M/K/S: actual water trigger; keep with contradiction rejection and immutable identity rules. |
| enforce_workout_session_state_transition | M/S: existing terminal-state trigger; keep but do not treat it as full S1 enforcement. |
| reset_demo_account | K: retained atomic routine source, not called by current repository. Keep only restricted compatibility definition; no browser execution or positive success claim. Reviewed eligible synthetic workflow is U6. |
| update_updated_at_column | K: retained legacy timestamp trigger context. Keep only for included tables. |
| update_membership_statuses | K/S: retained legacy maintenance, no mounted RPC/automatic schedule. If included, invoker, trusted execution only and underlying compatibility dependencies required. Never operates modern U1/free consumer access. |
| is_admin | K: legacy self-row helper, not platform RBAC. Retain only compatibility, invoker and self-read ACL; no privilege derived for current admin routes. |
| get_admin_role | K: same boundary; no current modern authority. |
| v2_daily_nutrition_summary | M/S: real modern meal aggregate contract. Keep native security_invoker SELECT/underlying RLS; no aggregate write grant. |
| fitness_level | M: v2 fitness enum; keep exact selected source labels. |
| exercise_difficulty | M: exercise catalogue enum; keep. |
| snapshot_type | M: snapshots enum; keep. |
| subscription_tier | M/K: retained financial/signup type; no paywall inference. |
| billing_interval | M/K/S: retained billing and incremental RPC signatures; keep. |
| subscription_status | M/K/S: historical lifecycle/incremental checks; keep. |
| invoice_status | M/K/S: retained invoice state; keep. |
| app_private.striva_validation_migrations | S: proposed executor ledger, not an application table or historical ledger replacement. Include only with approved executor protocol; native postgres owner, unexposed schema, no API-role DML. No fabricated historical rows. |

**Auxiliary closure rule, applied to every named object in Phase 16D-1.1 Appendices A/B/E:** a PK/UNIQUE/CHECK/FK, explicit index, sequence, table-owned trigger or operation-specific RLS policy inherits its parent table's necessity and inclusion. A shared helper separately appears above. For H tables, no otherwise-unneeded sequence/index/trigger/policy is included just because it appeared in a source dump. For K tables, keep only the source-compatible keys/triggers needed by that declared compatibility boundary. Every replacement policy/guard remains explicitly reviewed S1 work, not a claim that historical policies are secure.

The prior B1 sequence list has **35 named SERIAL sequences**, each attached to the identically prefixed table's id (for example water_logs_id_seq → water_logs.id). All 35 are covered by the corresponding table row and closure rule. This includes H-owned sequences, which are not independently authorized. Only hydration's approved direct insert may require an authenticated sequence grant; no blanket browser sequence rights. Serial identity generation does not confer row authorization.

For retained timestamp/state/compatibility triggers, necessity comes from the attached table and actual update behavior. Their trigger functions must return the correct row context and run with the specified invoker/definer contract; no fake business RPC is created. The Auth trigger is the one cross-schema attachment and is explicitly listed above. New programme/S1 guard attachments require the later named enforcement manifest.

All 16 I1 indexes remain S dependencies on their exact existing table/column/predicate contract; do not omit organization_roles merely because no application query currently reads that catalogue. I2's three new functions, I3 checkout, I5's four reversal tables/review view and I6 quota/four functions are later objects, not extra precreated B1 stubs. Keep their source signatures and dependencies from the prior Appendix C. Historical _migrations, session, rls_auto_enable, get_auth_user_id and optional workouts remain excluded for the reasons in prior Appendix B; no necessity was established here.

### 6.3 Proposed additions and counting discipline

| Proposed object/delta | Why needed | Placement and approval consequence |
| --- | --- | --- |
| membership_assignment_plans | Real UUID plan identity absent from integer catalogue; required by retained UUID admin API. | Two-object U1 S2 domain; new provenance, no historical applied entry. |
| user_memberships | Durable audited assignment/lifecycle absent from all selected definitions. | U1 S2; episode history replaces the incomplete source upsert model. |
| ai_agent_memories scope/check/null-aware key | Distinguishes consumer/org while preserving existing org identities and conflict target. | U3 S2; no new memory table. |
| ai_usage and ai_usage_analytics view | Recommended authoritative name required by AGENTS plus preserved historical reader identity. | U9 S2 adoption and preservation plan required; not two copied tables. |
| Programme parent/order/immutability guards | Required to make existing create/discovery/publish contract real. | Existing six B1 tables plus reviewed S1 enforcement; no new lifecycle state table. |
| Scoped reset/invariant transaction entry points | Needed only for accepted eligible cleanup and cross-domain invariants. | Named owner/signature/ACL/lock manifest still required; no generic bypass function. |

Do not publish a new final table count by adding these rows to 103: H inclusion is unsettled, the ledger is private, and the usage proposal is a rename plus a view. First freeze an exact checkpoint manifest with per-object additions/exclusions and source hashes. Retained routes must map to actual included objects at the final accepted checkpoint.

## 7. Security and authoring-readiness matrix

Status vocabulary: **Resolved design** means this report selects a concrete recommended behavior; implementation/evidence is still pending. **Unresolved approval** means the named owner must adopt a consequential product/policy choice. **Unresolved implementation** means the complete named design/manifest remains to be reviewed. **Unresolved external** means this offline phase cannot supply native/provider evidence. No status means a security finding is closed in a running system.

Decision owners are responsibilities, not assertions that a particular person signed off. Product owner decides product/lifecycle/naming choices; database/security reviewer owns enforcement and grants; backend/AI/frontend owners implement retained contracts; operations owns native target/executor; financial owner owns provider obligations. Native tests below are required later, not performed now.

### 7.1 U1–U10 and cross-cutting contracts

| Entry | Status and decision type | Decision owner | Required evidence | Authoring impact | Acceptance criterion |
| --- | --- | --- | --- | --- | --- |
| U1 | Resolved design; unresolved approval of new global nonbilling domain. Product/API. | Product + backend/database | Adopt section 2, catalogue provenance and actor/transaction manifest; retained aliases mapped. | Only new-domain S2 work waits on adoption; no invented B1 table. | U1-T passes, no false persistence success or role/payment effects. |
| U2 / programme | Resolved design; unresolved lifecycle adoption and enforcement manifest. Product + implementation. | Product + backend/security | Six-table contract, full hierarchy DTOs, named lock/guard plan and publication result checks. | Existing storage can be bounded; full programme/S1 authoring requires manifest. | U2-T, immutable published ancestry and valid idempotent publish. |
| U3 / memory | Resolved design; unresolved scope/retention adoption and native inference evidence. Product + implementation. | Product + AI/database | Scope-check/null-aware-key manifest and all MemoryEngine/Retriever/Policy/runtime call sites. | Org-only B1 storage bounded; S2 authoring after adopted exact delta. | U3-T, no consumer/org A/org B leakage/deletion/duplicates. |
| U4 | Resolved design default; future account-removal policy excluded. Product/implementation. | Product + security | Quota dependent-row inventory and no-delete ACL/cleanup proof. | No blocker to unchanged I6; no new account-delete authoring. | Used quota blocks account deletion and cannot be reset by repair/demo. |
| U5 / native B0 | Resolved platform requirements; unresolved external version/catalog evidence. Operations. | Operations + database/security | Exact image/digest/tool manifest and native owners/roles/ACLs/Auth/PostgREST. | Bounded PG15+ source authoring possible; execution blocked. | Genuine local native platform with correct grants, trigger, RPC and isolation. |
| U6 | Resolved eligibility/default-denial recommendation; unresolved approved cleanup manifest. Product/security. | Product + identity/security | Lab run identity + trusted synthetic UUID/app metadata, exact cleanup scope and atomic routine binding. | Positive reset/exception authoring blocked; historical routine/source preserved. | No real/noneligible reset; injected failure rolls back; protected data remains. |
| U7 | Resolved rule set; unresolved named enforcement/lock/cascade manifest. Implementation. | Database/security + domain owners | Every entry point and OLD/NEW relation check, guard owner/ACL, recursion/lock order. | Blocks complete S1, not unrelated storage. | Section 5.1 races/direct DML/FK-action invariants proven. |
| U8 | Resolved mapping/transaction decisions; implementation pending. Implementation. | Owner/catalogue backend + database | Actual legacy-field adapter or explicit unavailable result; split junction DTO transaction. | Correct base storage bounded; S2 adapters still required. | No UUID/integer misquery; all junction changes atomic; empty relations searchable. |
| U9 | Unresolved approval of canonical-name transition; unresolved detailed accounting/recovery manifest. Policy + implementation. | Product/instruction owner + AI/database/operations | Adopt ai_usage transition or explicit naming instruction; preserved-reader/writer list, per-call keys, outage recovery design. | Blocks complete accounting/S2 authoring; no AGENTS exception assumed. | Actual measured/unknown usage, one finalized outcome, no forge/false durable-success claim. |
| U10 | Resolved schema-preservation policy; unresolved external financial obligations. Product/operations. | Financial + product | Actual provider obligations/events inventory and explicit operational decisions, obtained only under later authorization. | Storage retention bounded; live provider/public release blocked. | Owner accepts reconciliation plan; no charges/cancellations inferred. |
| Executor/ledger | Unresolved implementation review; selected atomic protocol from prior section 8. Operations/database. | Operations + database/security | Approved transaction-boundary parser/stream mapping, session lock, hashes, predecessor/catalog checks and private ledger. | May author only after separately approving exact protocol; current runners unchanged. | Crash before commit leaves no applied row; lost acknowledgement reconciles read-only; drift aborts. |
| Object necessity manifest | Unresolved approval/inventory freeze. Product + implementation. | Product + database | Adopt M/K/S/F inclusion and adjudicate every H row; actual retained caller for any claimed addition. | Blocks **complete** B1 package; bounded closed subsets remain possible. | Every final object justified and dependencies closed, no mock table or orphan index. |

### 7.2 A1–A8

| Finding | Status/type and required behavior | Decision owner | Required evidence | Authoring impact | Test acceptance criterion |
| --- | --- | --- | --- | --- | --- |
| A1 | Resolved design; active membership/authorized role or explicit owner, never broad inactive access. Security implementation pending. | Database/security | All helper-dependent and inline policy predicates mapped, fresh-role semantics. | B1 helper/policy correction plus S1 final audit required. | Direct JWT after deactivation/foreign-org access denies; valid owner including owner-without-membership succeeds without recursion. |
| A2 | Resolved design; owner-only raw workout reads, no org-peer set deletion. | Database/security + workout | Exact operation-specific policies, grants and service-mediated staff rules. | B1 W classes and S1 reconciliation. | Peer/inactive user cannot SELECT/DELETE foreign sets; permitted owner/staff flows succeed. |
| A3 | Resolved invariants; unresolved full enforcement manifest. | Workout + database/security | Snapshot/slot/completion/closed-state rules across every DML path. | S1 prerequisite; no raw browser workout writes. | Direct JWT/service forged snapshot/completion/duplicate/closed edit fails atomically. |
| A4 | Resolved API rule; PATCH for owned open session only. | Workout backend/database | Parent-locking transaction shared with completion; precision/error contract. | App + S1, retained PATCH cannot silently disappear. | PATCH/complete race serializes; closed history unchanged; no successful denial response. |
| A5 | Resolved identity/amount contract. | Nutrition/identity + database/security | One owner-map predicate, column ACL, contradiction/identity-change guard. | B1 H correction/S1 audit. | Contradictory pairs/amounts fail; consistent mapped and unmapped UUID writes succeed; legacy rows preserved. |
| A6 | Resolved authoritative-write boundary; U9 naming/recovery unresolved. | AI + database/security | Usage/message table/column/policy grants after I2; real persistence call handling. | B1 A/U access, S1 revokes, S2 accounting. | Native usage forgery and assistant/tool impersonation denied; service audit measured and durable or visible failure. |
| A7 | Resolved native signup/repair contract; implementation/native evidence pending. | Identity + database/operations | Exactly one Auth trigger/latest body; each missing row; settings-only repair and missing subscription behavior. | B1 attachment and app repair; I6 unchanged. | Signup atomic; email failures rollback; existing UUID/values preserved; free access never depends on fabricated subscription. |
| A8 | Resolved requirement to disable unused ingress or authenticate provider callbacks; implementation choice remains. | Integration backend/security | Approved disabled-route behavior or per-provider signatures/replay/trusted connection mapping. | Application gate outside B1; SQL does not fix it. | Unsigned/forged/replayed callbacks cannot sync a body-selected user; no live provider traffic required for unit fixtures. |

### 7.3 D1–D8

| Finding | Status/type and required behavior | Decision owner | Required evidence | Authoring impact | Test acceptance criterion |
| --- | --- | --- | --- | --- | --- |
| D1 | Resolved postgres owner/pinned-path/explicit-ACL policy; native evidence pending. | Database/security | Every function signature, owner, definer flag, path, ACL/inheritance and FORCE RLS interaction, including replacement overloads. | Complete B1/S1 signature manifest required. | No unexpected executable overload or privilege/path escalation; intended helper evaluation works. |
| D2 | Resolved same-owner/scope reference rule. | Workout + database/security | Plan/session OLD/NEW mutation map and locking checks. | S1 structural/invariant work. | Foreign-user/cross-org plan references fail even via service; valid own relation persists. |
| D3 | Resolved single native signup attachment. | Identity/database | Auth-schema trigger manifest independent of public dump. | B1 mandatory attachment. | One real Auth insertion produces exactly one required personal set and signup subscription or fully rolls back. |
| D4 | Resolved role/admin boundary. | Security/backend | Fresh trusted app metadata and verified active memberships; legacy helpers never platform authority. | B1 grants, I2 and S1; retained programme/U1 routes. | Editable metadata/header/body, demoted admin, manager promotion and ordinary author cannot escalate. |
| D5 | Resolved service-only quota UUID boundary. | AI/database/security | All quota table/RPC grants/overloads; server-derived UUID and no reset path. | I6 unchanged/S1 audit. | anon/authenticated guessed UUID calls deny; concurrent legitimate cap remains 100 per anchored window. |
| D6 | Resolved least-privilege/default-ACL/PostgREST policy; native evidence pending. | Database/security/operations | Per-creator defaults, effective table/column/sequence/function/schema grants and native schema cache. | B0/B1/S1; no broad grant escape hatch. | Both forbidden REST and RPC operations deny; invoker nutrition view and required embeddings work. |
| D7 | Resolved recommended U1 schema/API contract; adoption pending. | Product + admin backend/database | Real UUID catalogue/episodes, actor propagation and no missing-table fallback. | S2 after approval; keep historical memberships unchanged. | Missing storage is explicit error; assignment persists/retries/revokes as U1-T. |
| D8 | Resolved client-binding principle; implementation pending, now also catalogue reads. | Backend domain owners/security | Per-request createUserClient(verified token) or separately authorized service-domain queries for intelligence, attendance, owner analytics **and ExerciseRepository**. Static wiring currently uses anonymous clients. | Application acceptance gate; do not grant anon access to private data to make routes work. | Anonymous reads denied; all retained authenticated/role-specific APIs return correct authorized records or explicit storage errors, not silent empty success. |

### 7.4 Reliability, tools and operational gates carried forward

R1 requires bounded prompt history independent of paginated display history: conversations over 30 exchanges must remain usable instead of failing the runner's 20-message guard. R2 requires terminal SSE done/error/abort/early-EOF handling and visible persisted-conversation recovery. R3 is U3 above. These are application acceptance gates, not evidence that adding tables fixes chat reliability.

Keep validated ToolRegistry execution through domain services, cross-user checks, mutation bounds and audit recovery; do not let raw goal/recovery queries escape the service boundary. Keep distributed short-window/concurrency/failure/cost protection as a separate open-registration gate; I6's durable daily quota is insufficient by itself. The earlier root TypeScript, provider-test isolation, mobile/error and monitoring/recovery findings remain open. No test suite or browser run was performed to close them here.

## 8. Remaining authoring blockers and decision closure

This phase has replaced unspecified U1/U2/U3 behavior with concrete recommended defaults. It has **not** supplied owner approval, executable enforcement, complete native metadata, a new frozen object manifest or accounting outage recovery. The complete package must not be described as SQL-ready merely because a recommendation exists.

| Gate | Concrete decision/evidence still required | Product versus implementation |
| --- | --- | --- |
| G1 | Adopt or amend U1's global nonbilling domain, modern catalogue/episode lifecycle and retained GET alias transition. No silent restriction to legacy-mapped users. | Product adoption of the specified alternative; actual schema/transaction names then implementation. |
| G2 | Adopt U2 completeness, freeze/supersede/no-unpublish policy, draft authoring surface and programme metadata freeze. | Product adoption; guard/lock/DTO manifest implementation. |
| G3 | Adopt U3 scopes, null-aware uniqueness strategy, default TTL/forget/purge behavior and visible memory-failure policy. | Product/retention adoption; exact platform inference and runtime refactor implementation. |
| G4 | Freeze all included/excluded objects, including every H decision, private ledger and U1/U9 additions. Record checkpoint/source deltas without false applied history. | Product necessity review plus database manifest. |
| G5 | Adopt U9 canonical ai_usage transition or obtain explicit revised naming instruction; settle per-call correlation/finalized-outcome and outage recovery design. | Instruction/product decision plus operational/database design. No agent waiver. |
| G6 | Approve the named S1 enforcement/lock/owner/ACL/cascade manifest, particularly safe cleanup exceptions without a caller-set bypass. | Security/database implementation review. |
| G7 | Approve exact isolated executor transaction-stream/parser/ledger protocol before authoring that executor. Current runners remain excluded. | Operations/database implementation review. |

No further *unstated* lifecycle choice is being deferred: the report recommends explicit outcomes for every requested programme/admin/memory step. The remaining product decisions are adoption or amendment of G1–G5, not discovery of missing table fields by trial-and-error SQL. U5 native evidence and U10 external obligations remain unresolved independently; provider resolution cannot be obtained from a source review.

**Bounded authoring candidates after separate authorization:** source-closed identity/profile/preferences/settings with native attachment, selected exercise base/reference columns, modern meals/invoker summary, corrected hydration/map storage, progress source columns, historical consumer/org billing dependencies, and the reviewed unchanged incremental chain. Each candidate needs an exact subset/dependency manifest; it is not permission to omit shared FK/type dependencies or include unreviewed grants. Programme storage may be included only with adopted U2 and explicit enforcement staging. Provisional accounting/new admin/memory/reset/executor pieces must not be swept into that approval implicitly.

## 9. Proposed next phase — separately authorized scope

Recommend **Phase 16D-1.3: contract adoption and frozen authoring manifest**, still offline if the owner wishes. Its reviewable output would record adoption/amendment of G1–G5, an exact object/dependency/ACL/signature manifest, the S1 lock/cleanup mechanism and the accounting/executor designs. This is proposed work, not authorization to begin it in this turn.

Once that manifest is accepted, a separate bounded SQL-authoring phase may create new versioned files only under backend/supabase/migrations and any explicitly approved isolated executor artifact. Preserve all existing canonical/source/backups/runners/environment files and every working-tree change. New provenance must describe actual new artifacts and transformations; do not populate historical ledger entries as if source history replayed. Keep I1–I6 source files unchanged; review any transaction-neutral execution stream as a derived artifact with its own checksum and parser tests.

Authoring approval must name B1/S1/S2 subset, function owners/signatures/grants, new versus compatibility objects, and required static acceptance checks. It does not approve applying SQL, starting the engine/app, connecting to any database, inspecting provider accounts, committing, pushing or production migration. Native setup/execution requires a later independent isolation/readiness authorization with exact image/role/default-ACL evidence. A real production upgrade is a further separate project with catalog/data preservation and recovery rehearsal.

## 10. Evidence index and preservation verification

### 10.1 Owning evidence

| Label | Actual repository sources inspected or traced |
| --- | --- |
| ADM | [AdminRepository](../../backend/src/modules/admin/repositories/AdminRepository.ts), [AdminController](../../backend/src/modules/admin/controllers/AdminController.ts), [AdminService](../../backend/src/modules/admin/services/AdminService.ts), [AdminSchemas](../../backend/src/modules/admin/domain/AdminSchemas.ts), [admin routes](../../backend/src/modules/admin/routes.ts), [frontend admin API](../../src/api/adminApi.ts), [admin hooks](../../src/hooks/queries/useAdmin.ts). |
| WKT | [WorkoutProgramRepository](../../backend/src/modules/workout/repositories/WorkoutProgramRepository.ts), [WorkoutProgramService](../../backend/src/modules/workout/services/WorkoutProgramService.ts), [AdminWorkoutController](../../backend/src/modules/workout/controllers/AdminWorkoutController.ts), [WorkoutSchemas](../../backend/src/modules/workout/domain/WorkoutSchemas.ts), [workout routes](../../backend/src/modules/workout/routes.ts), [WorkoutExecutionService](../../backend/src/modules/workout/services/WorkoutExecutionService.ts), [003 planning definitions](../../backend/supabase/migrations/003_workout_engine.sql), [10B execution](../../backend/supabase/migrations/phase_10b_workout_core_schema.sql). |
| MEM | [MemoryEngine](../../backend/src/modules/ai/agents/MemoryEngine.ts), [MemoryRetriever](../../backend/src/modules/ai/agents/MemoryRetriever.ts), [MemoryPolicy](../../backend/src/modules/ai/agents/MemoryPolicy.ts), [memory DTOs](../../backend/src/modules/ai/agents/memory.types.ts), [AgentRunner](../../backend/src/modules/ai/agents/AgentRunner.ts), [ConversationManager](../../backend/src/modules/ai/core/ConversationManager.ts), [ContextBuilder](../../backend/src/modules/ai/core/ContextBuilder.ts), [ToolRegistry](../../backend/src/modules/ai/tools/ToolRegistry.ts), [consumer registration](../../backend/src/modules/ai/routes.ts), [AIUsageRepository](../../backend/src/modules/ai/repositories/AIUsageRepository.ts), [AIController](../../backend/src/modules/ai/controllers/AIController.ts), [ToolExecutor](../../backend/src/modules/ai/core/ToolExecutor.ts). |
| INT | [intelligence routes](../../backend/src/modules/intelligence/routes.ts), [MemoryRepository](../../backend/src/modules/intelligence/repositories/MemoryRepository.ts), [4E intelligence schema](../../backend/supabase/migrations/phase_4e_intelligence.sql); RecommendationService remains a computed recommendation path rather than a recommendations table writer. |
| ID | [identity routes](../../backend/src/modules/identity/routes.ts), [IdentityController](../../backend/src/modules/identity/controllers/IdentityController.ts), [IdentityRepository](../../backend/src/modules/identity/repositories/IdentityRepository.ts), [IdentityService](../../backend/src/modules/identity/services/IdentityService.ts), [Phase 11 signup/reset](../../backend/supabase/migrations/phase_11_prelaunch_hardening.sql), [16B quota/repair/execution RPCs](../../backend/supabase/migrations/phase_16b_core_mvp.sql). |
| CAT | [ExerciseRepository](../../backend/src/modules/exercise/repositories/ExerciseRepository.ts), [ExerciseService](../../backend/src/modules/exercise/services/ExerciseService.ts), [ExerciseSchemas](../../backend/src/modules/exercise/domain/ExerciseSchemas.ts), [exercise routes](../../backend/src/modules/exercise/routes.ts), [4B catalogue](../../backend/supabase/migrations/phase_4b_exercise_domain.sql). |
| ORG | [organization repository](../../backend/src/modules/organization/organization.repository.ts), [organization routes](../../backend/src/modules/organization/organization.routes.ts), [organization DTOs](../../backend/src/modules/organization/organization.types.ts), [trainer routes](../../backend/src/modules/trainer/trainer.routes.ts), [trainer service](../../backend/src/modules/trainer/trainer.service.ts), [trainer DTOs](../../backend/src/modules/trainer/trainer.types.ts), [attendance repository](../../backend/src/modules/attendance/attendance.repository.ts), [owner analytics](../../backend/src/modules/analytics/ownerAnalytics.service.ts). |
| PRO | [progress routes](../../backend/src/modules/progress/routes.ts), [AchievementRepository](../../backend/src/modules/progress/repositories/AchievementRepository.ts), [ProgressRepository](../../backend/src/modules/progress/repositories/ProgressRepository.ts), [4D progress schema](../../backend/supabase/migrations/phase_4d_progress_analytics.sql). |
| FIN/SQL | Retained billing/organization/notification repository table references traced against [source PostgreSQL compatibility schema](../../schema-postgres.sql), [009 memory/usage](../../backend/supabase/migrations/009_ai_memory_and_usage.sql), [12B consumer usage](../../backend/supabase/migrations/phase_12b_consumer_analytics_persistence.sql), [12 legacy routines](../../backend/supabase/migrations/phase_12_legacy_routine_hardening.sql), [13B indexes](../../backend/supabase/migrations/phase_13b_foreign_key_indexes.sql), and the unchanged source objects/provenance in the prior report. No financial/provider state was inspected. |
| DB/DOC | [app mounts](../../backend/src/app/app.ts), [client constructors](../../backend/src/database/supabase.ts), [AGENTS.md](../../AGENTS.md), [Phase 16C](PHASE-16C-RELEASE-READINESS.md), [Phase 16D-1](PHASE-16D-1-MIGRATION-BASELINE-RECONCILIATION.md), [Phase 16D-1.1](PHASE-16D-1.1-CANONICAL-BASELINE-DESIGN.md), including exact object/source inventories. |

These citations support present source behavior. Proposed routes, fields and semantics are explicitly distinguished from those sources. No external web, provider or hosted-state lookup was performed.

### 10.2 Preservation method

Before creating this report, captured 1,204 path/content SHA-256 fingerprints: all tracked/nonignored untracked files, both environment files, nine ignored SQL backup artifacts and the legacy runner in addition to the captured staging runner. Captured all 225 expanded pre-existing Git status entries. Temporary verification manifests are outside the repository; environment contents/digests were not printed. The existing Phase 16D-1.1 report is part of the preservation set and is not edited in this phase.

Only pure filesystem/source/document reads, hashing and report construction are allowed. No repository module/test was imported, no SQL generated/executed, no runtime/dependency/configuration change, no database/network/provider connection, and no commit/push. Initial Docker Desktop/backend/dockerd process check found zero processes. Final independent comparison results follow after document validation.

### 10.3 Preservation and document checks

| Measurement | Result |
| --- | --- |
| Pre-existing captured files | 1,204 / 1,204 path/content SHA-256 fingerprints unchanged; zero missing files. |
| Original working tree | All 225 original expanded path/status entries preserved. Only this report is added. |
| Existing Phase 16D reports | Unchanged, including all contents of Phase 16D-1.1. |
| Protected artifacts | All 37 canonical migrations, 13 supplemental SQL files, 9 ignored SQL backups and 2 runners unchanged. |
| Environment/source/configuration/dependencies | No edits. Environment values/digests not printed; ignored dependency trees were not exhaustively content-hashed. |
| Database/provider/user data | No connection or operation occurred. Filesystem preservation is not claimed as a database catalog/data validation. |
| Docker | Zero Docker Desktop/backend/dockerd processes observed at initial and final checks; no Docker/WSL/PostgreSQL/Supabase/application startup performed. |
| Object audit | Exactly 103 distinct prior B1 table names covered, no missing/extra/duplicate table audit row. Eleven prior B1 functions, the view, seven enums, all 35 sequences and owned auxiliaries have explicit necessity/disposition rules. |
| Decision/security coverage | U1–U10, A1–A8 and D1–D8 present; programme, memory, native platform and executor/ledger covered separately. |
| Document integrity | Local evidence links resolve; no trailing whitespace or prohibited legacy AI naming. These are static document checks, not runtime/security acceptance. |
| Tests/execution | No unit/integration/browser/database test, build, application import, executable SQL authoring, migration run, installation, commit or push. |

## Final gate

| Requested decision | Verdict |
| --- | --- |
| Is the complete B1 contract ready for separate unrestricted authoring approval? | **No.** The earlier inventory cannot be copied unchanged into a complete artifact while G1–G7 remain open. |
| Can only bounded sections be authorized? | **Yes.** The owner may separately authorize named source-closed subsets with their exact dependencies and security manifest; no such authorization is supplied by this report. |
| Are additional product decisions required? | **Yes: adopt or amend the concrete U1/U2/U3 defaults, active/compatibility manifest and U9 naming transition.** The report specifies recommended outcomes; it does not infer approval. Remaining implementation/native/provider evidence is distinct from those product decisions. |

Stop after this report. No B1, S1 or S2 SQL has been authored. Docker stays stopped; original user UUIDs/data, financial history, canonical sources, backups, runners, configuration and all pre-existing working-tree changes remain outside any mutation scope.
