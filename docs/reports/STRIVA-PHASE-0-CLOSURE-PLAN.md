# STRIVA V2 Phase 0 closure plan

**Decision: BLOCKED — HOSTED EVIDENCE REQUIRED**

The local baseline is complete. The deployed revision, database lineage, API exposure, and effective grants still require authorized evidence for each hosted environment. The old local restore has a confirmed grant discrepancy and remains unsuitable as a release reference. No hosted services were accessed for this review.

## Working tree at the start of this review

| Item | Observed value |
| --- | --- |
| Branch | `codex/striva-form-data-security` |
| HEAD | `319faf19d10108843773a1e6c5d4d670ae00f855` |
| Tracked modifications | 42, all unstaged |
| Untracked files | 12 |
| Staged changes | 0 |
| Tracked migration diff | Empty |
| Source checksum excluding `docs/` | `c4858db33d6560b0febdf91401e17ed053f70540d7b7905679413459680efdd3` across 843 files |
| Full workspace source checksum before these reports | `cadf32dd03156fa4f3ae6e44ef70d5ebc48bd8d5a2f2c6233fe9aab078df32c5` across 1,046 files |
| Root dependency lockfile SHA-256 | `7f67bb8d64ba610d451b0f509b8cc422c24d9a077573603846adc1c189288645` |

The checksums use the union of tracked and non-ignored untracked files, excluding local dotenv files and allowing the example template. Sort repository-relative paths ordinally and concatenate each path, a NUL separator, the lowercase SHA-256 of the raw file bytes, and LF. Hash the UTF-8 manifest. These identify the local candidate source and are separate from the local build checksums and hosted artifacts. [Release baseline](STRIVA-PHASE-0-RELEASE-BASELINE.md)

<details>
<summary>Starting file inventory</summary>

Tracked modifications, grouped by directory:

- `.github/workflows/` — `staff-pilot.yml`.
- `backend/src/modules/analytics/` — `ownerAnalytics.service.ts`.
- `backend/src/modules/attendance/` — `attendance.controller.ts`, `attendance.repository.ts`, `attendance.routes.ts`, `attendance.service.ts`, `attendance.types.ts`.
- `backend/src/modules/organization/` — `memberFees.controller.ts`, `organization.repository.ts`, `organization.types.ts`.
- `backend/src/modules/trainer/` — `trainer.controller.ts`, `trainer.repository.ts`, `trainer.service.ts`.
- `backend/tests/` — `security/phase0_staff_workspace.security.test.ts`, `unit/db4l_remediation_regression.unit.test.ts`.
- Root and docs — `package.json`, `package-lock.json`, `docs/STRIVA_V2_API_SPEC.md`.
- `src/api/` — `attendanceApi.ts`, `httpClient.ts`, `trainerApi.ts`.
- `src/components/` — `Login.tsx`.
- `src/design-system/` — `members/MemberPlans.tsx`, `owner/MemberFeeLedger.tsx`.
- `src/features/owner/components/` — `ActiveMembersList.tsx`, `AttendanceActivityFeed.tsx`, `AttendanceCheckInSearch.tsx`, `OwnerMemberFilters.tsx`, `OwnerMemberPagination.tsx`, `OwnerStateSection.tsx`, `TrainerDetailDrawer.tsx`.
- `src/features/owner/hooks/` — `useOwnerAnalytics.ts`, `useOwnerAttendance.ts`, `useOwnerOverview.ts`, `useOwnerTrainers.ts`.
- `src/features/owner/pages/` — `OwnerAttendancePage.tsx`, `OwnerDashboardPage.tsx`, `OwnerFeesPage.tsx`, `OwnerMembersPage.tsx`, `OwnerTrainersPage.tsx`.
- `src/lib/authReturn.ts` and `src/tests/ownerDashboard.test.tsx`.

Untracked:

- `backend/src/modules/attendance/attendanceCalendar.ts`, `backend/tests/integration/striva_operational_rehearsal.sql`, `backend/tests/unit/attendanceReporting.unit.test.ts`.
- Under `docs/reports/` — `STRIVA-FOCUSED-PRODUCTION-AUDIT.md`, `STRIVA-PHASE-0-RELEASE-BASELINE.md`, `STRIVA-REMEDIATION-IMPLEMENTATION-PLAN.md`, `STRIVA-V2-RELEASE-CHECKLIST.md`, `STRIVA-V2-REMEDIATION-EXECUTION-PLAN.md`, `STRIVA-V2-TEST-EVIDENCE-REGISTER.md`.
- Under `src/tests/` — `attendanceKeyboard.test.tsx`, `auditRemediationNavigation.test.tsx`, `httpClientSession.test.ts`.

</details>

## Hosted identity evidence still required

The staff workflow verifies PRs and pushes with Node 22.x, npm, TypeScript, tests and builds. It neither publishes an artifact nor deploys an application. Package scripts name the outputs `dist/` and `backend/dist/` and start `backend/dist/server.js`. Historical Hostinger documentation describes a production domain and a separate staging application. The live audit observations establish behavior at the time of inspection. An operator must identify the current environment pair independently. [Staff CI](../../.github/workflows/staff-pilot.yml) · [Staging guide](../STRIVA_STAGING_SETUP.md) · [Historical deployment plan](PHASE-14B-4-final-operator-deployment-plan.md) · [Focused production audit](STRIVA-FOCUSED-PRODUCTION-AUDIT.md)

| Evidence | Authorized source | Acceptance criteria |
| --- | --- | --- |
| Staging app and database identity | Hostinger staging app and Supabase project overview | Record separate site/app ID, hostname, project ref and environment label. Confirm that the frontend's active public-config source and the backend runtime both point to that project. |
| Production app and database identity | Hostinger production app and Supabase project overview | Record the domain's active site/app ID and distinct database project ref. Record only identifiers and a configuration match result. |
| Current and prior deployed revision | Hostinger deployment history, active-version pointer and authenticated Git/build provenance | Capture the deploy/build ID, UTC time, source repository, branch and full SHA for the currently served version and prior known-good version. For upload deployments, tie the uploaded archive SHA-256 to a reviewed source manifest and full source SHA. A missing provenance link remains unverified. |
| Frontend identity | Read-only provider artifact listing or approved shell access | Record a SHA-256 manifest of the deployed frontend output, including entry HTML and referenced assets. Compare the served entry and assets to the active build; mark cached or mismatched assets separately. |
| Backend identity | Read-only provider artifact listing or approved shell access | Record a SHA-256 manifest of the deployed backend tree and evidence that the running app uses the same release root and entrypoint. A configured build or old log can coexist with a different running version. |
| Build and runtime versions | Build logs and provider runtime metadata or the running worker's startup proof | Record exact Node and npm versions used for dependency installation/build, and the exact Node version for the live worker. Capture the lockfile hash. Mark runtime npm as not applicable if the worker is launched directly by Node. |
| Rollback pairing | Provider history and retained artifacts | Pair the previous frontend and backend with the same previous deploy ID. Confirm availability, safe read/write compatibility with the verified current schema, and an authorized recovery owner before release. |

Record only redacted metadata. Use the provider's documented deployment details and active version when available. The last attempted build can differ from the version that serves traffic. The app's health endpoints return health status and a timestamp, so they cannot identify a deployed commit. [Hostinger deployment details](https://www.hostinger.com/support/how-to-deploy-a-nodejs-website-in-hostinger/) · [Hostinger stale deployment guidance](https://www.hostinger.com/support/how-to-fix-changes-not-showing-after-a-node-js-deployment-in-hostinger/) · [Health routes](../../backend/src/app/health.ts)

For each artifact, hash each regular file's raw bytes. Sort by slash-separated path relative to its artifact root. Join `relative/path digest` entries with LF and hash that UTF-8 manifest. Record the file count and manifest SHA-256 alongside the deployment ID. If Hostinger presents a versioned build folder and a current pointer, record evidence joining that pointer to the same folder for both artifacts. Recompute the manifest independently from a read-only copy only if the provider lacks a verified digest. [Local artifact reference](STRIVA-PHASE-0-RELEASE-BASELINE.md)

## Release blockers

| Finding | Severity | Evidence | Affected subsystem | Required action | Required approval | Verification method | Release impact |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Hosted app and database pair is unverified | High | CI is verification-only. Local source and build hashes are available. | Hostinger, Supabase, release provenance | Collect current and prior deployment metadata and both artifact manifests. Bind each app to the approved project and deployed revision. | Release owner grants read-only provider access separately for each environment. | Match the active deploy, runtime root, artifact digests and database project ref. | Blocks promotion. |
| Hosted migration lineage and compatibility are unknown | High | Legacy runner omits all 11 dated files. Checkpoint has distinct ACLs. Index cleanup and archive have target-specific prerequisites. | Migrations, rollback | Reconcile each ledger and installed catalog against the intended history for that target. | Database owner approves each read-only target. Any forward change requires separate approval. | Compare ledger, object hashes, indexes and schema residency. Rehearse prior artifact on approved staging later. | Blocks promotion. |
| Browser EXECUTE diverges in old restore and checkpoint | High locally, critical if unauthorized access is proven on a hosted target | Seven effective local restore grants verified earlier. Four additional browser-role ACLs found in the checkpoint file. | Operational RPCs and staff data | Capture exact signatures, direct and inherited grants, schema exposure and RLS. Review narrowly scoped remediation if the hosted target disagrees with the intended contract. | Database owner and security reviewer. Permission changes require explicit separate approval. | Run the read-only catalog procedure, review SQL guard and caller, and later verify scoped denial on an approved synthetic staging target. | Blocks use of the old restore as a release reference. Hosted release remains gated. |
| Browser table policy and Express role boundaries need reconciliation | High if effective access is broader than the current product contract | Dated policies use helpers that still recognize some legacy membership roles. Several backend RPCs trust verified server-supplied actors and rely on the service-role boundary. | Tenant authorization, trainer roster, direct Data API | Compare exposed schemas, relation and column ACLs, RLS policy composition and role inheritance. Confirm intended legacy compatibility. | Database owner and security reviewer. | Catalog evidence followed by a separately authorized synthetic role matrix. | Blocks security sign-off until reconciled. |
| Broad backend suite remains red | High | Node 22 reproduced 290 identical failing test identities on current source and HEAD. | Regression evidence | Resolve active authorization, tenant-isolation, financial and integrity cases before accepting historical expectations. | Application and security reviewers sign off on individual dispositions. | Reproduce with representative local fixtures. Run the complete suites with failures visible. | Blocks promotion, including when a relevant case remains unverified. |

## Next evidence stage

1. The release owner identifies the staging Hostinger app and Supabase project and authorizes operator access to their metadata.
2. The database owner reviews the catalog procedure, verifies the target independently, and authorizes a read-only credential for that project. Repeat under a separate authorization for production.
3. Attach redacted metadata and reconcile one environment at a time. Treat differences as findings, with distinct evidence for migration source, checkpoint declarations, local catalogs and hosted catalogs.
4. Keep migration, permission, test-data, deployment and rollback execution behind their separate approvals. Reassess the decision when the hosted evidence and relevant test triage are complete.

[Hosted database verification](STRIVA-HOSTED-DATABASE-VERIFICATION.md) · [Backend test triage](STRIVA-BACKEND-TEST-TRIAGE.md)
