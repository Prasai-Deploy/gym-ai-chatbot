# STRIVA hosted verification results

## Phase 0 follow-up

| Environment | Status | Evidence |
| --- | --- | --- |
| Production-linked Supabase | FAILED | At `2026-12-09 06:50:28 UTC`, a read-only catalog transaction on `nkbgcepqpxyorrxynmfj` again showed all eight table privileges for `service_role` on `gym_member_fee_entries`, `gym_plan_periods`, and `gym_plan_versions`. All three are owned by `postgres`, have RLS enabled, and showed no effective table privileges for `anon` or `authenticated` in this check. |
| Production-facing public configuration | VERIFIED | A fresh GET on December 9 returned `READY` and confirmed the public project ref `nkbgcepqpxyorrxynmfj`. Hostinger deployment and artifact metadata remain open. |
| Distinct staging target | BLOCKED | The authorized Supabase project list returned one STRIVA project, the ref already linked to the production-facing domain. Its development branch list was empty in the same verification window. The release owner confirmed that only one STRIVA project exists and directed remaining tests to stay local without provisioning staging. |

The release decision remains **RELEASE BLOCKED — VERIFIED SECURITY OR DATA-INTEGRITY DEFECT**. The checks above used provider inventory and effective privilege reads. They did not execute application RPCs, inspect customer records, or change permissions. [Deployment map](STRIVA-HOSTINGER-SUPABASE-DEPLOYMENT-MAP.md) · [Ledger migration and catalog proposal](STRIVA-LEDGER-APPEND-ONLY-REMEDIATION-PLAN.md)

**RELEASE BLOCKED — VERIFIED SECURITY OR DATA-INTEGRITY DEFECT**

The Supabase project published by `stirva.space` gives its backend `service_role` direct `UPDATE`, `DELETE` and `TRUNCATE` privileges on the manual fee ledger and plan-period ledger. The plan version catalog also allows `INSERT`. These effective grants contradict the checked-in append-only and read-only contracts. The role has `BYPASSRLS`, so enabled RLS does not provide the missing write restriction. This verifies a database permission defect. Collection used read-only catalog queries and public GETs. No records or RPC effects were tested through writes. [Manual fee migration](../../backend/supabase/migrations/20261207144455_phase2_manual_member_fees.sql#L42) · [Plan ledger contract and assertions](../../backend/supabase/migrations/202612020002_gym_plan_ledger.sql#L51)

Evidence timestamps are UTC. The verification took place on December 9, 2026 in India.

## Environment evidence

| Environment | Verification | Status | Source and timestamp |
| --- | --- | --- | --- |
| Production-facing domain | Published project ref and live liveness/readiness | VERIFIED | Browser public endpoints at 2026-12-08 19:06:09–20 UTC. Project ref `nkbgcepqpxyorrxynmfj`. [Deployment map](STRIVA-HOSTINGER-SUPABASE-DEPLOYMENT-MAP.md) |
| Production-linked project | Database identity | VERIFIED | Supabase Management API and catalog at 19:07:03 UTC. Database `postgres`, PostgreSQL 17.12, provider label **STRIVA Staging**. |
| Production | Exact active deployment, source revision, artifacts, configured worker identity and rollback pairing | BLOCKED | Read-only hPanel check around 19:06 UTC reached sign-in. |
| Production-linked project | Effective financial grants | FAILED | Supabase catalog at 19:09:16 UTC and independent privilege checks at 19:10:24 UTC. See findings below. |
| Production-linked project | Previously flagged 11 browser RPC grants | VERIFIED | Effective function privileges at 19:09:13 UTC. Both browser roles denied execution on all 11 sampled signatures. |
| Production-linked project | Configured Data API exposure | BLOCKED | Catalog and schema-USAGE checks at 19:07:03 and 19:09:28 UTC. The SQL session reported no `pgrst.db_schemas` override. The provider's exposed schema list remains required. |
| Independent staging | Hostinger deployment, runtime, database attachment, migrations, effective privileges and tenant checks | BLOCKED | No separate staging app and project pairing established during the 19:06–19:11 UTC checks. A single set of catalog evidence applies to the production-linked project. |

## Migration history and catalog reconciliation

The canonical ledger returned seven distinct rows at 2026-12-08 19:09:20 UTC. The legacy ledger exists and is empty. Canonical version numbers below are listed in version order. The rows had no recorded `applied_at` or `executed_at` timestamp, so execution order and inversions are **NOT VERIFIED**. Within the captured ledger there were no duplicate version IDs.

| Hosted version | Recorded name | Repository correspondence |
| --- | --- | --- |
| `20261208140021` | `phase3_staff_staging_checkpoint` | Name corresponds to the schema-only Phase 3 checkpoint. Six earlier dated files have no exact ledger entries, from `202612020001` through `20261207150609`. The installed bodies establish presence for sampled routines. The ledger does not prove individual application of those migrations or byte-for-byte checkpoint provenance. |
| `20261208140102` | `remove_redundant_indexes` | Name corresponds to `20261208070000` with a different ID. |
| `20261208140110` | `phase4_gym_member_plans` | Name corresponds to `20261208075459` with a different ID. |
| `20261208140114` | `phase6_platform_gym_administration` | Name corresponds to `20261208082427` with a different ID. |
| `20261208140122` | `gym_owner_staff_access` | Name corresponds to `20261208122741` with a different ID. |
| `20261208140130` | `phase_16e4b_signup_subscription_removal` | Name corresponds to a historical filename without a repository date prefix. |
| `20261208142755` | `archive_unused_staff_staging_tables` | Exact date and name match. |

Ten of eleven dated repository IDs have no exact canonical entry. Six hosted IDs fall outside the dated filename inventory, with each name mapped above to a checked-in source candidate. The date/name comparison is **VERIFIED** and provenance of those alternative IDs remains **NOT VERIFIED**. Do not replay or repair history based on the comparison. Compare provider job records, reviewed SQL hashes and target-specific applicability first. [Migration inventory](../../backend/supabase/migrations) · [Checkpoint](../../backend/supabase/migrations/staff-staging/phase3-checkpoint.sql)

At 19:10:18–19:11:17 UTC, none of the 15 sampled redundant index names remained, and all 15 retained unique index names were found and valid across the catalog reads. At 19:09:25 UTC the archive contained the same 42 table names as the staging archive source. At 19:11:17 UTC there were no same-name `public` tables or archive publication entries. No inference was made about historical emptiness or approval for production-linked use. [Index migration](../../backend/supabase/migrations/20261208070000_remove_redundant_indexes.sql) · [Staging archive](../../backend/supabase/migrations/20261208142755_archive_unused_staff_staging_tables.sql)

## Effective permissions and release findings

| Status | Relation | Expected backend grants | Effective permissions observed at 19:10:24 UTC | Release impact |
| --- | --- | --- | --- | --- |
| FAILED | `public.gym_member_fee_entries` | `SELECT, INSERT` | Both granted, plus direct `UPDATE, DELETE, TRUNCATE, MAINTAIN, REFERENCES, TRIGGER`. | Verified append-only contract violation for fees. |
| FAILED | `public.gym_plan_periods` | `SELECT, INSERT` | Both granted, plus the same six additional privileges. | Verified append-only contract violation for plan periods. |
| FAILED | `public.gym_plan_versions` | `SELECT` | `SELECT, INSERT, UPDATE, DELETE, TRUNCATE, MAINTAIN, REFERENCES, TRIGGER`. | Verified read-only plan catalog contract violation. |
| FAILED | `public.gym_member_details` and `public.gym_member_imports` | Details allows `SELECT, INSERT, UPDATE`. Imports allows `SELECT, INSERT`. | Both tables granted the full eight privileges above. | Related checkpoint privilege drift. Review alongside the ledger correction. |
| VERIFIED | `public.gym_member_plans` | `SELECT, INSERT, UPDATE` | Exact direct match. Effective `DELETE` and `TRUNCATE` denied. | No excess grant in this sampled table. |

All 17 sampled operational relations had RLS enabled and none had forced RLS. Thirty policies were captured. Neither browser role had effective table or column grants on those relations. The fee table has a service read and append policy and the plan ledger has the expected read/record policies. Those policies coexist with the overbroad direct grants above. Browser denial on the sampled tables is **VERIFIED**. Actual Data API schema exposure needs a separate dashboard check.

The `authenticator` can set `anon`, `authenticated` and `service_role`, with inheritance disabled on those membership edges. No reachable grant from either browser role to `service_role` was observed. Both browser roles have schema USAGE for `public` and `graphql_public`; `private` USAGE was available only to `service_role` among the three tested roles. All three lacked USAGE on `striva_archive`. Schema USAGE and RLS metadata do not determine gateway exposure by themselves. Catalog evidence at 19:09:28 UTC.

### RPC review

All 32 selected function body digests matched their latest dated repository definitions after normalizing line endings. The owner was `postgres` in all cases, with `BYPASSRLS` and no superuser bit in the inspected catalog. Each routine had an empty local search path. The matrix below captures full identities, definer or invoker mode, effective grants and hosted definition hashes.

- The previous seven restore discrepancies, plus the four checkpoint-only declarations, are absent on this verified project for both browser roles. The 20 operational public RPCs were service-only among the tested roles. The seven reviewed were directory, fee overview, fee history, fee recording, check-in, trainer assignment and trainer roster. The four additional signatures were plan-month recording, export, member import and member save. The two plan RPCs were also service-only.
- Directory, attendance, roster, export and fee paths enforce tenant row scope. Their SQL parameters rely on verified Express tenant and actor context for authorization. The fee write checks membership and locks the target member, with replay and balance checks. A restrictive RPC ACL does not correct broader direct table privileges for the service role. [Tenant middleware](../../backend/src/middleware/tenant.middleware.ts) · [Fee implementation](../../backend/supabase/migrations/20261207144455_phase2_manual_member_fees.sql)
- Both member-plan bodies call the same-gym access helper, which locks membership, checks owner access or active trainer assignment to an active member, and scopes the revision write to gym, member and plan kind. The staff invite, read and revoke definer routines rely on a verified same-gym owner supplied by Express. The invitation accept path checks a verified email and pending invitation. Body hashes confirm the installed code matches these guards. Dynamic role behavior remains unverified. [Plan guard and revision](../../backend/supabase/migrations/20261208075459_phase4_gym_member_plans.sql) · [Staff access functions](../../backend/supabase/migrations/20261208122741_gym_owner_staff_access.sql)
- Some repository RLS helpers explicitly permit `authenticated`. The sampled hosted helper grants were narrower, alongside the browser table denials. This is permission drift to reconcile with the deployed access contract. It does not establish a broken staff workflow.

## Tenant isolation

All checks below were **BLOCKED** during the 19:06–19:11 UTC window. No independently paired staging app or approved synthetic actor/member fixtures were available. The production-linked project was limited to catalog inspection and public metadata. The following checks apply to a separately verified isolated staging target with existing approved synthetic fixtures.

| Check | Read-only operator verification |
| --- | --- |
| Owner cannot see a foreign gym | Use an approved synthetic owner and an unrelated synthetic gym. Verify a same-gym read succeeds and a foreign-gym directory/profile route is denied before member data is returned. Record status and whether the body disclosed any synthetic IDs or names. |
| Trainer cannot see an unassigned member | Use a synthetic trainer with one assigned and one unassigned member. Confirm the assigned workspace and plans are available. Check the unassigned synthetic member returns the current denied/unavailable response with no plan content. |
| Previous trainer loses access after reassignment | Use pre-existing synthetic data with a recorded reassignment. Verify reads with the previous and current trainer sessions against the same member. Record roster visibility and plan access without performing reassignment in this pass. |
| Foreign member ID cannot reveal name or financial history | On an authorized owner session, use an approved foreign synthetic member ID. Confirm the data and fee history are withheld and only the generic denial/unavailable response is rendered. |
| Unauthorized manual fee operation | Check read-only ledger denial for a trainer and foreign owner/member scope. A fee write could succeed in a faulty environment even when denial is expected, so validating unauthorized POST behavior remains blocked under the current no-write instruction. |
| Workout and diet plan scope | Read an existing synthetic member's workout and diet plans as current and former assigned trainers. Record each role's response and absence of plan content on denial. Writes and concurrency checks remain blocked in hosted environments under this scope. |

## Backend triage and release gate

The existing reproduced set remains **290 failing tests, including 108 unresolved classifications**. This verification used the existing matched-run evidence for triage. The unresolved suite includes the following release-sensitive themes.

| Theme | Evidence |
| --- | --- |
| Authorization and tenant isolation | Unresolved owner/foreign gym and trainer/member role cases in Phase 8B and 8D. The trainer management, owner analytics, notification and Phase 8K suites also contain unresolved scoped-access cases. These historical failures still require representative active-contract evidence. |
| Financial integrity | Unresolved historical payment/mandate reconciliation and receipt assertions remain in Phase 15B/8H. No active hosted manual-fee test was run. The hosted ledger grant defect above is independent and confirmed by catalogs. |
| Attendance integrity | Phase 8E still has unresolved cross-gym checks, duplicate active visits, valid check-in/checkout, foreign sessions and missing/unknown visit IDs. |
| Assignment revocation | Phase 8F still has unresolved scoped reassignment and assignment removal cases. End-to-end post-reassignment denial remains blocked for hosted fixtures. |
| Plan concurrency | No unresolved assertion in the 108 was identified as the active staff workout/diet revision concurrency contract. Existing isolated evidence remains local, and hosted plan concurrency remains unverified. |

[Unchanged per-case triage](STRIVA-BACKEND-TEST-TRIAGE.md) · [Test evidence register](STRIVA-V2-TEST-EVIDENCE-REGISTER.md)

The database owner and release owner must review a narrowly scoped forward privilege correction, restore the intended table grant contracts, and re-verify effective permissions and active workflow behavior on a separately approved staging target before promotion. Hostinger deployment provenance, exposed-schema settings, and staging separation still require the read-only operator checks in the [deployment map](STRIVA-HOSTINGER-SUPABASE-DEPLOYMENT-MAP.md).

## Catalog evidence appendix

### Routine signatures and privileges

Source is the Supabase catalog for the production-linked ref at 2026-12-08 19:09:13 UTC. All owners were `postgres` and every routine set `search_path=""`. Hashes here are SHA-256 of the hosted `pg_get_functiondef` output. The body digests were compared separately with checked-in source.

| Routine | Mode | Anon EXECUTE | Authenticated EXECUTE | Service EXECUTE | Definition SHA-256 |
| --- | --- | --- | --- | --- | --- |
| `private.can_read_assigned_gym_member(uuid, uuid)` | definer | denied | denied | denied | `1cfda6cf62ee38e425aa4b6364135648cf480da34ea921792396957c5c01ff24` |
| `private.can_read_gym_member(uuid, uuid)` | definer | denied | denied | denied | `28f23ef3852a3a3e53debe4426886a203f56f576a5d6e8e294df497894337ec7` |
| `private.gym_fee_balances(uuid, uuid)` | invoker | denied | denied | yes | `61c7a6184837b8e9e1d115331b77d7b0382db2baee0e84c96fccd4e5a4ca4094` |
| `private.gym_member_duplicate(uuid, uuid, jsonb, boolean)` | invoker | denied | denied | yes | `aad96a8e962fd267ed9389ababb511194f4141ac2d05493bc5f87af7c24f7bc3` |
| `private.gym_member_plan_response(gym_member_plans)` | invoker | denied | denied | yes | `36732cd3c62afd4e7a237b3ff71aa6cb3d31ea4208cc10ae8728dba591735e6a` |
| `private.is_gym_platform_admin()` | definer | denied | denied | denied | `8f248b4fbb5465eeb0d4ac881b255a52692b299ece95b4121996efcf48622e17` |
| `private.link_gym_member()` | definer | denied | denied | denied | `6ba3fe38cd700f6568f573a9bc6c358f945c990954b0625ad084121f89437de1` |
| `private.member_name_key(text)` | invoker | denied | denied | yes | `1e9f700d3913cf419256230e847b4cf2123014a387edd563e40d58761f298816` |
| `private.require_gym_member_plan_access(uuid, uuid, uuid)` | invoker | denied | denied | yes | `fd7858304dbd2c34f5248a90ac9990548f288fb1c513530c8f64f485790b9aca` |
| `private.require_staff_access_owner(uuid, uuid)` | invoker | denied | denied | denied | `c26d6db02c939864d35bd602de059822a1f194a4169122c9756b6327595f816f` |
| `public.accept_gym_trainer_invite(uuid, text)` | definer | denied | denied | yes | `1315f68e362c838d11d61883af52e18fca3a7b1248490dcf68837ff3f2a46269` |
| `public.assign_gym_member_trainer(uuid, uuid, uuid, uuid)` | invoker | denied | denied | yes | `adf62dce7718ed85853896423057a2540edccc645e1ba08361e5c8a8982f2a87` |
| `public.assign_platform_gym_owner(uuid, uuid, uuid)` | invoker | denied | denied | yes | `5cc8599a66c4e75c6b807f1010b29493f16c873550f7d6d1da8208848ca167f7` |
| `public.check_in_gym_member(uuid, uuid, uuid, uuid)` | invoker | denied | denied | yes | `d6d76240f30985014a13762895467e24a6392468f9256cd38df44844610de18e` |
| `public.create_platform_gym(text, text, text, uuid, uuid)` | invoker | denied | denied | yes | `6ca940ec721dfd3488d91083be681f2175e9de805cd587442aba48e006d9d536` |
| `public.export_gym_pilot_rows(uuid, text, date, date)` | invoker | denied | denied | yes | `007142d2322d78e80a93416c3274d03d27660aeac8f33b1a57616d7c195268bb` |
| `public.import_gym_members(uuid, uuid, jsonb, boolean, text)` | invoker | denied | denied | yes | `3572334be0959e0cbe766497b82b9994d03c5c8530e65fd81d5c3439b762802b` |
| `public.invite_gym_trainer(uuid, uuid, text, text)` | definer | denied | denied | yes | `0abe2c53c5140772fc2274eea9a99882335f530ae7c2c9e27160a948338c7fc0` |
| `public.is_org_manager(uuid)` | definer | denied | denied | yes | `a4d0f7ad9cbc616dcdf86856dfd53a9f19ca428500b19ae4d6394e96e2738af1` |
| `public.is_org_member(uuid)` | definer | denied | denied | yes | `b436b35d4aff85fcd9eb5066ef3a01a59a916c8d1fd98c973d671108dc36ef4d` |
| `public.read_gym_fee_overview(uuid, integer, text)` | invoker | denied | denied | yes | `c3ec2948773c5a43e7c9eb33541c51504f607c17c4e6c9b343afa73a696abe13` |
| `public.read_gym_member_directory(uuid, integer, integer, text, text, text)` | invoker | denied | denied | yes | `5d509db18853a4f0c50f9278e1d60d159c30ddad6e125e399913f384b8991808` |
| `public.read_gym_member_fees(uuid, uuid, integer, integer)` | invoker | denied | denied | yes | `a62b1b34b7c1f0715f141abffa227482cf0121ccb6474b59a5e98334317b91aa` |
| `public.read_gym_member_plans(uuid, uuid, uuid)` | invoker | denied | denied | yes | `dc989432a60d107ae491b7cfd5130f6e13ed8b265595115b64e857b927867e54` |
| `public.read_gym_staff_access(uuid, uuid)` | definer | denied | denied | yes | `39f03f5efbcfc6666d9e36235ba22ca45a1ebe892df9023025caa9795918a34a` |
| `public.read_gym_trainer_roster(uuid, uuid)` | invoker | denied | denied | yes | `d335461f00e4f01b4cdd47fb31df8b0e6ac3b2b9a2d0e42ce6ef243d4738610c` |
| `public.read_platform_gyms(integer, text)` | invoker | denied | denied | yes | `bac09baddcbbc1593a7f59ed1dbc99b597ab42284ddac6061838789021c670ae` |
| `public.record_gym_member_fee(uuid, uuid, uuid, uuid, jsonb)` | invoker | denied | denied | yes | `42d6055c52eac01c017aa381164874a0fea490101ab59ab796ace51514bdb521` |
| `public.record_gym_plan_month(uuid, text, integer, date, uuid, uuid)` | invoker | denied | denied | yes | `dbd9e22a0019e6c9ae94be3c3d6930af7c22422f1a48899c54ccffcade0e8209` |
| `public.revoke_gym_trainer_access(uuid, uuid, uuid)` | definer | denied | denied | yes | `a5255f13dd0e5dda2b084230af7be75c2859ac631450e87ba51c3fb846af6f08` |
| `public.save_gym_member(uuid, uuid, uuid, jsonb)` | invoker | denied | denied | yes | `d3d35c969a8c47c61428364f58add32c980ed0a55183c0d00f6ea4a7f3262ec9` |
| `public.save_gym_member_plan(uuid, uuid, uuid, text, text, text, integer)` | invoker | denied | denied | yes | `e63c9883f4fffb54efccb2109cf7d31b66572d5c67bd80da1250f166323afa09` |

### Sampled relations and RLS policy identities

Source is the Supabase relation catalog at 2026-12-08 19:09:16 UTC. No sampled relation had an effective browser table grant or column-only grant. All relations are RLS-enabled and none is forced. The general table query checked the seven DML and table privilege types shown. The targeted 19:10:24 UTC finance ACL evidence above also checked `MAINTAIN`.

| Relation | Service role table grants | RLS policies and target roles |
| --- | --- | --- |
| `public.attendance_logs` | SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER | Tenant attendance logs access policy (ALL to service_role) |
| `public.gym_member_details` | SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER | None |
| `public.gym_member_fee_entries` | SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER | gym_member_fee_server_append (INSERT to service_role)<br>gym_member_fee_server_read (SELECT to service_role) |
| `public.gym_member_imports` | SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER | None |
| `public.gym_member_plans` | SELECT, INSERT, UPDATE | gym_member_plans_insert (INSERT to service_role)<br>gym_member_plans_read (SELECT to service_role)<br>gym_member_plans_update (UPDATE to service_role) |
| `public.gym_plan_periods` | SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER | gym_plan_periods_service_read (SELECT to service_role)<br>gym_plan_periods_service_record (INSERT to service_role) |
| `public.gym_plan_versions` | SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER | gym_plan_versions_service_read (SELECT to service_role) |
| `public.organization_audit_logs` | SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER | Managers view organization audit logs (SELECT to authenticated)<br>System insert audit logs (INSERT to authenticated) |
| `public.organization_branding` | SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER | Managers update organization branding (ALL to authenticated)<br>Members view organization branding (SELECT to authenticated) |
| `public.organization_invitations` | SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER | Managers manage organization invitations (ALL to authenticated)<br>Staff view organization invitations (SELECT to authenticated)<br>Trainer invitations use the staff API (ALL to anon, authenticated, restrictive) |
| `public.organization_locations` | SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER | Managers manage organization locations (ALL to authenticated)<br>Members view organization locations (SELECT to authenticated) |
| `public.organization_members` | SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER | Members view tenant memberships (SELECT to authenticated)<br>Staff managers manage organization members (ALL to authenticated, service_role) |
| `public.organization_notification_reads` | SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER | Users mark notifications read for themselves (INSERT to authenticated)<br>Users view own notification read state (SELECT to authenticated) |
| `public.organization_notifications` | SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER | Authorized tenant members read organization notifications (SELECT to authenticated)<br>Recipients update read state of organization notifications (UPDATE to authenticated) |
| `public.organizations` | SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER | Members view assigned organization (SELECT to authenticated)<br>Owners update organization (UPDATE to authenticated) |
| `public.profiles` | SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER | Users can read own profile (SELECT to PUBLIC)<br>Users can update own profile (UPDATE to PUBLIC) |
| `public.trainer_member_assignments` | SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER | Manage organization trainer assignments (ALL to authenticated)<br>View organization trainer assignments (SELECT to authenticated) |
## December 9 rollout preflight

The production domain returned HTTP 200 and `READY` at `/health/ready`. The new `/api/v1/identity/gym-setup` endpoint returned HTTP 404. These observations establish public readiness and the absence of the new route at the time of the check. The exact Hostinger deployment revision, artifact identity, and rollback pair remain unverified.

A read-only catalog transaction at 08:55 UTC reconfirmed the full eight PostgreSQL table privileges for `service_role` on the fee ledger, plan-period ledger, plan version catalog, member details, and member import history. The sampled browser roles had no effective table privileges on those five objects. The catalog, details, and import tables were owned by `postgres`, had RLS enabled, and had one direct owner grantor without grant options. The scoped preflight found no relevant column-level grants or SET-role targets for `service_role`. The hosted `public` and `private` schemas both allowed `postgres` to create objects.

A separate read-only check found zero rows in the hosted plan version catalog. The release owner needs to review which commercial terms, if any, are approved for publication before enabling plan-period assignment. No commercial terms were published. [Canonical catalog definition](../../backend/supabase/migrations/202612020002_gym_plan_ledger.sql)

**Decision remains RELEASE BLOCKED — VERIFIED SECURITY OR DATA-INTEGRITY DEFECT.** The new local permission candidate preserves the read and write operations each table requires. Hosted application and verification remain separate actions for the authorized release operator. [Local candidate](../../backend/supabase/migrations/20261209085646_restore_gym_data_permissions.sql)
