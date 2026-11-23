# STRIVA V2 — Phase 16A: Payment-free MVP product mode

Date: 18 November 2026 (Asia/Calcutta).

**Local transition implemented and ready for review. Public-launch acceptance remains unverified and has the blockers below.** No deployment, production/shared database change, migration application, account recreation, real payment, provider API operation, commit or push was performed as part of the transition. No new dependency was installed.

## Architecture inspected

- Express mounts versioned domain APIs in `backend/src/app/app.ts`. Supabase bearer verification establishes `req.user`; organization membership/ownership and role middleware authorize tenant and administrative operations separately.
- Consumer routes use `requireActiveEntitlement`, backed by `EntitlementService`. Legacy tier/feature-usage middleware also exists in `backend/src/middleware/billing.ts`.
- `BillingService`, `SubscriptionRepository` and `RazorpayProvider` implement the retained Phase 15 checkout, signed callbacks, paid invoice coverage, reconciliation and reversal handling. `ConsumerReversalService` and the Phase 15 migrations were preserved.
- React uses Supabase Auth, React Query, protected member routes, the existing design system and `/api/v1/billing/status`. The established `/v3/*` URLs remain in place; no duplicate product components or route families were introduced.
- Workout, nutrition, progress, profile, AI conversation, provider-interface, tool registry and rate-limit implementations were inspected. Existing RLS source was inspected in the canonical migrations directory; this does not establish the policies currently applied to the shared database.

## MVP access architecture

`backend/src/config/productMode.ts` defines a Zod-validated, server-only `STRIVA_PRODUCT_MODE`:

| Server configuration | Consumer behavior |
| --- | --- |
| Missing or `mvp_free` | Authenticated consumer fitness access, independent of billing history |
| `subscription` | Retained subscription/trial evaluation and billing implementation |
| Any other value | Configuration validation fails |

Both environment examples document `STRIVA_PRODUCT_MODE=mvp_free`. Actual `.env` files and the existing Supabase project configuration were left unchanged. There is no frontend mode variable, browser role override or request-header mode selector.

`EntitlementService` first rejects missing identity, then returns `{ state: 'MVP_FREE', hasAccess: true, tier: 'free', reason: 'AUTHENTICATED_MVP_ACCESS' }` in free mode. It does not query subscription tables, write records, extend a trial or reconcile billing. The existing entitlement middleware still requires a verified user and bearer token. Core consumer routes continue to use that same centralized service.

`GET /api/v1/billing/status` exposes the server mode and `consumerBillingEnabled: false`. In free mode it returns no commercial expiry and does not access billing storage. `subscription: null` and `hasVerifiedPaidAccess: false` describe this free access response; they do not delete or characterize historical subscriptions. Invoice history remains available through the separate authenticated invoice endpoint.

Free mode does not assign roles, organization membership, ownership or tenant IDs. Existing platform and organization authorization continues independently. Existing code recognizes Platform Super Admin, organization roles and Member; a distinct Platform Admin role is not currently modeled in the canonical RBAC union. No new privileges were invented for that label.

## Backend changes

- Added product-mode validation, a stable disabled-billing error, and shared MVP operational limits.
- Centralized free access in `EntitlementService` and added free status serialization in `BillingService`.
- Updated legacy consumer tier gates to permit authenticated free feature access while retaining authentication and usage-limit checks. No administrator or tenant gate was bypassed.
- Disabled consumer billing at both HTTP and service boundaries. This also prevents an internal checkout/verification/reconciliation caller from bypassing the route guard.
- Retained the existing AI minute and failure guards. Added 100 accepted consumer AI runtime requests per rolling 24 hours per user in free mode; the consumer chat and agent aliases share one runtime. Organization-advisor runtimes retain their existing independent behavior.
- No schema, migration runner, DDL, provider interface or historical billing calculation was replaced.

The AI counters are in memory per process. Restarting a process resets them, and multiple replicas do not share the budget. `ai_plans_monthly` remains an existing feature-usage setting; chat does not provide a separate atomic monthly plan counter. These limits must not be presented as a durable distributed quota.

## Frontend changes

- Added email/password registration and existing-account login, confirmation messaging, password-reset requests and password update UI alongside Google OAuth.
- Removed trial/purchase messaging from the active login and landing experience; changed page/social metadata to free fitness access.
- Added a canonical `ConsumerBillingRoute` that resolves authenticated server status before mounting pricing, membership, consumer billing or checkout callback pages. Free users return to the dashboard; status failures show a retryable error. Legacy pages stay in the repository for future reviewed reactivation.
- Hid consumer billing navigation in the sidebar, profile menu, command palette, profile settings and older dashboard header unless the server explicitly enables billing. Organization billing navigation was retained.
- `MVP_FREE` does not render trial countdowns, expiry labels, inline trial reminders or payment warnings. Entitlement failures render an access-loading error rather than an inaccurate expired-trial prompt.
- Auth state updates no longer query Supabase tables inside the Auth callback. Sign-out and account changes clear React Query data, and sign-out no longer preserves a demo identity. User-editable metadata is no longer used to select the displayed role. Backend authorization remains authoritative.
- Removed automatic demo data reset from login. Signing in no longer triggers that destructive convenience action.
- Preserved the current visual system and feature navigation. Inspected desktop dashboard and 390px mobile login/nutrition screenshots in the evidence folder.

## Payment functionality disabled

In free mode, these routes return HTTP 410 / `CONSUMER_BILLING_DISABLED` before storage/provider side effects:

| Endpoint | Result |
| --- | --- |
| `POST /api/v1/billing/checkout` | Disabled |
| `POST /api/v1/billing/razorpay/checkout` | Disabled |
| `POST /api/v1/billing/razorpay/verify` | Old checkout callback rejected |
| `DELETE /api/v1/billing/subscription` | Automatic consumer subscription mutation disabled |
| `POST /api/v1/billing/webhook/razorpay` | Consumer event processing rejected, including previously signed events |

The deprecated unsigned webhook remains HTTP 410. Consumer reconciliation application is disabled. Read-only reconciliation code, historical invoice reads, admin metrics and authorized reversal review tools remain available. Organization billing routes retain their existing separate authorization; consumer free access does not enable them.

No historical subscription was automatically reconciled or canceled. Existing Razorpay-side recurring subscriptions, if any, are not stopped by application checkout guards. Their renewal/cancellation treatment requires a separate owner review before a public free launch. Consumer webhook rejection also suspends automatic recording of subsequent provider events through that endpoint; existing records remain intact.

## Database preservation evidence

`phase16a-evidence/preservation-baseline.json` records SHA-256 hashes for all 36 existing migration files plus the two existing `.env` files before editing. The final `preservation-verification.json` confirms **38/38 unchanged**, with no missing file and no Phase 16 migration.

`working-tree-before.txt` captures the substantial pre-existing tracked and untracked work, including all four Phase 15 migration files. No reset, checkout, clean, history deletion, legacy-file deletion, migration application or database initialization was performed. This is filesystem preservation evidence, not a row-count audit of the shared database; no live database contents were fetched or modified for this transition.

The existing signup trigger source may still provision historical trial rows. Free-mode access ignores those rows. Altering that trigger is unnecessary for this application transition and was deliberately avoided.

## Authentication results

The browser regression uses a separate build with loopback Supabase configuration, fixture users/tokens and a local fixture API. Browser network interception rejects external HTTP requests. No real account was registered, authenticated, reset or charged by these tests.

| Flow | Local browser result | Verification boundary |
| --- | --- | --- |
| New email registration | Passed; enters free dashboard | Fixture Auth; real signup/email delivery settings unverified |
| Existing email login | Passed | Fixture Auth |
| Google OAuth and callback | Passed | Local authorization redirect/session fixture; real Google consent unverified |
| Refresh/session persistence | Passed | Actual browser local storage with fixture session |
| Explicit logout and login again | Passed; session cleared | Fixture Auth |
| Password reset request and update | Passed | Fixture email endpoint; email delivery/link allowlist unverified |
| Retired pricing/membership/checkout routes | Passed; dashboard, zero checkout/verify calls | Actual frontend with fixture server mode |

Real Supabase public signup, provider enablement, email confirmation/delivery, redirect allowlists and existing-account behavior must be checked in an authorized non-production workflow. No dashboard configuration was changed to enable these remotely.

## Core feature verification

| Area | Existing implementation and local evidence | Incomplete or unverified |
| --- | --- | --- |
| TRINETRA | Authenticated routes, scoped conversations, registered tools, provider interface, context/preferences and real provider usage accounting exist. Browser renders a fixture coaching stream; unit/security suites pass. | No real Groq completion or existing-database conversation round trip. AI controller currently tolerates some failed conversation create/history/append results, so guaranteed message persistence is not established. Some existing goal/recovery tools still query the database directly rather than delegating entirely to domain services. |
| Fitness profile | Goals, biometrics and preferences API/UI retained. API fixture tests save a goal and reload the same profile UUID. Browser profile renders. | Real signup-trigger provisioning and shared-database profile writes unverified. Profile has pre-existing default biometrics and some settings controls are placeholders. |
| Exercise/workout | Library, personal plans, execution, sets, completion and history APIs retained. Cross-user session/plan/set protections pass in both modes. Workout route renders without payment gating. | Full create-plan → execution → sets → completion → reload browser workflow remains unverified. `WorkoutLayout` still supplies a default exercise list; the page passes plan titles without wiring persisted plan exercises into that list. UI workflow position/timer/set state is not fully restored on refresh. |
| Nutrition | Meal creation/reload and cross-user update denial pass through the real API stack with fixture storage; actual browser meal form saves and reloads a fixture meal. | No distinct persistent diet-plan workflow was established. Existing nutrition score (88) and targets are fixed presentation values rather than personalized computed metrics. |
| Water | API fixture writes and summary reload pass; browser water action reaches fixture API. | Existing `getWaterLogs` accepts a date but does not filter by it; older days can enter a daily summary. Existing hydration read failure can degrade to zero rather than showing missing telemetry. |
| Progress/activity | Statistics/history/achievement routes and ownership controls retained; browser progress route renders free. | The current progress layout supplies only one lifetime-volume point to its trend chart; it does not establish a weekly history series. Some daily goals/activity and historical UI details remain incomplete. No real historical data round trip was attempted. |

No existing module was rebuilt to conceal these gaps. Fixture persistence verifies request/UI wiring, not the current shared schema or durable production storage.

## Security verification

- Unauthenticated and invalid-token requests remain HTTP 401 at consumer entry points.
- No-subscription, expired-trial, expired-subscription, canceled, historically paid and no-payment consumers receive the same free entitlement without billing reads/writes.
- Forged editable admin metadata, body roles and mode headers do not grant platform access. An unassigned consumer's organization selection is denied. Existing membership/ownership logic remains in control.
- Cross-user workout sessions, state transitions, completion, set logging, plan mutation and nutrition mutation tests run in **both** subscription and free modes and pass.
- Free writes retain Zod validation. Negative water amounts and empty AI messages are rejected.
- Disabled payment endpoints and direct service calls reject before fixture storage/provider effects; browser callback navigation initiates no payment operation.
- Existing API rate limiting, AI prompt/failure protection and real usage accounting were retained. New daily AI cap tests cover exhaustion, another user's independent budget and window reset.
- Source RLS for workout/nutrition data and Phase 15 advisor/financial authorization remains present and byte-for-byte unchanged. PostgreSQL/Data API enforcement on the existing Supabase project is **not verified** by mocked route tests.
- Final production-bundle scan checked 63 text assets against six configured private values and decoded JWT roles: **zero configured private-value matches and zero service-role JWTs**. Values were not printed. This is a targeted check, not a complete secret audit.

## Test results

| Check | Final result | Evidence |
| --- | --- | --- |
| `npm.cmd --workspace backend test -- tests/unit tests/security --reporter=dot` | **839 passed, 51 files** | `phase16a-evidence/unit-security-tests.txt` |
| Focused Phase 16A + both-mode isolation + frontend route/copy regression | **70 passed, 3 files** | `phase16a-evidence/phase16a-focused-tests.txt` |
| Full backend test command including integration | **839 passed, 105 skipped; 7 suite setup failures** | `phase16a-evidence/backend-tests.txt` |
| PostgreSQL integration | Unavailable: seven existing suites cannot connect to `127.0.0.1:5433`; dedicated Phase 15 suites have no configured disposable target | Same full test log. No new database was created and no migration was applied. |
| Backend TypeScript | Passed | `phase16a-evidence/backend-typecheck.txt`; also final backend production build |
| Root/frontend `npx.cmd tsc --noEmit` | Fails with **459 pre-existing diagnostics before and after**; zero added normalized diagnostics | Before/after typecheck logs and `typecheck-comparison.json` (344 distinct diagnostics after normalizing locations) |
| `npm.cmd run build` | **Passed**, frontend Vite build and backend TypeScript/alias build | `phase16a-evidence/production-build.txt` |
| Headless Chrome regression | **13 PASS checks**, including status outage/missing-mode rejection; desktop and 390px mobile evidence | `phase16a-evidence/browser-tests.txt`, PNG screenshots |
| Preservation and bundle checks | **Passed** | Preservation JSON and `browser-secret-scan.json` |
| Git whitespace check | Passed with CRLF-aware whitespace configuration | `phase16a-evidence/diff-check.txt` |

Historical billing tests explicitly use `subscription` mode via the test configuration so the retained Phase 15 behavior is still exercised. Phase 16A tests override it and test the missing-config free default. Cross-user tests execute both modes. Browser fixtures exist only under the test harness; production API clients gained no fallback data.

PowerShell's script policy requires `npm.cmd`/`npx.cmd` on this machine. esbuild initially could not resolve parent directories under the filesystem sandbox; the tests/build subsequently ran with the tool's approved local execution scope. No request to change the execution policy was made.

To reproduce browser checks, build a separate directory with `VITE_SUPABASE_URL=http://127.0.0.1:5197` and `VITE_SUPABASE_ANON_KEY=phase16a-browser-anon-fixture`, then run `backend/tests/integration/phase16a_mvp.browser.mjs` with the Chromium binary, fixture build directory, fresh temporary browser profile directory and evidence directory as arguments. The ordinary `dist` production build was not replaced by the fixture build.

## Remaining blockers and review decision

1. Real existing-project authentication, user-data persistence and direct Data API RLS isolation remain unverified. No production/shared changes are authorized in Phase 16A.
2. Complete workout plan/exercise wiring and state restoration, personalized nutrition metrics/diet-plan coverage, date-correct hydration and a real weekly progress series are existing product gaps. These prevent a claim that every listed fitness journey is fully finished.
3. AI persistence failure handling and the remaining direct-database goal/recovery tools need focused review against the domain-tool boundary. A real provider/error/usage-persistence round trip remains unverified.
4. Root TypeScript does not pass. Local PostgreSQL integration infrastructure is unavailable; source RLS cannot substitute for real policy tests.
5. Durable/multi-instance AI quota enforcement and provider-side historical recurring subscription treatment require operational decisions before public launch. No automatic cancellation or event replay was performed.
6. A distinct Platform Admin role is not part of existing canonical RBAC. If that is an intended supported role, its permissions need an explicit definition; free mode does not grant it administrator privileges.

The payment/trial access dependency is removed locally. The stronger final criterion of a fully verified usable public MVP is **not yet demonstrated**. Stop at Phase 16A for review; do not deploy or apply migrations from this report.

## Future subscription reactivation plan

1. Review and approve the product decision, consumer plan contracts and treatment of previously active subscriptions. Review provider events accumulated while consumer callbacks were disabled; do not blindly replay or reconcile them.
2. Verify all existing Phase 15 authorization, integrity, reversal and provider-binding migrations against an explicitly authorized isolated target. Any future schema change must be additive, forward-only, canonical and separately reviewed before application.
3. Restore reviewed commercial copy, public pricing behavior and any deliberately retired navigation. The retained server-status gates and pages support billing, but static free landing/login copy must also be reviewed before a commercial release.
4. Explicitly set server `STRIVA_PRODUCT_MODE=subscription` only in the approved target. Keep identity verification, independent RBAC/RLS, verified paid invoice coverage and constant-time HMAC checks intact. Do not derive access from browser metadata or checkout query strings.
5. Run no-subscription/trial/paid/canceled/reversal tests, cross-user/tenant tests, real PostgreSQL integration, non-production Razorpay validation and full consumer/browser persistence journeys. Obtain separate approval for deployment and any external subscription operation.
