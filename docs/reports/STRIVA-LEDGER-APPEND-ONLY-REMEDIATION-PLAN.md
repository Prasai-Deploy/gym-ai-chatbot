# STRIVA ledger append-only remediation plan

**Decision — RELEASE BLOCKED.** The proposed permission-only correction is suitable for an isolated PostgreSQL 17 rehearsal after database-owner approval and target verification. This document is a proposal. The production-facing domain publishes the project labeled **STRIVA Staging**. That project is outside the rehearsal scope. [Deployment map](STRIVA-HOSTINGER-SUPABASE-DEPLOYMENT-MAP.md)

## Confirmed scope

| Object | Owner and existing RLS | Intended `service_role` access | Observed direct and effective access |
| --- | --- | --- | --- |
| `public.gym_member_fee_entries` | `postgres`. RLS enabled, force disabled. `gym_member_fee_server_read` permits SELECT and `gym_member_fee_server_append` permits INSERT to `service_role`. | SELECT, INSERT | SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN. |
| `public.gym_plan_periods` | `postgres`. RLS enabled, force disabled. `gym_plan_periods_service_read` permits SELECT and `gym_plan_periods_service_record` permits INSERT to `service_role`. | SELECT, INSERT | The same eight privileges. |

The hosted catalog at 2026-12-08 19:10:24 UTC showed direct ACL entries for `service_role`. Earlier role inventory found no inherited route from either browser role into `service_role`, and no outgoing inheritance edge from `service_role` in the sampled role graph. The gateway’s `authenticator` had separate SET-enabled, non-inheriting memberships for the three API roles. The backend role has `BYPASSRLS`; neither RLS policy limits its direct privileges. The prior query captured grantees and privilege names. The grantor and grant-option chains require a fresh, approved read-only preflight. The checked-in checkpoint declares `GRANT ALL` on these tables to `service_role`, which is consistent with the observed ACL. The specific hosted grant event and its time remain unverified. [Hosted evidence](STRIVA-HOSTED-VERIFICATION-RESULTS.md#effective-permissions-and-release-findings) · [Checkpoint](../../backend/supabase/migrations/staff-staging/phase3-checkpoint.sql#L9174) · [PostgreSQL row security](https://www.postgresql.org/docs/17/ddl-rowsecurity.html)

The plan version catalog `public.gym_plan_versions` has a separate verified write-grant defect. The plan-period read joins current catalog terms, so in-place changes to a referenced version can affect the terms shown for an unchanged period. Keep that relation’s SELECT path and treat restoration of its read-only contract as a separate, release-blocking ACL change. The member details and import ACL findings also remain open. This proposal changes only the two ledger relations. [Plan catalog contract](../../backend/supabase/migrations/202612020002_gym_plan_ledger.sql#L51) · [Plan reader](../../backend/src/modules/organization/gymPlan.service.ts#L30)

## Legitimate application paths

| Workflow | Verified source path | Required access on the two ledgers and audit evidence |
| --- | --- | --- |
| Fee due and partial payment | Member fee UI and API call the owner/scoped-platform fee route. Express resolves the tenant and actor from verified context. `MemberFeesService.record` validates the payload and calls `public.record_gym_member_fee(uuid, uuid, uuid, uuid, jsonb)`. It locks the canonical same-gym member in `organization_members` before checking replay, open balance and allocating the payment. | SELECT and INSERT. The row lock is on the membership table. Keep its privileges and the existing constraints. Each committed entry records actor, time, request key, payload and references. |
| Fee correction and void | The same route and RPC append a linked correction or void event. Replacements must target the same member and gym. The writer rejects superseded targets, excess amounts and voiding a due with effective payments. | SELECT and INSERT. Original rows remain as evidence. `target_entry_id`, reason, actor and time describe the compensating event. The balance reader excludes superseded payment/correction entries. |
| Fee history and overview | `public.read_gym_member_fees(uuid, uuid, integer, integer)` and `public.read_gym_fee_overview(uuid, integer, text)` read the verified scope and call `private.gym_fee_balances(uuid, uuid)`. The existing `public.export_gym_pilot_rows(uuid, text, date, date)` fees branch reads and exports the original and replacement events. | SELECT. Fee history includes the replacement status and recording actor. The fee writer has no independent `organization_audit_logs` insert in the reviewed SQL, so the ledger history is a primary application record. |
| Plan period read and creation | `GymPlanService.getCurrentPlan` reads `gym_plan_periods` directly through the service client, using a server-resolved gym and the current India calendar month. It joins `gym_plan_versions`. The platform-only `POST /api/v1/organizations/:id/plan-periods` validates input and calls `public.record_gym_plan_month(uuid, text, integer, date, uuid, uuid)`. | SELECT on periods and versions, INSERT on periods. The writer uses `ON CONFLICT DO NOTHING` and an exact retry lookup. Recorded actor, timestamp, request key and plan version are on the period row. The plan-period writer has no independent audit-log insert in the reviewed SQL. |
| Plan period changes | The source supports a new month as a new row. The existing month is unique per organization. An identical retry succeeds idempotently. Changing the assignment for a recorded month or reusing a key with different terms returns a conflict. | SELECT and INSERT. The current source has no in-place update or supersession path for an already recorded period. |
| Workout and diet plans | `public.read_gym_member_plans(uuid, uuid, uuid)` and `public.save_gym_member_plan(uuid, uuid, uuid, text, text, text, integer)` call the private same-gym access guard. Owner or active assignment is verified. Editing increments the revision in `public.gym_member_plans` and inserts `member_plan.saved` in `public.organization_audit_logs` in the same transaction. | The mutable current-plan table retains SELECT, INSERT and UPDATE. Its revision and audit behavior are separate from the two ledgers. |

The sampled functions above are owned by `postgres`, run as **SECURITY INVOKER**, and set an empty `search_path`. Their existing service-only EXECUTE boundaries and private fee helper remain necessary. The hosted review found both browser roles denied on all 11 previously flagged RPCs, including the fee writer and plan-period writer. The invoker functions use the backend role’s existing access and rely on Express for verified actor and tenant selection. Removing the excess table grants preserves their required access. It also leaves the service role capable of direct INSERT, so this plan establishes append-only protection against mutating existing rows. It does not establish that every possible insert passed through Express or a controlled RPC. [Hosted routines](STRIVA-HOSTED-VERIFICATION-RESULTS.md#routine-signatures-and-privileges) · [Fees service](../../backend/src/modules/organization/memberFees.service.ts#L41) · [Fees SQL](../../backend/supabase/migrations/20261207144455_phase2_manual_member_fees.sql#L68) · [Organization routes](../../backend/src/modules/organization/organization.routes.ts#L31) · [Plan-period SQL](../../backend/supabase/migrations/202612020002_gym_plan_ledger.sql#L60) · [Member-plan SQL](../../backend/supabase/migrations/20261208075459_phase4_gym_member_plans.sql#L78)

## Proposed forward migration

Add one new versioned migration under `backend/supabase/migrations/` after approval. Assign a fresh version against the reviewed target history. The six removals below are all excess grants on the two ledger tables compared with their documented SELECT/INSERT contract. Keeping REFERENCES or TRIGGER can permit new dependencies or triggers, and MAINTAIN is outside the application's ledger operations. Existing constraints, foreign keys, triggers, RPC bodies, RLS policies and row contents are outside the migration. Source review found no legitimate ledger UPDATE, DELETE or TRUNCATE path. [PostgreSQL privileges](https://www.postgresql.org/docs/17/ddl-priv.html)

Before scheduling the change, record table and column ACLs with grantors and grant options, all inherited and SET-reachable role paths for service and browser roles, owner, relevant RPC identities and grants, and target-specific migration history. Verify the two relations remain owned by the expected deployment owner and the role already has the required SELECT/INSERT grants. Inspect the application identity actually used by the approved deployment. If extra permissions come from PUBLIC, a column grant, parallel grantors or a group role, the proposed direct revocation may be insufficient. Hold and review the exact grant path for these two objects. Grant dependencies should fail under RESTRICT. Avoid changing a shared role edge or global default ACL as part of the targeted correction. [PostgreSQL REVOKE](https://www.postgresql.org/docs/17/sql-revoke.html) · [Effective privilege checks](https://www.postgresql.org/docs/17/functions-info.html)

**Candidate SQL for review only.** Submit under the approved object owner with a fresh migration version after rehearsal authorization.

```sql
BEGIN;
SET LOCAL search_path = pg_catalog;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '20s';

REVOKE UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN
  ON TABLE public.gym_member_fee_entries, public.gym_plan_periods
  FROM service_role RESTRICT;

DO $verify$
DECLARE
  ledger regclass;
  browser name;
  forbidden text := 'UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN';
BEGIN
  FOREACH ledger IN ARRAY ARRAY[
    'public.gym_member_fee_entries'::regclass,
    'public.gym_plan_periods'::regclass
  ] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_class c
      WHERE c.oid = ledger AND c.relowner = 'postgres'::regrole AND c.relrowsecurity
    ) THEN
      RAISE EXCEPTION 'Unexpected ledger ownership or RLS on %', ledger;
    END IF;

    IF NOT has_table_privilege('service_role', ledger, 'SELECT')
       OR NOT has_table_privilege('service_role', ledger, 'INSERT')
       OR has_table_privilege('service_role', ledger, forbidden)
       OR has_any_column_privilege('service_role', ledger, 'UPDATE,REFERENCES') THEN
      RAISE EXCEPTION 'Unexpected effective service ledger grants on %', ledger;
    END IF;

    IF EXISTS (
      SELECT 1
      FROM pg_roles r
      WHERE r.rolname <> 'service_role'
        AND pg_has_role('service_role', r.oid, 'SET')
        AND (r.rolsuper OR has_table_privilege(r.oid, ledger, forbidden)
             OR has_any_column_privilege(r.oid, ledger, 'UPDATE,REFERENCES'))
    ) THEN
      RAISE EXCEPTION 'A SET-reachable role retains excess ledger grants on %', ledger;
    END IF;

    FOREACH browser IN ARRAY ARRAY['anon', 'authenticated']::name[] LOOP
      IF has_table_privilege(browser, ledger, 'SELECT,INSERT,' || forbidden)
         OR has_any_column_privilege(browser, ledger, 'SELECT,INSERT,UPDATE,REFERENCES')
         OR pg_has_role(browser, 'service_role', 'MEMBER') THEN
        RAISE EXCEPTION 'Unexpected browser grant on % for %', ledger, browser;
      END IF;
    END LOOP;
  END LOOP;
END;
$verify$;

COMMIT;
```

This check covers effective grants, column privileges and a SET path from the backend role. The preflight and repeatable catalog tests also check alternate grants, browser SET paths, retained grant options, delegated grants and existing executable routines. Capture SQLSTATE and stop on a lock timeout or guard failure. A grant conflict needs review of the originating ACL. Treat any restoration or recreation of these relations as a change that requires the same effective-permission checks, so a checkpoint cannot silently reintroduce broad grants.

The checked-in fee ledger foreign keys use the default non-cascading delete action. The plan-period foreign keys restrict deletion of linked organizations and catalog versions. Confirm the target constraints, application and job inventory, and any trigger or definer routine that could mutate a ledger with another role’s privileges. This review protects the append-only contract beyond direct table grants without changing existing foreign keys or owners. [Fee table constraints](../../backend/supabase/migrations/20261207144455_phase2_manual_member_fees.sql#L3) · [Plan-period constraints](../../backend/supabase/migrations/202612020002_gym_plan_ledger.sql#L37)

## Execution and rollback gates

1. The database owner and security reviewer approve the two-table scope, expected PostgreSQL 17 role/ownership, migration version, synthetic fixture plan and isolated target. Start with a disposable instance that reproduces the direct grants and relevant schema. Preserve a clean-contract control. Run both the current and prior approved app artifacts against the restricted isolated database. [Permission and integration tests](STRIVA-LEDGER-PERMISSION-TEST-PLAN.md)
2. Collect and retain the approved integrity investigation evidence before changing a hosted grant. A formal incident owner handles unexplained data findings independently of this ACL proposal. [Data integrity investigation](STRIVA-LEDGER-DATA-INTEGRITY-INVESTIGATION.md)
3. Obtain authorized Hostinger evidence for active and prior app artifacts. Independently establish the production ref and a distinct staging ref, confirm backend and frontend pairing, and record separate effective grants and migration history for both. The project labeled **STRIVA Staging** remains production-linked until the operator proves the actual mapping. Obtain separate target-specific approvals for staged and production permission changes.
4. In approved staging, capture the before state, apply only the reviewed forward migration, and repeat the catalog and synthetic workflow tests. Independently close the plan-catalog integrity blocker and any other active contract failures. Keep the 290 reproduced failures and 108 unresolved cases visible as separate evidence. Release stays blocked while required security and environment evidence remains open. [Backend triage](STRIVA-BACKEND-TEST-TRIAGE.md) · [Phase 0 baseline](STRIVA-PHASE-0-RELEASE-BASELINE.md)
5. A pre-commit failure rolls back the permission transaction. After a successful deny, application rollback uses the previous verified frontend/backend pair while retaining restricted grants. Rehearse its legitimate SELECT/INSERT behavior firsthand. If that artifact depends on blocked writes, pause the affected workflow and prepare a forward application fix. An application rollback does not restore old table grants. A database restore is separately governed, requires preservation of post-release records, and must reverify permissions before accepting traffic.

## Local implementation and rehearsal

The forward migration restores the SELECT/INSERT-only contract on the fee and plan-period ledgers by removing the six excess grants. It also aborts if the retained access is grantable or a browser can reach ledger access by switching roles. The disposable PostgreSQL 17.12 rehearsal passed against both reproduced drift and initial clean grants. Repeat application left the data and sampled policies and RPCs unchanged. All six direct mutations returned SQLSTATE `42501`. The separate two-session fee and plan-period checks each produced one successful write and one `23505` conflict. [Forward migration](../../backend/supabase/migrations/20261209063316_enforce_ledger_append_only.sql) · [SQL regression](../../backend/tests/integration/striva_ledger_append_only.sql) · [Test evidence](STRIVA-V2-TEST-EVIDENCE-REGISTER.md)

**Phase 0 closure remains blocked.** Hosted deployment and distinct staging identity, the separate plan-version catalog privilege defect, historical integrity evidence, compatibility with the previous deployed artifact, and unresolved release-critical cases in the broad backend suite still require their respective checks and approvals. Phase 1 attendance verification can proceed locally while the hosted release stays blocked.

## Separate plan-version catalog proposal

The December 9 read-only recheck found that `service_role` still has all eight PostgreSQL 17 table privileges on `public.gym_plan_versions`. The canonical migration declares `SELECT` only. `GymPlanService.getCurrentPlan` reads the applicable version through the plan-period relationship, and the monthly assignment routine checks that a requested catalog version exists. Both paths need read access. [Hosted evidence](STRIVA-HOSTED-VERIFICATION-RESULTS.md#phase-0-follow-up) · [Catalog contract and assignment routine](../../backend/supabase/migrations/202612020002_gym_plan_ledger.sql) · [Plan service](../../backend/src/modules/organization/gymPlan.service.ts)

Propose a separate, transactional forward migration that revokes `INSERT`, `UPDATE`, `DELETE`, `TRUNCATE`, `REFERENCES`, `TRIGGER`, and `MAINTAIN` from `service_role` on `public.gym_plan_versions` using `RESTRICT`. The desired effective contract is `SELECT` without grant option for `service_role` and no catalog access for `anon` or `authenticated`. Before implementation, confirm the managing role, grantors, column and SET-role paths, and any out-of-repository catalog maintenance jobs. Stop on conflicting grants or dependencies and have the database owner review them. Retain existing catalog rows, constraints, RLS, RPC definitions, and the owner-managed version publication path. [PostgreSQL 17 REVOKE](https://www.postgresql.org/docs/17/sql-revoke.html)

Use a separate approved staging target to verify that the current and previous approved app artifacts still display existing plan terms and can record authorized monthly periods. Check that direct catalog writes are denied, that the owner can still publish a new version in a rollback-only fixture, and that pre-existing catalog values and ledger history are unchanged. The database owner reviews the scope before it becomes a migration. Hosted application of either permission change requires approval for the specific target.

The December 9 preflight confirmed direct grants from the expected owner and found no relevant column grants, delegated grants, or additional SET-role paths for `service_role` on the catalog, member details, and import history. The supplemental candidate tested locally restores `SELECT` for the catalog, `SELECT/INSERT/UPDATE` for member details, and `SELECT/INSERT` for member import history. The synthetic rehearsal verified direct mutation denials and normal application reads, member registration, import, and plan-month assignment. The hosted catalog was empty at the follow-up check. Any publication of plan terms needs separate product approval. [Supplemental migration](../../backend/supabase/migrations/20261209085646_restore_gym_data_permissions.sql) · [Rollout rehearsal](STRIVA-OWNER-FEEDBACK-IMPLEMENTATION.md#full-stack-rollout-rehearsal)
