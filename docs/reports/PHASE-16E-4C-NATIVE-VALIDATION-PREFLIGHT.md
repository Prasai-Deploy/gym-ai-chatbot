# STRIVA V2 Phase 16E-4C — Native validation preflight

20 November 2026 · Asia/Calcutta

## Executive verdict

**NO-GO for native execution on the current host.** The Phase 16E-4B migration matches the intended signup change in a static review. This host has no proven disposable native Supabase target, a separate PostgreSQL service occupies port 5432, and the RAM observation is below the earlier planning gate. The repository also lacks a runnable, approved native baseline that can supply the exact predecessor.

The preferred target is an owner-approved, dedicated disposable Linux machine or VM on other hardware. Its availability and isolation have not been established. Baseline authoring and native execution need separate authorization.

Finding classifications used below:

- **Source** — Verified from local source.
- **Machine** — Verified from local machine metadata.
- **Native** — Not verified because it requires a native database.
- **Approval** — Requires separate user authorization.

## Migration review

| Finding | Classification |
| --- | --- |
| The [4B draft](../../backend/supabase/migrations/phase_16e4b_signup_subscription_removal.sql) resolves `public.handle_new_user()` by its zero-argument signature. It requires a PL/pgSQL trigger result, security-definer mode and the pinned `pg_catalog, pg_temp` path. The extracted [Phase 11](../../backend/supabase/migrations/phase_11_prelaunch_hardening.sql#L141) body produced MD5 `ed8d14d33e8bc13571d7bbe0444669e2` after carriage-return removal. That matches the draft guard. The hash checks exact source formatting after newline normalization. | **Source** |
| The extracted replacement body matches the four Phase 11 personal inserts and `RETURN NEW` with the entire trial/demo branch removed. It preserves `NEW.id`, email, display metadata, insert order and all four UUID conflict targets. It contains no financial writes or signup role assignment. | **Source** |
| [001](../../backend/supabase/migrations/001_identity_domain.sql#L9) and [4A](../../backend/supabase/migrations/phase_4a_identity_bridge.sql#L25) define `profiles.id → auth.users.id` and dependent UUID primary keys. The current dependent tables are `v2_fitness_profiles`, `user_preferences` and `member_settings`, each keyed to `profiles.id`. The profile path still requires a unique, non-null email under the source definition. [Phase 16B](../../backend/supabase/migrations/phase_16b_core_mvp.sql#L37) repairs the same personal rows without billing writes. It must stay out of the signup assertion sequence until direct row checks finish. | **Source** |
| Phase 11 revokes routine access from PUBLIC, `anon` and `authenticated` and grants execute to `supabase_auth_admin`, `service_role` and `postgres`. The draft checks direct grants and effective browser-role execution, snapshots the routine and trigger, and compares their catalog metadata after replacement. It performs no trigger or ownership DDL and issues no ACL changes. | **Source** |
| The installed function OID, exact body and setting serialization, owner, ACL/grant options, role inheritance and role switching, Auth execution rights, table constraints/defaults and effective RLS require native checks. Phase 11 source does not name an owner. The strict body or ACL gate can reject an otherwise similar or reformatted baseline. Resolve drift as a reviewed baseline/migration decision before attempting application. | **Native** |
| The draft is one `DO` statement with no internal commit or ledger write. Its checks and in-place replacement are designed to share the same transaction. A future serialized executor can pair the statement and its ledger record in one outer transaction. PostgreSQL has not parsed or run the statement in this phase. | **Source** for structure. **Native** for parsing, catalog changes and rollback behavior. |

Migration SHA-256 at review was `44f57337f0743cebb4c35885e82f516f4fd9c3621a0bd08e842c21152b061be1`.

## Auth trigger inventory

The source scan covered the canonical SQL, policy/seed directories, supplemental schema sources and relevant application/runner paths. It found one distinct application trigger name attached to `auth.users`. The rows show successive definitions of that trigger, not multiple coexisting triggers.

| Source | Trigger, event and state from source | Function and financial effect | Classification |
| --- | --- | --- | --- |
| [001 identity](../../backend/supabase/migrations/001_identity_domain.sql#L54) | `on_auth_user_created`, row-level `AFTER INSERT`, ordinary default enabled on creation. | `public.handle_new_user()` creates personal rows, with legacy `fitness_profiles`. No billing write. | **Source** |
| [4A identity bridge](../../backend/supabase/migrations/phase_4a_identity_bridge.sql#L66) | Drops/recreates the same name and shape, ordinary default enabled on creation. | Same function identity with modern fitness table and conflict handling. No billing write. | **Source** |
| [7B trial foundation](../../backend/supabase/migrations/phase_7b_trial_foundation.sql#L44) | Last canonical drop/create of the same attachment, ordinary default enabled on creation. | Same routine adds an ordinary trial row or a special demo subscription row. No invoice or payment event write. | **Source** |
| [Phase 11 hardening](../../backend/supabase/migrations/phase_11_prelaunch_hardening.sql#L141) | Function replacement only. The source chain expects the 7B attachment. | Keeps both subscription branches and hardens the path and ACL. | **Source** |
| [Supplemental root identity SQL](../../v2_additive_migration.sql#L54) | Same trigger name and event in a legacy root artifact. | Modern personal inserts without billing. This is outside the canonical migration sequence. | **Source** |
| [4B signup draft](../../backend/supabase/migrations/phase_16e4b_signup_subscription_removal.sql#L66) | Expects an enabled (`O`), unconditional, argumentless, non-internal row trigger with `tgtype = 5` bound to the same function OID. Rejects another trigger bound to that routine. | Replaces the body and checks the trigger row is identical afterwards. | **Source** |

**Source.** No other `auth.users` attachment or enable/disable operation was found in the inspected sources. [7A](../../backend/supabase/migrations/phase_7a_billing.sql#L115) has a one-time subscription backfill. Phase 15 payment-event functions can insert subscriptions after verified payment, and Phase 15C2 has a trigger on the **subscriptions** table. None is a second Auth signup trigger in source. Phase 16B’s separate repair function contains no billing insert.

**Native.** Actual installed trigger names, enabled modes, timing/events, conditions, function bodies and indirect side effects are unknown. Before applying on an approved target, inventory **all** installed `auth.users` triggers, including triggers targeting another function. Inspect their routine dependencies and any additional Auth hooks, plus downstream triggers on the four provisioning tables that could cause a financial write. Capture OIDs, binding, scope, condition, enabled state and routine metadata before and after. A branch guarded by 4B only proves its own known attachment and cannot certify every other routine or external hook.

## Baseline, configuration and ordering

- **Source.** The canonical directory contains **38 SQL files**. The staging allowlist registers **19** and omits **19**, including 001, 4A, 7A, all four Phase 15 files, 16B and 4B. It places 7B 11th and Phase 11 16th. The runner cannot select 4B or bootstrap its missing predecessors from that list. Its hosted-target guard, name-only ledger and single outer transaction make it unsuitable for the isolated sequence. A chronological filename sort also does not resolve conflicting historical paths. [Staging runner](../../backend/scripts/apply_staging_migrations.js#L73) · [Phase 16D migration reconciliation](PHASE-16D-1-MIGRATION-BASELINE-RECONCILIATION.md)
- **Source.** The dependency chain is a real native Auth platform with Auth-owned UUIDs and roles, modern identity and tenant prerequisites, 7A billing schema, the 7B trigger attachment, then the exact Phase 11 definition and ACL. Add the reviewed Phase 15 and Phase 16B dependencies for financial preservation, RLS and core API coverage. Phase 16B’s separate repair/quota routines are not dependencies of 4B itself. Slot 4B after the verified hardened predecessor and planned validation baseline. Older definitions must not run afterwards and restore trials. [4A audit](PHASE-16E-4A-SIGNUP-MIGRATION-DESIGN.md)
- **Machine.** Neither `supabase/config.toml` nor `backend/supabase/config.toml` exists at the inspected paths. No tracked/nonignored local Supabase project config or Actions workflow was found. The prior isolated preparation directory contains tools, downloads, manifests and evidence. It has no runtime subtree or applicable Supabase config. The portable Supabase CLI binary exists at the prior documented path. Its version was not invoked in this phase. These are preparation artifacts and filesystem observations.
- **Source.** The Phase 16D baseline design remains a design. Prior public-schema snapshots omitted the Auth attachment and are unsuitable as drop-in native restore inputs. The current SQL collection is not evidence of a full ready bootstrap. Use a reviewed schema-only baseline with an explicit native attachment and exact predecessor body, or seek approval for a narrower native signup/billing slice with the exclusions documented. A narrow slice does not certify the whole STRIVA runtime. [Canonical baseline design](PHASE-16D-1.1-CANONICAL-BASELINE-DESIGN.md)
- **Approval.** Separately review the selected baseline, ordered source dispositions and file hashes. Approve a lab-only execution/ledger strategy before any runtime work. For 4B, serialize with the catalog check, apply and ledger record in one transaction. For existing transaction-owning increments such as 15B and 16B, agree on their transaction/ledger reconciliation procedure. An outer transaction around historical files with inner commits cannot guarantee atomic migration-plus-ledger writes. An ambiguous commit requires catalog and ledger reconciliation before retry. The 4B predecessor hash deliberately rejects reapplying the file after success. No runner was changed.

## Host availability and isolation

Machine observations were taken on 20 November 2026 around 16:56 IST. RAM, disk and listener observations are point-in-time measurements. CIM and the PowerShell TCP inventory returned access denied. The report uses Node OS/filesystem metadata, process/service listings and local `netstat -ano` instead. No socket probe or runtime CLI action was needed.

| Item | Result | Classification |
| --- | --- | --- |
| RAM, CPU and workspace disk | About **15.71 GiB** RAM visible, **4.36 GiB** free, 12 logical CPUs. Workspace volume had about **231.60 GiB** free of **474.72 GiB**. Storage is plausible for the prior lab estimate. RAM falls short of an 8 GiB guest before host overhead. | **Machine** |
| Docker | No matching Desktop/engine process or expected Docker engine pipe was observed. The previously documented per-user executable location returned access denied, so current installation/version and daemon workload metadata are unverified. Prior startup-related restart/containment concerns remain open. | **Machine** for process/pipe and visibility evidence. **Source** for prior risk assessment. |
| WSL | `WSLService` is running. No `vmmemWSL` or WSL guest-host process was observed. Distribution runtime state was not independently confirmed. No WSL command was invoked. | **Machine** |
| Existing database | Windows service `postgresql-x64-18` is running. `postgres` PID **7840** owns TCP **5432** on both IPv4 and IPv6 wildcard addresses. PostgreSQL/psql binaries exist. This listener is excluded from validation. | **Machine** |
| Native Supabase and local mail | No GoTrue/Auth, PostgREST, Supabase, Mailpit or Inbucket process was observed. The inspected standard Supabase/mail ports and prior candidate 46310–46330 TCP listeners showed no match. This is neither a port reservation nor proof of a usable stack. | **Machine** |
| Local VM and dedicated Linux | VirtualBox executable **7.2.6.172322** was present. No matching VM process or dedicated Linux runner was established from local evidence. SSH availability does not establish a target. A local Linux guest remains conditional on capacity and hypervisor/installation review. | **Machine** for inspected host metadata. **Approval** for selecting another machine or authorizing provisioning. |

**Approval.** Select a dedicated Linux nonproduction host or VM with separate VM/engine, data roots, volumes, project identity, credentials and ports. Prior planning used **4 vCPUs, 8 GiB RAM and 80 GiB SSD-backed capacity** as an initial reduced-stack target. It is a capacity estimate, not a benchmark or an authorization. Prefer other hardware for memory and data isolation. Do not reuse the Windows PostgreSQL service, original Desktop/WSL disks, shared Supabase project, historical Auth data or current credentials. The final target must have its own explicit identifiers and provenance. [Independent runtime feasibility](PHASE-16D-0.4-INDEPENDENT-RUNTIME-FEASIBILITY.md) · [Desktop startup safety](PHASE-16D-0.3-DOCKER-STARTUP-SAFETY.md)

## Required native services

| Service | Required configuration | Classification |
| --- | --- | --- |
| Native Supabase PostgreSQL | Pinned compatible image, fresh run-owned storage, real Auth schema and roles, exact predecessor, scoped database identity and private/loopback listener. | **Approval** to provision/apply. **Native** to verify version, objects and role behavior. |
| Native GoTrue/Auth and API gateway | Local signup, confirmation and session/JWT issuance with synthetic users. Gateway exposes only the required Auth and PostgREST endpoints on the isolated boundary. Explicit allowlist points to local callbacks. | **Approval** to configure. **Native** to verify. |
| Native PostgREST | Use genuine Auth JWTs and configured roles/schema cache. Check own-row reads, cross-user denial and actual RPC/table exposure through that API. | **Native** |
| Local SMTP capture | Mailpit or the capture service selected by the pinned local stack. SMTP stays on the internal network, with an isolated inbox UI if needed. Disable external SMTP, forwarding, SMS, hooks and Google. Capture email confirmation locally and redact links and tokens. | **Approval** to configure. **Native** to verify signup and capture. |
| Application/API smoke tests | Run the actual local backend in `mvp_free` with isolated Auth/PostgREST URLs and synthetic configuration. Reject .env ingestion and hosted defaults. Deny provider egress at process/browser and runtime network boundaries. In-process provider fixtures can extend coverage but cannot certify native Auth/RLS. | **Approval** to launch. **Native** for verification against real services. |

**Source.** The prior local configuration plan supports a reduced stack with PostgreSQL, gateway, Auth, PostgREST and Mailpit. Studio, analytics, edge, realtime, storage and pooler are outside this initial signup adjudication unless separately needed. No external Google, Razorpay, Groq, SMTP or Supabase project call is needed for this design with approved local configuration. Its service startup and egress controls require verification. [Environment preparation](PHASE-16D-0-ENVIRONMENT-PREPARATION.md)

## Future acceptance matrix

All rows require a native database to verify. Execution requires separate approval. Use synthetic identities and fixtures only. Plan at least two isolated fixture cases for demo signup and existing-demo preservation because the designated email can belong to only one account at a time in the same instance.

| Case | Required evidence |
| --- | --- |
| 1. Ordinary email signup | Native Auth signup and test inbox confirmation issue a valid session for a new UUID. Profile and financial assertions below pass. |
| 2. OAuth where supported | Exercise first signup through real GoTrue using an approved isolated upstream identity provider only if the pinned local configuration demonstrably supports it. Record explicit skip otherwise. Never call Google or describe a mocked Auth implementation as native OAuth. |
| 3. Demo signup | In a fixture without the designated demo account, create it through native Auth with mail captured locally and egress blocked. Confirm the expected UUID, provisioning and no subscription. |
| 4. Four personal rows | Before app login/bootstrap or calling `ensure_consumer_profile`, inspect one matching row in each of the four tables, with correct metadata, defaults and UUIDs. Repeat sign-in to confirm idempotent identity. |
| 5. Zero new subscription rows | Count rows by the new ordinary and demo UUIDs. Assert zero. Baseline before applying should demonstrate the existing trial/demo behavior in its own synthetic fixtures. |
| 6. Zero new invoices or payment rows | Capture financial row counts and stable synthetic row fingerprints before and after signup. Include invoices, payment events, checkout and reversal records. Use before/after evidence for event tables without a user-ID column. |
| 7. Demo identity-based access | Use the native demo session for real free-mode access and billing status, then assert consumer checkout remains retired with no provider traffic. The signup test must not repair missing financial data. |
| 8. Existing demo and historical billing data | With a separately seeded existing demo fixture, compare IDs, fields and financial row fingerprints. Verify a historical consumer can still read their own invoices. |
| 9. Trigger and owner | Catalog evidence shows identical routine OID, owner, allowed operational attributes and trigger binding/enabled state, with only the intended body change. |
| 10. ACLs/browser restrictions | Prove native Auth can provision, expected privileged roles have execution rights and browser roles cannot directly invoke provisioning or mutate protected records. Inspect both direct grants and effective inheritance/role-switch paths. |
| 11. RLS and ownership | Use two distinct native JWTs through PostgREST and the API. Each can read its authorized data and cannot read or mutate the other’s rows or gain tenant roles. |
| 12. Atomic failure | In a disposable failure case, deliberately make a late personal write fail using a reviewed lab-only fault. An actual Auth signup fails and leaves no Auth row, partial personal rows or financial writes. Confirm the temporary fault is removed in that case before later tests. |
| 13. Forward corrective rollback | Restore only the reviewed predecessor body and security contract in place via a separately versioned corrective migration. A fresh post-rollback synthetic signup uses the restored policy. A signup created under 4B retains its UUID and personal/financial state and receives no retroactive subscription. |

## Prerequisites and stop gates

1. **Approval.** Name and authorize the exact dedicated target, its operator, network boundary, lifecycle, retention and resource budget. Approve local-only runtime/bootstrap/test activity as a separate phase.
2. **Source / Approval.** Review the exact file hashes, pinned native components, schema-only baseline and ordered incremental manifest. Agree whether a bounded signup baseline or full canonical baseline is intended, and explicitly decide any missing Auth attachment separately. Avoid fabricated ledger history.
3. **Approval.** Before startup, demonstrate ownership of the proposed engine, disks, bridge and ports. Enforce egress denial and secret-free source/config staging, with credentials scoped to the lab. Check available RAM and disk at execution time. Startup of the existing Desktop or WSL context remains outside this recommendation.
4. **Native.** In an authorized pre-apply session, verify target identity, genuine Auth and roles, exact predecessor MD5 and settings, effective ownership and privileges, trigger inventory, table compatibility and ledger state. Stop on any mismatch. Never fall back to port 5432 or a hosted endpoint.
5. **Native / Approval.** Approve application and rollback rehearsal on that target. Finish the acceptance matrix, capture redacted evidence and dispose of only run-owned resources under the approved procedure. No release-readiness decision follows from source checks alone.

Open blockers are the absence of a proven disposable runner, insufficient present host headroom for the proposed guest, no reviewed executable baseline and lab ledger procedure, and unknown installed catalog and email/OAuth configuration. The user has authorized this report only.

## Preservation

**Machine.** The repository remained on `main` at `89096a54d00ac1695896c294e6e4136c4a91731c`. Expanded status started at 154 modified tracked files and 100 untracked files. The report adds one untracked file with no removals or staging. SHA-256 comparison covered 1,209 existing tracked or nonignored files excluding secret-bearing paths and backups, including all 38 canonical SQL migrations. All compared files were byte-identical.

Only local metadata and source checks ran. No tests, SQL execution, migration application, runtime startup, database/provider connection, credential read, software download, account creation, commit, push or deployment occurred.
