# STRIVA V2 focused production audit

**Audit date** December 8, 2026 (India Standard Time)  
**Live application** [stirva.space](https://stirva.space/)  
**Local source** `319faf1`, with the same source tree as local `origin/main` at `20fcc5f`. The deployed revision was unavailable in the application.

## 1. Executive summary

The live site accepted sign-in through the authorized demo owner session. The dashboard, directory, Fees, Attendance and Trainers pages loaded. The demo gym had one visible directory entry with the **Organization Owner** role. **Members Only** returned zero enrolled members, consistent with the dashboard's zero-member totals. Attendance showed no active sessions or visits today. Fees showed zero outstanding, and the trainer roster was empty.

The highest priority is to keep open attendance sessions available for checkout across day boundaries. Local source restricts the **Currently Inside Facility** list to check-ins from the current UTC day. An earlier session can remain open in storage while dropping out of the desk's checkout list. This is confirmed in source. The audit had no live visits with which to reproduce it.

The clearest live usability issue is the default directory count. It counts staff and gym members together under the label “members,” which made a correct dashboard appear inconsistent. The audit found two live UI issues and six additional source-confirmed issues or gaps. No critical issue was confirmed in this scope. The empty demo data and single owner role limit conclusions about production writes, workflow completion and role enforcement.

**Method.** Used a browser session signed in by the user and inspected visible routes, search results, drawers, controls and layout. Cross-checked the corresponding React components, Express modules and checked-in SQL. Evidence records labels, counts and measurements without account details or record identifiers. The audit made no production record changes. It excluded platform super-admin, SaaS administration, STRIVA subscription billing, marketing, SEO and future modules.

## 2. UX and interface findings

### UX-1 · The directory counts staff as gym members · Medium

| Field | Finding |
| --- | --- |
| Module | Member Directory and dashboard |
| Reproduction | As a gym owner, open Members with **All Roles** selected. Compare the displayed count to Overview → **Total members**. Return to Members and select **Members Only**. |
| Expected | A count labelled “members” represents enrolled gym members. An all-role roster clearly labels its count as people or records. |
| Actual and evidence | `/owner/members` showed “Showing 1 to 1 of 1 members.” The only row was **Organization Owner**, marked **Active**. **Members Only** showed an empty result. Overview showed zero total members, zero active memberships and “No Enrolled Members Yet.” The enrollment count was consistent once the role filter was applied. |
| Source | [Directory defaults](../../src/features/owner/pages/OwnerMembersPage.tsx#L13), [count label](../../src/features/owner/components/OwnerMemberPagination.tsx#L24), [overview member count](../../backend/src/modules/organization/organization.repository.ts#L537). |
| Recommended fix | Default Members to **Members Only**, give the unfiltered view an explicit **All roles** or **People** count, and link dashboard member metrics to the same enrolled population. |
| Status | Confirmed live and in source. |

### UX-2 · Sign-in drops the selected member from a Fees deep link · Medium

| Field | Finding |
| --- | --- |
| Module | Authentication and route restoration |
| Reproduction | In an isolated fixture with a valid member, open that member's Fees link while signed out. Complete sign-in and check whether the fee ledger opens. |
| Expected | Sign-in restores the permitted Fees route and retains the member selection for authorization in the destination workspace. |
| Actual and evidence | The guard saves the current location. Login reads only `pathname` and redirects to it. Fees opens the ledger from the `member` query parameter, so this redirect drops the selection. A plain protected Members URL redirected to login and was restored successfully. |
| Source | [Protected route](../../src/components/ProtectedRoute.tsx#L10), [login destination](../../src/components/Login.tsx#L11), [route allowlist](../../src/lib/authReturn.ts#L1), [Fees selection](../../src/features/owner/pages/OwnerFeesPage.tsx#L10). |
| Recommended fix | Keep the internal route allowlist and preserve validated query parameters for the destination. Cover sign-in, refresh and permission-denied flows with a member ledger fixture. |
| Status | Confirmed in source. A valid live member Fees deep link was unavailable. |

### UX-3 · Member search omits phone from its instructions · Low

| Field | Finding |
| --- | --- |
| Module | Member Directory search |
| Reproduction | Open Members and read the search placeholder or its accessible label. Compare with the documented search fields. |
| Expected | The field label and placeholder describe supported lookup fields, including phone. |
| Actual and evidence | The live textbox was labelled “Search members by name or email.” The directory SQL also matches stored phone text, and the API specification lists phone. A positive name search and a synthetic no-match query were verified. The fixture had no enrolled member with a phone to verify the live phone lookup. |
| Source | [Search field](../../src/features/owner/components/OwnerMemberFilters.tsx#L31), [SQL search fields](../../backend/supabase/migrations/20261207132952_phase1_member_onboarding.sql#L244), [API specification](../STRIVA_V2_API_SPEC.md#L51). |
| Recommended fix | Use “Search by name, email or phone” in both labels. Validate an international-format number and the local format staff use before promising equivalent matching. |
| Status | Confirmed live copy and source discrepancy. Phone matching in production is unverified. |

## 3. Core operations findings

### OPS-1 · Open visits disappear from the checkout list after midnight UTC · High

| Field | Finding |
| --- | --- |
| Module | Attendance and checkout |
| Reproduction | In an isolated fixture, leave a visit open across 00:00 UTC. Refresh Attendance, compare the active list with the stored open session and look for its checkout action. |
| Expected | **Currently Inside Facility** reflects all sessions still open. The checkout action stays available until the session closes or enters an explicit recovery workflow. Today's activity uses its own reporting window. |
| Actual and evidence | `getTodayOverview` passes the UTC day start to `readActiveVisits`. That method reuses a query that filters out earlier check-ins. The desk renders checkout actions from the returned `activeSessions`. The organization overview separately counts active sessions without a start-date filter. A visit can remain open and be omitted from the desk list. |
| Source | [Attendance overview and active query](../../backend/src/modules/attendance/attendance.repository.ts#L87), [overview active count](../../backend/src/modules/organization/organization.repository.ts#L542), [checkout control](../../src/features/owner/components/ActiveMembersList.tsx#L116). |
| Recommended fix | Query open sessions independently of daily totals. Calculate completed visits explicitly for the chosen reporting window, since the desk currently derives them by subtracting the active count. Test sessions that cross the reporting boundary and decide how staff resolve stale sessions. |
| Status | Confirmed in source. No open or historical visit was available for live reproduction. |

### OPS-2 · Trainer roster read failures can look like an empty or unassigned gym · Medium

| Field | Finding |
| --- | --- |
| Module | Trainer roster and assignment counts |
| Reproduction | In local or staging fault tests, fail the trainer membership read, then separately fail the assignment count read for a gym with existing assignments. |
| Expected | A failed roster read shows the failure and Retry. A failed assignment count is marked unavailable, with any retained values clearly marked stale. |
| Actual and evidence | The repository returns an empty array when the trainer membership read errors and drops errors from profile and assignment reads. Missing assignment data falls through to a zero count. The UI has a failure branch, but a successful empty response takes the “No trainers registered in this organization” branch. That empty label was observed live with no trainers and remained the same when a search term was entered. The live empty result did not establish a read failure. |
| Source | [Roster data reads](../../backend/src/modules/trainer/trainer.repository.ts#L31), [roster error and empty branches](../../src/features/owner/pages/OwnerTrainersPage.tsx#L176). |
| Recommended fix | Propagate required read errors. Distinguish no registered trainers, no search matches and a failed or partial load. Keep summary totals independent of roster search results or label them as filtered. |
| Status | Confirmed in source. Failure behavior on the deployed site is unverified. |

### OPS-3 · An overdue renewal date leaves membership status unchanged · Medium

| Field | Finding |
| --- | --- |
| Module | Membership creation, expiry and renewal |
| Reproduction | In an isolated fixture, set an active member's renewal date to yesterday. Compare the profile and active count. Edit the date forward and check what changes. |
| Expected | Staff can distinguish renewal due, expired and active states and understand what renewing affects. If expiry changes eligibility, the dashboard and desk enforce the same rule. |
| Actual and evidence | The registration drawer exposed **Membership status** and **Renewal date** as separate fields. Source saves the active/inactive status separately from the date. A past date earns the “Overdue” label while status-driven active metrics continue to count an active record. Renewal is available through editing the date. The reviewed paths do not implement automatic expiry or renewal-period history. |
| Source | [Onboarding form and date indicator](../../src/design-system/owner/MemberOnboarding.tsx#L37), [renewal indicator](../../src/design-system/owner/MemberOnboarding.tsx#L120), [member save](../../backend/supabase/migrations/20261207132952_phase1_member_onboarding.sql#L139), [active member analytics](../../backend/src/modules/analytics/ownerAnalytics.service.ts#L179). |
| Recommended fix | Confirm the gym's expiry and attendance rules. If the date is advisory, label it **Renewal due date** and explain that active status is set by staff. If expiry changes access, define the transition and renewal history and apply the same eligibility rule across surfaces. |
| Status | Fields confirmed live. Date and status behavior confirmed in source. Live expiry, renewal and eligibility are unverified. |

### OPS-4 · Attendance uses a UTC day while membership and fees use the India calendar · Medium

| Field | Finding |
| --- | --- |
| Module | Dashboard, attendance and renewal dates |
| Reproduction | In an India-time fixture, compare recent visits and the desk totals shortly after local midnight and again after 05:30 IST. |
| Expected | Front-desk **Today** totals use the gym's operational day, or state the reporting timezone at each daily count. |
| Actual and evidence | Overview labels recent visits “UTC.” The desk says “Total Check-Ins Today” and “Today's Attendance Activity” without a timezone. The attendance query starts the day at midnight UTC, which is 05:30 IST. Renewal indicators and fee dates follow the India calendar. The empty demo data could not demonstrate a count difference across the boundary. |
| Source | [Dashboard UTC labels](../../src/features/owner/pages/OwnerDashboardPage.tsx#L176), [desk daily totals](../../src/features/owner/pages/OwnerAttendancePage.tsx#L57), [UTC boundary](../../backend/src/modules/attendance/attendance.repository.ts#L87), [renewal date indicator](../../src/design-system/owner/MemberOnboarding.tsx#L120), [fee calendar](../STRIVA_V2_API_SPEC.md#L96). |
| Recommended fix | Use a shared gym timezone for daily reporting and display it on the dashboard and desk. Test both midnight IST and midnight UTC with visits on each side. |
| Status | Confirmed live labels and source discrepancy. Live boundary behavior is unverified. |

## 4. Broken or incomplete workflows

| Workflow | Live observation | Source cross-check and remaining verification |
| --- | --- | --- |
| Sign-in and recovery | Authorized owner entered the protected workspace. A signed-out protected link redirected to **Staff sign-in**. **Forgot password?** exposed the reset form and a way back. | No reset email or password change was sent. Invalid-credential, expired-session and authorization-failure recovery remain unverified. [Login](../../src/components/Login.tsx#L24) |
| Member registration, editing, search and profiles | Opened **Add member** and inspected name, email, phone, status and renewal date. Dismissed with Escape and focus returned to the trigger. Verified a positive name lookup, a no-match query and recovery by clearing it. Opened the owner profile. | Only the **Member** role gets edit and fee actions. The owner row therefore could not exercise the enrolled-member edit form. Create, edit, duplicate and persisted profile behavior remain unverified live. [Member drawer](../../src/features/owner/components/OwnerMemberDetailDrawer.tsx#L129), [server validation](../../backend/src/modules/organization/memberOnboarding.service.ts#L69) |
| Trainer assignment and permissions | Roster loaded with no trainers. Refresh finished and returned to the empty state. No eligible trainer or enrolled member was available. | The server scopes assignment management and the trainer's own roster, with an active trainer and a same-gym member required for canonical assignment. Assign, reassign, remove, trainer sign-in and assignment-level denial remain unverified live. [Routes](../../backend/src/modules/trainer/trainer.routes.ts#L14), [assignment SQL](../../backend/supabase/migrations/20261207132952_phase1_member_onboarding.sql#L303) |
| Attendance check-in and checkout | Observed **Refreshing…**, settled empty active and daily lists, and successful **Refresh Activity**. The desk correctly excluded the owner from member search. | Source has member selection, direct check-in, a confirmation card and an active-session checkout control. Success, duplicate prevention, overnight checkout and role restrictions remain unverified live. [Check-in UI](../../src/features/owner/components/AttendanceCheckInSearch.tsx#L122), [checkout service](../../backend/src/modules/attendance/attendance.service.ts#L82) |
| Membership creation, expiry and renewal | Inspected status and renewal fields in the registration form. No enrolled member or expiry example was available. | The member drawer reuses the registration form for editing. The Fees overview reads upcoming renewals. Persisting dates, overdue labels with actual records and expiry policy remain unverified live. [Member form](../../src/design-system/owner/MemberOnboarding.tsx#L10), [Fees overview](../../src/features/owner/pages/OwnerFeesPage.tsx#L37) |
| Manual payments and fee history | Fees loaded and showed **Member balances** with no entries. Searching the owner produced **No members match your search**. No fees drawer could be inspected with an enrolled member. | The member ledger exposes **Add due**, **Record payment** on an eligible due and **Fee history**. The server validates manual entries and uses a request key. Ledger display, partial payment, duplicate handling and correction history remain unverified live. [Ledger](../../src/design-system/owner/MemberFeeLedger.tsx#L138), [fee recording service](../../backend/src/modules/organization/memberFees.service.ts#L64) |
| Staff workout and diet plans | The demo owner profile did not expose a plan editor, as expected for a staff record. There was no enrolled member or assigned trainer to open it for. | Owners enter through an enrolled member profile and trainers through their assigned roster. Both plan types use revision checks on save. Editing, conflicts and reassignment access remain unverified live. [Owner entry](../../src/features/owner/components/OwnerMemberDetailDrawer.tsx#L129), [trainer entry](../../src/features/owner/pages/AssignedMembersPage.tsx#L31), [plan authorization](../../backend/supabase/migrations/20261208075459_phase4_gym_member_plans.sql#L32), [plan editor](../../src/design-system/members/MemberPlans.tsx#L104) |

## 5. Responsive and accessibility findings

Measured the signed-out login and the five signed-in operational routes at the requested CSS viewport widths. The workspace sidebar was visible at desktop size. The drawer menu at smaller widths identified the active route, moved focus inside when opened, kept the sampled Tab sequence inside, returned focus on Escape and closed on navigation. `/owner` opened Overview. Browser Back returned from Trainers to Overview.

| Viewport | Navigation and directory | Dialogs and controls |
| --- | --- | --- |
| 1440 × 900 | Persistent sidebar, directory table. No page-level horizontal overflow observed on sampled routes. | The profile drawer opened and the Add drawer measured 448 px wide. Login email, password and submit targets were 44 px tall. |
| 834 × 1112 | Workspace menu and member cards. No page-level horizontal overflow observed. | Add and profile drawers used a 448 px side panel. |
| 390 × 844 | Workspace menu and member cards. No page-level horizontal overflow observed. | Add and profile drawers filled the viewport width. The role selector received a visible keyboard outline. |
| 320 × 700 | Workspace menu and member cards. No page-level horizontal overflow or uncontained off-screen controls observed. | Add and profile drawers fit the viewport width. Add and Close controls were 44 px tall. The add form's submit control was fully within the viewport with the on-screen keyboard closed. |

At narrow width, sidebar menu links and the drawer close button measured 44 px tall. The directory role selector measured 33 px and disabled pagination buttons measured 30 px. These observations establish sizing differences. Enabled pagination with a larger roster, populated fee and trainer drawers, long values, physical touch, mobile keyboards and screen-reader announcements were unavailable for live validation.

### A11Y-1 · Attendance confirmation requires a pointer to select a result · Medium

| Field | Finding |
| --- | --- |
| Module | Attendance result selection |
| Reproduction | In a fixture with multiple similar member names, search at the desk and use Tab to try to open the result's confirmation card without recording attendance. |
| Expected | A keyboard user can inspect a candidate and reach the same confirmation step available to a pointer user. |
| Actual and evidence | Source implements the result identity block as a click-only `div` with no tab stop or keyboard handler. The focusable **Check In** button calls the write handler directly. This gives keyboard users access to the immediate action without an equivalent way to open the confirmation card. The demo gym returned no eligible result. |
| Source | [Result identity and direct action](../../src/features/owner/components/AttendanceCheckInSearch.tsx#L122), [confirmation card](../../src/features/owner/components/AttendanceCheckInSearch.tsx#L174). |
| Recommended fix | Make the result's selection action a labelled button with a visible focus indicator. Provide the same explicit confirmation path for keyboard and pointer users. |
| Status | Confirmed in source. Live keyboard reproduction requires a matching gym member. |

## 6. Source-code discrepancies

| Surface | Live evidence | Source explanation |
| --- | --- | --- |
| Directory vs. dashboard | One “member” in the unfiltered directory, zero with **Members Only**, zero on Overview. | Directory defaults to all roles. The overview counts the `Member` role. See UX-1. |
| Directory lookup | Search instructions list name and email. | The checked-in SQL and API specification also support phone search. See UX-3. |
| Live loading and retry | Observed named loading statuses on Overview, loading text on Fees and refreshing on Attendance. Trainer and attendance refresh controls returned settled data. No live network or API failure was induced. | Overview can mark prior data stale and display Retry. Members, Fees, Attendance and Trainers have error paths. The trainer roster repository can bypass that error UI by returning empty data. See OPS-2. [Dashboard states](../../src/features/owner/pages/OwnerDashboardPage.tsx#L30), [directory states](../../src/features/owner/pages/OwnerMembersPage.tsx#L94), [attendance states](../../src/features/owner/pages/OwnerAttendancePage.tsx#L88). |
| Edition and deployment | Staff-only fixtures limited visibility into populated operations and role-specific paths. | Source shows the member, fee, trainer and plan workflows. The live release identifier and the exact applied migration set were unavailable within the audit surfaces. |

## 7. Prioritized remediation roadmap

| Priority | Work | Acceptance check |
| --- | --- | --- |
| P1 | Restore access to open checkout sessions across day boundaries. Separate open-session count from daily totals and completed visits. | In an isolated fixture, a previous-day open visit appears in **Currently Inside Facility** and can be closed once. It does not add a check-in to today's total. |
| P2 | Clarify directory scope and renewal semantics, preserve fee deep links and show meaningful trainer read failures. | Dashboard and directory member counts reconcile. A signed-out fee link resumes its authorized ledger. An overdue member displays the agreed status. A failed roster read shows Retry rather than a valid empty result. |
| P2 | Provide a keyboard-accessible check-in selection and use a consistent gym reporting day. | Keyboard and pointer reach the same confirmation path. Daily totals agree on both sides of the gym's midnight. |
| P3 | Publish supported search fields and add a populated audit fixture in an isolated environment. | Test owner and trainer permissions, registration and renewal, check-in and checkout, payment history and workout/diet revisions. Include narrow drawers with long names and populated tables or cards. |

## 8. Top 10 recommended improvements

1. Keep every open attendance session visible until checkout or explicit resolution.
2. Use one gym timezone for daily reporting and show it beside relevant totals.
3. Default the Member Directory to enrolled members and give all-role counts distinct labels.
4. Preserve the selected member's fee ledger through sign-in.
5. Surface trainer roster and assignment count failures with meaningful Retry controls.
6. Define what expiry, active status and renewal each change, and make those effects visible to staff.
7. Make attendance candidate selection keyboard-accessible and consistent with pointer use.
8. Document phone lookup directly in the directory search field.
9. Validate payment history, partial payments and corrections against an isolated populated ledger with repeat requests.
10. Verify owner and trainer plan access, reassignment and stale-edit recovery with populated fixtures at all four widths.

## Phase 1 remediation status

Implemented in the local workspace on December 8, 2026. The original findings above record the production observations from the audit. Production verification of the remediation awaits a separate release.

| Finding | Local remediation | Verification |
| --- | --- | --- |
| OPS-1 | **Currently Inside Facility** includes open sessions from every date. The server counts check-ins and checkouts separately. A visit closed today counts toward today's completed visits, even when it began before midnight. | Verified an overnight session appeared on the desk, checked out exactly once across concurrent requests, disappeared from the open list and appeared in today's activity without adding a check-in today. [Repository](../../backend/src/modules/attendance/attendance.repository.ts), [regression tests](../../backend/tests/unit/attendanceReporting.unit.test.ts) |
| OPS-4 | The primary location's stored timezone defines the gym day. The existing organization branding timezone supplies the fallback. The desk, owner overview and dashboard chart share that calendar. With neither setting valid, daily reporting shows an unavailable state and the open-session list remains usable. | Verified an India-time midnight, a 23-hour New York day, exact start and end boundaries, a missing setting and consistent verified-gym data across endpoints. [API specification](../STRIVA_V2_API_SPEC.md), [workspace security tests](../../backend/tests/security/phase0_staff_workspace.security.test.ts) |
| A11Y-1 | Native result buttons put keyboard and pointer users on the same confirmation path. Focus moves to confirmation on selection, returns to the candidate on Cancel and returns to search after success. | Verified Tab, Enter, Space, pointer selection and focus restoration. Selection alone sent no request. Confirming sent one mutation for the selected member. [Keyboard tests](../../src/tests/attendanceKeyboard.test.tsx) |

The local verification used isolated fixtures and synthetic records. Frontend tests passed 53 of 53, the current backend staff and security suite passed 205 of 205, and the focused attendance and calendar suites passed 9 of 9. TypeScript checks, frontend and backend production builds, and `git diff --check` passed. Two older security suites had the same 26 failing cases on the untouched baseline and after remediation. The current suite separately verified gym scoping, member check-in permissions, duplicate check-in rejection and concurrent checkout handling.

## Local remediation and verification

Implementation and verification used the checked-in code and existing native PostgreSQL, Auth, and PostgREST services in a local synthetic environment. All disposable browser fixtures were removed after testing. No migration or hosted release was used for this verification.

| Finding or workflow | Result |
| --- | --- |
| UX-1 · Directory counts | The directory defaults to enrolled members, offers a separate All Roles count in people, and returns to the enrolled view when filters are cleared. Verified the owner-only empty state and live local pagination on a populated gym. |
| UX-2 · Fees deep link | Restored a selected enrolled member's ledger after real local sign-in. Verified refresh and Close, plus automated Back, invalid IDs, access loss, and Retry. The ledger hides names and fee information unless its authorized reads succeed. |
| UX-3 · Phone search | Real SQL returned the correct member for canonical international numbers, contiguous local digits, names, and email. A punctuation-formatted input did not match. The directory now explains the supported format. Browser search found the new synthetic member by local digits. |
| OPS-2 · Trainer roster | Required read failures surface an error. Loaded results and totals carry an explicit message on a transient refresh failure. Search leaves gym-wide metrics unchanged. Tested no trainers, no matches, search-independent totals, failed membership/profile/assignment reads, and Retry. |
| Attendance | The local owner checked out a previous-day visit and then used Enter to select a new member, focused the confirmation heading, and confirmed check-in. The focused tests also cover a gym's reporting-day boundaries and concurrent checkout. |
| Manual fees | Verified partial and full settlement, equivalent and conflicting request-key replay, invalid dates and amounts, cross-member and cross-gym denial, corrections, voided history, and reconciled gym totals. Concurrent allocations held the same member lock and only one committed. A 320 px browser flow recorded a synthetic partial payment and showed the updated balance. |
| Trainer assignment and staff plans | Verified canonical reassignment retained former assignment history, revoked read/write access, and rejected a competing write. Verified both plan kinds, owner and trainer revision saves, conflict behavior, exact retry, inactive trainer denial, and audit events. A trainer saved a synthetic diet edit at 320 px and could not open the member's Fees link. |
| Responsive | Checked populated Overview, Members, Trainers, Attendance and Fees at 1440 × 900, 834 × 1112, 390 × 844 and 320 × 700. Also measured the populated fee ledger, registration, trainer details, owner plans, trainer roster, and trainer plans. No page-level horizontal overflow was observed. Checked the recovery form without sending a reset message. |

**Release gates.** OPS-3 requires approval of the membership lifecycle and renewal audit decisions. Formatted phone matching would need an approved forward SQL change. The active local native stack confirmed server-only execution for the sampled directory, fees, trainer and plan RPCs. The older local restore exposed different execution grants. This establishes a fixture and release-readiness discrepancy, while hosted permissions remain unverified. Confirm effective grants and the canonical assignment RPC on approved staging before retiring the legacy trainer assignment path. Password-reset delivery, expiry, and hosted release smoke tests remain pending. [Implementation plan](STRIVA-REMEDIATION-IMPLEMENTATION-PLAN.md)

**Regression results.** The current run passed 60 frontend, 211 backend staff/security, and 9 focused attendance and calendar tests. TypeScript, both production builds, and `git diff --check` passed. The two legacy suites still report 26 failed and 6 passed, matching the prior baseline totals. The repeatable rollback-only database fixture covers directory lookup, fees, canonical assignments, and both plan types. [SQL rehearsal](../../backend/tests/integration/striva_operational_rehearsal.sql)
