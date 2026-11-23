# STRIVA V2 Phase 16E-4D — GitHub Actions native validation design

20 November 2026 · Asia/Calcutta

## Executive verdict

**Design ready for review. Workflow implementation and execution remain no-go.** A private GitHub-hosted `ubuntu-24.04` job is a candidate for a bounded native signup pilot. It needs an approved source snapshot, an executable schema baseline, measured resource headroom and a fail-closed network boundary. If the hosted image cannot support those controls, use an approved disposable Linux VM on separate hardware with an externally enforced egress policy.

The initial pilot should validate the Phase 16E-4B signup migration with real Supabase PostgreSQL, GoTrue and PostgREST on synthetic records. Full STRIVA application, organization billing, provider and load testing require a broader baseline and separate jobs. This design applies only to disposable validation.

## Evidence and source handoff

| Evidence | Finding |
| --- | --- |
| Local repository | Branch `main` at `89096a54d00ac1695896c294e6e4136c4a91731c`. The 4B migration, its test and backend product-mode source are untracked locally. Relevant entitlement code is modified. Checkout of this HEAD alone cannot test the current draft. The private repository’s remote state, billing plan and Actions settings were not inspected. |
| Requested Phase 16D-1.3 feasibility report | No matching saved report or workflow was found in the workspace or the inspected local Git history paths. The earlier pasted feasibility and offline CI briefs supplied the experimental-runtime preference and runner/allowance assumptions. Those briefs are planning inputs. They do not establish a successful runner or native trial. |
| Migration reconciliation and canonical design | The 38 canonical SQL files include conflicting historical alternatives. The staging allowlist covers 19 and omits the trial prerequisites, the Phase 15/16B increments and 4B. The reviewed baseline remains a design. [Reconciliation](PHASE-16D-1-MIGRATION-BASELINE-RECONCILIATION.md) · [Canonical design](PHASE-16D-1.1-CANONICAL-BASELINE-DESIGN.md) |
| Signup phases 4A–4C | Phase 7B last defines the Auth trigger in source. Phase 11 last replaces its function, with signup subscription branches and restricted execution. The draft removes those branches. Existing verification comprises static SQL and fixtures. The host preflight found no safe local target. [4A audit](PHASE-16E-4A-SIGNUP-MIGRATION-DESIGN.md) · [4B implementation](PHASE-16E-4B-SIGNUP-MIGRATION-IMPLEMENTATION.md) · [4C preflight](PHASE-16E-4C-NATIVE-VALIDATION-PREFLIGHT.md) |

The owner must approve a minimal source allowlist and immutable published revision or sanitized snapshot SHA-256. Include the intended application changes, test dependencies, package locks, migration inputs and reviewed harness. Check imported files and dependency closure. Exclude credentials, original data, backups, state directories, unrelated changes and prior evidence. Bind source bytes, manifest digest and allowed test profile to an approval independent of the candidate source. A candidate-supplied list of hashes provides integrity checking but cannot authorize itself. Review line-ending normalization explicitly because it affects file hashes. Commit, publication and workflow changes are separate decisions.

## Architecture

```mermaid
flowchart TD
    A["Owner-reviewed source, manifest and apply approval"] --> B["Trusted runner setup and artifact verification"]
    B --> C["Pinned tools and images acquired before fixture creation"]
    C --> D["Deny-egress gate and service identity checks"]
    D --> E["Isolated test and migration clients"]
    E --> F["Private API gateway"]
    F --> G["Native GoTrue"]
    F --> H["Native PostgREST"]
    G --> I["Run-owned PostgreSQL"]
    H --> I
    E --> I
    G --> J["Internal SMTP capture"]
    E --> K["Structured redacted results"]
    K --> L["Targeted teardown and runner disposal"]
    L --> M["Approved summary upload"]
```

The target is created afresh for each independently authorized job. Native services and test clients live within the verified boundary. Captured results cross it through a reviewed allowlist after sanitization. No job exchanges PostgreSQL state, identities, session tokens or credentials with another.

## Runtime and resources

| Choice | Proposed contract and evidence needed |
| --- | --- |
| Runner image | Candidate `ubuntu-24.04` Linux x86-64. Confirm its availability for the private repository and selected plan, the actual image revision, architecture and compatible container or namespace privileges. Pin the OS label and record immutable tool/image versions and runner image metadata. The hosted label alone does not pin the image contents. |
| Capacity | The earlier brief used **2 CPU cores, 8 GB RAM and 14 GB SSD** as private standard Linux planning assumptions. They are unverified here. Compare actual usable free disk after checkout with image pull/extraction, package, database/WAL, mail and log peaks. Compare cgroup limits and free RAM with expected simultaneous service peaks. The earlier dedicated Linux estimate of **4 vCPUs, 8 GiB RAM and 80 GiB disk** is a conservative sizing option, not a measured minimum. The discrepancy makes a reduced profile and cold-run evidence necessary. [Earlier independent-runtime estimate](PHASE-16D-0.4-INDEPENDENT-RUNTIME-FEASIBILITY.md) |
| Proposed pilot gates | Measure before pulls and again before native startup. Use one job, one active stack and tests serially. Reserve at least **1.5 GiB usable RAM** and **3 GiB free disk** beyond the reviewed remaining peak footprint. Monitor throughout and abort before crossing those floors or on storage pressure, OOM or repeated health failure. Measure service peaks before approving cgroup and volume ceilings. Begin with a 35-minute overall timeout, 6 minutes for native service readiness after images are available and 4 minutes reserved for evidence, shutdown and teardown. All are initial estimates for approval. |
| Version pinning | Start review with **Supabase CLI 3.2.0**, **Node 24.22.3** and Supabase PostgreSQL **major 17**, as in prior local plans. Confirm exact Linux binary checksums, compatible npm/lockfile toolchain, PostgreSQL patch version and image digests for the full graph. Linux artifacts and behavior were not verified here. Project baseline uses PostgreSQL 15+ features, including security-invoker views. Record exact version/extension/catalog expectations before use. |
| Required services | Authentic PostgreSQL with Supabase roles and native Auth schema, GoTrue for signup/confirmation/sessions, PostgREST for JWT and RLS verification, and the compatible native gateway for scoped Auth and REST routes. Use Mailpit or a reviewed equivalent with internal SMTP. Pin each image/binary and the service configuration bytes. Studio, Realtime, Storage, Edge, analytics and pooler are outside the initial scope. |
| Experimental native-process mode | Prior briefs prefer this candidate. It qualifies only if the pinned CLI can start the exact reduced service graph with controlled storage, endpoint discovery, namespace isolation, egress denial and deterministic teardown. Process-mode evidence from Windows or a synthetic Auth schema cannot establish this. Reconfirm actual Linux feature support and dependencies before selection. |
| Container mode | Prefer it for the hosted pilot **if** a reviewed launcher can put every native service and its clients on the required private networks before startup. A stock CLI launch gets no automatic approval. An undocumented profile, unexpected port publication, host networking requirement or inability to fence Docker-launched processes is a stop condition. |
| Fallback | A dedicated Linux VM can enforce a network deny policy outside the guest, use private management and avoid a persistent shared daemon. Approve target identity, ownership, billing and cleanup separately. Never fall back to the existing Windows PostgreSQL service, a shared self-hosted runner or hosted Supabase. |

The initial job uses API and database tests without browser bundles or image builds. If the first authorized budget permits package or image acquisition, record its cold footprint/time separately. Browser, concurrent backend and load tests need a separately measured profile.

## Workflow authority and network boundary

The workflow should be manually dispatched by an authorized operator from a trusted, reviewed workflow revision in a private repository. No automatic push, pull request, fork, scheduled or reusable untrusted caller path for the native apply job. Do not take refs, command fragments, endpoints, credentials or SQL from dispatch text. Pin checkout and any evidence action to reviewed commit SHAs. Use job-level `contents: read`, with repository writes, deployments and OIDC disabled. Disable checkout credential persistence, clear checkout credentials before the runtime, and exclude secret contexts from the application and test process environment. No PAT, SSH key for another project, hosted Supabase credential, cloud identity or provider credential is required.

Use two authorization decisions. Source/baseline/runtime readiness can permit a fresh A–C preflight job with the approved baseline only. A separate approval must bind the 4B migration hash and scope to the exact source revision, runtime manifest and a specific authorized disposable job/run identity. The separately authorized apply job reruns A–C on its own fresh target, then reaches D only after the gate is verified. A workflow input or self-attestation from the candidate cannot substitute for approval. If using a protected environment or equivalent independently controlled gate, confirm the necessary features on the actual repository plan. If the nominated controls cannot enforce that gate, stop before implementation.

| Boundary | Proposed testable control |
| --- | --- |
| Trusted setup | Only the reviewed supervisor acquires the explicitly pinned, checksum-verified artifacts from approved sources before starting any service or creating fixture data. Lock package dependency inputs and avoid unreviewed install hooks during acquisition. Scope this phase’s transient network access to the approved tool and package sources. Execute source test runners after fencing. |
| Runtime isolation | Put PostgreSQL, Auth, PostgREST, gateway, SMTP, migration client and integration client on labeled, run-owned private networks or equivalent namespaces. Prefer no published ports. Where a harness needs a host connection, publish only the minimal gateway or inbox port to exact loopback, with a verified firewall policy. Keep PostgreSQL and SMTP internal. Restrict service-to-service traffic to the approved graph. |
| Egress | Deny external egress for runtime and test namespaces across IPv4, IPv6, DNS, proxies and routed paths, including access to the runner host bridge, metadata/control-plane addresses and other local listeners. Docker’s internal flag alone is insufficient evidence. Keep the Docker socket, host namespaces, secrets, broad mounts and management capabilities out of unprivileged test/service containers. Verify packet filters/routes and negative tests to an isolated synthetic canary without contacting a real provider. Make failed proof or unexpected egress abort the run. |
| Configuration | Launch from an audited source bundle and synthetic config only. Child processes get an explicit environment allowlist, discovered and verified local endpoint identities, fresh per-job Auth material, and no .env files. Backend requires explicit local URLs, and the frontend receives only a local public/anonymous key if later used. Audit existing dotenv reads, hardcoded hosted fallback paths and callback generation before admitting application startup. Local Auth callback allowlist and SMTP use exact local origins only. Disable external OAuth, SMTP, SMS, Auth hooks and provider access. [Environment loader](../../backend/src/config/env.ts) · [Auth fallback routing](../../backend/src/app/app.ts#L55) · [Frontend Supabase setup](../../src/lib/supabase.ts) |
| Host/control plane | GitHub runner control-plane connectivity is separate from the loopback/internal test network. A hosted runner cannot be assumed to offer whole-VM egress isolation or policy enforcement beyond the process and container boundary we can prove. Keep control plane access and all uploads outside the runtime fence. If the requirement is whole-VM containment, or the runtime can reach host infrastructure, use the dedicated VM with an enforced external deny policy. |

Application mocks can help demonstrate that a code path expected zero provider calls. The network boundary must independently deny such calls. A failure in the boundary remains a test failure even if an application fixture returns the expected result.

## Baseline and migration manifest

The manifest is a proposed **versioned contract**, not an approved file list. It should include profile, order, ID, exact source path and SHA-256, provenance/disposition, derived SQL digest if any approved transformation is required, native platform constraints, transaction owner, approved applying role, expected predecessor, catalog/ACL checks, fixture prerequisites and rollback target. Pin the manifest, separately from source, in the owner-approved run record. Future manifest entries for a new B1 baseline, reviewer-owned corrective SQL, and exact native platform digests are outstanding.

| Input or slot | Design disposition |
| --- | --- |
| B0 native Supabase platform | Real GoTrue/Auth schema and roles, compatible PostgreSQL and PostgREST, gateway and SMTP capture. No substitute Auth schema, fake roles or compatibility transport qualifies. Record the exact versions, owners and extensions. |
| B1 schema-only starting checkpoint through the prior pre-15 contract | Unauthored/unapproved. Reconcile 001 vs 4A identity and use the modern four-table path. Establish native `profiles.id → auth.users.id` and the three dependent UUID tables. Represent 7A billing tables/constraints and 7B trial columns and native signup attachment. Preserve Phase 11’s exact hardened body and expected grants. Include required tenant schema for the approved test scope. Do not replay 7A’s historical backfill or run the entire 11 cleanup just to install its function. |
| Full-baseline increment plan | After a reviewed B1, the prior proposal orders `phase_13b_foreign_key_indexes.sql`, `phase_15a_authorization_security.sql`, `phase_15b_consumer_billing_integrity.sql`, `phase_15c1_billing_state_corrections.sql`, `phase_15c2_consumer_reversal_policy.sql`, then `phase_16b_core_mvp.sql`, followed by any individually reviewed corrections. 13B needs its FK tables, 15A needs tenant/advisor/RLS objects, 15B needs consumer billing types and tables, 15C1 replaces the billing event RPC contract, 15C2 adds reversal state/coverage, and 16B requires modern fitness and execution tables. Verify every prerequisite. This sequence is conditional on canonical baseline approval. |
| Bounded signup pilot | If full B1 remains blocked, separately review a minimal faithful schema-only checkpoint for native Auth, the four personal tables, exact Phase 11 function/ACL/7B attachment, actual consumer financial structures needed for preservation assertions, and the approved ownership/RLS cases. Map any needed Phase 15 dependencies explicitly. If an increment needs excluded tables, stop for review. Do not stub missing objects. Defer quota/organization/other tests when 16B or organization dependencies are unavailable. A successful slice is evidence for signup on that schema only. |
| 4B apply slot | After baseline catalog checks and distinct apply authorization, run `phase_16e4b_signup_subscription_removal.sql` as the reviewed role. The direct Phase 11 normalized body MD5 is `ed8d14d33e8bc13571d7bbe0444669e2`. Validate exact installed body, PL/pgSQL trigger signature, path, owner and ACL. Enumerate all installed Auth triggers and downstream triggers/hooks for unexpected writes. The single `DO` verifies its expected attachment and compares function OID, owner, ACL, configuration and trigger record. |
| Corrective migration | Future separate, versioned artifact and approval. Restore the verified predecessor body and approved security contract in place for future inserts. Existing 4B-period accounts and their financial state remain intact. |

Conflicting modern/legacy `exercise_sets` and `legacy_user_id_map`, conflicting nutrition/catalog shapes and historical-data assumptions in 9B prevent a whole-directory replay. Public schema snapshots omitted the Auth attachment, and a name-only staging ledger cannot attest current catalog state. Explicitly mark each historical file as represented by B1, separately applied, or excluded with reason. A B1 provenance record does not synthesize historical applied ledger rows.

Use one migration transaction owner per file and one serialized executor on the isolated target. For 4B and other suitable files, the executor controls a single transaction for exact SQL bytes, catalog postconditions and the applied ledger record. For historical files that contain their own transactions, require either explicitly reviewed hash-pinned execution streams under executor ownership, or a file-owned protocol with a separately recorded pending entry and a catalog/hash audit before confirming applied. Keep historical source unchanged. No wrapper commits inside another transaction and no forced retries after uncertain commit. For any interruption, compare the manifest hash, persisted ledger and real catalog before continuing. If unverified partial state remains, mark the run failed and recreate only a separately authorized fresh disposable target. After 4B commits, its predecessor-specific guard intentionally prevents blind replay.

### Observed source hashes for review

These are local SHA-256 fingerprints, not approved manifest entries or applied-migration evidence.

| Canonical source | SHA-256 |
| --- | --- |
| `001_identity_domain.sql` | `b9937034fdd7546e2aa630ac3d5ad1641a32acacc48d6f9b53311f1c482ac92f` |
| `phase_4a_identity_bridge.sql` | `1cd937dfd35a0ac94f0b09b9a00b54f807516f33d6eacb540defd5d72e56dc58` |
| `phase_7a_billing.sql` | `86669dc17dc7b2785d246bb1d392fd2a43f6c93c081a53df11b9100abdb56ddf` |
| `phase_7b_trial_foundation.sql` | `9eac8afd22023d17f17f6eea094b4e0e4108d6b1e86f02e11d354095fd13aec0` |
| `phase_11_prelaunch_hardening.sql` | `60a21ec0fe50a7755f00295e4a336a715963d4f0e1d3c4a8b3b37c616a6c1701` |
| `phase_13b_foreign_key_indexes.sql` | `3f42636fcaf2333d50fe479bce1bbd695f88b17b515754fcaa5965ca8459ee3f` |
| `phase_15a_authorization_security.sql` | `dc3fc950422c9ad4025d82b4f6492333a17becb953965d27fec7392ae8b56bbb` |
| `phase_15b_consumer_billing_integrity.sql` | `1d4f357d444a0fdbce2f4f84d6f7db0d44be7c93e87d10c356beb95364266c1f` |
| `phase_15c1_billing_state_corrections.sql` | `0f6b53e234d4793ac7b1d37295d86ef68131cabf6b51440cb8d77392af2d120f` |
| `phase_15c2_consumer_reversal_policy.sql` | `fab2d4bf6ed077fb2d5caa09948fb061b04ac6c2bd05696a607899387915ea7c` |
| `phase_16b_core_mvp.sql` | `a706aa4ca4360afd99e212957b6b446d7425a92d7c9622991cd7722922afc8c1` |
| `phase_16e4b_signup_subscription_removal.sql` | `44f57337f0743cebb4c35885e82f516f4fd9c3621a0bd08e842c21152b061be1` |

## Proposed stages and exact exit criteria

| Stage | Does | Gate for advancing |
| --- | --- | --- |
| A · Source integrity | Check out the exact independently authorized revision or sanitized snapshot. Verify file allowlist, test profile, checkout/manifest hashes, required untracked work included in the approved publication, dependency lock, native image pins and exact Phase 11/4B sources. | No missing, changed or unapproved file, drifting ref or unresolved hash. Confirm the requested job permits baseline setup and whether it has explicit 4B apply approval. |
| B · Environment bootstrap | Check real runner RAM/disk/runtime permissions, create unique lab project and labels, acquire pinned tools/images via the trusted setup, enforce/verify fenced network, and then start the reduced stack with fresh storage, synthetic config and local mail. Discover endpoints privately and verify allowlist, version, readiness and empty application state. | Namespaces and egress proof, no external publications/shared identity, correct digests and native Auth/PostgREST health within budget. |
| C · Baseline installation | Apply only the approved manifest, reconcile ledger/checksums, and verify all FK/role/default ACL/RLS conditions and the exact Auth trigger/function predecessor. Seed synthetic ordinary, demo and billing history fixtures only as approved. Capture initial fingerprint, version and financial invariants. | All catalog preconditions and account/role isolation checks pass. 4B apply waits on its own bound authorization. |
| D · 4B validation | Apply the exact guarded migration and confirm the same OID/owner/ACL and trigger binding. Exercise ordinary and new demo native signup with local confirmation. Inspect rows before repair, assert zero new commercial records and verify existing history and demo behavior. Use fresh/serial fixture cases or additional separately approved jobs, since the official demo email cannot be recreated alongside itself in one Auth dataset. | All planned core signup cases complete successfully. A skipped required case yields partial evidence, not a pass. |
| E · Security validation | Use native JWTs through PostgREST, inspect effective ACLs, verify cross-user and applicable tenant denial, induce a reviewed late personal-write failure, and rehearse the separately approved corrective rollback. | Atomic failure and rollback invariants, role restrictions and supported RLS contract verified. Record exact scope and any deferred full-MVP checks. |
| F · Evidence and disposal | Export only structured redacted results. Enumerate and remove exact labeled run-owned processes, volumes, bridge and temporary data while egress remains denied. Confirm listeners and run-specific resources are gone before optional approved summary upload through the trusted control plane. | No unexpected artifact contents or remaining run-owned service exposure. Report cleanup uncertainty on forced termination. |

## Acceptance mapping

| Required case | Initial native signup pilot | Later full MVP expansion |
| --- | --- | --- |
| 1–5 · Ordinary and demo signup, four rows, no subscription, no invoice/payment | Real GoTrue, private SMTP capture and direct native row inspection before `/identity/me` or profile repair. Assert correct UUIDs, exactly one row per personal table, no new consumer subscription, and no new payment/checkouts/events/reversal records. Before/after fingerprints cover event tables without a user ID. | Browser UX and supported real provider flows are separate. Only use isolated upstream OAuth if reviewed, otherwise mark OAuth out of scope. |
| 6–7 · Existing demo and financial records | Separate synthetic existing-history case. Compare field-level fingerprints including references, and verify authenticated owner history through the native data/API path permitted by the profile. | Broader reconciliation, renewal and legal provider obligations need separate approval. |
| 8–11 · Auth execution, owner/OID, ACL, trigger | Prove real native Auth can provision. Compare function and trigger pre/post catalog, exact role privileges and inherited/role-switch paths. Browser JWTs cannot directly execute signup or gain privileged access. | Expand to other RPCs, storage and admin grants. |
| 12–13 · RLS/cross-user and demo identity | Distinct native JWTs deny foreign personal and invoice access. Verify rowless demo status/access in `mvp_free` with the real application path and minimal approved application dependencies. If those dependencies are excluded, label demo runtime evidence as pending. | Repeat for verified active/inactive tenant roles and every retained domain. |
| 14–15 · Atomic failure and corrective rollback | Force a deterministic late write failure in the isolated fault fixture. Confirm Auth insert and all personal/financial side effects abort. Apply only the reviewed rollback in an approved rehearsal, then verify future signup policy restored and users from the 4B period intact. | Expand to failure/concurrency/recovery across other migrations. |
| 16 · Consumer billing retirement | Smoke test retired consumer checkout/verify/subscription paths under `mvp_free` if the actual app can boot against the bounded profile. Verify 410 and zero provider egress. | Full API/webhook and historical Pay history behavior on the broader baseline. |
| 17 · Organization billing preservation | Check limited tenant denial when its schema is in scope. Retain static evidence of separate B2B routes. Do not claim that the bounded signup run validates organization checkout or billing. | Verify native tenant ownership and invoices, signed webhook handling and checkout behavior with controlled provider fixtures. Live Razorpay remains separate. |
| 18 · AI quota fail-closed | Existing tests can document application behavior with RPC fixtures. Quota validation needs Phase 16B objects and actual native Auth/roles. | Verify atomic cap across clients, missing/broken quota RPC denial before provider access, and no client privilege. Provider quota/performance remains separate. |

## Usage and cost planning

No current entitlement, rate, plan or balance was checked. The earlier brief’s **2,000 included minutes/month** and **500 MB included artifact storage** are a hypothetical GitHub Free case for comparison only. Verify actual owner allowances, private Linux accounting, retention policy, concurrency restrictions, rates and billing protection before any dispatch. A job may incur charges where allowance is absent/exhausted, and larger runners or external VMs are a separate budget.

| Component | Cold-run planning allowance |
| --- | --- |
| Runner startup/check out/source verification | 2–4 minutes of job time. Queue wait is elapsed time and is tracked separately from assumed metering. |
| Pinned package and image acquisition/extraction | 4–10 minutes. Measure exact cold size/time. No image build in the initial budget. Add any future container or frontend build separately. |
| Bootstrap and baseline | 3–6 minutes, with readiness governed by the stop gate. |
| Signup/security tests and corrective rehearsal | 5–11 minutes, conditional on fixture scope and approval. |
| Redaction and teardown | 2–4 minutes. |
| Total | **16–35 minutes** for one reduced serial job as a planning range. Recommend one approved pilot with a **35-minute hard limit**. At most one separately approved retry would cap the two jobs at **70 planned runner minutes**, before any account-specific adjustments. |

Concurrency is one running job per approved validation lane. Separate preflight jobs, fixture jobs, cancellation retries and failed runs each consume their own budget. Any approved A–C measurement job counts against the total authorized budget and may reduce what remains for the full pilot. No automatic retry or larger-runner fallback. Under the hypothetical 2,000-minute allowance, 35 and 70 minutes would represent 1.75% and 3.5% respectively before other use and any policy adjustments.

Recommend no reusable caches containing source state or data. Cap the optional summary artifact at **5 MiB** and **3 days retention** per run, subject to repository capabilities and approval. At two overlapping retained jobs the plan allows at most 10 MiB of those summaries. That does not represent total account storage or usage charges.

## Artifact policy, cleanup and limitations

Keep a structured, redacted evidence report containing approved source/manifest hashes, runtime versions, synthetic case IDs or counts, catalog postcondition outcomes, isolation/cleanup verdicts, timings and failures stripped of connection values. Restrict access to authorized private-repository readers or an approved alternative evidence location. Exclude .env, any credentials or authorization headers, JWTs, user passwords, confirmation links, raw mail, provider payloads, DB volumes/dumps and unrestricted logs/screenshots. Redact and scan **before** logs or uploads. If redaction fails, retain only a sanitized failure status. The action used to upload approved results must use minimal workflow authority and supported GitHub artifact controls.

A trusted finalizer runs after success, failure or cancellation when available. Stop clients first, preserve the fence, remove only enumerated run-owned containers, networks and data, and revoke disposable credentials with destruction of the job’s state. Never use global prune, unrelated resets or retained credentials. Hard termination can interrupt cleanup, so fresh runner disposal and no persistent external resources are primary controls. A dedicated VM must have a separately approved teardown owner and expiry.

The workflow would prove the specified native signup, privilege and preservation behavior for the pinned baseline and job environment. It would leave hosted installation state, the complete production migration history, real payments/subscription mandates, external email/OAuth delivery, browser acceptance and operating limits unverified. A bounded pass does not establish full MVP release readiness.

## Implementation gates and unresolved decisions

1. Approve the exact reviewed source snapshot/revision and publication destination. The local HEAD and working tree do not show what the remote contains.
2. Approve full versus bounded baseline, provenance, ordered manifest and SHA-256 values, applying roles, exact trigger attachment, and the migration transaction/ledger and recovery design. No approved executable B1 is present.
3. Approve exact native images and binaries, measured runner capacity gates, and chosen experimental-process or contained Docker architecture. Use a separately approved disposable Linux VM if hosted controls or capacity cannot be proven.
4. Approve the network enforcement model, synthetic-only configuration, precedence of endpoint guards, redacted evidence policy and cleanup ownership.
5. Approve GitHub Actions plan assumptions, job count, timeout, artifact limits and paid usage ceiling before any dispatch. Approve workflow implementation and publication separately from running it.
6. Approve disposable baseline installation, fixture creation and pre-apply checks on a named, verified run-owned target. Give separate, explicit approval for the 4B apply and for executing the corrective migration rehearsal. A design, a workflow file or a successful preflight grants none of those permissions.

## Preservation

Start and finish were on `main` at `89096a54d00ac1695896c294e6e4136c4a91731c`. Expanded Git status started with 154 modified tracked files and 101 untracked files. It finished with 154 modified tracked files and 102 untracked files. No staged files or removed status entries. SHA-256 comparison covered 1,210 existing tracked or nonignored files excluding secret and backup paths, including all 38 canonical migrations. All compared files were byte-identical. This report is the sole addition. No workflow existed in the inspected local worktree, and none was created.

No network request, GitHub API access, workflow, runtime start, SQL execution, account creation, credential read, usage charge, commit, push or deployment occurred.
