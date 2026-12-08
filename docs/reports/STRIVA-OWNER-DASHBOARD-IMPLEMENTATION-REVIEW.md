# STRIVA V2 Owner Dashboard implementation review

**8 December 2026 · `codex/striva-mvp` · local working tree**

The review found one open data-correctness issue, one open analytics integration risk, and two accessibility defects that were fixed and retested. No critical or high-severity issue was identified in the reviewed scope. Browser tests used synthetic data and mocked endpoints on a separate loopback port.

## Findings

### Medium

1. **Confirmed by source inspection · Total members can show zero when the count fails.** The overview repository reads the member count from the database, then uses `count ?? 0` without checking the query error. The dashboard treats the successful overview response as a real count, so it presents `0` without a retry. In the same failure scenario, membership analytics can still return a positive total. The repository also uses the fallback count when deciding whether to show an empty-gym alert. **Recommended fix** is to propagate the count failure or represent the count as unavailable in the overview contract. Add a repository regression test for a failed count and a UI test that distinguishes it from a successful zero. This is open because the backend response and its callers need a coordinated change. [Dashboard total](../../src/features/owner/pages/OwnerDashboardPage.tsx#L154) · [Repository queries and counts](../../backend/src/modules/organization/organization.repository.ts#L544) · [Empty-gym alert](../../backend/src/modules/organization/organization.repository.ts#L579)
2. **Integration risk · Dashboard charts depend on analytics they do not display.** The dashboard requests the seven-day aggregate to render membership and attendance. That endpoint awaits member, attendance, trainer, and retention reads together. A trainer or retention failure would also make both visible sections unavailable. Retention repeats some of the reads performed by the other sections. The dependency is confirmed in source. Production latency and failure frequency were outside this review. **Recommended fix** is to evaluate the existing member and attendance endpoints for independent reads and retries. Measure their query costs before changing the data flow. [Dashboard query](../../src/features/owner/pages/OwnerDashboardPage.tsx#L138) · [Aggregate and retention](../../backend/src/modules/analytics/ownerAnalytics.service.ts#L575) · [Separate endpoints](../../backend/src/modules/analytics/analytics.routes.ts#L67)

### Low · Fixed

1. **Confirmed in Chromium · Closing a fee ledger opened from the dashboard dropped focus.** Follow a member balance from Overview and press Escape in the ledger. The browser previously moved focus to `body` because the dashboard link had unmounted. The Fees heading now supplies a focus target for deep links, and a ledger opened from the Fees list returns focus to the row button. Both paths passed the local browser retest. [Dashboard link](../../src/features/owner/pages/OwnerDashboardPage.tsx#L215) · [Fees focus targets](../../src/features/owner/pages/OwnerFeesPage.tsx#L15) · [Drawer wiring](../../src/features/owner/pages/OwnerFeesPage.tsx#L68)
2. **Confirmed by contrast calculation · The sidebar location label was below AA minimum.** The 12 px label used `#687368` over `#F0F3EC`, yielding **4.42:1**. The label now uses the existing primary text token, yielding **14.89:1**. The browser retest confirmed the new computed foreground. [Sidebar label](../../src/features/owner/layout/OwnerLayout.tsx#L71) · [Scoped theme rule](../../src/design-system/owner/theme.css#L138) · [WCAG 2.2 contrast minimum](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)

## Integration observations

- The owner shell shares navigation, gym context, notifications, and sign-out across owner routes. The dashboard and Fees page share the same fee overview hook, and manual recording invalidates the `['owner', 'fees']` query family. The dashboard uses the returned outstanding and overdue minor-unit aggregates and takes its member preview from the server-ordered page. The attendance metric and recent activity use the attendance endpoint's UTC day. [Fee query](../../src/features/owner/hooks/useOwnerFeeOverview.ts#L4) · [Fee invalidation](../../src/design-system/owner/MemberFeeLedger.tsx#L70) · [Fee totals and sort](../../backend/supabase/migrations/20261207144455_phase2_manual_member_fees.sql#L176) · [Attendance day](../../backend/src/modules/attendance/attendance.repository.ts#L87)
- `ProtectedRoute` still wraps the owner routes. The layout validates the returned staff identity before rendering owner pages and redirects trainers to their assigned roster. Switching gyms navigates to a fresh document and re-verifies the selected gym before gym-scoped requests. Express organization, analytics, attendance, and trainer routes apply server-side tenant and role checks. Trainer self-access is also checked in the service. [Route guard](../../src/router/index.tsx#L36) · [Owner role checks](../../src/features/owner/layout/OwnerLayout.tsx#L131) · [Gym verification](../../src/features/owner/hooks/useOwnerAccess.ts#L17) · [Tenant middleware](../../backend/src/middleware/tenant.middleware.ts#L35) · [Trainer service](../../backend/src/modules/trainer/trainer.service.ts#L38)

## Verification

| Check | Result |
| --- | --- |
| `node node_modules/typescript/bin/tsc -p tsconfig.app.json --noEmit` | Passed after the fixes. |
| `node node_modules/vitest/vitest.mjs run --config src/tests/vitest.config.ts` | **41 passed** across six files. Includes valid zero totals, pending and failed requests, owner and trainer rendering, attendance lookup, drawer focus, and the locations empty state. |
| `node node_modules/vitest/vitest.mjs run --config backend/tests/phase17.vitest.config.ts phase2_member_fees.security.test.ts` | **15 passed**. Uses mocked database calls to verify manual fee inputs, server-resolved identity, and error handling. |
| `npm run build:frontend` with loopback fixture values and a separate output directory | Passed. |
| Chromium at 1440, 834, 390, and 320 px | Passed dashboard reflow, metric columns, and document overflow checks. Inspected the 320 px chart and activity rows. Passed touch menu, Tab wrapping, Escape, route focus, breakpoint focus, member drawer restoration, and both fee ledger focus paths. |
| Chromium synthetic staff workflows | Passed owner sign-in, partial fee failure and retry, member lookup, attendance retry and check-in/check-out, trainer assignment, manual fee recording and dashboard refresh, notification read action, and the empty locations state. Observed overview, fee, analytics, and attendance requests against each selected fixture gym after switching. The trainer session visited its assigned roster and issued no owner dashboard queries. |

## Verification limits

The browser used desktop Chromium with viewport and touch emulation. Screen-reader behavior, real mobile devices, other browser engines, and production-scale datasets remain unverified. The synthetic fixture validates frontend behavior. Live Supabase, deployed authorization and RLS, and production performance remain unverified. The CodeRabbit CLI was unavailable in this environment. Findings are from local source inspection and the checks listed above.
