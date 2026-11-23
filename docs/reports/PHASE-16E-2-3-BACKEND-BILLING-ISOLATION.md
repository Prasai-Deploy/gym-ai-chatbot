# STRIVA V2 Phase 16E-2 and 16E-3 — Backend entitlement and consumer billing isolation

20 November 2026, Asia/Calcutta

## Executive verdict

The local implementation is complete. In `mvp_free`, authenticated core requests pass the entitlement guard without constructing a billing client or fetching subscription state. Consumer payment mutations return an explicit retirement error. Past Payments still reads the authenticated account’s invoices. Organization checkout, invoices, signed webhook aliases and billing authorization retain their own routes. Release readiness still depends on native database and provider verification under separate authorization.

The Phase 16E-0 audit and Phase 16E-1 completion were available in the conversation. No matching E-0 or E-1 report file was present in `docs/reports`. The implementation uses their findings, the current frontend changes and the Phase 16A product-mode and Phase 16C release-readiness reports.

## Consumer access before and after

Phase 16A already bypassed subscription storage reads in free mode. The mounted entitlement middleware still constructed a JWT-scoped subscription repository and looked up a role before reaching that decision. The middleware now checks for a verified user ID and bearer token, attaches the same `MVP_FREE` decision, and passes the request to the domain route before role resolution or repository construction. A server configured explicitly for `subscription` still uses the existing paid entitlement evaluation.

The affected mounts are `workout/routes.ts` for library, plans, today and sessions, `nutrition/routes.ts` for targets, meals, history and water, `progress/routes.ts` for statistics, snapshots, history and achievements, and `ai/routes.ts` for chat, agent, conversations and usage analytics. The dashboard composes these real domain reads with authenticated identity data. Profile, preferences and settings already required authentication directly. The TRINETRA tool registry delegates to the domain services using the established user context. Existing errors propagate from domain handlers and there is no dependency on an HTTP billing-status request.

Missing, trialing, active, expired, canceled, past-due and refunded subscription states all receive the same free response. Missing Razorpay settings and subscription storage failure do not prevent core access. Authentication, resource ownership, organization membership resolution, RBAC and server-only product-mode selection still apply. Neither `requireSubscription` nor `checkFeatureLimit` has a mounted caller in the current backend. Their legacy implementations were retained.

## HTTP and operator contracts

All HTTP paths below are relative to `/api/v1`.

| Contract | Free MVP behavior |
| --- | --- |
| `GET /billing/status` | Authenticated, storage-independent compatibility response. Reports `MVP_FREE`, `consumerBillingEnabled: false` and `subscription: null`. Core routes do not depend on this response. |
| `GET /billing/invoices` | Read-only history. The controller uses the verified user ID and passes a bearer-scoped repository to a query constrained by `invoices.user_id`. There is no consumer mutation or invoice-by-ID route. A storage error stays an error. |
| `POST /billing/checkout`, `POST /billing/razorpay/checkout`, `POST /billing/razorpay/verify`, `DELETE /billing/subscription` | Bearer authentication first, then HTTP 410 with `success: false` and `CONSUMER_BILLING_DISABLED`. The response cannot be mistaken for a successful payment or cancellation. |
| `POST /billing/webhook/razorpay`, `POST /billing/webhook` | Consumer webhook processing returns the same 410 in free mode. In subscription mode the canonical route retains signed processing and the unsigned legacy alias remains deprecated. |
| `GET /billing/admin/metrics`, `GET /billing/admin/reversal-reviews`, `POST /billing/admin/reversal-reviews/decision` | Existing verified Platform Super Admin authorization. Listing reviews reads saved evidence. An authorized decision is an operator workflow. Dismissal records the decision locally, and recheck can retrieve provider evidence and apply a verified reversal. |
| Reconciliation | No mounted consumer endpoint. Both the command’s `--apply` path and `BillingService.reconcileSubscription` reject free mode before target/provider setup or financial work. The existing explicitly invoked operator dry-run can contact Razorpay and remains outside consumer routes. |

## Provider call paths and organization billing

The consumer router applies its product-mode guard after authentication on purchase routes and before the webhook controller on the consumer callback. The first operation in the retained `BillingService.createRazorpayCheckout`, `verifyRazorpayPayment`, `cancelSubscription`, `handleRazorpayWebhook` and `reconcileSubscription` paths is the same server-side check. Those methods guard plan resolution, subscription creation, verification or evidence fetches, cancel requests and event/reversal application. Legacy subscription-mode signature checks, provider identity binding, event replay protection and financial integrity code were preserved and their offline regression tests ran. `ConsumerReversalService` is reached through signed consumer event processing in subscription mode or the authorized review path described above.

Both `/organizations/current/billing` and `/billing/organization` mount `orgBillingRouter`. Its protected endpoints require verified authentication, server-resolved tenant context and owner or Platform Super Admin RBAC. Its webhook aliases are `/billing/webhook/razorpay/organization`, `/billing/webhook/organization`, `/billing/organization/webhook` and `/organizations/current/billing/webhook`. The consumer guard does not wrap them. The organization billing suite exercised raw JSON with meaningful whitespace at each alias in free mode, rejected a forged signature, and covered replay, authorization and tenant boundaries. The configured checkout test required HTTP 200, the expected order and server-derived amount, with an in-process provider response.

`OwnerBillingPage` imports `loadOrganizationCheckout` from `src/features/owner/services/razorpayCheckout.ts`. It waits for the SDK on an owner checkout action before creating an order. It has no dependency on consumer pricing or consumer status. Existing frontend tests covered SDK loading, retries, duplicate clicks and verification handoff. Organization controllers, payment configuration, invoices, notification code and raw-body handling were preserved.

## Organization membership and analytics

Owner member lists, detail and canonical member analytics now read organization membership status from `organization_members` in the selected tenant. An active membership remains active with an expired, canceled, trialing or absent consumer subscription. Existing active/inactive response buckets remain. Invited, suspended and other non-active membership rows map to the existing inactive bucket. Trial and plan fields remain as compatibility keys with false, null or zero values. There is no implied organization trial or plan. Canonical analytics no longer turns a legacy profile affiliation into an active membership or suppresses a membership query error as empty data.

The legacy executive/KPI/revenue report family still has subscription-derived financial, churn and plan calculations in `AnalyticsEngines.ts` and `AnalyticsRepository.ts`. There is no authoritative organization membership event history in these contracts for calculating past churn. These legacy reports were preserved. Their consumer financial proxies should not be interpreted as organization membership or B2B revenue. The canonical owner views and advisor member analytics use organization membership, and `/analytics/financials` uses B2B billing.

## Signup and Phase 16E-4

`phase_11_prelaunch_hardening.sql` replaces `public.handle_new_user()` with a hardened trigger function. It provisions `profiles`, `v2_fitness_profiles`, `user_preferences` and `member_settings`, then inserts a 14-day `pro` / `trialing` subscription for ordinary signups and a special free row for the demo. The trigger attachment on `auth.users` is defined in the earlier identity/trial migrations, including `phase_7b_trial_foundation.sql`. These files are unchanged.

The row can still be read by explicit subscription-mode entitlement/status, retained checkout and lifecycle operations, billing metrics, legacy reports and operator financial tooling. Free fitness access and canonical owner membership no longer need it. Phase 16E-4 requires a separately approved additive migration that replaces only the function body behavior for signup. Preserve idempotent identity, fitness, preferences and settings inserts, `RETURN NEW`, the trigger attachment, security-definer search path and grants. Remove the ordinary subscription insert. Confirm whether to keep the demo exception before changing it. Leave existing rows, references, payment history and RLS intact. Verify new Auth signups and service-role permissions on the authorized native target before rollout.

An authorized future operator workflow should inventory mandate status and next renewal dates, match provider references to retained internal records, review customer notice and treatment, record approved actions and reconcile the final evidence. Consumer webhook retirement stops this application path from processing new consumer events. Existing mandates may continue independently.

## Files changed

| Path | Purpose |
| --- | --- |
| `backend/src/middleware/entitlement.middleware.ts`, `backend/src/modules/billing/services/EntitlementService.ts` | Shared identity-only free decision ahead of paid-only setup. |
| `backend/src/modules/billing/controllers/BillingController.ts` | Free status compatibility read avoids constructing a scoped billing repository. |
| `backend/src/modules/billing/routes.ts` | Consistent free-mode 410 for the unsigned consumer webhook alias. |
| `backend/scripts/reconcile_consumer_subscription.ts` | Early apply guard before target checks, database import or credential validation. |
| `backend/src/modules/organization/organization.repository.ts`, `backend/src/modules/analytics/ownerAnalytics.service.ts` | Membership rows drive owner status and canonical counts. |
| `backend/tests/security/phase16a_mvp_product_mode.security.test.ts` | Subscription-state matrix, mounted core routes, retired operations, invoice ownership, privilege checks and quota failure. |
| `backend/tests/security/phase8d_member_management.security.test.ts`, `phase8g_owner_analytics.security.test.ts` in the same directory | Contrasting consumer subscription state and organization membership fixtures. |
| `backend/tests/security/phase8h_organization_billing.security.test.ts` | Alias, tenant, raw signature and successful offline checkout assertions in free mode. |
| `backend/tests/unit/landing_page_and_routing.unit.test.ts` | Replace the obsolete phase-16A purchase-screen mount assertion with the phase-16E-1 redirect contract. |
| `docs/STRIVA_V2_API_SPEC.md` and this report | Current access, history, retirement and quota contracts, with validation and residual work. |

## Validation and limits

Tests used installed packages. A disposable native-loader Vitest config copied the backend aliases and subscription-mode fixture default. Its env-file loading was off. A Node preload stubbed dotenv and rejected outbound fetch and all socket connections except loopback requests to locally bound test listeners. The child process used synthetic values. Database-bearing suites `consumer_ai_analytics_api`, `phase12a_routine_hardening`, `phase12b_analytics_persistence`, `phase9a_rls_recursion_fix` and all integration/browser suites were excluded. The temporary harness and compiler outputs were removed.

| Check and command | Baseline | Final |
| --- | --- | --- |
| Guarded backend `vitest run tests/unit tests/security --config <offline-config> --configLoader native --no-cache --reporter=dot --maxWorkers=4`, from `backend` | 755 passed, 1 failed, 48 files. The failure expected retired purchase screens to mount. | 778 passed across 48 files, including 42 Free MVP tests, 30 organization billing checks and the existing entitlement, authorization, RLS source, Razorpay replay and payment binding suites within the offline selection. |
| `node node_modules/typescript/bin/tsc -p backend/tsconfig.json --noEmit --pretty false` | Passed | Passed |
| Backend compile to temporary output, then `tsc-alias -p backend/tsconfig.json --outDir <same-output>` | Passed | Passed |
| `node node_modules/vitest/vitest.mjs run --config src/tests/vitest.config.ts --configLoader native --no-cache` | 42 passed in E-1 | 42 passed again |
| Frontend build | E-1 production build passed with synthetic config | No frontend source changes in this phase |
| `git -c core.safecrlf=false diff --check` | — | Passed |

The quota tests call the actual chat route and assert the `consume_consumer_ai_quota` RPC receives the verified user ID. Exhaustion returns 429 and a database failure returns 500. Neither reaches the provider. Native PostgreSQL concurrency, installed RLS policies, real workout persistence, live signup, Razorpay behavior and mobile browser rendering remain unverified. The Phase 16C organization payment-binding findings still require their own review. The E-3 fixture checks route separation and preservation of existing organization behavior.

## Repository and data preservation

Branch `main`. HEAD `89096a54d00ac1695896c294e6e4136c4a91731c` at start and finish. Expanded porcelain status started with 153 modified tracked files and 95 untracked files. It finishes with 154 modified tracked files and 96 untracked files, with nothing staged. The only new status entries are ` M backend/src/modules/analytics/ownerAnalytics.service.ts` and `?? docs/reports/PHASE-16E-2-3-BACKEND-BILLING-ISOLATION.md`. The other edits are within pre-existing status entries and listed above.

SHA-256 comparison of 1,204 existing tracked and nonignored files, excluding credentials and temporary output, found 13 intentional source/test/spec edits and 1,191 byte-identical files. All 37 canonical migration files were byte-identical, with zero missing files. No external HTTP or database connections, Supabase, Razorpay or Groq operations, migration application, staging or production changes, credential reads, commits, pushes or deployment occurred.
