# STRIVA V2 — Phase 16E-4F: B+ dependency and baseline specification

21 November 2026 · Asia/Calcutta · Local source audit only

## 1. Executive verdict

**B+ is specified for review; execution is not approved or ready. Recommend B+2: a reviewed, schema-only representation of the dependency-complete pre-4B state, followed by the unchanged Phase 16E-4B migration in its own controlled transaction.** No baseline artifact, SQL, executor, workflow or fixture was created in this audit. No database, native service or provider was contacted, and no tests were executed.

**Fact:** Phase 15A is not a consumer-billing-only migration. It requires tenant membership, organization billing, scoped AI conversations/messages and Auth metadata. Phase 15B → 15C1 → 15C2 is an ordered chain: 15C1 drops the exact 15B RPC signature; 15C2 requires 15C1's termination column and installs an indirect subscription-to-checkout write. A manifest containing just 7A/7B and the four Phase 15 files cannot establish their entire security contract.

**Fact:** The exact Phase 11 signup function owner is not specified by the inspected historical SQL. Its explicit grants do not establish role membership, effective native privileges, table ownership or RLS bypass. The 4B guard preserves the predecessor owner; it does not decide whether that owner is appropriate. Native catalog verification and an explicit owner decision remain required.

**Fact:** The current 4B tests inspect source and exercise mocked demo identity. They do not create ordinary or demo users through native Auth. The account service can repair personal rows, so a successful account response cannot prove signup provisioning.

**Recommendation:** Include the minimal real organization/AI/B2B schema needed to retain the whole 15A security boundary, without claiming full organization workflows. Represent historical DML separately as exclusions. Keep the exact hardened signup predecessor and its trigger, all consumer financial structures/routines and their ACLs. Do not infer a safe unmodified historical replay order from filenames. Do not present this proposal as an approved executable manifest.

Evidence labels throughout: **Fact** = observable local source; **Inference** = consequence of those definitions, requiring native confirmation where indicated; **Recommendation** = future design; **Unresolved** = evidence/approval still missing. References use repository-relative paths and line numbers or exact object names. Hashes are raw file SHA-256, not normalized SQL hashes.

## 2. Approved scope and boundaries

The owner-approved B+ scope comprises native ordinary email signup, native demo signup, all four personal records, the Phase 11 hardened predecessor, the original 7A/7B financial foundation, and Phase 15A/B/C1/C2 checkout, verified-payment, refund, dispute, reversal and entitlement history. Both signup types must create no subscription or other financial record. Existing demo identity access must remain available without relying on a newly created subscription.

This authorization permits local file/Git inspection and **only this report** as a new file. It does not permit implementation, credential-store or `.env` reads, SQL execution, migration application, database access, runtime startup, Docker/WSL/Supabase startup, test users/data, downloads/installations, workflows, external/GitHub/provider requests, commits, pushes or deployment. Existing tracked and untracked work is preserved.

The proposed baseline is for a future **fresh, isolated native Supabase target**. It is not an upgrade script for an existing/shared project. Omitting historical data migrations is only defensible for that fresh target. An upgrade of existing financial history requires a different, explicitly reviewed data-transition manifest.

Source sets: 38 canonical SQL files under `backend/supabase/migrations/`; 13 supplemental SQL files identified below; relevant signup/financial service and test definitions. Existing reports are context, not proof of current native behavior. No generated schema JSON or historical test bootstrap substitutes for a native catalog.

## 3. Phase 15 dependency graph

```mermaid
flowchart TD
  N["Native PostgreSQL + Auth users/uid + native roles"]
  I["4A personal identity + timestamp helper"]
  O["008 selected organization/location/invitation schema"]
  M["8B membership + owner links; 11 membership helper"]
  AI["4F conversations/messages/tools + 8J tenant/scope"]
  B["7A enums/subscriptions/invoices/events/usage + 7B provider/trial columns"]
  OB["8H organization billing account/plan/subscription/invoice/events"]
  A["15A Auth-backed helpers + advisor/B2B policies + counts"]
  P["15B checkout/reserve/bind + verified receipt/event contracts"]
  C["15C1 11-argument event RPC + termination + transition/review state"]
  R["15C2 reversal/refund/dispute/audit + review view + coverage"]
  T["remember_consumer_checkout_end trigger writes checkout cutoff"]
  E["SubscriptionRepository + RazorpayProvider + EntitlementService"]
  N --> I
  N --> O
  O --> M
  I --> AI
  O --> AI
  M --> AI
  I --> B
  O --> OB
  M --> OB
  M --> A
  AI --> A
  OB --> A
  B --> A
  B --> P
  P --> C
  C --> R
  N --> R
  R --> T
  C --> T
  T --> P
  R --> E
  C --> E
```

The `T → P` edge is an indirect write dependency, not a requirement to install 15C2 before 15B. 15A and 15B are separate SQL branches sharing foundational objects; the proposed manifest orders 15A first for a deterministic security checkpoint. There is no direct call from 15B/C1/C2 to a 15A helper except the separate Auth metadata check inside reversal review. All four remain in the approved B+ scope.

### 3.1 Per-migration dependency closure

| Migration | Direct SQL/object dependency and supplied contract | Runtime, trigger and privilege closure |
| --- | --- | --- |
| `phase_15a_authorization_security.sql:2–138` | Requires `auth.users(id,email,raw_app_meta_data)`, `auth.uid()`; `organizations(id,owner_id)`; `organization_members(organization_id,user_id,status,role)`; `organization_invitations`; `ai_conversations(user_id,organization_id,scope,title,status,ended_at,updated_at)`; `ai_messages(content,tool_calls,tool_call_id)`; four organization billing relations with `organization_id`; and `subscriptions(tier,interval,status)`. Creates three functions, replaces conversation/B2B policies, removes member/invitation mutation policies, revokes client mutation rights and limits AI UPDATE columns. | `has_organization_management_access(uuid,boolean)` → `is_striva_platform_admin()` → Auth lookup/`auth.uid()`. `get_platform_subscription_counts()` → `is_striva_platform_admin()` → Auth, then subscriptions. All three are SECURITY DEFINER, stable, pinned `pg_catalog, pg_temp`; their owners must have narrowly justified reads/RLS behavior. AI message policy queries parent conversations, inheriting 15A scope protection. Conversation UPDATE fires the 4F timestamp trigger. Membership SELECT may use Phase 11 `is_org_member`, itself reading organizations/members under its definer identity. No new trigger, index, enum or extension is created here. |
| `phase_15b_consumer_billing_integrity.sql:4–296` | Requires 7A subscriptions/invoices/payment_events and 7B provider, Razorpay and trial columns; `auth.users(id)`; enums `subscription_tier`, `billing_interval`, `subscription_status` and existing invoice status. Creates checkout table, ownership FK, price/provider/state checks, unique/open indexes, RLS, service-only RPCs; adds verified-payment/receipt checks, unique invoice/payment IDs and event digest/outcome. | Three invoker RPCs use table row/composite types; `reserve_consumer_checkout` and `bind_legacy_consumer_checkout` inspect subscriptions and insert checkout rows; original `apply_consumer_billing_event` writes invoices, subscriptions, checkouts and events. Subscription updates fire 7A's timestamp trigger; after 15C2, matching inserts/termination updates also fire its checkout-end trigger. Invoker RPCs need service table privileges **and** effective RLS bypass/policies; EXECUTE alone is insufficient. No custom application function is called in these bodies. |
| `phase_15c1_billing_state_corrections.sql:4–237` | Requires the exact nine-argument 15B `apply_consumer_billing_event(text,text,uuid,integer,text,integer,timestamptz,jsonb,text)` to drop. Adds `subscriptions.razorpay_ended_at`, `consumer_checkouts.last_transition_at`, `payment_events_reversal_review_idx`; replaces RPC with eleven arguments, adding provider-ended time and signed state. Reclassifies specified old event rows (lines 8–17). | Replacement RPC retains 15B's row types, ownership checks, unique keys, table writes, locking and timestamp-trigger dependencies. Adds `isfinite`, timestamp checks, state arrays/overlap, transition ordering and retryable `P1501`. The final RPC is SECURITY INVOKER with pinned search path, browser EXECUTE revoked, service EXECUTE granted. 15B alone does not satisfy current application RPC calls. |
| `phase_15c2_consumer_reversal_policy.sql:3–422` | Requires 15B invoice payment-ID unique key and verified receipt columns, checkouts/provider ownership/mode, subscriptions and event IDs/digest/payload/status/outcome; requires 15C1 `razorpay_ended_at`. Creates four protected history tables, FKs/checks/indexes, identity sequence, stored generated cutoff, `consumer_checkouts.provider_ended_at`, checkout-end trigger/function, reversal RPC, review view and `paid_coverage(subscriptions)` computed field. Backfills checkout cutoff at lines 64–67. | `apply_consumer_reversal` reads Auth operator metadata and financial ownership joins; writes refund/dispute/reversal/audit/event state atomically. It calls no other custom application function. `paid_coverage` joins invoices, checkout and reversal rows under a definer, and checks subject or service role. The view reads events/disputes/audit/reversal tables under its view privilege context. `remember_consumer_checkout_end` is an invoker trigger updating checkouts when subscription termination is non-null. Service gets SELECT on history tables, not direct mutation; writes require the definer RPC owner's rights, including identity-sequence rights. Its caller must not gain broad writes as a workaround. |

### 3.2 Referenced columns, constraints and indexes

These lists describe function/DDL requirements, not merely names of relations.

- **Subscriptions:** 7A `id,user_id,tier,interval,status,current_period_start,current_period_end,cancel_at_period_end,canceled_at,updated_at`; 7B `provider,razorpay_subscription_id,razorpay_payment_id` plus retained `razorpay_customer_id,trial_started_at,trial_ends_at`; 15B `verified_paid_at,razorpay_state`; 15C1 `razorpay_ended_at`. PK, user UNIQUE, Razorpay subscription/customer UNIQUE, Auth CASCADE FK, trial-date check and `subscriptions_verified_charge_requires_provider_period` are structural dependencies. `ON CONFLICT(user_id)` requires its unique arbiter. The retained legacy provider columns are data-preservation fields, not an active provider integration.
- **Invoices:** `id,user_id,subscription_id,amount_paid,currency,status,paid_at` and 15B `razorpay_invoice_id,razorpay_payment_id,razorpay_subscription_id,billing_period_start,billing_period_end`; retained original invoice fields/defaults also remain. PK, Auth CASCADE FK, subscription SET NULL FK, unique provider invoice/payment IDs and `invoices_razorpay_receipt_requires_verified_details` must survive. `ON CONFLICT(razorpay_invoice_id)` and 15C2 payment-ID FKs depend on the unique keys, not an optional FK performance index.
- **Payment events:** `id,event_id,event_type,payload,status,error_message,processed_at,created_at,payload_sha256,outcome`; event-ID UNIQUE is required for idempotency and the 15C2 FKs. `status` is text, not a new enum: review outcomes are not a reason to invent an enum migration. Preserve `idx_payment_events_event_id` and the 15C1 partial review index.
- **Checkouts (15B lines 34–61):** `id,user_id,tier,interval,plan_id,amount_paise,currency,total_count,mode,provider_subscription_id,state,created_at,expires_at,revision,last_event_at,provider_state,provider_paid_count`; later `last_transition_at,provider_ended_at`. Preserve PK, Auth CASCADE FK, provider subscription UNIQUE; one open/creating row per user via `consumer_checkouts_one_open_per_user`; user index; pro tier, INR, fixed monthly/yearly amount checks; provider/plan patterns; positive count; test/live mode; creating-state/provider-null equivalence; expiry ordering. No FK to subscriptions or invoices is defined: ownership is additionally enforced by the functions and verified domain evidence, not by an invented FK.
- **15C2 histories:** `consumer_payment_reversals(payment_id,refunded_paise,refund_cutoff,dispute_cutoff,effective_termination_at)`; `consumer_processed_refunds(refund_id,payment_id,amount_paise,effective_epoch,timestamp_source,source_event_id)`; `consumer_payment_disputes(dispute_id,payment_id,amount_paise,status,effective_epoch,outcome_epoch,previous_final_epoch,timestamp_source,source_event_id)`; `consumer_reversal_review_audit(id,event_id,operator_id,reason,outcome,decided_at)`. Preserve all PKs, payment/event FKs, amount/time/source/status/reason checks, generated expression and identity sequence. Audit `operator_id` is a UUID without an Auth FK; its role validation is in the reversal function. Preserve `consumer_processed_refunds_payment_idx`, `consumer_payment_disputes_payment_idx`, `consumer_reversal_review_audit_event_idx`, and the partial `consumer_verified_invoices_user_idx`. There is no separate stored entitlement-history table in these sources.

Named 7A indexes also retained: `idx_subscriptions_user_id`, `idx_subscriptions_tier`, `idx_subscriptions_status`, `idx_invoices_user_id`, `idx_feature_usage_user_feature`. 7B adds `idx_subscriptions_trial_ends_at`, `idx_subscriptions_provider`, `idx_subscriptions_razorpay_sub_id`. PK/UNIQUE-generated index definitions and actual native names must be cataloged; a same-named, differently defined index is not acceptable.

### 3.3 Function-call and platform closure

**Fact:** Within Phase 15, the custom nested calls are the two 15A callers of `is_striva_platform_admin`. Other calls are PostgreSQL built-ins, native `auth.uid()`, or trigger invocation. Built-ins/features include PL/pgSQL and SQL languages; UUID/composite and enum types; JSONB operators, `jsonb_build_object`, `jsonb_to_record(set)`, aggregates/`to_jsonb`; regex; arrays/ANY/overlap; timestamps/`now`, `statement_timestamp`, `to_timestamp`, `isfinite`; `current_setting`; row locks, `pg_advisory_xact_lock(hashtextextended(...))`; ON CONFLICT, partial/unique indexes, FKs and stored generated/identity columns. The 4B guard additionally requires native `pg_proc`, `pg_trigger`, `pg_language`, ACL catalogs, `aclexplode`, `acldefault`, `has_function_privilege`, reg* casts, MD5, dynamic function DDL and catalog JSON comparison.

No Phase 15 source creates an extension or requires a named domain. Retained 7A/4F/tenant UUID defaults require `gen_random_uuid()` to resolve in the selected native PostgreSQL version/search path; verify that capability rather than install an extension speculatively. PostgreSQL 15+ is the proposed validation floor to match a modern native Supabase target, not evidence that a particular installed version exists. Record the actual server version and native service image digests later. Preserve four 7A enums (`subscription_tier`, `billing_interval`, `subscription_status`, `invoice_status`) and selected identity `fitness_level`; no new custom type is required by 15C1/C2 beyond table row types.

Exact 7A enum labels/order: `subscription_tier = free, pro, elite`; `billing_interval = monthly, yearly`; `subscription_status = active, past_due, canceled, trialing, incomplete`; `invoice_status = paid, open, void, uncollectible`. Selected 4A `fitness_level = beginner, intermediate, advanced, elite`. Checkout monthly/yearly price checks are 79900/699900 paise; do not change them while building a baseline.

| Final Phase 15 routine identity (all in public) | Return / execution context | Custom calls or indirect execution |
| --- | --- | --- |
| `is_striva_platform_admin()` | boolean; stable definer; authenticated EXECUTE | `auth.uid()` and native Auth lookup. |
| `has_organization_management_access(uuid,boolean)` | boolean; stable definer; authenticated EXECUTE | Calls `is_striva_platform_admin`; reads Auth/organization/member rows. |
| `get_platform_subscription_counts()` | TABLE(tier text, interval text, status text, subscription_count bigint); stable definer; authenticated EXECUTE | Calls platform helper, reads subscription grouping. |
| `reserve_consumer_checkout(uuid,uuid,billing_interval,text,integer,integer,text)` | consumer_checkouts composite; invoker; service EXECUTE | No custom nested call; locks user and reads subscription/checkout, inserts checkout. |
| `bind_legacy_consumer_checkout(uuid,uuid,text,text,integer,integer,text)` | consumer_checkouts composite; invoker; service EXECUTE | No custom nested call; requires exact existing subscription/owner binding. |
| `apply_consumer_billing_event(text,text,uuid,integer,text,integer,timestamptz,jsonb,text,timestamptz,text)` | text; invoker; service EXECUTE | Writes finance/event state; subscription timestamp and checkout-end triggers may run. Old nine-argument overload must be absent. |
| `remember_consumer_checkout_end()` | trigger; invoker; browser direct EXECUTE revoked | Attached to subscriptions; writes matching checkout cutoff. No direct service EXECUTE grant is added by 15C2. |
| `apply_consumer_reversal(text,text,jsonb,uuid,text,boolean)` | text; definer; service EXECUTE | Auth operator validation; financial/refund/dispute/audit/event reads and writes; identity-sequence dependency. |
| `paid_coverage(subscriptions)` | jsonb; stable definer; authenticated/service EXECUTE | PostgREST computed field with subject/service check; joins invoice, checkout and reversal state. |

All nine final Phase 15 functions pin `search_path = pg_catalog, pg_temp`. Historical source does not name their intended owners; native owner verification applies to each definer and the review view, not only signup. Additional custom dependencies reached through the selected graph are Phase 11 `is_org_member(uuid)` and the Phase 12 timestamp helper; the former is used by retained tenant read policies, the latter by timestamp triggers.

### 3.4 Dependency classes and disputed predecessors

| Source family | Classification with evidence | B+ consequence |
| --- | --- | --- |
| Phase 7A/7B | **Direct** schema/type/unique/FK dependencies of 15B/C1/C2 and subscription source of 15A counts. 7A timestamp function is an **indirect trigger** dependency. 7B trial/demo writes survive in the exact Phase 11 predecessor. | Required selected schema; preserve both old financial fixtures and modern history. Backfill/provider-alignment DML is not part of fresh schema representation. |
| Phase 11 | **Security/runtime** signup predecessor and membership-helper dependencies. Whole file also contains tenant data cleanup, demo-reset calls into numerous workout/legacy relations and workout-state routine (lines 36–237). | Exact signup body/ACL and hardened membership helper are selected. Do not label the complete Phase 11 file as replayed when those unrelated statements are omitted. |
| Phase 12 | **Indirect trigger/security** dependency through the final `update_modified_column` implementation (lines 45–64). Full script additionally requires legacy admin and maintenance relations. | Represent only the timestamp helper. Do not pull legacy admins, memberships, maintenance or scheduled jobs into signup/financial scope. |
| Phase 13B | **Not a correctness prerequisite** for any Phase 15 function by local source inspection. Sixteen indexes target AI, tenant, trainer, attendance, memory, workout and billing objects. Full file therefore has broader **direct** dependencies of its own. | Exclude full 13B from bounded B+; do not mark it executed. Existing equivalent indexes in a future existing target must not be dropped. Invoice/subscription FK performance coverage remains a limitation of this bounded fresh representation, not a missing unique key. |
| Phase 16B | **No direct or indirect SQL call** from Phase 15 or the 4B body to its functions. **Runtime:** account repair calls `ensure_consumer_profile` through `IdentityRepository.ensureProfile`, and UI fitness contracts use added columns. **Test-only:** 4B source test requires filename ordering after 16B; Phase 16B harness fabricates Auth and an HTTP adapter. | Exclude full 16B from native signup/financial baseline. Account/profile API journeys requiring it are outside this target. Do not call repair before provisioning evidence. The static sort-order test is not proof of a SQL prerequisite. |
| 008/8B/4F/8J/8H | **Direct** 15A table/column/policy requirements and **security** helper/parent-RLS dependencies. 8H plan table is a **transitive FK** dependency even though 15A never names it. 8B locations are a **transitive FK** dependency of membership/invitations. | Include real selected definitions. No stub tables or dummy security helpers. Scope includes these boundaries without expanding to full B2B workflow acceptance. |
| 9A | Its `is_org_manager` fixes the 8B member-mutation policy; 15A removes that policy entirely. No Phase 15 routine calls that helper. | Not required in the recommended final selected policy set; exclude it explicitly. A faithful full historical replay would need its owner/RLS safety gate before exposing intermediate membership policies. |
| Historical/supplemental SQL | Root additive identity duplicates Auth attachment and personal timestamp triggers. 001 differs from 4A on fitness table and preference type. Legacy schemas introduce integer identity and unrelated triggers. No selected Phase 15 routine reaches these tables. | No required supplemental input for the selected closure. Exclusions are bounded-source findings, not a claim about the deployed catalog. Full Phase 11 demo reset would change that conclusion and is excluded. |

### 3.5 Runtime ownership and payment evidence boundary

`SubscriptionRepository.ts` calls `reserve_consumer_checkout`, `bind_legacy_consumer_checkout`, eleven-argument `apply_consumer_billing_event`, `apply_consumer_reversal`, and selects `subscriptions` with `paid_coverage` (lines 26, 48, 106, 134, 169). Its event registration checks stored digest/identity and handles revision/retry errors. `BillingService.ts` verifies completion/webhook signatures and hashes raw webhook bodies; `RazorpayProvider.ts:153–174` verifies captured status, invoice/subscription/payment binding, amounts, currency and paid periods; signature comparison uses HMAC SHA-256 and constant-time comparison (`:177–196`). `ConsumerReversalService.ts` collects fresh provider evidence before the reversal RPC. `EntitlementService.ts:80–175` derives paid access from coverage, cancellation, refund/dispute cutoffs and current time.

**Inference:** Direct privileged RPC calls with synthetic inputs can test database invariants, not prove that money was captured or a provider signature was authentic. The SQL trusts the authorized server to supply verified evidence. User-bound native Data API reads are needed in addition to server-client calls, since a service-role read can bypass RLS. No provider call is needed to prove preservation across 4B; actual merchant obligations require separately authorized provider validation outside B+.

## 4. Identity/signup dependency graph

```mermaid
flowchart TD
  U["Native ordinary/demo email signup → auth.users INSERT"]
  T["on_auth_user_created: one enabled AFTER INSERT row trigger"]
  H["Exact Phase 11 handle_new_user() → 4B in-place body replacement"]
  P["profiles: Auth UUID + email/name/avatar; organization NULL"]
  F["v2_fitness_profiles: same UUID"]
  R["user_preferences: same UUID"]
  S["member_settings: same UUID"]
  C["Inspect four committed rows BEFORE account/repair calls"]
  D["Verified demo identity → existing identity entitlement"]
  U --> T --> H
  H --> P
  P --> F
  P --> R
  P --> S
  F --> C
  R --> C
  S --> C
  U --> D
```

**Fact:** 4B's new body performs exactly four conflict-safe inserts and `RETURN NEW`, copying only Auth ID/email and `full_name`/`avatar_url` from user metadata. It has no ordinary/demo branch and no organization, subscription, invoice, checkout or event write. Auth user creation and its trigger are one native database operation; HTTP email-confirmation/session behavior is separate and must be observed through real Auth.

### 4.1 Downstream trigger audit on the four personal tables

| Table | Source triggers and FK/default behavior | Indirect financial-write finding |
| --- | --- | --- |
| `profiles` | `update_profiles_modtime`, BEFORE UPDATE → `update_modified_column()` (4A:94; 001:87; root additive:87). PK/FK → `auth.users(id)` CASCADE; email UNIQUE NOT NULL. Selected `organization_id` is nullable with **no default** (Phase 11:36–48). | Known trigger only assigns `NEW.updated_at` and returns it. It does not execute on INSERT or DO NOTHING conflict, and does not create finance/membership. Historical 008 default could silently assign a tenant without creating membership, so remove it in represented state and test NULL. |
| `v2_fitness_profiles` | `update_fitness_profiles_modtime`, BEFORE UPDATE → timestamp helper (4A:97; root additive:88); FK to profiles CASCADE. | No source-defined INSERT financial trigger found. 001 uses the same trigger name on the different `fitness_profiles` table; name-only existence tests can skip modern attachment if 001 is replayed first. Compare relation + trigger + function, not just name. |
| `user_preferences` | `update_user_preferences_modtime`, BEFORE UPDATE → timestamp helper (4A:100; 001:89); FK to profiles CASCADE. | No finance write in known trigger. 001's enum preference versus 4A's text preference is a conflicting shape, not resolved by IF NOT EXISTS. Select 4A's text shape for this fresh baseline, subject to owner approval. |
| `member_settings` | `update_member_settings_modtime`, BEFORE UPDATE → timestamp helper (4A:103; 001:90); FK to profiles CASCADE. | No finance write in known trigger. Ordinary and demo defaults must be identical to the approved selected schema. |

The local canonical and supplemental SQL search found these timestamp attachments and the historical Auth signup bodies as the relevant paths. Phase 7A backfills subscriptions from profiles only when its script is run; it is **not** a profile INSERT trigger. Phase 7B and Phase 11 signup bodies do create subscriptions and must be replaced by 4B. Phase 15C2's subscription trigger only updates matching checkout cutoffs; it does not create a subscription from a personal row.

**Unresolved/native gate:** Inventory every enabled trigger and its function body, rule, FK action, default/generated expression, partition attachment and relevant DDL event trigger on the actual target. 4B checks other attachments of `handle_new_user`, but does **not** reject unrelated Auth triggers or additional personal-table triggers. Local source absence cannot rule out dashboard/manual/native additions. Fail preflight on any unapproved indirect write path. Do not disable triggers/RLS to make signup pass.

### 4.2 Repair masking and identity escalation

`IdentityService.getAccount` reads personal records, then calls repair on missing rows (`backend/src/modules/identity/services/IdentityService.ts:21–37`). `IdentityRepository.ts:16` invokes Phase 16B `ensure_consumer_profile`. The Phase 16B PostgreSQL test explicitly calls repair (`backend/tests/integration/phase16b_core_postgres.integration.test.ts:125`). These are unsuitable as the first provisioning assertion.

The future harness must hold application account/bootstrap requests until a privileged, read-only observation confirms each of the four rows for the Auth UUID. Read `member_settings` explicitly: the account aggregate itself only collects profile/fitness/preferences. Save both positive row evidence and zero finance/membership deltas, then permit later application checks. Missing rows are a signup failure even if repair would succeed.

`requireAuth` verifies a bearer token with native Supabase Auth (`backend/src/middleware/auth.middleware.ts:25–42`). Current trusted-role handling must use app metadata, never user-editable signup metadata. Test hostile `role`/tenant metadata without expecting any elevated role or membership. `AuthContext.tsx:43` and `EntitlementService.ts:178` contain existing demo identity handling; frontend role labels alone are not authorization evidence.

## 5. Exact candidate manifest

**Recommendation, not an executable baseline:** The following B+2 order is deterministic by component dependencies. `Represented` means selected schema/routine state in a future separately reviewed artifact; it never means the source migration ran. `Executed` means the future harness would execute the exact source bytes. **No entry was executed here.** Original SHA-256 identifies provenance only; represented/transformed artifact hashes are **unresolved because no artifact exists**.

N00 is an external prerequisite: real native PostgreSQL, Auth/GoTrue, `auth.users`, native `auth.uid`, `postgres`, `supabase_auth_admin`, `service_role`, `authenticated`, `anon`, native schema privileges and Auth trigger-creation authority. Original source path/hash: **not a local migration; unresolved native distribution/image provenance**. No fabricated Auth tables, roles, JWT helper or transport adapter is permitted. Its postcondition is a recorded native catalog/service identity and approved ACL/owner contract, with no existing application schema.

All represented components are installed by **one transaction owner: the future baseline executor**, in one transaction on that isolated target. No historical outer BEGIN/COMMIT is embedded into that artifact. Component order is construction order; final catalog comparison occurs after all selected supersessions, so intermediate historical helper/policy variants are never exposed to application traffic. The later 4B application is a separate executor-owned transaction. Native Auth owns each future signup transaction.

D = future approved migration/DDL role (precise identity unresolved); A = native `supabase_auth_admin`. Every native role/table/schema/sequence right is subject to section 6; these labels are not new grants. `Source / future` in Tx distinguishes historical transaction ownership from the recommended executor-owned artifact. B01, B04 and B10 are split into stable component IDs to make all ordering edges explicit.

| Stable ID | Original source / exact SHA-256 | Dependencies | Objects supplied / expected catalog postconditions | Roles required | Tx (source / future) | Disposition / reason / source evidence |
| --- | --- | --- | --- | --- | --- | --- |
| B01a | [phase_4a_identity_bridge.sql](../../backend/supabase/migrations/phase_4a_identity_bridge.sql)<br>`1cd937dfd35a0ac94f0b09b9a00b54f807516f33d6eacb540defd5d72e56dc58` | N00 | Four personal tables; fitness_level; PK/FKs/defaults; text preferences. Catalog: exactly selected 4A shapes, no tenant default, RLS required before commit. | D (owner unresolved) | Executor / executor | Represented: table/type part only; omit backfills, old signup function and attachment. Source table definitions, section 1. |
| B02 | [phase_12_legacy_routine_hardening.sql](../../backend/supabase/migrations/phase_12_legacy_routine_hardening.sql)<br>`a53f714c7adbcebd81bf08daa8c16557f073cd9a1c990f0324c314f07b9396de` | N00 | update_modified_column(), invoker, pinned path, exact Phase 12 ACL/body. Catalog: no finance writes. | D; authenticated/service_role/postgres retain EXECUTE | Executor / executor | Represented: lines 45–64 only; legacy admin/maintenance excluded. |
| B01b | [phase_4a_identity_bridge.sql](../../backend/supabase/migrations/phase_4a_identity_bridge.sql)<br>`1cd937dfd35a0ac94f0b09b9a00b54f807516f33d6eacb540defd5d72e56dc58` | B01a, B02, N00 | Four personal timestamp triggers bound to correct tables; eight own-row policies; RLS. Catalog: no extra INSERT/finance trigger. | D; native browser table/schema ACL unresolved | Executor / executor | Represented: sections 2 timestamp attachments and 3 RLS only; attachment by relation, not global name. |
| B03 | [008_multi_tenant_saas_foundation.sql](../../backend/supabase/migrations/008_multi_tenant_saas_foundation.sql)<br>`c2f5ef4f0be3687a7ca68467e56d6e8750ed5b7c4ec6e4816b49ad2ccc0bab8e` | B01a, N00 | Real organizations/locations/invitations tables, their original PK/FKs/unique keys; nullable profiles.organization_id with no default. Catalog: no fallback seed/default or GUC authorization. | D | Executor / executor | Represented selected schema only (sections 1/2/7/9); unrelated tenant tables/seeds/policies excluded. |
| B04a | [phase_8b_organization_staff_foundation.sql](../../backend/supabase/migrations/phase_8b_organization_staff_foundation.sql)<br>`e04751e671f165732a9ed485dbb92909df63e7e4f93f15f35a18ba1bb9c93232` | B03, N00 | organizations.owner_id, real organization_members, invitation extensions, FK/unique/index/RLS state. Catalog: active/status/role/location fields, no staff backfill. | D | Executor / executor | Represented schema in sections 1–4; no obsolete manager policies or staff copying. |
| B10a | [phase_11_prelaunch_hardening.sql](../../backend/supabase/migrations/phase_11_prelaunch_hardening.sql)<br>`60a21ec0fe50a7755f00295e4a336a715963d4f0e1d3c4a8b3b37c616a6c1701` | B03, B04a, N00 | is_org_member(uuid), stable definer/search path and ACL. Catalog: exact hardened helper; native owner/RLS nonrecursion proven later. | D; helper owner unresolved; authenticated/service_role EXECUTE | Executor / executor | Represented lines 193–221. Signature resolves real org/member tables; no stub or unrelated reset. |
| B04b | [phase_8b_organization_staff_foundation.sql](../../backend/supabase/migrations/phase_8b_organization_staff_foundation.sql)<br>`e04751e671f165732a9ed485dbb92909df63e7e4f93f15f35a18ba1bb9c93232` | B04a, B10a | Four selected tenant SELECT policies for organizations/members/locations/invitations; RLS stays enabled. Catalog: no missing-table references and no removed mutation policy. | D; exact native read ACL unresolved | Executor / executor | Represented selected read-policy subset of section 6; owner review required for bounded organization surface. |
| B05 | [phase_4f_ai_runtime.sql](../../backend/supabase/migrations/phase_4f_ai_runtime.sql)<br>`21a417eedd31b479df76b9cdd5da38a05aea54637d6b11c701df6399364b88ec` | B02, N00 | Real conversations/messages/tool executions with FK/index/default/RLS/parent-message policy and conversation timestamp. Catalog: exact referenced AI columns. | D; native grants unresolved | Executor / executor | Represented schema/routines/security; old conversation policy superseded by B11; no runtime/model call. |
| B06 | [phase_8j_b2b_trinetra.sql](../../backend/supabase/migrations/phase_8j_b2b_trinetra.sql)<br>`3700b4859639a868bd6f1dd212f5d9c2feeee0521d4ceff44f43e3f5eae95cd6` | B03, B04a, B05 | Conversation organization FK, scope CHECK/default and three indexes. Catalog: 15A-ready tenant/scope columns. | D | Executor / executor | Represented sections 1–2; final conversation policy comes from B11, not obsolete metadata/staff checks. |
| B07 | [phase_7a_billing.sql](../../backend/supabase/migrations/phase_7a_billing.sql)<br>`86669dc17dc7b2785d246bb1d392fd2a43f6c93c081a53df11b9100abdb56ddf` | B01a, B02, N00 | Four billing enums; subscriptions/invoices/payment_events/feature_usage, all retained columns/FKs/unique/default/index/timestamp/RLS. Catalog: original foundation complete. | D; exact native table read grants unresolved | Executor / executor | Represented all schema effects; exclude final profile-to-subscription INSERT backfill. |
| B08 | [phase_7b_trial_foundation.sql](../../backend/supabase/migrations/phase_7b_trial_foundation.sql)<br>`9eac8afd22023d17f17f6eea094b4e0e4108d6b1e86f02e11d354095fd13aec0` | B01a, B07, N00 | Provider/trial columns, unique/date checks/indexes; temporary original signup function and one Auth attachment. Catalog: final function later replaced by B10b, trigger AFTER INSERT ROW enabled. | D with native Auth trigger authority; A and signup owner as approved | Executor / executor | Represented sections 1–5; source section 6 provider UPDATE excluded. No Auth traffic during intermediate construction. |
| B09 | [phase_8h_organization_billing.sql](../../backend/supabase/migrations/phase_8h_organization_billing.sql)<br>`8b580737a2a347203a4c414bf9632df2bfd5aaf098698acdd39eb8f4aa11880a` | B03, B04a, N00 | Five B2B billing tables incl. plan FK parent, all PK/FK/check/unique/index/RLS; plan read policy. Catalog: four protected policies later supplied by B11. | D; native read grants unresolved | Executor / executor | Represented sections 1–5/7/8 final effects; omit section 6 plan seed and superseded policies. |
| B10b | [phase_11_prelaunch_hardening.sql](../../backend/supabase/migrations/phase_11_prelaunch_hardening.sql)<br>`60a21ec0fe50a7755f00295e4a336a715963d4f0e1d3c4a8b3b37c616a6c1701` | B01a, B07, B08, N00 | Exact hardened signup predecessor/comment/ACL; no-default profile tenant contract. Catalog: body MD5 ed8d14d33e8bc13571d7bbe0444669e2, required role EXECUTE, browser denial. | D; signup owner unresolved; A/service_role/postgres EXECUTE | Executor / executor | Represented lines 141–188; tenant no-default effect, no cleanup DML/reset/workout routine. Preserve existing function OID through replacement. |
| B11 | [phase_15a_authorization_security.sql](../../backend/supabase/migrations/phase_15a_authorization_security.sql)<br>`dc3fc950422c9ad4025d82b4f6492333a17becb953965d27fec7392ae8b56bbb` | B03, B04a, B04b, B10a, B05, B06, B07, B09, N00 | Three authorization/count functions; final advisor/consumer/B2B policies, member/invite revokes, column UPDATE grants. Catalog: complete selected 15A security effect, no competing permissive policy. | D; native definer owner reads unresolved; authenticated EXECUTE | File / executor | Represented entire schema/security effects; historical outer transaction represented as provenance only. Facts in source lines 6–136. |
| B12 | [phase_15b_consumer_billing_integrity.sql](../../backend/supabase/migrations/phase_15b_consumer_billing_integrity.sql)<br>`1d4f357d444a0fdbce2f4f84d6f7db0d44be7c93e87d10c356beb95364266c1f` | B07, B08, B02, N00 | Checkout/verified receipt/event schema, checks/indexes/RLS; reserve and legacy-bind RPCs; service rights. Catalog: required unique/FK arbiters, browser denial; final apply RPC comes from B13. | D; service_role invoker EXECUTE/table rights + native RLS capability | File / executor | Represented final schema/reserve/bind effects; obsolete nine-argument apply RPC excluded/superseded, not falsely marked dropped. |
| B13 | [phase_15c1_billing_state_corrections.sql](../../backend/supabase/migrations/phase_15c1_billing_state_corrections.sql)<br>`0f6b53e234d4793ac7b1d37295d86ef68131cabf6b51440cb8d77392af2d120f` | B12, B07, B08, B02 | Termination/transition columns, review index, final eleven-argument billing event RPC. Catalog: old nine-argument overload absent, service-only invoker, fixed path. | D; service_role invoker writes/EXECUTE | File / executor | Represented schema/final RPC; omit lines 8–17 event DML; old-signature DROP is provenance of supersession, not execution. |
| B14 | [phase_15c2_consumer_reversal_policy.sql](../../backend/supabase/migrations/phase_15c2_consumer_reversal_policy.sql)<br>`fab2d4bf6ed077fb2d5caa09948fb061b04ac6c2bd05696a607899387915ea7c` | B12, B13, B07, N00 | Four history tables/FKs/sequence/generated cutoff/indexes/RLS/ACL, checkout cutoff, invoker trigger, definer reversal/coverage, service-only view. Catalog: exact constraints/owners/security and derived history joins. | D; definer/view owners unresolved; service_role SELECT/RPC; authenticated own paid_coverage | File / executor | Represented all schema/routine/security effects; omit lines 64–67 backfill. Never grant service direct history writes to replace definer semantics. |
| B15 | [phase_16e4b_signup_subscription_removal.sql](../../backend/supabase/migrations/phase_16e4b_signup_subscription_removal.sql)<br>`44f57337f0743cebb4c35885e82f516f4fd9c3621a0bd08e842c21152b061be1` | All prior selected components; B10b exact predecessor/ACL; B08 trigger; approved native owners and preserved fixtures | In-place four-write signup function only. Catalog: all non-prosrc routine fields and entire Auth trigger row unchanged, no finance mutation. | Approved replacing function owner/DDL authority; native A/service_role/postgres effective EXECUTE | Single DO, executor / separate executor | Executed unchanged source in future only; final candidate, not run here. Embedded catalog guards must pass. |

### 5.1 Exact representation boundaries and security postconditions

- **B01:** Select 4A's four real personal table definitions, `fitness_level` enum, defaults, PK/FKs, eight own-row SELECT/UPDATE policies, and four timestamp attachments. Select text `unit_system`; omit unused `preferred_unit` and legacy `fitness_profiles`. A timestamp helper must exist before attachment creation; its final implementation is B02. The artifact must order helper definition before attachments even though B02's provenance row follows B01. No backfills or initial Auth trigger/function are represented from 4A. No client INSERT policy is added. Table/schema grants require a native privilege inventory and reviewed exact grant list; source policies alone do not supply missing ACLs.
- **B02:** Final `public.update_modified_column()` exactly follows Phase 12's invoker/search-path/body/grant effects. It supplies the common helper used by B01/B05/B07. Represent its definition before B01 attachments as a shared prerequisite; B01/B02 are one construction group, not separately executable migrations. No admin helper, membership maintenance, scheduler or legacy timestamp helper is included.
- **B03/B04:** Retain actual `organizations`, `organization_locations`, `organization_invitations` definitions and nullable `profiles.organization_id` from 008, with 8B owner/member/invitation fields and genuine PK/FKs/indexes. Retain 8B's four relevant own-tenant SELECT policies on organizations, memberships, locations and invitations using `is_org_member`. Install its final hardened Phase 11 helper before the policies that require it. A construction group may therefore emit B10's membership helper before these policies; it has only N00/B03/B04 table dependencies. Do not create policies referring to excluded branding/settings/staff/audit/role tables. Do not include fallback organization/location seeds, profile default, staff copying, custom-GUC policies or the mutation policies subsequently removed by 15A. This is a **review-required selected security surface**, not a claim to reproduce all 8B management workflows. Browser mutation privileges on memberships/invitations still follow exact 15A revocations.
- **B05/B06:** Real 4F conversations/messages/tool-audit tables, PK/FKs, timestamp behavior, RLS and message/tool policies; add 8J `organization_id` FK, scope CHECK/default and three indexes. Use final 15A conversation policies instead of transient 8J policies. Parent conversation RLS must constrain message access. No agent memory/usage/AI request execution is needed by 15A. Do not copy raw-user-metadata privilege checks from superseded 8J policies.
- **B07/B08:** All 7A billing table columns (including retained legacy fields), four enums, constraints, indexes, timestamp triggers and RLS; 7B provider/trial fields, unique keys, trial check, indexes and single Auth attachment. For construction, install 7B's original function before its attachment, then replace it with exact B10 Phase 11 text. No Auth traffic is permitted during this intermediate state. Omit 7A profile-to-subscription backfill and 7B null-provider UPDATE. The pre-4B checkpoint intentionally has the exact old provisioning function; it is never the public final product state.
- **B09:** All five real 8H billing table definitions, FK/unique/check/index/RLS state and plan-read policy; final four protected billing policies come from B11. Do not seed any commercial or unconfigured plan rows. Do not invent a timestamp trigger for these tables: 8H defines timestamp columns but no such trigger.
- **B10:** Exact Phase 11 `handle_new_user` body, SECURITY DEFINER/search path/comment/ACL effects and hardened `is_org_member` function/ACL; nullable/no-default profile tenant contract. Exclude tenant cleanup DML, `reset_demo_account` and workout-state routine. Membership helper's table-owner/RLS bypass must be verified to avoid recursion. No owner alteration is guessed.
- **B11:** Preserve the entire final 15A helper/policy/revoke/column-grant/counts effects. Outer transaction markers are not object provenance. Helpers need native definer access to Auth/tenant tables; all resulting permissive policies must be enumerated together. Exactly preserving the named policy is insufficient if another policy ORs around it.
- **B12/B13:** Represent 15B schema/reserve/bind state and the **final 15C1 eleven-argument billing-event RPC**. Do not install the obsolete nine-argument overload in the final catalog. Preserve its historical provenance and explicit absence postcondition instead of falsely recording a successful DROP. Omit 15C1 event reclassification DML in fresh schema construction; separately specify its behavior for a future authorized existing-data transition test.
- **B14:** Preserve all 15C2 tables/checks/indexes/RLS/ACLs, identity sequence, generated cutoff, `provider_ended_at`, trigger/function, reversal RPC, review view and paid coverage field. Omit only the checkout-cutoff backfill in the fresh schema representation. The trigger is invoker, the other two callable functions are definers. The view is not declared security-invoker in the source: explicitly verify its owner/underlying access, expose only to service, and do not silently change view security semantics.
- **B15:** Apply the exact unchanged 4B source only after its exact predecessor/ACL/trigger conditions and all preservation fixtures/checkpoints are attested. Never strip its guards, alter its embedded predecessor MD5 or broaden ACLs to satisfy it.

**Exact construction order:** N00 → B01a → B02 → B01b → B03 → B04a → B10a → B04b → B05 → B06 → B07 → B08 → B09 → B10b → B11 → B12 → B13 → B14. Commit baseline/catalog/provenance ledger together. B15 runs later, with pre/post evidence. The split component IDs in the manifest put each helper before its dependent trigger/policy; no separate helper stub is introduced. Within a component, create types and parent tables before children, functions before dependent triggers/policies, and views/computed fields after their input tables. Enable all selected RLS before commit.

### 5.2 Canonical sources excluded from execution/representation

For **each** excluded row: transaction/roles for proposed B+ execution = none; source dependencies and objects are listed for audit only; expected postcondition = the component is absent from this fresh bounded target and no applied-history entry names that source. Final overlapping objects supplied elsewhere are identified. Exclusion does not authorize deleting those objects or records from an existing project. Source transaction classification is still recorded. Reasons are source evidence, not successful replay claims.

| Stable ID | Original source / exact SHA-256 | Historical dependencies / objects (source evidence) | Exclusion reason / supplied alternative | Source Tx |
| --- | --- | --- | --- | --- |
| X01 | [001_identity_domain.sql](../../backend/supabase/migrations/001_identity_domain.sql)<br>`b9937034fdd7546e2aa630ac3d5ad1641a32acacc48d6f9b53311f1c482ac92f` | Native Auth + timestamp helper; supplies legacy fitness_profiles and enum-unit preferences, old signup/trigger. | Competes with selected B01a/B01b; duplicate naming/shape/trigger guard conflict. Own-row state selected from 4A instead. | Executor |
| X02 | [002_exercise_library.sql](../../backend/supabase/migrations/002_exercise_library.sql)<br>`e288ff8c918e0d285029b47da45361d9586a8cd2a7ab56c32ae57923aa832464` | Exercise lookup/catalog/variation schema and timestamp helper. | No selected Phase 15/4B reference to catalogue. Historical variation key shape not needed. | Executor |
| X03 | [003_workout_engine.sql](../../backend/supabase/migrations/003_workout_engine.sql)<br>`fbde23392b7467ef37998452f4b032e08f9f137dba805d83f9b615c485879295` | Auth, exercise catalogue, planning hierarchy and timestamp helper; workout/session/set/event objects. | Full Phase 11 reset or 13B/16B would require workout closure; selected signup/financial graph does not. | Executor |
| X04 | [004_progress_analytics.sql](../../backend/supabase/migrations/004_progress_analytics.sql)<br>`51bed413062fb238ef55ae5b82075bc036f28b1a6ddbe735aa4ba755bd337c98` | Auth/progress enums, snapshots/statistics/achievement objects and timestamp helper. | No selected Phase 15 or signup call; progress journey excluded. | Executor |
| X05 | [005_intelligence_domain.sql](../../backend/supabase/migrations/005_intelligence_domain.sql)<br>`057275f4399a86dbd894b82ad4fe3da826ef819d55b5d254e5f762e25630e90c` | Auth, AI memory/recovery/nutrition/goal/recommendation objects, timestamp helper. | No selected 15A conversation policy dependency on these objects. AI feature runtime excluded. | Executor |
| X06 | [006_ai_runtime.sql](../../backend/supabase/migrations/006_ai_runtime.sql)<br>`f060a38741e901dc5fc5c666bdfd888be1bc00e7dbf6e90a82ab7a52801bec68` | Auth, conversations/messages/tool executions, timestamp helper. | Overlaps B05 real 4F schema; do not create duplicate runtime schema or attach same-named triggers. | Executor |
| X07 | [009_ai_memory_and_usage.sql](../../backend/supabase/migrations/009_ai_memory_and_usage.sql)<br>`bdfbe1e9faece81723c44de1000a6f239e2f1a99a7ce5f4f3616a342ad6b0ecc` | Auth + organizations; ai_agent_memories and ai_usage_analytics. | 15A requires conversations/messages, not memories/usage. Full 13B references memories, but that branch is excluded. | Executor |
| X08 | [010_analytics_and_attendance.sql](../../backend/supabase/migrations/010_analytics_and_attendance.sql)<br>`39b835b00e4d3a3ddab3c7865f1ead89fabc114a9f932c44e0ff2739af5ec99c` | Auth/org/location attendance plus indexes on other domain tables. | Attendance and broad index assumptions are outside selected closure; not needed by 15A helpers. | Executor |
| X09 | [011_phase3_tenant_rls_consolidation.sql](../../backend/supabase/migrations/011_phase3_tenant_rls_consolidation.sql)<br>`e9e46c6ccaadc0277c778032fe44b72785c2f93a0987c3d34daaa3674a7571e1` | Legacy identity map, org membership, workout/nutrition/water/attendance tables and policies. | Incompatible legacy map/policy set and broad missing-domain assumptions. Selected current Auth/org helpers and own-row policies supply required security. | Executor |
| X10 | [phase_4b_exercise_domain.sql](../../backend/supabase/migrations/phase_4b_exercise_domain.sql)<br>`ee32d56dd736283e71c8f0e67e9a662925de2972823d6cbe94edcceaa0ffde3a` | Exercise catalogue/lookups/variation relations; native Auth and timestamp helper. | No selected financial/signup catalogue dependency. Must be reconsidered if 16B workout extension approved. | Executor |
| X11 | [phase_4d_progress_analytics.sql](../../backend/supabase/migrations/phase_4d_progress_analytics.sql)<br>`6d34f0965843c291e1af87e1556b78b97c7f6f9bdec2b89098e5dd8216deffb6` | Auth, progress/achievement state and timestamp helper. | Progress UI/API excluded; no selected Phase 15 nested call. | Executor |
| X12 | [phase_4e_intelligence.sql](../../backend/supabase/migrations/phase_4e_intelligence.sql)<br>`fdef7c5078b3fae516e9e72f42c43bf8f5b8f67b933e4584d000d7c38760870f` | Auth, AI memory, recovery, goals/recommendations and timestamp helper. | No selected 15A table/function reference; entire feature journey excluded. | Executor |
| X13 | [phase_8d_member_management.sql](../../backend/supabase/migrations/phase_8d_member_management.sql)<br>`7a1767ee48c489d51f6b4f68e9e869fccb0756e573da709dbf338402a343e95e` | Organization membership/profile FK/status metadata. | 15A's required role/status/owner membership columns already exist in B04a. Additional profile FK/management metadata not a prerequisite; no claim to test it. | Executor |
| X14 | [phase_8f_trainer_assignments.sql](../../backend/supabase/migrations/phase_8f_trainer_assignments.sql)<br>`2985a5c4eb8ececf59855c8a845e8b95a7b6d1fdcc6ca5246b55c6adb9562c95` | Organizations/profiles + trainer/member assignments and tenant policy helpers. | Only full 13B index branch/trainer workflow requires this; excluded. | Executor |
| X15 | [phase_8i_organization_notifications.sql](../../backend/supabase/migrations/phase_8i_organization_notifications.sql)<br>`69d84f02b076f326d0c069fa9ddbbb20322bb478b9a8501e48af20c601a94a0e` | Organization/Auth recipient notification table and tenant policies. | No selected function or trigger calls notifications. | Executor |
| X16 | [phase_8i_1_recipient_read_state.sql](../../backend/supabase/migrations/phase_8i_1_recipient_read_state.sql)<br>`5a96619162d7f2e6539e6b0df012d412e220415d61cc078d8098660e01d9af8d` | Notifications + organization/Auth FKs; recipient read receipts. | Requires 8I parent; neither is needed by approved dependency closure. | Executor |
| X17 | [phase_9a_rls_recursion_fix.sql](../../backend/supabase/migrations/phase_9a_rls_recursion_fix.sql)<br>`5d939b33ca6e9ed8adf7a80b8ed811ecc4887101940dab62ef64efbe55d8ee30` | Organizations/members + is_org_manager, native owner/RLS-bypass gate; member-mutation policy replacement. | 15A removes that manager mutation policy. Selected representation never exposes it; helper is not called by retained policies/functions. | Executor |
| X18 | [phase_9b_legacy_identity_bridge.sql](../../backend/supabase/migrations/phase_9b_legacy_identity_bridge.sql)<br>`301cbcab819a5fee42702d4e64d9fa0dd2c9f0398a136a3e9d8e332f9a280330` | Legacy users/map, profiles, water_logs, compatibility trigger/sequence and data-specific assertions. | No selected financial/signup function calls hydration or legacy ID map; full demo reset/16B extension would reopen dependencies. | Executor |
| X19 | [phase_10a_nutrition_core_schema.sql](../../backend/supabase/migrations/phase_10a_nutrition_core_schema.sql)<br>`ebb3d52296ce395a3b3d29b7b9b4a7e1d132639c1cbcf959e295526416b2ce40` | Profiles, nutrition logs/security-invoker summary view, PostgreSQL 15+ and grants. | Native nutrition journey/view not part of signup/financial closure. | Executor |
| X20 | [phase_10b_workout_core_schema.sql](../../backend/supabase/migrations/phase_10b_workout_core_schema.sql)<br>`498378123444bc865b6bfdf8b8f0b449dfb637e5fbcf79858dac6084538a477f` | Profiles/orgs/exercises; modern plans/sessions/sets/state guard. | Only excluded reset/13B/16B branches reach these objects. | Executor |
| X21 | [phase_12b_consumer_analytics_persistence.sql](../../backend/supabase/migrations/phase_12b_consumer_analytics_persistence.sql)<br>`008d7973c251f276a88ff04c26c76298a027b06e70fbaf09d2cf08ae40fe7703` | 009 memory/usage + Auth/org; nullable consumer tenant and policies. | No selected analytics persistence path; do not claim native AI analytics acceptance. | Executor |
| X22 | [phase_13b_foreign_key_indexes.sql](../../backend/supabase/migrations/phase_13b_foreign_key_indexes.sql)<br>`3f42636fcaf2333d50fe479bce1bbd695f88b17b515754fcaa5965ca8459ee3f` | Sixteen indexes across AI, tenant, trainer, attendance, memory, workout, consumer/B2B billing. | No Phase 15 correctness function calls or unique arbiters require these indexes; entire file expands scope. Required original PK/UNIQUE indexes remain in B07–B14. | Executor |
| X23 | [phase_16b_core_mvp.sql](../../backend/supabase/migrations/phase_16b_core_mvp.sql)<br>`a706aa4ca4360afd99e212957b6b446d7425a92d7c9622991cd7722922afc8c1` | Profiles, v2_workout_sessions/exercise_sets, hydration compatibility; repair/quota/workout functions and target columns. | No Phase 15/4B SQL call. Runtime account repair and static filename-order test are distinct dependencies; full source not silently installed. | File |

### 5.3 Supplemental provenance exclusions

These files were hashed and their identity/trigger references searched. For every row: disposition **excluded**; B+ roles/transaction = none; no supplied object; postcondition = no supplemental migration-ledger entry. Integer-identity, duplicate schema and unrelated feature dependencies are not pulled into B+. No supplemental file is an approved execution input. The root additive file overlaps personal/AI/billing-adjacent timestamp contracts; select canonical provenance instead. If demo reset or legacy compatibility is later included, reopen the closure rather than treating these exclusions as universal independence.

| Stable ID | Original source / exact SHA-256 | Dependencies / objects evidenced by definitions | Source Tx / exclusion reason |
| --- | --- | --- | --- |
| S01 | [legacy/migrations/002_create_fitness_profiles.sql](../../legacy/migrations/002_create_fitness_profiles.sql)<br>`0dd094c2ebb1cb55396282ddafe6a1e2260ee5682c82b5bdb785faed392e1a64` | fitness_profiles → legacy users. | No top-level transaction; excluded competing/unrelated schema; no object required by selected graph. |
| S02 | [legacy/migrations/003_create_ai_plan_tables.sql](../../legacy/migrations/003_create_ai_plan_tables.sql)<br>`469d1c6339cf7269451ace45c40e453d59bf9a92b62fa7fc17781e7c595be71e` | Generated workout/diet/fitness-plan/tracking/progress tables → users and generated plan parents. | No top-level transaction; excluded competing/unrelated schema; no object required by selected graph. |
| S03 | [legacy/migrations/003_create_workout_tables.sql](../../legacy/migrations/003_create_workout_tables.sql)<br>`16d5ab93adaab0a7ae569032def29d7791d0bef0f2d606e22394b513335cb11b` | workout_plans/workout_logs → users and workout plan parent. | No top-level transaction; excluded competing/unrelated schema; no object required by selected graph. |
| S04 | [legacy/migrations/004_create_activity_tables.sql](../../legacy/migrations/004_create_activity_tables.sql)<br>`f2d716112e697329d23644440831ebdaec87a885027602637e02ad2420436efc` | activity_logs/activity_tracking_state → users. | No top-level transaction; excluded competing/unrelated schema; no object required by selected graph. |
| S05 | [legacy/migrations/004_create_progress_dashboard.sql](../../legacy/migrations/004_create_progress_dashboard.sql)<br>`fb5ff1225390547044a24122c9977fdaf6045647c3d4688cc456539fb4d4e0c4` | progress_logs/user_stats → users. | No top-level transaction; excluded competing/unrelated schema; no object required by selected graph. |
| S06 | [legacy/migrations/005_create_water_tables.sql](../../legacy/migrations/005_create_water_tables.sql)<br>`cf2094c7191ab0de77a66269927f857f84e6f73d88a28baa8056e8cb735a0ca7` | water_logs/water_goals/daily_hydration_progress → users. | No top-level transaction; excluded competing/unrelated schema; no object required by selected graph. |
| S07 | [legacy/migrations/005_nutrition_system.sql](../../legacy/migrations/005_nutrition_system.sql)<br>`417e021d6a58d3a6c1360fbe8d05503f1bad2a8c93800e924641c22e6ae0dc2f` | nutrition_logs/meal_plans → users. | No top-level transaction; excluded competing/unrelated schema; no object required by selected graph. |
| S08 | [legacy/migrations/006_workout_tracker_redesign.sql](../../legacy/migrations/006_workout_tracker_redesign.sql)<br>`53133cd1b2dc52a3a0780ac859e89f82a1fe4e3df6330b6d7203926c7c0f4efa` | workout_sessions/workout_progress/generated plans → users/workout_plans/sessions. | No top-level transaction; excluded competing/unrelated schema; no object required by selected graph. |
| S09 | [legacy/migrations/007_create_progress_tables.sql](../../legacy/migrations/007_create_progress_tables.sql)<br>`2a476d705ad176687950ee91555d9c15dbb70608dd00dd92c55f592b71482317` | weekly_progress/daily_fitness_stats → users. | No top-level transaction; excluded competing/unrelated schema; no object required by selected graph. |
| S10 | [legacy/migrations/008_add_macros_to_user_progress.sql](../../legacy/migrations/008_add_macros_to_user_progress.sql)<br>`e722ac78471aa14336bbd40f1d41635772278ceed130381590a1c31210b75a29` | Progress macros and ai_chat_logs → legacy progress/users. | No top-level transaction; excluded competing/unrelated schema; no object required by selected graph. |
| S11 | [schema.sql](../../schema.sql)<br>`f81032abdec017a75b70ce7db46409c8bd9c99ff27eca57692f922ac04437560` | Legacy users/progress/plans/workouts and integer-identity relations; incompatible full bootstrap. | No top-level transaction; excluded competing/unrelated schema; no object required by selected graph. |
| S12 | [schema-postgres.sql](../../schema-postgres.sql)<br>`915f4324eaa482cec2f6b6cced8d7886062e0a6c81c908e7071ba5f5cde2ab38` | Legacy users/admins/memberships/assignments and workout/nutrition/notification schema; unrelated timestamp/admin dependencies excluded from Phase 12. | No top-level transaction; excluded competing/unrelated schema; no object required by selected graph. |
| S13 | [v2_additive_migration.sql](../../v2_additive_migration.sql)<br>`26a05985d02dd5b5071e2f3832a2f833994c2780fff8b9defdff68ddd9fc6573` | Duplicate personal tables/Auth trigger/timestamp helpers plus catalogue/workout/progress/AI relations; Auth and numerous public FK parents. | No top-level transaction; excluded competing/unrelated schema; no object required by selected graph. |

## 6. Function owner and security contract

| Property | Source fact | Native acceptance / unresolved decision |
| --- | --- | --- |
| Identity/signature | Phase 11:141 defines `public.handle_new_user()` with no arguments, return `trigger`, PL/pgSQL. 4B resolves that exact regprocedure and checks kind, return/set/language properties. | Record schema/signature/function OID and all routine fields before 4B. Same OID after; no DROP/recreate or overloaded replacement. OID preservation is within the same target, not matching numeric OIDs across environments. |
| Body predecessor | Four personal inserts followed by ordinary trial/demo subscription branches (Phase 11:143–178). Locally recomputed CR-normalized body MD5 is `ed8d14d33e8bc13571d7bbe0444669e2`, matching 4B:42. | Preserve literal interior whitespace/comments required by the guard. Whole-source SHA-256 and body MD5 serve different purposes. A semantically similar body is not the allowed predecessor. |
| Definer/configuration | Phase 11:179 is SECURITY DEFINER, `search_path = pg_catalog, pg_temp`. 4B demands exactly that configuration array and preserves all routine fields except `prosrc`. | Confirm `prosecdef`, `proconfig`, owner, volatility/parallel/leakproof/support and other catalog attributes; all non-body attributes unchanged after 4B. No public/schema search-path workaround. |
| Owner | No explicit `ALTER FUNCTION ... OWNER TO` or equivalent establishes this signup function's intended owner in inspected migration sources. CREATE OR REPLACE does not provide an owner decision. | **Unresolved:** inspect actual `proowner`, table owners, native role attributes and intended migration authority. Owner must possess required schema/table/trigger-function rights and appropriate RLS behavior for all four writes. Owner approval chooses the precise role after native verification. Do not assume `postgres`, `supabase_auth_admin` or `service_role` is the owner. |
| Direct ACL | Phase 11:185–188 revokes PUBLIC/anon/authenticated and grants EXECUTE to `supabase_auth_admin, service_role, postgres`. These GRANT statements do not request WITH GRANT OPTION. They do not remove every hypothetical older grantee or grant option. | Expand actual `proacl` including the default ACL when NULL; compare grantee/grantor/EXECUTE/grant-option tuples. 4B forbids unexpected nonowner grantees and nonowner grant options; requires direct grants to approved roles unless a role is owner. Record owner inherent privileges separately. |
| Effective privileges | No native role memberships/INHERIT/SET ROLE graph or default privileges are established by the source. | `has_function_privilege` must be true for the three approved native roles and false for anon/authenticated, considering PUBLIC, nested membership and ownership. Record native version-specific membership options, grant options and any SET ROLE routes separately; a negative direct ACL alone is inadequate. Refuse unexpected inherited privilege rather than add broad grants. |
| Auth execution | Explicit native Auth-admin EXECUTE is intended by Phase 11. 7B:123 attaches an enabled AFTER INSERT row trigger to `auth.users`. | A real GoTrue signup must exercise native Auth's database role and the preserved trigger. An EXECUTE grant alone does not prove schema USAGE, trigger attachment/enablement, owner writes or Auth transaction success. Do not issue a direct trigger-function SELECT as a signup test. |
| Browser execution | Direct browser grants are revoked; 4B checks effective anon/authenticated EXECUTE denial. | Verify privilege checks and native RPC exposure/denial with real tokens. Trigger functions are not ordinary application RPCs; an invocation error from wrong call context alone cannot prove ACL denial. Browser users still initiate Auth signup; that is not direct RPC EXECUTE authorization. |
| Service role | Has explicit EXECUTE in historical Phase 11; 4B requires retaining it. | Preserve compatibility; service-role execution is not needed to replace native email signup with admin insertion. No direct service write workaround for broken Auth provisioning. Other billing RPCs separately require service privileges. |
| Downstream triggers | Personal timestamp functions are invokers; 7A subscription timestamp is invoker; 15C2 checkout-end trigger is invoker. Trigger attachment creation needs relevant owner/TRIGGER/EXECUTE authority; runtime body privileges depend on execution context. | Verify attachment/function identity, creating role, current ACL, table rights and actual native behavior. Under definer signup, downstream operations run in that function's effective context; ordinary browser UPDATE uses its own context. Do not infer that revoking direct function calls suppresses an already attached trigger. Native positive/negative tests resolve actual enforcement. |
| Trigger preservation | 4B checks `on_auth_user_created`, `tgtype=5`, `tgenabled='O'`, exact function OID, noninternal status, zero args, no qualifier/constraint/transition tables, and no other attachment of the same function. It compares the entire stored trigger row after replacement. | Save trigger OID, relation, definition and catalog row before/after. Inventory other Auth triggers separately; the guard does not cover them. No trigger drop/recreation or owner change is allowed for this candidate. |

The native privilege preflight also covers schema USAGE/CREATE; Auth-admin rights on its own schema/tables; table and sequence ACLs; all final RLS policies, `relrowsecurity`/`relforcerowsecurity`; definer/view owner ability to read Auth and financial rows; native service-role BYPASSRLS behavior; default privileges applied by the actual creating role; and unexpected grants on the new review view/computed field. None is proven by local source alone. Least-privilege decisions require exact native evidence, not blanket grants on all tables/functions/schemas.

**Security distinction retained:** Phase 11 `is_org_member` checks membership existence or direct ownership without a membership-status filter. Phase 15A management/advisor helpers separately require active membership for role-based access. A suspended member's denial from advisor/B2B management does not imply denial of every base organization SELECT policy. Native tests must assert the actual selected policies, disclose this difference, and avoid claiming universally active-only tenant reads. Tightening this inherited behavior would be a separate security change requiring review.

## 7. Ordinary signup acceptance matrix

All rows below are **future, not run**. `N-*` refers to section 13. Use a unique ordinary email on the isolated native target with approved local email-confirmation delivery; never a fabricated Auth row.

| ID | Trigger/action and required native evidence | Pass condition |
| --- | --- | --- |
| O01 / N01 | Native GoTrue email signup; save sanitized response and observe committed native Auth UUID/email/identity. | One real Auth user; native confirmation/session behavior matches chosen configuration. No direct SQL/admin substitute. |
| O02 / N03 | Before any app/account/bootstrap/repair RPC, read all four personal tables by observed Auth UUID. | Exactly one profile, fitness, preference and settings row; correct UUID/FKs, email/name/avatar and approved defaults. Snapshot separately proves settings, even if account aggregate omits it. |
| O03 / N04 | Snapshot every financial relation before signup and after commit, with subject-specific and whole-fixture comparisons. | Zero new subscription, invoice, event, checkout, refund, dispute, reversal, audit, organization subscription/invoice/event or usage record caused by signup. All existing financial fixture values unchanged. |
| O04 / N15 | Signup with hostile user metadata `role`, org selectors/IDs and claimed privileges; inspect Auth app metadata, profile tenant value and memberships. | No trusted role escalation; profile tenant NULL; no organization/member/staff/invitation side effect in included relations; no organization ownership. Excluded staff/other-domain checks are explicitly outside this target. |
| O05 / N14 | Real anon/owner/other-user JWT requests through native PostgREST. | Correct own-row access, cross-user personal/financial denial, no client mutation of billing/events/checkouts/history. RLS enabled and no alternate permissive policy bypass. |
| O06 / N11–N13 | Compare function/trigger catalogs around 4B, and evaluate direct/effective native ACLs. | Only intended function body differs; owner/OID/ACL/configuration/trigger unchanged; approved execution roles retained and browser roles denied. |
| O07 / N16 | Observe known INSERT/UPDATE trigger paths, timestamps and indirect checkout writes with included fixture cases. | Signup executes four personal inserts only; personal UPDATE triggers only timestamp; no financial writes from signup. Approved subscription termination operation still updates matching checkout cutoff independently. |
| O08 / N17 | Authorized future isolated fault in a personal insertion, then native signup attempt. | Auth transaction and all prior personal inserts roll back together; no financial/membership residue; explicit failed signup evidence. No repair invoked to pass. |
| O09 / N05 | Native identity access checks after the preserved snapshots, in each approved product mode. | Ordinary signup does not become paid/trial through metadata. MVP-free access and subscription-mode denial without a record follow existing identity/service rules; full app behavior needs the application extension. |

## 8. Demo signup acceptance matrix

All rows are **future, not run**. The existing demo UI calls password **sign-in** for `demo@sweatfix.com` (`src/components/Login.tsx:124–138`); that is not a native demo signup test. Create that reserved identity only in a fresh, isolated target through real Auth after future fixture authorization, using newly generated test-only authentication material kept out of evidence. No existing demo credentials were used.

| ID | Trigger/action and required native evidence | Pass condition |
| --- | --- | --- |
| D01 / N02 | Native email signup of the actual reserved demo email in isolated Auth; repeat attempt follows native duplicate-user rules. | One native Auth identity; no manually inserted user and no alias substituted for the code's actual demo match. Duplicate behavior causes no extra provisioning or finance. |
| D02 / N03 | Immediate read-only observation of all four personal tables **before repair/account APIs**. | Exactly four expected same-UUID personal rows, correct defaults and profile tenant NULL; no subscription dependency. |
| D03 / N04 | Compare all included financial fixtures/relations before/after demo signup. | No permanent sandbox subscription, trial, invoice, event, checkout, refund/dispute/reversal/audit or organization financial record created; unrelated existing demo and paid fixtures unchanged. |
| D04 / N05 | Real native login/token and verified server identity, followed by identity entitlement checks in `mvp_free` and `subscription` modes on an authorized app extension. | Existing service results remain `MVP_FREE` / `DEMO`, access true and verified-paid access false with no subscription lookup requirement. No provider request. Core native schema alone cannot prove this TypeScript/HTTP behavior. |
| D05 / N05 | Demo checkout and staff invitation acceptance through real verified Auth after extension approval. | Existing mode-specific checkout rejection and staff intake denial remain; no provider/storage financial writes. The 4B mock test's 410/400/403 expectations are source-derived, not native observations. |
| D06 / N15 | Hostile demo user metadata attempting platform/admin/organization elevation, plus real cross-tenant requests. | No role/membership/ownership escalation. 15A helpers exclude reserved demo identity even if inappropriate server role metadata is present. Don't grant trusted admin metadata to test signup itself. |
| D07 / N11–N13 | Same catalog/security snapshots as ordinary signup. | Shared function OID/owner/ACL/trigger security unchanged; no demo-specific bypass function or policy added. |
| D08 / N16–N17 | Downstream trigger tracing and isolated personal-write fault. | Same four-write atomicity and zero finance behavior as ordinary signup, with no repair concealment. |
| D09 / N06 | Pre-existing synthetic historical demo subscription created in the future fixture phase before 4B. | Existing record preserved byte-for-byte; lack of a **new** demo subscription does not authorize deleting a historical one. Distinguish old fixture UUID from newly signed-up demo UUID; one reserved email can exist only once per target, so use separate fresh target runs/checkpoints rather than impossible duplicate native identities. |

## 9. Financial preservation inventory

**Preservation boundary:** Compare after baseline construction and future authorized fixture setup, immediately before 4B, versus after 4B and each signup. Baseline construction, 4B application and business-event mutation are different phases with different expected deltas. No fixture exists merely because its table exists. This audit created none. Each non-vacuous assertion requires a declared synthetic row/relationship created later under separate authorization; otherwise record **not exercised**, never pass from zero rows.

For every inventory row, preserve row PK set and typed values (including timestamps/JSON/nulls), exact FK/check/unique/index definitions, RLS/ACLs/owner, relevant sequence position and view/function definitions. Record whole-fixture and per-subject snapshots, deterministic serialization/checksums, cardinalities and relationship joins. Preserve generated values by checking their expression and derived result; do not insert into a generated column. No delete of fixture Auth users/subscriptions/organizations occurs during preservation because source FKs can cascade/set-null history.

| Structure / source | Dependencies and required preservation assertions | Can 4B affect it directly or indirectly? / future native proof |
| --- | --- | --- |
| Existing subscriptions — 7A/7B, extended 15B/C1 | Auth user, four enums, user/provider uniqueness, trial/verified checks, billing period/provider/trial/customer/payment/cancellation fields, original retained provider IDs. Include declared historical free/trial/demo, paid, canceled and replacement fixtures where required. | **Direct:** no DML/DDL on table in 4B. **Indirect:** old Auth function creates rows until replacement; unknown added Auth/personal triggers could still do so. Known personal triggers cannot. Snapshot all rows/constraints/timestamps across 4B and signup; explicitly prove zero new subject row. |
| Invoices / verified captured-payment receipts — 7A + 15B | Auth/subscription FKs, unique invoice/payment IDs, nonzero paid INR details/period and verified receipt check. Preserve original financial amount units (numeric major currency) versus checkout/refund paise. | No direct 4B write. Billing event RPC can insert/link receipts, but signup does not call it. Snapshot receipt identity, owner/subscription/payment/provider binding and period; try cross-user/payment reuse in a separate transaction, then verify no residue. |
| Payment events / idempotency — 7A + 15B/C1/C2 | Unique event ID, payload/digest/status/outcome/error/times, review index, refund/dispute/audit child FKs. Keep PENDING/FAILED/PROCESSED/REVIEW_REQUIRED cases if fixtures are defined. | No direct 4B write. No known signup call into event routines. 15C1 historical installation **does** change qualifying events; that DML is excluded from fresh B+2 and must not be mistaken for 4B behavior. Compare full JSON/digest and event-ID counts; retry/digest-conflict tests are separate business mutations. |
| Checkout reservations and historical bindings — 15B + C1/C2 | Auth FK, owner, provider subscription/mode/plan/amount/currency, one-open index, state/revision/event/transition/end timestamps; logical joins to subscription/invoice. | No direct 4B write. Subscription termination INSERT/UPDATE can trigger checkout cutoff update through C2. Native snapshots plus a separately authorized positive trigger test prove both no signup mutation and retained termination behavior. Creating/open/closed fixtures are not automatic. |
| Processed refunds — 15C2 | Invoice payment-ID and source-event FKs, immutable refund identity/amount, optional timestamp/source pair, allowed timestamp sources, sums/captured evidence. Pending/failed refund status may exist only as event evidence; do not invent separate pending-refund tables. | No direct/known signup indirect write. Reversal RPC can refine timestamps/source evidence; no such operation runs during preservation. Snapshot IDs, totals and timestamps, preserve partial/full/unknown-time cases only when explicitly seeded; service SELECT, browser denial. |
| Disputes — 15C2 | Invoice/event FKs; status/amount, effective/outcome/previous-final epochs and timestamp provenance. Preserve same-ID transitions via event evidence, not a fabricated per-transition table. | No direct/known signup write. Reversal RPC may change final status/cutoff under verified evidence. Snapshot all existing cases. Separate native lost→won/ordering/concurrency tests must preserve a full-refund cutoff and other disputes' review requirements. Provider truth remains outside B+. |
| Reversal state — 15C2 | Payment-ID FK, refunded sum, refund/dispute cutoffs and generated `least(...)` effective cutoff. | No direct/known signup write. Reversal RPC mutates it; paid coverage reads it. Snapshot underlying values plus generated result; prove no change across 4B/signup and correct derived coverage at fixed observation times. |
| Review audit + `consumer_reversal_reviews` — 15C2 | Event FK, identity sequence, UUID operator (no Auth FK), reason length, outcome/timestamp; view depends on events, disputes, refunds/reversal cutoffs and decisions. | No direct 4B write; no known signup call. Reversal operator decision can append audit/rewrite event evidence, outside preservation window. Compare audit IDs/typed rows/sequence and ordered view result; service-only access and underlying owner semantics verified. |
| Entitlement history / `paid_coverage` — 7A/B, 15B/C1/C2 | Current subscription + immutable verified invoices + historical checkouts/cutoffs + reversals/events; definer computed field uses native `auth.uid()`/current role. There is no separate entitlement or captured-payments table in these definitions. | 4B changes signup provisioning, not paid coverage SQL. Existing entitled history must remain identical; compare native computed JSON for owner, other user and service, then evaluate service at a fixed time in authorized app extension. New ordinary signup has no trial; demo access derives from identity. Time-dependent access is not proven by row checksums alone. |
| Feature usage — 7A | Auth CASCADE FK, `(user_id,feature_key)` uniqueness, counters/reset times, timestamp trigger/RLS. | No direct/known signup write. Preserve existing rows/counters and no new signup row. AI requests/quotas are not part of this test and must not run to populate data. |
| Organization billing dependencies — 8H + 15A | Account organization unique FK; plan code unique; organization subscription org/plan FKs and status check; invoice organization/subscription FKs, number/status/type checks; event org FK and unique event/status check. | 4B has no direct/known indirect path. Include structure/ACL/isolation and unchanged declared sentinel fixtures as 15A dependencies. Source plan seed DML is excluded. Native RLS tests can prove limited read boundaries; full organization billing/merchant workflow cannot be claimed. |

The 15C2 checkout backfill also deliberately mutates existing rows during historical installation. A future B+1 data transition must assert exactly its eligible joined rows and minimum cutoff preservation. It is not present in the recommended fresh schema-only construction, and no migration may discard historic refunds/disputes/events to regain idempotency.

## 10. B+1 versus B+2 comparison

| Topic | B+1 — faithful ordered historical migrations | B+2 — reviewed schema-only representation |
| --- | --- | --- |
| Exact order | Required topological spine is native Auth → 4A/helper → selected tenant 008/8B → 4F/8J → 7A/7B → 8H → Phase 11/12 → 15A → 15B → 15C1 → 15C2 → 4B. 9A must precede exposure of historical member mutations. Full 13B/16B require their additional feature graphs. **No safe exact unmodified full-file order is established:** whole Phase 12 needs legacy admin objects, Phase 11 demo-reset calls need broader runtime objects, 008 installs prohibited fallback tenant state and historical scripts overlap. This is a rejected candidate sequence, not a replay recipe. | Section 5 gives the exact selected component/object order, with real source hashes and explicit exclusions. Final state is the exact pre-4B signup body plus dependency-complete selected security/financial schema. 4B is the only unchanged candidate migration subsequently executed. Artifact, precise native role ACL supplement and its hashes remain future review gates. |
| Historical conflicts | 001/4A preference and fitness shapes conflict; trigger name guards are relation-insensitive; 008 fallback assignment and custom-GUC policies need later changes; 8J old role checks are superseded by 15A; 15B RPC must be replaced by exact C1 signature; full historical branches add unrelated assumptions. | Choose 4A personal shape once; include final selected helper/policy effects, not duplicate tables/attachments; explicitly omit old RPC overload and unrelated policies. Annotate every omission/replacement; require review of restricted organization surface. No invented legacy tables or security stubs. |
| Required transformations | If any historical DML, transaction markers or incompatible statements are removed, the file is transformed and cannot be claimed as original execution. Doing so becomes a reviewed hybrid rather than B+1 in its pure form. | Extract real schema/routine effects, omit data backfills/reclassification/seeds and outer transaction commands, preserve exact required body text/ACL semantics. New artifact bytes and source-to-object map require review and independent hashes. |
| Security semantics | Faithful replay includes transient obsolete policies/grants; intermediate exposure is unsafe. Native default privileges/owners still unknown. 4B's predecessor guard is necessary but not sufficient. | Final exact function/trigger/ACL contract, actual policy set, invoker/definer modes and native owners are explicit gates. Restricting included organization functionality is declared, requiring owner acceptance; no broad grants substitute for native defaults. |
| Transaction ownership | 15A/B/C1/C2 and 16B own outer BEGIN/COMMIT; most prior scripts expect executor transactions. A runner wrapping the original transaction-owning files cannot claim one atomic outer transaction. | One executor owns each baseline or 4B transaction. Represented artifact contains no file-owned transactions. Historical boundaries are provenance only. |
| Idempotency | IF NOT EXISTS does not compare definitions. 15A/B/C1/C2 contain unguarded CREATE/ADD/DROP; retry is not generally safe. 4B intentionally rejects a changed predecessor. | New target baseline succeeds once with matching catalog/ledger; repeat acceptance is a ledger-and-catalog no-op, not blind replay. Same rule for 4B; applied body is no longer its predecessor. |
| Provenance/ledger | Mark executed only if full source bytes truly ran successfully. For transformed scripts record separate artifact identity. | Mark each represented component and exclusion honestly; applied artifact row records artifact hash, source hashes, selected ranges/objects and transformed/represented status. Historical migration IDs are never falsely marked executed. |
| Recovery | File-owned commit can leave ledger recording outside the change transaction unless runner design changes; connection loss makes a replay guess dangerous. | Schema changes and committed artifact/provenance ledger entry share a transaction. On uncertainty reconcile native catalog and ledger before retry. Subsequent candidate transaction has its own predecessor and postcondition fingerprints. |
| Maintenance/drift | Larger historical dependency surface, runtime-late PL/pgSQL references, native default-ACL drift and full graph complexity. | Smaller bounded graph but requires disciplined source-hash updates and independent object/catalog comparison; cannot silently substitute for a deployed full schema. Review new upstream effects rather than auto-regenerate an unchecked dump. |

**Recommendation:** B+2 is safer for this fresh bounded validation because it avoids executing historical data mutations/prohibited tenant defaults and unrelated legacy functions while preserving real Phase 15A security dependencies and consumer history. This recommendation does **not** approve creating it. A pure B+1 is presently blocked by the concrete conflicts above; owner preference alone does not establish replayability.

## 11. Recommended baseline architecture

1. Freeze exact source bytes/hashes, an immutable component manifest, selected native versions and explicit owner/ACL decisions. All future DDL belongs exclusively in `backend/supabase/migrations/`; no root scripts/manual dashboard schema edits.
2. Verify a fresh isolated native target with genuine Auth/PostgreSQL/PostgREST/native roles. Reject an existing application schema. Do not import an unknown schema/data dump or use test-created Auth/roles.
3. Construct one reviewed schema-only predecessor artifact in section 5's object order, with complete source-to-object provenance and semantic comparison. Keep native Auth objects owned/managed by native services; do not recreate them.
4. Install baseline and its own artifact/provenance ledger atomically. Do not expose native signup/application traffic while temporary or pre-4B historical provisioning is present. Record final pre-4B catalogs, owners, ACLs, policy graph and exact signup fingerprint.
5. Under a **separate future fixture authorization**, create declared synthetic historical finance scenarios in this isolated target, with real Auth identities. Freeze that dataset. Use separate native target runs for reserved demo pre-existence versus new demo signup so identity uniqueness remains real.
6. Apply the exact 4B migration after its preflight, in its own executor-owned transaction with its ledger row and postconditions. Snapshot existing finances before/after. Observe ordinary and demo native signup and immediate personal rows before any application repair can run.
7. Run included native read/isolation/trigger/atomicity tests. Report absent fixtures and excluded application/provider tests as unexercised. Retain only sanitized evidence, native versions and provenance, never passwords/tokens/provider payload secrets.

An artifact need not include full 16B just to satisfy a filename-order assertion. Conversely, if owner requires full native account/fitness UI tests on the same target, add real 16B dependencies through a separately reviewed extension (workout sessions/sets/plans/exercises and hydration compatibility included), with new hashes/acceptance scope. Do not add a repair RPC alone and then claim full 16B or native MVP coverage.

## 12. Transaction and recovery protocol

**Source inventory:** Phase 15A, 15B, 15C1, 15C2 and Phase 16B contain actual top-level BEGIN/COMMIT. Phase 7A/7B, 4A/4F/8B/8H/8J, Phase 11/12/13B and other canonical predecessors do not own top-level transactions merely because comments or DO/function blocks contain BEGIN. 4B is one atomic DO statement, with no outer transaction commands. No concurrent index build appears in the selected executed sources; 13B only mentions that alternative in a comment.

**One transaction owner:** The future executor owns baseline construction and each candidate application transaction, exclusively. It must never wrap a transaction-owning source unchanged in a supposed larger transaction. B+2 represents reviewed object definitions without the historical outer commands. If future B+1 executes originals, each file's own transaction is the owner and an explicit atomic ledger strategy is needed; until designed and reviewed it cannot be used. Do not use regex stripping of BEGIN tokens in procedural bodies or count nested BEGIN as nested transaction support.

**Ledger schema requirements (specification only):** Stable artifact/run/component IDs; unique application identity; native target identity/version/image digests; original source paths and raw SHA-256; represented/transformed/executed/excluded classification; artifact SHA-256; ordered dependency/component map and representation coverage; approved manifest/version hash; predecessor and expected successor catalog fingerprints; attempt/correlation ID and transaction identifier where available; start/commit observation times; exact approved executing/owning role names; outcome/error category; reconciliation evidence reference; operator/approval provenance. Record excluded/represented sources as provenance, not in native applied-migration history as if their original bytes executed. Keep a privileged artifact ledger inaccessible to browser roles; creating it later needs versioned migration/review like other DDL. No ledger schema was created here.

**Predecessor fingerprint:** Include identity/financial table and column types/defaults/nullability, enum labels/order, PK/FK/actions/check expressions, indexes/ordered columns/predicates, trigger relation/function/OID/enablement/definition, all function properties/body/ACL, view definition/owner/options, RLS enabled/forced flags and every applicable policy, table/schema/sequence ACLs/default ACLs and native role memberships. Include exact 4B body MD5/metadata gates and native ownership approvals. A database name, count of migrations or same-named object is insufficient.

**Commit uncertainty:** On connection loss/timeout, mark the external attempt outcome unknown; do not infer rollback or rerun. Reconnect only in a future authorized phase, quiesce competing writers and reconcile the committed ledger and actual catalog/financial fingerprints. Both expected ledger and exact successor → record recovered success. Neither change nor ledger and exact predecessor → a controlled retry may be safe. Partial/mismatched catalog, missing ledger with changed objects, unexpected hashes or incompatible owner/ACL → stop for diagnosis and reviewed forward correction. 4B post-body with no ledger must not be blindly re-executed: its guard expects Phase 11.

**Failure/recovery assertions:** Inject future isolated interruption before commit, immediately around commit acknowledgment and after successful commit. Prove there are no half-created objects/partial ledger entries; reconcile unknown outcomes deterministically. Re-run only immutable matching artifact identities; refuse checksum changes under the same identity. Advisory transaction locking serializes competing baseline/candidate applications; it does not protect financial data from unrelated application traffic, which must be quiesced for comparisons.

**Forward only:** Correct errors using reviewed new versioned migrations with new provenance. Never destructive rollback, truncate/drop/recreate of financial tables, delete receipts/refunds/disputes/events, overwrite history with a baseline dump, or restore automatic trial/demo provisioning as an unreviewed rollback. Native isolated target disposal is a separate approved lifecycle action, not a financial rollback procedure for an existing system.

## 13. Native validation plan

Every test is a **future acceptance requirement, not a passing result**. Core services are genuine native PostgreSQL + Auth/GoTrue + PostgREST; email signup confirmation may additionally require an approved isolated mail-capture service. No service was started here. PostgREST evidence must use real native JWTs; handcrafted JWT fixtures and a SQL-backed mock HTTP router do not qualify.

| ID / requested test | Real native service and evidence required | Bounded B+ reach |
| --- | --- | --- |
| N01 Ordinary signup | GoTrue email signup and configured native mail/confirmation behavior; sanitized HTTP outcome, committed Auth ID, immediate row observation. | Included; needs future isolated target/fixtures authorization. |
| N02 Demo signup | Same native service using actual reserved demo email on a fresh target, then real login/verified token; no current demo credential reuse. | Included; existing-demo preservation uses a separate native run. |
| N03 Four personal rows | Native PostgreSQL read-only observer plus own-user PostgREST reads **before** any repair/app bootstrap; exact counts/default/FK evidence for all four. | Included. Native API/account repair is forbidden as a provisioning proof. |
| N04 No automatic finance | Native PostgreSQL snapshots over complete inventory before/after each signup, scoped new Auth ID plus unchanged declared fixtures; native query/audit evidence. | Included; empty history is not preservation proof. |
| N05 Existing demo identity access | Native Auth verification plus actual STRIVA server in both configured modes, real protected status/checkout/staff routes, provider calls disallowed. Compare expected identity entitlement and no-subscription behavior. | **Cannot be fully validated by schema-only B+**. Native Auth identity is included; real server behavior requires separately authorized application extension. Existing 4B in-process mocks are supporting tests only. |
| N06 Existing financial fixture preservation | Native PostgreSQL typed snapshots and checksums of declared paid/trial/demo/history rows and relations before/after 4B/signup, with catalogs and derived views. | Included only for explicitly declared later synthetic fixtures, never production data. |
| N07 Checkout/payment ownership | Native PostgREST/browser denial plus service-role SQL/RPC tests for cross-owner binding, duplicate provider/payment IDs, price/currency/mode, concurrent reservation/revision/rollback; native constraints and full delta evidence. | Database half included. **Actual captured payment, HMAC delivery and merchant truth cannot be proved** without separately authorized provider/application validation. |
| N08 Refund/dispute preservation | Native PostgreSQL seeded processed partial/full refund, open/lost/won dispute, conflicting/tied/stale outcome and audit fixtures; comparisons across candidate/signup. Separate RPC tests prove concurrency/atomic cutoff behavior. | Included database history/invariants. Native provider facts and real merchant reversals excluded. |
| N09 Entitlement isolation | Native PostgREST computed field `paid_coverage` for owner/other-user/service; supplied foreign composite row attempt; compare owner/mode/history joins and SQL snapshots. | SQL coverage included. Time-dependent TypeScript access/grace decisions need application extension with fixed time and no provider traffic. |
| N10 Organization isolation | Native PostgREST with real users across two synthetic orgs and active/suspended/member/owner/manager roles; final 15A helper/policy and cross-org advisor/message/B2B-read evidence; forged user metadata must fail. | Included selected 15A boundaries. **Full tenant management, staff, trainer, analytics and B2B billing workflows cannot be validated** by selected tables/read surface. |
| N11 Auth trigger preservation | Native PostgreSQL pre/post full `pg_trigger` row, OID, definition, function binding and native Auth operation; enumerate all other Auth/personal attachments. | Included. |
| N12 Function OID and owner | Native PostgreSQL full `pg_proc`/role/table-owner snapshots, exact Phase 11 body before and 4B body after, approved owner; all non-body fields identical. | Included; exact owner remains unresolved until approval/native evidence. |
| N13 ACL/effective privileges | Native PostgreSQL exploded direct/default ACL, grant options, `has_function_privilege`, native membership/role attributes/SET ROLE paths, schema/table/sequence rights; real PostgREST denial. | Included; native role mocks and direct-call context errors are inadequate. |
| N14 RLS cross-user denial | Real native Auth JWTs through PostgREST for personal, subscription/invoice, protected history/view and advisor/message paths; positive owner and negative other-user/anon controls; catalog full-policy evidence. | Included selected relations. Service-role-only reads alone cannot pass. |
| N15 No role/organization escalation | Native ordinary/demo signup with hostile editable metadata; compare trusted app metadata, native role decisions, profile org NULL and membership/ownership counts; real protected helper/data requests. | Included selected schema; application middleware behavior requires extension. |
| N16 Downstream trigger behavior | Native catalog/function graph plus observed INSERT/UPDATE deltas on four personal tables; independent subscription termination fixture shows C2 checkout cutoff update and 7A timestamp preservation. | Included; no unexplained trigger/rule/DDL-event addition permitted. |
| N17 Atomic signup failure | Isolated future fault injection in a downstream personal write, real GoTrue signup, PostgreSQL absence of Auth/personal/finance/membership residue; sanitized error evidence and successful control signup. | Included only under future explicit fault/fixture authorization. Do not alter 4B or disable constraints for this test. |
| N18 Interrupted baseline recovery | Genuine native PostgreSQL transactions/connection interruption plus ledger/catalog reconciliation at precommit, uncertain acknowledgment and postcommit points; immutable hash evidence and deterministic outcomes. | Included future executor acceptance; no executor exists or was tested here. |

### 13.1 Existing test evidence and gaps

- `backend/tests/security/phase16e4b_signup_migration.security.test.ts:37–94` checks exact predecessor MD5, personal writes, replacement guards and absence of direct financial/trigger/privilege writes. Lines 97–148 use mocked Auth/storage/fetch to check demo access and rejection. They never exercise GoTrue or native role membership.
- `backend/tests/integration/phase15a_authorization_postgres.integration.test.ts:34–83` creates Auth tables/roles/helper and broad table grants in a disposable PostgreSQL fixture. Its dependency list confirms tenant/AI/B2B inputs but does not prove a native Supabase installation or safe faithful replay against one.
- `backend/tests/integration/phase15b_consumer_billing_postgres.integration.test.ts:81–115` fabricates Auth/personal tables, applies 7A/7B/11/15B/C1, seeds trial users and events. Its later C2 tests cover refunds/disputes/atomicity/ordering (lines 457 onward). The first trial expectation at line 122 deliberately conflicts with **post-4B** signup behavior; retain it as predecessor history coverage, not final signup acceptance. Its Auth fixture lacks the full native identity/ACL contract.
- `backend/tests/support/phase16bDatabase.ts` constructs Auth/roles/partial schema and supplies a compatibility HTTP router and fixture JWTs. It is explicitly not native PostgREST. `phase16b_core_postgres.integration.test.ts:125` repairs profiles. None establishes the four rows existed immediately after real native ordinary/demo signup.

No existing test result was rerun or upgraded to a native pass in this report. Current tests are design evidence, not authorization to start their database/runtime setup.

## 14. Unresolved dependencies and assumptions

1. **Unresolved owner:** Exact signup owner, other definer/view owners and approved DDL authority are absent from historical owner declarations. Native table/RLS/sequence/access evidence is required before choosing them.
2. **Unresolved native privileges:** Membership/INHERIT/SET ROLE graph, grant options, Auth schema access, creating-role default ACLs, service bypass and real effective browser denial cannot be inferred from source GRANT lines. The 4B guard may correctly refuse native drift.
3. **Unresolved artifact:** No executable baseline/representation source map, artifact hash, exact supplementary ACL list, ledger schema or executor exists. The manifest's original file hashes are real; artifact and native-image hashes remain unresolved.
4. **Recommendation requiring acceptance:** Select 4A text preferences and modern fitness table; exclude duplicate 001 state. Select the minimal 15A-supporting tenant read surface instead of full 8B management, and exclude old GUC/staff/raw-user-role policies. Do not describe that selected state as complete historical execution.
5. **Bounded closure:** Excluded Phase 11 reset, Phase 12 admin/maintenance, 13B trainer/attendance/memory/workout indexes and 16B workouts/hydration/repair would expand dependencies if requested. No claim of their full runtime validity follows from PL/pgSQL function creation.
6. **Native catalog drift:** Extra Auth/personal triggers, rules, event triggers, policies, owner changes, grants, extensions or default expressions may exist outside local SQL. Current source does not establish current deployment state; fresh-target preflight must reject unexplained differences.
7. **Fixtures:** No synthetic fixture set is defined/created by this audit. Future fixture definitions must be constraint-valid, mode-bound, relation-complete and explicit about expected rows. A nonexistent payment/refund/dispute cannot satisfy a preservation assertion.
8. **Demo uniqueness:** The actual reserved demo identity and its confirmation/login configuration require an isolated native target. Historical-demo-row preservation versus newly signed-up-demo creation are separate target runs, not two simultaneous users with one unique email/profile identity.
9. **Application extension:** Excluding 16B means full account/fitness API routes may fail because repair/columns are absent. That is a declared scope limit, not a reason to silently add repair before assertions. Existing demo identity logic still needs actual server validation later.
10. **Data transitions:** B+2 intentionally excludes 7A backfill, 7B provider alignment, 008 seeds/default, 8B staff copy, Phase 11 tenant reconciliation, C1 event reclassification and C2 checkout cutoff backfill. Existing-target upgrade validation of those effects remains unproven and out of scope.
11. **Performance/features:** Excluding 13B does not remove required UNIQUE/FK keys, but it leaves its additional performance coverage untested. Excluded analytics, workout, nutrition, hydration, AI memory/quotas and legacy maintenance are not implicitly validated.
12. **Financial truth:** Stored `verified_*` fields and synthetic native DB invariants cannot certify captured money, webhook authenticity, external subscription/mandate cancellation, tax/compliance or merchant settlement. No provider contact occurred.

## 15. Owner decisions required

These are concrete future design gates, **not a request to authorize any action now**. The mandated stop after this report remains in force.

| Decision | Evidence needed and proposed choice |
| --- | --- |
| Baseline approach | Approve B+2's selected fresh native predecessor representation plus exact 4B; reject claims that historical represented files executed. Review component/object order and future artifact hashes before implementation. |
| Identity shape | Approve 4A modern fitness and text-preference schema/defaults; no legacy fitness duplicate or tenant fallback. Confirm the four real personal row definitions are the desired bounded target. |
| Function/view owners | After native verification, approve exact signup/15A/15C2 definer and review-view owners, table/sequence rights and RLS behavior. Do not guess an owner or compensate with blanket grants. |
| Selected tenant boundary | Approve minimal real organization/location/member/invitation and AI/B2B schemas/policies needed for whole 15A, with no seed/default organization and no claim of complete organization workflows. |
| Native target/services | Identify a fresh isolated native target and pinned native versions/images, email-confirmation behavior and credential handling. Authorization to start/access it is a later step. |
| Fixture/fault plan | Review actual synthetic old/new finance cases, separate reserved-demo target runs, hostile metadata tests and native atomicity/interruption fault cases. No fixtures or destructive cleanup authorized by this audit. |
| Application extension | Decide whether native TypeScript/HTTP demo entitlement and checkout/staff rejection are required in the same later phase. If yes, authorize real server validation with explicit dependency extension; do not claim schema-only results prove it. |
| Historical upgrade validation | Separately decide whether to test old event reclassification/backfills on synthetic historical data; do not merge that data migration into fresh schema representation silently. |

## 16. What B+ can and cannot prove

**After future implementation and native acceptance, B+ can prove** that this exact 4B change preserves the selected real native Auth trigger/function metadata/security, provisions four immediate personal rows for ordinary and demo signup without new finance/tenant privilege state, preserves explicitly seeded original and Phase 15 financial history, and retains selected SQL ownership/constraint/RLS/coverage/trigger behavior. It can prove bounded native baseline transaction recovery once an executor/ledger actually exists and passes interruption tests.

**This audit proves source findings and preservation of local work only.** It does not prove that the baseline builds, migrations parse/apply, native signup works, effective native owners/ACLs are correct, fixtures survive, runtime tests pass, or any deployed schema matches the source.

B+ does not automatically validate full organization billing workflows, all owner/admin analytics, all consumer APIs, workout/nutrition/progress/AI MVP journeys, full 16B account repair/profile fields, actual Razorpay merchant obligations or cancellation, external subscriptions/mandates, real payment/refund/dispute provider truth, legacy/demo reset workflows, full performance/index coverage, existing-database upgrade behavior or production deployment readiness. Native schema-only results cannot substitute for real application entitlement behavior or provider validation.

### 16.1 Preservation verification

Verification performed after the report was added; later edits were limited to this same report. A final repeat comparison confirms the recorded result.

| Item | Before | After / result |
| --- | --- | --- |
| Git HEAD | `89096a54d00ac1695896c294e6e4136c4a91731c` | `89096a54d00ac1695896c294e6e4136c4a91731c` — unchanged |
| Branch | `main` | `main` — unchanged |
| Tracked modified files | 154 | 154 — same existing entries |
| Expanded untracked files | 103 | 104 — sole addition is this report |
| Staged/deleted/renamed status entries | None in captured status | None added; existing full status identical after removing report addition |
| Existing tracked/nonignored files byte-checked | 1209 | 1209 — same content-manifest digest |
| Content-manifest SHA-256 | `2b9d3c10b8b73b68d4db2d7a02ddcd7141d972716bdf3ed7aaf5cdceb4d4a3d8` | `2b9d3c10b8b73b68d4db2d7a02ddcd7141d972716bdf3ed7aaf5cdceb4d4a3d8` |
| Canonical SQL files | 38 | Same paths and all raw SHA-256 values unchanged (table below) |
| Supplemental SQL | 13 provenance sources | Included in unchanged existing-file content manifest; exact source hashes in section 5.3 |
| `.github/workflows` | Absent | Absent; no workflow created or modified |
| Allowed report | Absent (explicit pre-creation path check) | Only new file; no source/SQL/workflow changed |

The content manifest was computed from the unique existing `git ls-files -c -o --exclude-standard` paths, with SHA-256 per file and SHA-256 of sorted compact JSON mapping paths to those hashes (UTF-8, JSON ASCII escaping). The after comparison excludes only this report in addition to the same original exclusions. Deliberate no-content-read exclusions: `.env.example`, `backend/.env.example`, `.agents/workflows/striva.md`, and the two existing browser-secret-scan JSON reports under `docs/reports/phase16a-evidence/` and `phase16b-evidence/`. Ignored/generated files and credential stores are outside that byte-hash claim. Their contents were not inspected for this audit; no agent operation targeted them for modification. No secret values or credentials are included in this report or used for any access.

The exact captured expanded working-tree status **before** is below. The **after** status is exactly this same set of lines plus `?? docs/reports/PHASE-16E-4F-BPLUS-DEPENDENCY-BASELINE-SPECIFICATION.md`, as verified by filtering that sole line and comparing the complete status strings. This records existing dirty work without attributing it to this audit.

```text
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
 M backend/src/modules/analytics/ownerAnalytics.service.ts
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
 M src/api/httpClient.ts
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
 M src/design-system/shell/AppShell.tsx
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
 M src/features/owner/pages/OwnerBillingPage.tsx
 M src/hooks/useEntitlement.ts
 M src/hooks/useStrivaApi.ts
 M src/layouts/MemberLayout.tsx
 M src/lib/supabase.ts
 M src/pages/AuthCallback.tsx
 M src/pages/LandingPage.tsx
 M src/router/index.tsx
 M src/v3/components/navigation/TopNav.tsx
 M src/v3/pages/V3BillingPage.tsx
 M src/v3/pages/V3CoachPage.tsx
 M src/v3/pages/V3DashboardPage.tsx
 M src/v3/pages/V3NutritionPage.tsx
 M src/v3/pages/V3ProfilePage.tsx
 M src/v3/pages/V3ProgressPage.tsx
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
?? backend/supabase/migrations/phase_16e4b_signup_subscription_removal.sql
?? backend/tests/integration/phase15a_authorization_postgres.integration.test.ts
?? backend/tests/integration/phase15b_consumer_billing_postgres.integration.test.ts
?? backend/tests/integration/phase15c1_oauth.browser.mjs
?? backend/tests/integration/phase16a_mvp.browser.mjs
?? backend/tests/integration/phase16b_core.browser.mjs
?? backend/tests/integration/phase16b_core_postgres.integration.test.ts
?? backend/tests/security/phase15a_authorization.security.test.ts
?? backend/tests/security/phase15b_consumer_billing.security.test.ts
?? backend/tests/security/phase16a_mvp_product_mode.security.test.ts
?? backend/tests/security/phase16e4b_signup_migration.security.test.ts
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
?? docs/reports/PHASE-16D-0.2-DOCKER-READINESS.md
?? docs/reports/PHASE-16D-0.3-DOCKER-STARTUP-SAFETY.md
?? docs/reports/PHASE-16D-0.4-INDEPENDENT-RUNTIME-FEASIBILITY.md
?? docs/reports/PHASE-16D-1-MIGRATION-BASELINE-RECONCILIATION.md
?? docs/reports/PHASE-16D-1.1-CANONICAL-BASELINE-DESIGN.md
?? docs/reports/PHASE-16D-1.2-PRODUCT-CONTRACT-DECISIONS.md
?? docs/reports/PHASE-16E-2-3-BACKEND-BILLING-ISOLATION.md
?? docs/reports/PHASE-16E-4A-SIGNUP-MIGRATION-DESIGN.md
?? docs/reports/PHASE-16E-4B-SIGNUP-MIGRATION-IMPLEMENTATION.md
?? docs/reports/PHASE-16E-4C-NATIVE-VALIDATION-PREFLIGHT.md
?? docs/reports/PHASE-16E-4D-GITHUB-ACTIONS-WORKFLOW-DESIGN.md
?? docs/reports/PHASE-16E-4E-NATIVE-BASELINE-RECONCILIATION.md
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
?? src/api/paymentHistoryApi.ts
?? src/design-system/billing/ConsumerBillingRoute.tsx
?? src/design-system/billing/PastPayments.tsx
?? src/design-system/profile/NutritionTargetsForm.tsx
?? src/features/owner/services/razorpayCheckout.ts
?? src/lib/authReturn.ts
?? src/tests/consumerUi.test.tsx
?? src/tests/organizationCheckout.test.tsx
?? src/tests/organizationCheckoutLoader.test.ts
?? src/tests/paymentHistory.test.ts
?? src/tests/setup.ts
?? src/tests/vitest.config.ts
?? src/utils/consumerErrors.ts
```

Existing canonical migration hashes **before and after**:

| Source under backend/supabase/migrations/ | SHA-256 before | SHA-256 after |
| --- | --- | --- |
| 001_identity_domain.sql | `b9937034fdd7546e2aa630ac3d5ad1641a32acacc48d6f9b53311f1c482ac92f` | `b9937034fdd7546e2aa630ac3d5ad1641a32acacc48d6f9b53311f1c482ac92f` |
| 002_exercise_library.sql | `e288ff8c918e0d285029b47da45361d9586a8cd2a7ab56c32ae57923aa832464` | `e288ff8c918e0d285029b47da45361d9586a8cd2a7ab56c32ae57923aa832464` |
| 003_workout_engine.sql | `fbde23392b7467ef37998452f4b032e08f9f137dba805d83f9b615c485879295` | `fbde23392b7467ef37998452f4b032e08f9f137dba805d83f9b615c485879295` |
| 004_progress_analytics.sql | `51bed413062fb238ef55ae5b82075bc036f28b1a6ddbe735aa4ba755bd337c98` | `51bed413062fb238ef55ae5b82075bc036f28b1a6ddbe735aa4ba755bd337c98` |
| 005_intelligence_domain.sql | `057275f4399a86dbd894b82ad4fe3da826ef819d55b5d254e5f762e25630e90c` | `057275f4399a86dbd894b82ad4fe3da826ef819d55b5d254e5f762e25630e90c` |
| 006_ai_runtime.sql | `f060a38741e901dc5fc5c666bdfd888be1bc00e7dbf6e90a82ab7a52801bec68` | `f060a38741e901dc5fc5c666bdfd888be1bc00e7dbf6e90a82ab7a52801bec68` |
| 008_multi_tenant_saas_foundation.sql | `c2f5ef4f0be3687a7ca68467e56d6e8750ed5b7c4ec6e4816b49ad2ccc0bab8e` | `c2f5ef4f0be3687a7ca68467e56d6e8750ed5b7c4ec6e4816b49ad2ccc0bab8e` |
| 009_ai_memory_and_usage.sql | `bdfbe1e9faece81723c44de1000a6f239e2f1a99a7ce5f4f3616a342ad6b0ecc` | `bdfbe1e9faece81723c44de1000a6f239e2f1a99a7ce5f4f3616a342ad6b0ecc` |
| 010_analytics_and_attendance.sql | `39b835b00e4d3a3ddab3c7865f1ead89fabc114a9f932c44e0ff2739af5ec99c` | `39b835b00e4d3a3ddab3c7865f1ead89fabc114a9f932c44e0ff2739af5ec99c` |
| 011_phase3_tenant_rls_consolidation.sql | `e9e46c6ccaadc0277c778032fe44b72785c2f93a0987c3d34daaa3674a7571e1` | `e9e46c6ccaadc0277c778032fe44b72785c2f93a0987c3d34daaa3674a7571e1` |
| phase_10a_nutrition_core_schema.sql | `ebb3d52296ce395a3b3d29b7b9b4a7e1d132639c1cbcf959e295526416b2ce40` | `ebb3d52296ce395a3b3d29b7b9b4a7e1d132639c1cbcf959e295526416b2ce40` |
| phase_10b_workout_core_schema.sql | `498378123444bc865b6bfdf8b8f0b449dfb637e5fbcf79858dac6084538a477f` | `498378123444bc865b6bfdf8b8f0b449dfb637e5fbcf79858dac6084538a477f` |
| phase_11_prelaunch_hardening.sql | `60a21ec0fe50a7755f00295e4a336a715963d4f0e1d3c4a8b3b37c616a6c1701` | `60a21ec0fe50a7755f00295e4a336a715963d4f0e1d3c4a8b3b37c616a6c1701` |
| phase_12b_consumer_analytics_persistence.sql | `008d7973c251f276a88ff04c26c76298a027b06e70fbaf09d2cf08ae40fe7703` | `008d7973c251f276a88ff04c26c76298a027b06e70fbaf09d2cf08ae40fe7703` |
| phase_12_legacy_routine_hardening.sql | `a53f714c7adbcebd81bf08daa8c16557f073cd9a1c990f0324c314f07b9396de` | `a53f714c7adbcebd81bf08daa8c16557f073cd9a1c990f0324c314f07b9396de` |
| phase_13b_foreign_key_indexes.sql | `3f42636fcaf2333d50fe479bce1bbd695f88b17b515754fcaa5965ca8459ee3f` | `3f42636fcaf2333d50fe479bce1bbd695f88b17b515754fcaa5965ca8459ee3f` |
| phase_15a_authorization_security.sql | `dc3fc950422c9ad4025d82b4f6492333a17becb953965d27fec7392ae8b56bbb` | `dc3fc950422c9ad4025d82b4f6492333a17becb953965d27fec7392ae8b56bbb` |
| phase_15b_consumer_billing_integrity.sql | `1d4f357d444a0fdbce2f4f84d6f7db0d44be7c93e87d10c356beb95364266c1f` | `1d4f357d444a0fdbce2f4f84d6f7db0d44be7c93e87d10c356beb95364266c1f` |
| phase_15c1_billing_state_corrections.sql | `0f6b53e234d4793ac7b1d37295d86ef68131cabf6b51440cb8d77392af2d120f` | `0f6b53e234d4793ac7b1d37295d86ef68131cabf6b51440cb8d77392af2d120f` |
| phase_15c2_consumer_reversal_policy.sql | `fab2d4bf6ed077fb2d5caa09948fb061b04ac6c2bd05696a607899387915ea7c` | `fab2d4bf6ed077fb2d5caa09948fb061b04ac6c2bd05696a607899387915ea7c` |
| phase_16b_core_mvp.sql | `a706aa4ca4360afd99e212957b6b446d7425a92d7c9622991cd7722922afc8c1` | `a706aa4ca4360afd99e212957b6b446d7425a92d7c9622991cd7722922afc8c1` |
| phase_16e4b_signup_subscription_removal.sql | `44f57337f0743cebb4c35885e82f516f4fd9c3621a0bd08e842c21152b061be1` | `44f57337f0743cebb4c35885e82f516f4fd9c3621a0bd08e842c21152b061be1` |
| phase_4a_identity_bridge.sql | `1cd937dfd35a0ac94f0b09b9a00b54f807516f33d6eacb540defd5d72e56dc58` | `1cd937dfd35a0ac94f0b09b9a00b54f807516f33d6eacb540defd5d72e56dc58` |
| phase_4b_exercise_domain.sql | `ee32d56dd736283e71c8f0e67e9a662925de2972823d6cbe94edcceaa0ffde3a` | `ee32d56dd736283e71c8f0e67e9a662925de2972823d6cbe94edcceaa0ffde3a` |
| phase_4d_progress_analytics.sql | `6d34f0965843c291e1af87e1556b78b97c7f6f9bdec2b89098e5dd8216deffb6` | `6d34f0965843c291e1af87e1556b78b97c7f6f9bdec2b89098e5dd8216deffb6` |
| phase_4e_intelligence.sql | `fdef7c5078b3fae516e9e72f42c43bf8f5b8f67b933e4584d000d7c38760870f` | `fdef7c5078b3fae516e9e72f42c43bf8f5b8f67b933e4584d000d7c38760870f` |
| phase_4f_ai_runtime.sql | `21a417eedd31b479df76b9cdd5da38a05aea54637d6b11c701df6399364b88ec` | `21a417eedd31b479df76b9cdd5da38a05aea54637d6b11c701df6399364b88ec` |
| phase_7a_billing.sql | `86669dc17dc7b2785d246bb1d392fd2a43f6c93c081a53df11b9100abdb56ddf` | `86669dc17dc7b2785d246bb1d392fd2a43f6c93c081a53df11b9100abdb56ddf` |
| phase_7b_trial_foundation.sql | `9eac8afd22023d17f17f6eea094b4e0e4108d6b1e86f02e11d354095fd13aec0` | `9eac8afd22023d17f17f6eea094b4e0e4108d6b1e86f02e11d354095fd13aec0` |
| phase_8b_organization_staff_foundation.sql | `e04751e671f165732a9ed485dbb92909df63e7e4f93f15f35a18ba1bb9c93232` | `e04751e671f165732a9ed485dbb92909df63e7e4f93f15f35a18ba1bb9c93232` |
| phase_8d_member_management.sql | `7a1767ee48c489d51f6b4f68e9e869fccb0756e573da709dbf338402a343e95e` | `7a1767ee48c489d51f6b4f68e9e869fccb0756e573da709dbf338402a343e95e` |
| phase_8f_trainer_assignments.sql | `2985a5c4eb8ececf59855c8a845e8b95a7b6d1fdcc6ca5246b55c6adb9562c95` | `2985a5c4eb8ececf59855c8a845e8b95a7b6d1fdcc6ca5246b55c6adb9562c95` |
| phase_8h_organization_billing.sql | `8b580737a2a347203a4c414bf9632df2bfd5aaf098698acdd39eb8f4aa11880a` | `8b580737a2a347203a4c414bf9632df2bfd5aaf098698acdd39eb8f4aa11880a` |
| phase_8i_1_recipient_read_state.sql | `5a96619162d7f2e6539e6b0df012d412e220415d61cc078d8098660e01d9af8d` | `5a96619162d7f2e6539e6b0df012d412e220415d61cc078d8098660e01d9af8d` |
| phase_8i_organization_notifications.sql | `69d84f02b076f326d0c069fa9ddbbb20322bb478b9a8501e48af20c601a94a0e` | `69d84f02b076f326d0c069fa9ddbbb20322bb478b9a8501e48af20c601a94a0e` |
| phase_8j_b2b_trinetra.sql | `3700b4859639a868bd6f1dd212f5d9c2feeee0521d4ceff44f43e3f5eae95cd6` | `3700b4859639a868bd6f1dd212f5d9c2feeee0521d4ceff44f43e3f5eae95cd6` |
| phase_9a_rls_recursion_fix.sql | `5d939b33ca6e9ed8adf7a80b8ed811ecc4887101940dab62ef64efbe55d8ee30` | `5d939b33ca6e9ed8adf7a80b8ed811ecc4887101940dab62ef64efbe55d8ee30` |
| phase_9b_legacy_identity_bridge.sql | `301cbcab819a5fee42702d4e64d9fa0dd2c9f0398a136a3e9d8e332f9a280330` | `301cbcab819a5fee42702d4e64d9fa0dd2c9f0398a136a3e9d8e332f9a280330` |

Only local file/Git inspection, content hashing and writing this Markdown report occurred. No STRIVA/native-service startup, database connection, SQL/migration/test execution, fixture creation, workflow creation, download/install, external/provider/GitHub request, commit, push or deployment occurred. Native validation, artifact implementation and owner decisions remain future work requiring separate authorization.


Mandatory stop: deliver this read-only specification only. No SQL, workflow, database operation, runtime/test startup, test data, provider access, commit, push or deployment is authorized by its recommendations.
