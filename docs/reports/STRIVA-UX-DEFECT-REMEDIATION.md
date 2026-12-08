# STRIVA V2 UX defect remediation

**8 December 2026 · `codex/striva-mvp`**

Implemented the locations, attendance lookup, and member drawer fixes. Investigated Trial status without changing membership rules. The [redesign audit](STRIVA-UI-UX-REDESIGN-AUDIT.md) and [authenticated validation](STRIVA-AUTHENTICATED-UX-VALIDATION.md) provide the baseline.

## Changes

| Defect | Resolution |
| --- | --- |
| Locations empty state refers to unavailable Settings | The owner router has no Settings or locations editor. The existing [organization locations route](../../backend/src/modules/organization/organization.routes.ts#L45) is a read endpoint. Overview already displays locations. The empty state now explains that attendance uses the gym-wide workspace. The overview repository still returns an informational warning for the empty state and omits the former “Add Location” action. Location editing remains an unsupported owner workflow. |
| Attendance lookup failure displays “No matching members” | The results panel uses the query's failure and success states. A failed lookup exposes a screen-reader alert and a **Retry search** button for the current query. Only a successful empty response displays “No matching members”. The search threshold, query key, result limit, cache settings, and automatic retry policy were preserved. |
| Member drawer lacks managed focus and a programmatic name | The shared drawer links its visible heading to the dialog name and focuses **Close drawer** on opening. Tab and Shift+Tab wrap within the drawer, and Escape closes it. The closing panel becomes inert during exit. The member directory passes its actual desktop profile action or mobile card to restore focus. A click anywhere on a desktop row returns focus to that row’s **Inspect Profile** button. |

## Trial status trace

1. **Source and writes.** The owner directory reads `organization_members.status`, with member details and profile information joined separately. Current onboarding accepts `active` and `inactive`. The previous authenticated walkthrough deliberately supplied a synthetic `status: "trial"` response to isolate how the frontend renders it. No hosted Trial record was used. The legacy subscription schema has a separate `trialing` status. The current owner directory does not use it as a gym membership state. [Onboarding validation](../../backend/src/modules/organization/memberOnboarding.service.ts#L17) · [Directory SQL](../../backend/supabase/migrations/20261207132952_phase1_member_onboarding.sql#L240) · [Subscription schema](../../backend/src/modules/billing/domain/BillingSchemas.ts#L3)
2. **List API.** The controller accepts `status=trial` and the repository forwards it to `read_gym_member_directory`. The checked-in SQL has eligibility branches for All, Active, and Inactive. It has no Trial branch, so a Trial filter returns no records on that implementation. When an underlying non-active status is returned for All or Inactive, the SQL emits `inactive`, `isTrial: false`, and a null trial end date. The legacy fallback, used when the RPC is unavailable with `PGRST202`, also maps every non-active status to Inactive before applying its status filter. [Controller](../../backend/src/modules/organization/organization.controller.ts#L11) · [Repository and fallback](../../backend/src/modules/organization/organization.repository.ts#L202) · [Legacy status mapping](../../backend/src/modules/organization/organization.repository.ts#L290) · [SQL predicate and response](../../backend/supabase/migrations/20261207132952_phase1_member_onboarding.sql#L250)
3. **Detail API.** The details repository independently maps any status other than `active` to `inactive` and emits no trial dates. This is a second backend normalization point. [Detail response mapping](../../backend/src/modules/organization/organization.repository.ts#L404)
4. **Frontend.** The API types permit Trial, but the visible filter offers All Status, Active, and Inactive. Even if a response reaches the browser with `status: "trial"`, the desktop table, mobile card, and profile badge render **Inactive**. These are independent presentation branches. [API types](../../src/api/organizationApi.ts#L3) · [Filter](../../src/features/owner/components/OwnerMemberFilters.tsx#L23) · [Desktop badge](../../src/features/owner/components/OwnerMemberTable.tsx#L124) · [Mobile badge](../../src/features/owner/components/OwnerMemberTable.tsx#L230) · [Profile badge](../../src/features/owner/components/OwnerMemberDetailDrawer.tsx#L116)

**Decision required before adding Trial to the design.** If the MVP remains Active/Inactive, align the documented read contract, filter options, and design with those states. If Trial is approved, first define its authoritative gym-membership source, transitions, date semantics, and operational meaning. Then align list and detail normalization, filter predicates, and response fields, including the fallback while it remains supported. Update a shared frontend badge and the visible filter only after that contract is agreed. Verify Active, Trial, Inactive, and any approved expiry or transition cases across directory, profile, and search. A badge-only change cannot supply Trial data.

## Verification

| Check | Result |
| --- | --- |
| `node node_modules/vitest/vitest.mjs run --config src/tests/vitest.config.ts` | **38 passed across 5 files.** Coverage includes the locations copy, query failure vs successful empty, search threshold, drawer naming, focus entry, Tab wrapping, Escape, restoration, and stacked drawer behavior. |
| `node node_modules/vitest/vitest.mjs run --config backend/tests/phase17.vitest.config.ts` | **186 passed across 10 files.** |
| Targeted `phase8c_gym_owner_shell` run, filtered to `Empty facility state` | **1 passed, 11 skipped by the filter.** An isolated config reused the Phase 17 mocked setup and selected the legacy test file. The test verifies that the locations warning remains present and carries no action. |
| `npm run typecheck` | **Passed.** Frontend and backend TypeScript checks completed. |
| `npm run build` | **Passed.** Vite production frontend and TypeScript backend builds completed in the isolated checkout. |
| Chromium browser walkthrough with a loopback synthetic fixture | **Passed.** At 1280 px the named profile drawer moved focus inside, wrapped Tab both ways, and restored **Inspect Profile** after close. At 390 px Escape returned focus to the originating member card. After the attendance lookup exhausted retries, the alert appeared with no empty-result message. Manual retry returned a member for the same search and a separate successful empty query showed the no-matches state. The empty locations dashboard exposed no Settings or Add Location action. |
| `git diff --check` | **Passed.** |

## Files changed

- Locations behavior and regression coverage. [OwnerMetricsSection.tsx](../../src/features/owner/components/OwnerMetricsSection.tsx) · [organization.repository.ts](../../backend/src/modules/organization/organization.repository.ts) · [phase8c_gym_owner_shell.security.test.ts](../../backend/tests/security/phase8c_gym_owner_shell.security.test.ts)
- Attendance lookup states and regression coverage. [AttendanceCheckInSearch.tsx](../../src/features/owner/components/AttendanceCheckInSearch.tsx) · [attendanceLookup.test.tsx](../../src/tests/attendanceLookup.test.tsx)
- Drawer focus and member trigger wiring. [Drawer.tsx](../../src/design-system/components/Drawer.tsx) · [OwnerMemberTable.tsx](../../src/features/owner/components/OwnerMemberTable.tsx) · [OwnerMemberDetailDrawer.tsx](../../src/features/owner/components/OwnerMemberDetailDrawer.tsx) · [OwnerMembersPage.tsx](../../src/features/owner/pages/OwnerMembersPage.tsx) · [drawerFocus.test.ts](../../src/tests/drawerFocus.test.ts) · [workspaceUi.test.tsx](../../src/tests/workspaceUi.test.tsx)
- This report. `docs/reports/STRIVA-UX-DEFECT-REMEDIATION.md`

## Remaining limitations

Browser verification used an isolated synthetic service. Live Supabase data and RLS, actual mobile hardware, other browser engines, and screen-reader output were outside this run. Focus restoration was verified for opening controls still present in the directory. Trial semantics and owner location editing require separate product decisions. The UX patch left the existing dependency work, migrations, Supabase settings, authentication, and tenant authorization intact.
