# STRIVA V2 production audit remediation plan

The [focused production audit](STRIVA-FOCUSED-PRODUCTION-AUDIT.md) and the locally implemented attendance changes are the baseline. Fix directory, Fees navigation, and trainer roster issues first. Keep membership lifecycle changes behind product approval. Validate ledger and plan operations with synthetic owner and trainer fixtures, then complete responsive QA and release preparation.

Priorities run from P0 for a release blocker to P3 for lower-risk polish. Complexity is relative to the affected subsystem. Verify the exact staged application revision, migration ledger, and effective grants before release.

## Phase 0 · Baseline

- [x] **P1, Low.** Inspect the audit, branch, working tree, and Phase 1 artifacts. Dependencies are the existing source and test manifests. Checks are frontend and backend suites, focused attendance cases, TypeScript, and `git diff --check`. The planning baseline was 53 frontend, 205 current staff/security, and 9 focused backend tests passing. The same 26 failures occurred in legacy suites before and after Phase 1.
- [ ] **P0, Medium.** Establish the authorized release revision, database target, migration history, and RPC permissions. Use `.github/workflows/staff-pilot.yml` and the dated migrations. Verify effective grants against the actual target. Stored checkpoint grants alone do not establish deployed behavior.

## Phase 1 · Attendance, timezone, and keyboard check-in

- [x] **P1, Low.** Retain the attendance repository, local-day counts, and native candidate buttons. Verify previous-day open sessions, concurrent checkout, local midnight and daylight saving, unset timezone, and keyboard confirmation in `attendanceReporting.unit.test.ts`, `attendanceKeyboard.test.tsx`, and `phase0_staff_workspace.security.test.ts`.
- [x] **P1, Low.** Include focused calendar and attendance tests in staff CI.
- [ ] **P1, Low.** Repeat the dashboard, trend, and checkout scenarios on approved staging with the matching application revision and synthetic data.

## Phase 2 · Member Directory and Fees navigation

- [x] **P2, Low.** Default `OwnerMembersPage.tsx` to enrolled members, return to that scope on Clear Filters, and show **people** in All Roles. The counters and pagination agree with the selected role. Test owner-only and mixed rosters against dashboard totals.
- [x] **P2, Medium.** Validate and canonicalize the selected member in `authReturn.ts`, `Login.tsx`, and `OwnerFeesPage.tsx`. Allow one canonical UUID on the internal Fees path. Test sign-in, refresh, Back, and close behavior. The existing server authorization must reject foreign or unknown members without revealing a name or ledger.
- [x] **P3, Medium.** Verify phone search before changing its copy. Cover canonical international and local contiguous digits, name/email matching, and unsupported punctuation. Use the existing directory RPC and publish the verified formats. Normalizing punctuation in SQL requires a separately approved forward migration.

## Phase 3 · Trainer roster and assignment integrity

- [x] **P1, Medium.** In `trainer.repository.ts`, propagate failed membership, profile, and assignment reads. In `OwnerTrainersPage.tsx`, distinguish first-load failure, stale data, an empty roster, and no search matches. Test each fault independently and verify Retry recovers. Clear protected data on authorization loss.
- [x] **P2, Medium.** Keep trainer summary metrics independent of search. Count distinct, valid active member assignments and show unassigned members even when there are no trainers. Cover inactive and foreign rows and a genuine zero result in trainer analytics tests.
- [x] **P1, Medium.** Verify local canonical assignment transactions, concurrent reassignment, role checks, retained inactive history, and access revocation.
- [ ] **P1, Medium.** Confirm the canonical assignment RPC on approved staging before retiring the legacy multi-write fallback.

## Phase 4 · Product approval for membership lifecycle

Recommend staff-managed **Active** and **Inactive** statuses with derived **Due today**, **Upcoming**, **Overdue**, and **No due date** indicators. An overdue date does not disable attendance under this model. Staff change the due date explicitly. A fee payment changes the ledger, while renewal extends the membership through a separate staff action. Use the existing gym calendar for membership dates and display unavailable date-based totals when it is missing. Keep the existing financial posting calendar unless separately approved.

- [ ] **P1, Medium.** Approve the model above, attendance eligibility, and the history scope. If automatic expiration is chosen, approve the cutoff, grace period, manual exceptions, and reactivation rules first. No lifecycle code depends on a provisional decision.
- [ ] **P2, Medium.** After approval, align `MemberOnboarding.tsx`, the member profile, Fees renewals, and dashboard counts. Verify midnight, past and future dates, missing timezone, and a payment recorded without changing the due date.
- [ ] **P2, High.** With migration approval, append old and new dates, actor, and timestamp to the existing audit trail in the member save transaction. Expose bounded, owner-authorized history if approved. Test unchanged values, clearing dates, rollback on failure, and cross-gym denial. Earlier overwritten dates cannot be reconstructed.

## Phase 5 · Manual fees and ledger validation

- [x] **P1, High.** Use isolated PostgreSQL and PostgREST with the existing `record_gym_member_fee` implementation. Reconcile a ₹1,000 due through ₹300 and ₹700 partial payments and separately test full payment. Verify invalid amounts and dates, simultaneous allocations, exact request-key replay, conflicting replay, cross-member targets, foreign gyms, and denied trainer access.
- [x] **P1, High.** Verify original, corrected, and voided history, fee overview reconciliation, filtered summary labels, and local browser recording from a populated ledger. Use `MemberFeeLedger.tsx`, `memberFeesApi.ts`, and `phase2_member_fees.security.test.ts` for the regression boundary.

## Phase 6 · Workout and diet plans

- [x] **P1, Medium.** Test both plan kinds with the local assignment fixture through owner and trainer surfaces. Verify successful edits, unauthorized gym IDs, and read/write revocation after reassignment. Cover the boundary in `MemberPlans.tsx`, `memberPlans.service.ts`, and `phase4_member_plans.security.test.ts`.
- [x] **P1, High.** Use concurrent isolated editors to verify one save per revision and safe exact retry. Verify the database audit trail and conflict response. Existing current-plan storage does not retain full previous content. Expanding content history is a separate decision.
- [ ] **P2, Medium.** Repeat the stale browser draft and inactive-trainer scenarios with the approved staging accounts, including a trainer with an editor open while their assignment is revoked.

## Phase 7 · Populated browser QA

- [x] **P1, High.** Run the populated local browser matrix at 1440 × 900, 834 × 1112, 390 × 844, and 320 × 700. Verify owner and trainer sign-in, dashboards and lists, narrow drawers, keyboard attendance, and representative writes. See the [audit verification record](STRIVA-FOCUSED-PRODUCTION-AUDIT.md#local-remediation-and-verification) for the scenarios exercised.
- [ ] **P1, Medium.** Verify recovery delivery and expired links with an approved isolated mail fixture. Repeat focused browser accessibility and touch checks on the staged build, including physical touch or screen-reader coverage where available.
- [ ] **P2, Medium.** Fix reproduced defects in the affected existing components such as `Drawer.tsx` and `OwnerLayout.tsx`. Keep the existing light-lime design. Important actions must remain reachable and correctly labelled at narrow widths.

## Phase 8 · Integrated QA, security, and release

- [ ] **P0, High.** Run frontend, backend staff/security, focused attendance, isolated SQL integration, and populated browser suites. Run TypeScript, both production builds, and `git diff --check`. Verify server-derived tenant scoping, revoked access, retry behavior, scoped caches, and redacted errors. No new failures or record integrity issues are acceptable.
- [ ] **P0, High.** Obtain separate staging and production release approvals. Verify the application artifact, `/health`, `/health/ready`, verified staff auth, public frontend configuration, and server-only credentials. Use synthetic staging writes and read-only production smoke. Rehearse the prior artifact against the staged schema. Capture a verified backup or restore point. Roll back the application first when schema compatibility permits and preserve all operational records written after release.

## Dependencies and ordering

Reuse the installed stack and pinned test tooling. No new application dependency is required. Stage only approved forward migrations with unchanged tenant boundaries. Do not apply a checkpoint by default. Sequence baseline and Phase 1 staging checks, Phase 2, Phase 3, and then the populated validation tracks. Phase 4 depends on explicit lifecycle and history approval. Finish the responsive matrix and release gates after the independent work is verified.
