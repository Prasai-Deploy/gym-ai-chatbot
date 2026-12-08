# STRIVA V2 test evidence register

## Planning baseline

| Check | Result | Status |
| --- | --- | --- |
| Frontend Vitest | 60 passed in 9 files | COMPLETE locally |
| Curated staff/security Vitest | 211 passed in 14 files | COMPLETE locally |
| Focused attendance and calendar | 9 passed in 2 files and included in staff CI | COMPLETE locally |
| TypeScript, frontend and backend production builds, diff check | Passed on the planning working tree and local toolchain | COMPLETE locally |
| Production dependency audit | npm reported zero vulnerabilities for the planning lockfile | COMPLETE locally |
| Two named legacy suites | 6 passed and 26 failed on both trees with matching failed case names | FAILED |
| Broad unit and security run | Current 53 files, 583 passed and 290 failed. Committed baseline 52 files, 570 passed and 290 failed. Same failing test names. Both also had a setup error in `db4l_remediation_regression.unit.test.ts` on a relative public-config fetch from Node. | FAILED |
| Isolated PostgreSQL and populated local browser | Previous evidence covers directory, ledger, assignments, plans, contention and the four responsive widths | IN PROGRESS for release |
| Staging, production, and isolated mail | Await separately approved environments and scope | BLOCKED |

The 26 legacy failures are **TEST 1–10 and 12** in [owner shell](../../backend/tests/security/phase8c_gym_owner_shell.security.test.ts) and **1–4, 8–10, 12–16 and 18–20** in [attendance operations](../../backend/tests/security/phase8e_attendance_operations.security.test.ts). Keep their authorization, tenant scope, error redaction and duplicate-prevention assertions covered by active tests when reviewing outdated roles or retired consumer routes.

## Local implementation verification

| Check | Outcome | Status |
| --- | --- | --- |
| Release toolchain and locked install | Node 22.23.5 and npm 11.8.0. `npm ci` succeeded in a fresh source snapshot without a repository dependency change. | COMPLETE locally |
| Frontend release suite | 64 passed in 10 files. The new tests reproduced the expired Fees return and the stale plan editor on server denial before the fixes. The external return URL was also tested. | COMPLETE locally |
| Curated staff and focused backend suites | 211 passed in 14 curated files. Attendance and calendar passed 9 cases. The DB-4L unit file passed all 13 assertions after stubbing its browser-auth import. | COMPLETE locally |
| Final typecheck and production builds | Frontend and backend TypeScript and both production builds passed on Node 22.23.5. The production dependency audit of the same lockfile found zero vulnerabilities. | COMPLETE locally |
| Built MVP app smoke | Verified public configuration, liveness, readiness success and a redacted readiness failure, signed-out workspace denial, retired endpoints, and serving the Fees route through the SPA. Used the built app with isolated loopback Supabase responses. | COMPLETE locally |
| Built browser sign-in | Headless Edge opened a protected Fees link and reached staff sign-in at 1440 × 900, 834 × 1112, 390 × 844 and 320 × 700. At each width the form stayed in view, the page had no horizontal overflow, and the submit button was 44 px tall. The populated owner/trainer matrix from the previous local audit and the new session/plan tests are separate evidence. | COMPLETE for signed-out local checks |
| Rollback-only SQL rehearsal | Directory search, fee allocation and reconciliation, request replay, history and tenant checks, atomic assignment, plan revisions and access revocation passed. The native fixture ended with the same organization count and zero rehearsal users. | COMPLETE locally |
| Broad Node 22 backend run | 596 passed and 290 failed across 53 files. All test files loaded. The 13 additional passes come from DB-4L. | FAILED |

### Broad backend failure triage

| Observed result | Count | Disposition |
| --- | ---: | --- |
| HTTP 410 in place of a historical expectation | 161 | The retired consumer, billing, AI and wearable route handlers are explicit in the app. Compare affected expectations with these contracts and verify the active routes independently. |
| HTTP 500 where a different status was expected | 88 | Several historical staff test doubles lack query operations used by the current repositories. The old owner shell mock lacks `.range()` at paginated tenant resolution. Re-test failures against a representative fixture before resolving them as fixture-only. |
| Other status mismatch | 13 | Review expected roles and error contracts, particularly legacy attendance expectations which permit Manager, Front Desk, and Trainer desk access. The active owner desk restricts those roles. Verify positive and negative cases through current endpoints. |
| Other assertion mismatch | 28 | Inspect setup and call expectations case by case. Active authorization, tenant scope and financial failures remain release blockers. |

The owner shell’s 11 and attendance’s 15 failures remain visible. The current staff suite independently covers owner and trainer access, tenant selector validation, scoped member directory and plan reads, duplicate check-in, concurrent checkout, and redacted errors. Passing that suite does not clear all the broader assertions. [Current staff suite](../../backend/tests/security/phase0_staff_workspace.security.test.ts) · [Active routes](../../backend/src/app/app.ts)

| Legacy suite | Exact cases | Next check |
| --- | --- | --- |
| Owner shell | 1–10 | All returned 500. Update or replace the fixture's paginated authorization path, then verify owner metrics and identity plus role denial, tenant scope, and redaction through the active endpoints. Case 2 also assumes Manager access. |
| Owner shell | 12 | Returned 410. Compare against the explicit retired billing contract. |
| Attendance | 1, 13 | Returned 500 on a positive owner path. Verify the fixture with the currently used read and write operations before judging the owner workflow. |
| Attendance | 2–4 | Returned 403. The historical expectations grant Manager, Front Desk, and Trainer desk access. The active desk is owner or scoped platform only. |
| Attendance | 8–10, 15 | Assertion mismatch. Recheck tenant selection, cross-gym write denial, member self-service denial, and foreign-session privacy through the active route before clearing these cases. |
| Attendance | 12, 14, 16, 18, 19 | Returned 403 before the expected business outcome. Re-test duplicate check-in, valid checkout, unknown session, scoped search and missing session ID with a verified owner fixture. |
| Attendance | 20 | Returned 410. Compare against the explicit retired billing contract. |

## Candidate commands

```text
npm ci --no-audit
npm run typecheck
node node_modules/vitest/vitest.mjs run --config src/tests/vitest.config.ts
node node_modules/vitest/vitest.mjs run --config backend/tests/phase17.vitest.config.ts
node node_modules/vitest/vitest.mjs run --config backend/vitest.config.ts backend/tests/unit/attendanceReporting.unit.test.ts backend/tests/unit/phase16b_calendar_progress.unit.test.ts
node node_modules/vitest/vitest.mjs run --config backend/vitest.config.ts backend/tests/unit backend/tests/security
npm run build
npm audit --omit=dev --audit-level=high
git diff --check
```

Run the [rollback-only rehearsal](../../backend/tests/integration/striva_operational_rehearsal.sql) using `psql -X -v ON_ERROR_STOP=1 -v isolated_rehearsal=1 -f <fixture-file>` from the verified isolated local container over its Unix socket. Run concurrency in separate sessions on disposable data and reconcile outcomes. Record each verification with the revision or artifact, toolchain, target alias, actor role, expected and actual outcome, status and redacted evidence. Record skipped and blocked checks explicitly.

## Hosted verification update

**RELEASE BLOCKED — VERIFIED SECURITY OR DATA-INTEGRITY DEFECT**

| Environment and check | Status | Source and timestamp |
| --- | --- | --- |
| Production-facing domain public configuration and readiness | VERIFIED | Browser at 2026-12-08 19:06:09–20 UTC. `stirva.space` advertised Supabase ref `nkbgcepqpxyorrxynmfj`. The authorized connector confirmed that same origin for the project labeled **STRIVA Staging**. |
| Production hPanel deploy metadata and service configuration | BLOCKED | Hostinger redirected to sign-in around 19:06 UTC. Active deploy ID, revision, full artifacts, and exact live runtime versions remain open. |
| Production-linked canonical ledger and browser RPC privileges | VERIFIED | Supabase read-only catalog at 19:09:13–20 UTC. Seven distinct canonical IDs with no duplicate version. Eleven previously flagged signatures all denied effective EXECUTE to both browser roles. |
| Production-linked execution order | NOT VERIFIED | Canonical versions were available at 19:09:20 UTC without timestamps establishing actual application order. |
| Production-linked financial table permissions | FAILED | Supabase read-only catalog at 19:10:24 UTC confirmed direct `service_role` update/delete/truncate privileges on the fee and plan-period ledgers plus insert/update/delete/truncate on the read-only plan catalog. The role bypasses RLS. No data changes were attempted. |
| Hosted schema exposure and staging/production isolation | BLOCKED | Direct catalog evidence is limited to the single production-linked ref. The trusted Data API exposure settings, separate staging app pairing, and approved synthetic role fixtures were unavailable during this review. |
| Previously reproduced broad backend set | FAILED | The existing report still records 290 reproducing failures, including 108 unresolved. Hosted verification did not change tests or classify any of those cases as passing. Plan revision and concurrency evidence remains local. |

[Deployment map](STRIVA-HOSTINGER-SUPABASE-DEPLOYMENT-MAP.md) · [Hosted findings and evidence](STRIVA-HOSTED-VERIFICATION-RESULTS.md) · [Per-case backend triage](STRIVA-BACKEND-TEST-TRIAGE.md)
