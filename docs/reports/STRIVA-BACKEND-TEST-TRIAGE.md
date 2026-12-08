# STRIVA backend test triage

**Release gate: failed.** The working tree and the committed baseline reproduce the same 290 failing assertion identities. Some have a verified explanation. The unresolved cases still need current-contract evidence, particularly authorization, tenant isolation, attendance integrity and financial assertions.

## Matched local comparison

| Source on Node 22.23.5 | Test files | Passed | Failed assertions | Skipped | Setup errors |
| --- | ---: | ---: | ---: | ---: | --- |
| Current source | 53 | 596 | 290 | 0 | None |
| HEAD `319faf19d10108843773a1e6c5d4d670ae00f855` | 52 | 570 | 290 | 0 | DB-4L browser configuration import failed in Node |

Ran Vitest with `backend/vitest.config.ts` across `backend/tests/unit` and `backend/tests/security`, using the same Node and installed runner, synthetic environment values, loopback and isolated source snapshots. Compared 710 current-source inputs with the candidate snapshot and 640 baseline files with HEAD. Compared failures by file and full Vitest test name. The comparison found zero added and zero removed failing identities. The baseline-only DB-4L setup failure is a **TEST FIXTURE FAILURE**. Its Node test imported browser bootstrap without a mock, so it attempted a relative public-config fetch. All 13 DB-4L cases passed in the working tree. No test was suppressed or skipped. Database integration suites are outside this command.

The original 26 failures are a subset of the 290 and match case for case. The owner shell subset is TEST 1–10 and 12. The attendance subset is 1–4, 8–10, 12–16 and 18–20. Their result and classification appear in the tables below. [Earlier test evidence](STRIVA-V2-TEST-EVIDENCE-REGISTER.md) · [Focused audit](STRIVA-FOCUSED-PRODUCTION-AUDIT.md)

## Classification and release handling

Each row has one primary disposition. Baseline parity is recorded separately for all 290. LEGACY BASELINE FAILURE identifies a known retirement status or a historical expectation that conflicts with current authorization or error behavior. An HTTP 410 observation does not verify the underlying security property. TEST FIXTURE FAILURE identifies a specific incompatible double, outdated assertion API or missing retired file. UNKNOWN keeps the test open where the available evidence establishes the symptom only.

| Primary category | Assertion count |
| --- | ---: |
| LEGACY BASELINE FAILURE | 167 |
| NEW REGRESSION | 0 |
| ENVIRONMENT FAILURE | 0 |
| TEST FIXTURE FAILURE | 15 |
| SECURITY FAILURE | 0 |
| DATA-INTEGRITY FAILURE | 0 |
| UNKNOWN | 108 |

No verified new regression, current environment failure, or current security/data-integrity defect was isolated by this comparison. Reclassify an UNKNOWN case as SECURITY FAILURE or DATA-INTEGRITY FAILURE if a representative active route or isolated database fixture confirms the behavior. A security-relevant unresolved failure remains a release gate even when it is present in HEAD.

### Evidence behind the assigned categories

- The Express root mounts retired consumer, billing, AI and wearable responses before active domain routes. Review any HTTP 410 against the exact contract and retain tests for protections on live endpoints. The webhook test expecting `ENDPOINT_DEPRECATED` covers a path that now emits `BILLING_RETIRED`. [Active app routes](../../backend/src/app/app.ts)
- The current attendance desk and organization notification routes apply verified tenant resolution and owner/scoped-platform roles. The Manager, Front Desk and Trainer expectations marked legacy conflict with that contract. [Desk routes](../../backend/src/modules/attendance/attendance.routes.ts) · [Notification routes](../../backend/src/modules/notification/notification.routes.ts)
- The owner-shell mock lacks the paginated query shape. The Phase 4 mock returns a Promise directly from `eq()` where authorization expects chainable `order().range()`. For these groups, the old setup cannot exercise the requested current behavior. The DB config assertion uses the old `errors` property despite successful rejection of invalid protocol input. [Authorization repository](../../backend/src/modules/organization/organization.repository.ts) · [Tenant fixture](../../backend/tests/security/phase4_tenant_auth.security.test.ts) · [Config tests](../../backend/tests/security/database_config.security.test.ts)

### Closure priority

1. Re-run tenant scope, current owner and trainer authorization, assignment revocation, redaction, notification recipient state and concurrent attendance with representative active fixtures. Require explicit positive and negative evidence.
2. Re-run financial and history invariants against isolated PostgreSQL and approved synthetic staging after review. Keep hosted schema/grants and application release validation as separate gates.
3. For verified fixture or retired-assertion changes, preserve the current equivalent contract in active tests before editing historical expectations. Repeat the broad suite and record exact case dispositions. [Phase 0 closure plan](STRIVA-PHASE-0-CLOSURE-PLAN.md)

## Failed case register

The case number is the one-based ordinal in that file’s Vitest assertions from the matched run. Status pairs show actual / expected. Every listed case also failed on HEAD. The labels retain the source test titles where safe.

### admin_auth.security.test.ts

[Suite source](../../backend/tests/security/admin_auth.security.test.ts)

| Case | Test | Classification | Result | Evidence |
| ---: | --- | --- | --- | --- |
| 5 | 5. Gym Manager role → Allowed according to RBAC policy | UNKNOWN | Assertion | Assertion mismatch. Compare the current contract and fixture |

### cross_user_isolation.security.test.ts

[Suite source](../../backend/tests/security/cross_user_isolation.security.test.ts)

| Case | Test | Classification | Result | Evidence |
| ---: | --- | --- | --- | --- |
| 1 | prevents Member B from viewing Member A workout session (403 Forbidden) | LEGACY BASELINE FAILURE | 410 / 403 | HTTP 410 differs from the historical expectation |
| 2 | allows Member A to view their own workout session (200 OK) | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 3 | prevents Member B from transitioning Member A session state (403 Forbidden) | LEGACY BASELINE FAILURE | 410 / 403 | HTTP 410 differs from the historical expectation |
| 4 | prevents Member B from completing Member A session (403 Forbidden) | LEGACY BASELINE FAILURE | 410 / 403 | HTTP 410 differs from the historical expectation |
| 5 | prevents Member B from logging sets into Member A session (403 Forbidden) | LEGACY BASELINE FAILURE | 410 / 403 | HTTP 410 differs from the historical expectation |
| 6 | pauses legacy exercise set edits before accessing the set | LEGACY BASELINE FAILURE | 410 / 503 | HTTP 410 differs from the historical expectation |
| 7 | prevents Member B from updating Member A workout plan (404/403 Scoped) | LEGACY BASELINE FAILURE | 410 / 404 | HTTP 410 differs from the historical expectation |
| 8 | prevents Member B from updating Member A meal log (404 Scoped) | LEGACY BASELINE FAILURE | 410 / 404 | HTTP 410 differs from the historical expectation |
| 9 | forbids normal members from calling demo reset endpoint (403 Forbidden) | LEGACY BASELINE FAILURE | 410 / 403 | HTTP 410 differs from the historical expectation |
| 10 | rejects access when Member A requests foreign tenant org header (403 Forbidden) | UNKNOWN | 500 / 403 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 11 | prevents Member B from viewing Member A workout session (403 Forbidden) | LEGACY BASELINE FAILURE | 410 / 403 | HTTP 410 differs from the historical expectation |
| 12 | allows Member A to view their own workout session (200 OK) | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 13 | prevents Member B from transitioning Member A session state (403 Forbidden) | LEGACY BASELINE FAILURE | 410 / 403 | HTTP 410 differs from the historical expectation |
| 14 | prevents Member B from completing Member A session (403 Forbidden) | LEGACY BASELINE FAILURE | 410 / 403 | HTTP 410 differs from the historical expectation |
| 15 | prevents Member B from logging sets into Member A session (403 Forbidden) | LEGACY BASELINE FAILURE | 410 / 403 | HTTP 410 differs from the historical expectation |
| 16 | pauses legacy exercise set edits before accessing the set | LEGACY BASELINE FAILURE | 410 / 503 | HTTP 410 differs from the historical expectation |
| 17 | prevents Member B from updating Member A workout plan (404/403 Scoped) | LEGACY BASELINE FAILURE | 410 / 404 | HTTP 410 differs from the historical expectation |
| 18 | prevents Member B from updating Member A meal log (404 Scoped) | LEGACY BASELINE FAILURE | 410 / 404 | HTTP 410 differs from the historical expectation |
| 19 | forbids normal members from calling demo reset endpoint (403 Forbidden) | LEGACY BASELINE FAILURE | 410 / 403 | HTTP 410 differs from the historical expectation |
| 20 | rejects access when Member A requests foreign tenant org header (403 Forbidden) | UNKNOWN | 500 / 403 | Unexpected 500 on historical fixture. Reproduce on current contract |

### database_config.security.test.ts

[Suite source](../../backend/tests/security/database_config.security.test.ts)

| Case | Test | Classification | Result | Evidence |
| ---: | --- | --- | --- | --- |
| 6 | TEST 6: Rejects non-PostgreSQL protocols (http, https, mysql, mongodb) | TEST FIXTURE FAILURE | Assertion | Current Zod rejects the URL but the assertion reads the old errors property |

### entitlement.security.test.ts

[Suite source](../../backend/tests/security/entitlement.security.test.ts)

| Case | Test | Classification | Result | Evidence |
| ---: | --- | --- | --- | --- |
| 13 | TEST 13: Protected feature route returns 403 SUBSCRIPTION_REQUIRED when expired | LEGACY BASELINE FAILURE | 410 / 403 | HTTP 410 differs from the historical expectation |
| 14 | TEST 14: Profile/account/billing routes are not accidentally gated | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 15 | TEST 15: TRINETRA expired user is denied server-side | LEGACY BASELINE FAILURE | 410 / 403 | HTTP 410 differs from the historical expectation |
| 17 | TEST 17: TRINETRA Demo User remains sandbox/read-only | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |

### global_trial_subscription_lifecycle.security.test.ts

[Suite source](../../backend/tests/security/global_trial_subscription_lifecycle.security.test.ts)

| Case | Test | Classification | Result | Evidence |
| ---: | --- | --- | --- | --- |
| 12 | 4.1 Active trial user can access billing status | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 13 | 4.2 Expired trial user retains full access to Profile, Settings, Preferences, and Billing endpoints | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |

### monetization_lifecycle.security.test.ts

[Suite source](../../backend/tests/security/monetization_lifecycle.security.test.ts)

| Case | Test | Classification | Result | Evidence |
| ---: | --- | --- | --- | --- |
| 5 | TEST 5: Expired user retains Profile access (fails open for account management) | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 6 | TEST 6: Expired user retains Billing status access | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 7 | TEST 7: Expired user cannot invoke TRINETRA (HTTP 403 SUBSCRIPTION_REQUIRED) | LEGACY BASELINE FAILURE | 410 / 403 | HTTP 410 differs from the historical expectation |
| 8 | TEST 8: Expired user cannot invoke Workout premium routes | LEGACY BASELINE FAILURE | 410 / 403 | HTTP 410 differs from the historical expectation |
| 9 | TEST 9: Expired user cannot invoke Nutrition daily routes | LEGACY BASELINE FAILURE | 410 / 403 | HTTP 410 differs from the historical expectation |
| 10 | TEST 10: Expired user cannot invoke Progress analytics routes | LEGACY BASELINE FAILURE | 410 / 403 | HTTP 410 differs from the historical expectation |
| 11 | TEST 15: Checkout success cannot locally activate membership without HMAC signature | LEGACY BASELINE FAILURE | 410 / 400 | HTTP 410 differs from the historical expectation |
| 17 | TEST 24: B2B billing remains strictly inaccessible to members (HTTP 403) | LEGACY BASELINE FAILURE | 410 / 403 | HTTP 410 differs from the historical expectation |
| 20 | TEST 27: TRINETRA is blocked after expiration (server-side gate) | LEGACY BASELINE FAILURE | 410 / 403 | HTTP 410 differs from the historical expectation |
| 21 | TEST 28: Profile changes reach canonical API | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 22 | TEST 29: Profile updates refresh relevant frontend state without stale caching | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |

### phase15a_authorization.security.test.ts

[Suite source](../../backend/tests/security/phase15a_authorization.security.test.ts)

| Case | Test | Classification | Result | Evidence |
| ---: | --- | --- | --- | --- |
| 1 | rejects member at platform billing metrics before the RPC | LEGACY BASELINE FAILURE | 410 / 403 | HTTP 410 differs from the historical expectation |
| 2 | rejects editable-platform at platform billing metrics before the RPC | LEGACY BASELINE FAILURE | 410 / 403 | HTTP 410 differs from the historical expectation |
| 3 | rejects top-level-platform at platform billing metrics before the RPC | LEGACY BASELINE FAILURE | 410 / 403 | HTTP 410 differs from the historical expectation |
| 4 | rejects legacy-membership-platform at platform billing metrics before the RPC | LEGACY BASELINE FAILURE | 410 / 403 | HTTP 410 differs from the historical expectation |
| 5 | rejects claimed-owner at platform billing metrics before the RPC | LEGACY BASELINE FAILURE | 410 / 403 | HTTP 410 differs from the historical expectation |
| 6 | rejects a forged JWT with a platform role in its payload | LEGACY BASELINE FAILURE | 410 / 401 | HTTP 410 differs from the historical expectation |
| 7 | ignores editable-platform when evaluating workout entitlement | LEGACY BASELINE FAILURE | 410 / 403 | HTTP 410 differs from the historical expectation |
| 8 | ignores editable-demo when evaluating workout entitlement | LEGACY BASELINE FAILURE | 410 / 403 | HTTP 410 differs from the historical expectation |
| 11 | blocks member and organization owner from post /api/v1/admin/assign-plan before any repository access | LEGACY BASELINE FAILURE | 410 / 403 | HTTP 410 differs from the historical expectation |
| 16 | preserves authenticated member workout history | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 17 | preserves personal workout plan writes with verified user ownership | LEGACY BASELINE FAILURE | 410 / 201 | HTTP 410 differs from the historical expectation |
| 18 | rejects a foreign organization on personal workout writes and a foreign plan on session start | LEGACY BASELINE FAILURE | 410 / 403 | HTTP 410 differs from the historical expectation |
| 19 | authorizes platform metrics using only the verified caller token and aggregate RPC | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 20 | allows a direct owner to read organization financials but denies platform metrics | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 21 | allows a membership-based owner to use the financials alias for the assigned organization | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 22 | rejects an unauthorized organization selector from x-organization-id | LEGACY BASELINE FAILURE | 410 / 403 | HTTP 410 differs from the historical expectation |
| 23 | rejects an unauthorized organization selector from query | LEGACY BASELINE FAILURE | 410 / 403 | HTTP 410 differs from the historical expectation |
| 24 | rejects an unauthorized organization selector from body | LEGACY BASELINE FAILURE | 410 / 403 | HTTP 410 differs from the historical expectation |
| 26 | rejects an unauthorized organization selector from conflict | LEGACY BASELINE FAILURE | 410 / 403 | HTTP 410 differs from the historical expectation |
| 27 | rejects unassigned, suspended and forged tenant roles on owner and advisor routes | LEGACY BASELINE FAILURE | 410 / 403 | HTTP 410 differs from the historical expectation |
| 29 | fails closed when membership lookup fails | LEGACY BASELINE FAILURE | 410 / 403 | HTTP 410 differs from the historical expectation |
| 30 | filters invoice IDs and advisor conversation access by the verified tenant | LEGACY BASELINE FAILURE | 410 / 404 | HTTP 410 differs from the historical expectation |

### phase15b_consumer_billing.security.test.ts

[Suite source](../../backend/tests/security/phase15b_consumer_billing.security.test.ts)

| Case | Test | Classification | Result | Evidence |
| ---: | --- | --- | --- | --- |
| 1 | uses the verified bearer on status and invoices and fails safely on denied reads | UNKNOWN | Assertion | Assertion mismatch. Compare the current contract and fixture |
| 2 | binds monthly pricing, cadence, ownership and captured payment | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 3 | binds yearly pricing, cadence, ownership and captured payment | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 4 | allows an expired trial account to open checkout without resetting its trial | UNKNOWN | Assertion | Assertion mismatch. Compare the current contract and fixture |
| 5 | recovers a provider-created subscription after the initial database binding fails | LEGACY BASELINE FAILURE | 410 / 500 | HTTP 410 differs from the historical expectation |
| 6 | reuses an open checkout and blocks a second plan or subscription for that account | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 7 | normalizes legacy elite checkout requests to the canonical Pro plan and entitlement | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 8 | rejects a correctly signed callback on another account before requesting payment evidence | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 9 | rejects forged interval, tier and signature before activation | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 10 | rejects correctly signed checkout with mismatched provider plan | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 11 | rejects correctly signed checkout with mismatched provider amount | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 12 | rejects correctly signed checkout with mismatched provider currency | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 13 | rejects correctly signed checkout with mismatched provider wrong subscription | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 14 | rejects correctly signed checkout with mismatched provider authorized only | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 15 | replays the same verified callback without a second invoice or paid period extension | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 16 | fails closed on missing or mismatched plan configuration and on live keys in test mode | LEGACY BASELINE FAILURE | 410 / 503 | HTTP 410 differs from the historical expectation |
| 17 | rejects unsigned, tampered, or missing-event-ID webhooks before persistence | LEGACY BASELINE FAILURE | 410 / 400 | HTTP 410 differs from the historical expectation |
| 18 | processes a recurring charge and retries an event after its database update fails | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 19 | serializes duplicate webhook requests and rejects a delivery ID reused with different content | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 20 | reconciles a legacy paid subscription from provider evidence for its stored account only | UNKNOWN | Assertion | Shape mismatch. Identify caller and current contract |
| 21 | records a mandate without payment and never activates an unrelated payment-only event | UNKNOWN | Assertion | Shape mismatch. Identify caller and current contract |
| 22 | uses provider lifecycle for failure, halt, pause, resume, cancellation and expiration | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 23 | denies fabricated future paid periods at the status endpoint and premium workout route | UNKNOWN | Assertion | Shape mismatch. Identify caller and current contract |
| 24 | stores refund.processed as review required with signed payment linkage and no entitlement mutation | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 25 | stores payment.dispute.created as review required with signed payment linkage and no entitlement mutation | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 26 | stores payment.dispute.won as review required with signed payment linkage and no entitlement mutation | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 27 | stores payment.dispute.lost as review required with signed payment linkage and no entitlement mutation | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |

### phase16a_mvp_product_mode.security.test.ts

[Suite source](../../backend/tests/security/phase16a_mvp_product_mode.security.test.ts)

| Case | Test | Classification | Result | Evidence |
| ---: | --- | --- | --- | --- |
| 10 | returns free status during billing storage failure without representing it as paid access | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 11 | serves /identity/me while billing storage is unavailable | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 12 | serves /identity/profile/preferences while billing storage is unavailable | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 13 | serves /identity/profile/settings while billing storage is unavailable | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 14 | serves /workouts/plans while billing storage is unavailable | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 15 | serves /workouts/today while billing storage is unavailable | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 16 | serves /nutrition/history while billing storage is unavailable | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 17 | serves /nutrition/water while billing storage is unavailable | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 18 | serves /progress/statistics while billing storage is unavailable | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 19 | serves /progress/history while billing storage is unavailable | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 20 | serves /ai/conversations while billing storage is unavailable | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 21 | starts an authenticated workout session during a billing outage | LEGACY BASELINE FAILURE | 410 / 201 | HTTP 410 differs from the historical expectation |
| 22 | requires verified authentication at /api/v1/billing/status | LEGACY BASELINE FAILURE | 410 / 401 | HTTP 410 differs from the historical expectation |
| 23 | requires verified authentication at /api/v1/workouts/plans | LEGACY BASELINE FAILURE | 410 / 401 | HTTP 410 differs from the historical expectation |
| 24 | requires verified authentication at /api/v1/nutrition/daily | LEGACY BASELINE FAILURE | 410 / 401 | HTTP 410 differs from the historical expectation |
| 25 | requires verified authentication at /api/v1/progress/statistics | LEGACY BASELINE FAILURE | 410 / 401 | HTTP 410 differs from the historical expectation |
| 26 | requires verified authentication at /api/v1/ai/conversations | LEGACY BASELINE FAILURE | 410 / 401 | HTTP 410 differs from the historical expectation |
| 27 | rejects disabled consumer billing endpoint /api/v1/billing/checkout before storage/provider side effects | UNKNOWN | Assertion | Assertion mismatch. Compare the current contract and fixture |
| 28 | rejects disabled consumer billing endpoint /api/v1/billing/razorpay/checkout before storage/provider side effects | UNKNOWN | Assertion | Assertion mismatch. Compare the current contract and fixture |
| 29 | rejects disabled consumer billing endpoint /api/v1/billing/razorpay/verify before storage/provider side effects | UNKNOWN | Assertion | Assertion mismatch. Compare the current contract and fixture |
| 30 | rejects disabled consumer billing endpoint /api/v1/billing/webhook/razorpay before storage/provider side effects | UNKNOWN | Assertion | Assertion mismatch. Compare the current contract and fixture |
| 31 | rejects disabled consumer billing endpoint /api/v1/billing/webhook before storage/provider side effects | UNKNOWN | Assertion | Assertion mismatch. Compare the current contract and fixture |
| 32 | requires authentication for retired cancellation and blocks it before billing work | LEGACY BASELINE FAILURE | 410 / 401 | HTTP 410 differs from the historical expectation |
| 34 | returns only authenticated invoice history and exposes no consumer invoice write or ID lookup | LEGACY BASELINE FAILURE | 410 / 401 | HTTP 410 differs from the historical expectation |
| 36 | keeps platform administration protected from browser metadata and free access | LEGACY BASELINE FAILURE | 410 / 403 | HTTP 410 differs from the historical expectation |
| 37 | fails closed before AI provider use when the durable quota returns 429 | LEGACY BASELINE FAILURE | 410 / 429 | HTTP 410 differs from the historical expectation |
| 38 | fails closed before AI provider use when the durable quota returns 500 | LEGACY BASELINE FAILURE | 410 / 500 | HTTP 410 differs from the historical expectation |
| 39 | preserves authenticated profile UUID, fitness and preferences across requests | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 40 | logs and reloads meals and water while denying cross-user meal updates | LEGACY BASELINE FAILURE | 410 / 201 | HTTP 410 differs from the historical expectation |
| 41 | retains Zod validation for free consumer writes | LEGACY BASELINE FAILURE | 410 / 400 | HTTP 410 differs from the historical expectation |

### phase4_tenant_auth.security.test.ts

[Suite source](../../backend/tests/security/phase4_tenant_auth.security.test.ts)

| Case | Test | Classification | Result | Evidence |
| ---: | --- | --- | --- | --- |
| 4 | resolves valid user organization membership from database | UNKNOWN | Assertion | Assertion mismatch. Compare the current contract and fixture |
| 5 | fails closed (403 Forbidden) when user attempts to access an unassigned organization via spoofed x-organization-id header | TEST FIXTURE FAILURE | Assertion | Mock resolves at eq() before current order/range calls |
| 6 | fails closed (403 Forbidden) when user attempts to spoof organization_id in request body | TEST FIXTURE FAILURE | Assertion | Mock resolves at eq() before current order/range calls |
| 7 | never assigns hardcoded fallback organization UUID 00000000-0000-0000-0000-000000000001 | TEST FIXTURE FAILURE | Assertion | Mock resolves at eq() before current order/range calls |

### phase5_domain_apis.security.test.ts

[Suite source](../../backend/tests/security/phase5_domain_apis.security.test.ts)

| Case | Test | Classification | Result | Evidence |
| ---: | --- | --- | --- | --- |
| 1 | requires JWT authentication for GET /api/v1/identity/profile (401) | LEGACY BASELINE FAILURE | 410 / 401 | HTTP 410 differs from the historical expectation |
| 2 | returns authenticated profile for valid JWT | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 3 | returns member settings via /api/v1/identity/profile/settings | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 5 | lists organizations for authenticated user | UNKNOWN | 403 / 200 | Status mismatch. Verify actor, tenant, route and fixture |
| 6 | lists exercises with JWT auth | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 7 | gets today workout context for member | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 8 | prevents unauthenticated workout session access | LEGACY BASELINE FAILURE | 410 / 401 | HTTP 410 differs from the historical expectation |
| 9 | starts workout session using v2_workout_sessions engine | LEGACY BASELINE FAILURE | 410 / 201 | HTTP 410 differs from the historical expectation |
| 10 | requires authentication for nutrition daily summary | LEGACY BASELINE FAILURE | 410 / 401 | HTTP 410 differs from the historical expectation |
| 11 | returns daily nutrition summary for authenticated member | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 12 | creates meal log with Zod validation | LEGACY BASELINE FAILURE | 410 / 201 | HTTP 410 differs from the historical expectation |
| 14 | logs water intake for authenticated user | LEGACY BASELINE FAILURE | 410 / 201 | HTTP 410 differs from the historical expectation |
| 15 | retrieves progress statistics for authenticated member | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 16 | retrieves user achievements for authenticated member | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 17 | retrieves member attendance history | UNKNOWN | 403 / 200 | Status mismatch. Verify actor, tenant, route and fixture |
| 18 | allows official demo user to call reset endpoint | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 19 | denies non-demo user from executing demo reset (403 Forbidden) | LEGACY BASELINE FAILURE | 410 / 403 | HTTP 410 differs from the historical expectation |

### phase8b_organization_staff.security.test.ts

[Suite source](../../backend/tests/security/phase8b_organization_staff.security.test.ts)

| Case | Test | Classification | Result | Evidence |
| ---: | --- | --- | --- | --- |
| 1 | TEST 1: Owner can access own organization (200 OK) | UNKNOWN | 500 / 200 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 2 | TEST 2: Owner cannot access another organization (403 Forbidden) | UNKNOWN | 500 / 403 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 3 | TEST 3: Manager cannot access another organization (403 Forbidden) | UNKNOWN | 500 / 403 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 4 | TEST 4: Member cannot access owner endpoints (403 Forbidden) | UNKNOWN | 500 / 403 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 5 | TEST 5: Front Desk cannot access financial analytics (403 Forbidden) | LEGACY BASELINE FAILURE | 410 / 403 | HTTP 410 differs from the historical expectation |
| 6 | TEST 6: Trainer cannot access financial analytics (403 Forbidden) | LEGACY BASELINE FAILURE | 410 / 403 | HTTP 410 differs from the historical expectation |
| 7 | TEST 7: Member cannot access financial analytics (403 Forbidden) | LEGACY BASELINE FAILURE | 410 / 403 | HTTP 410 differs from the historical expectation |
| 8 | TEST 8: Organization Owner can access allowed financial endpoint (200 OK) | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 9 | TEST 9: Manager can access allowed financial endpoint (200 OK) | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 10 | TEST 10: Platform Super Admin can access platform analytics (200 OK) | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 16 | TEST 16: Arbitrary target user attendance check-in is rejected if user not in org | UNKNOWN | Assertion | Assertion mismatch. Compare the current contract and fixture |
| 17 | TEST 17: Staff can check in eligible member in same organization | UNKNOWN | Assertion | Shape mismatch. Identify caller and current contract |
| 20 | TEST 20: Global admin metrics are not exposed to ordinary users (403 Forbidden) | UNKNOWN | 500 / 403 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 23 | TEST 23: x-organization-id spoofing remains blocked (403 Forbidden) | UNKNOWN | 500 / 403 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 24 | TEST 24: Consumer billing remains isolated from Gym Owner authorization | LEGACY BASELINE FAILURE | 410 / 403 | HTTP 410 differs from the historical expectation |

### phase8c_gym_owner_shell.security.test.ts

[Suite source](../../backend/tests/security/phase8c_gym_owner_shell.security.test.ts)

| Case | Test | Classification | Result | Evidence |
| ---: | --- | --- | --- | --- |
| 1 | TEST 1: Organization Owner can access /api/v1/organizations/current/overview (200 OK) | TEST FIXTURE FAILURE | 500 / 200 | Tenant mock lacks paginated authorization |
| 2 | TEST 2: Gym Manager can access /api/v1/organizations/current/overview (200 OK) | TEST FIXTURE FAILURE | 500 / 200 | Tenant mock lacks paginated authorization |
| 3 | TEST 3: Member cannot access /api/v1/organizations/current/overview (403 Forbidden) | TEST FIXTURE FAILURE | 500 / 403 | Tenant mock lacks paginated authorization |
| 4 | TEST 4: Trainer cannot access /api/v1/organizations/current/overview (403 Forbidden) | TEST FIXTURE FAILURE | 500 / 403 | Tenant mock lacks paginated authorization |
| 5 | TEST 5: Front Desk cannot access /api/v1/organizations/current/overview (403 Forbidden) | TEST FIXTURE FAILURE | 500 / 403 | Tenant mock lacks paginated authorization |
| 6 | TEST 6: Overview endpoint verifies tenant scope and does not execute unscoped global queries | TEST FIXTURE FAILURE | 500 / 200 | Tenant mock lacks paginated authorization |
| 7 | TEST 7: Metrics are dynamically computed from tenant database records (no hardcoded constants) | TEST FIXTURE FAILURE | 500 / 200 | Tenant mock lacks paginated authorization |
| 8 | TEST 8: Organization identity is dynamic and matches the database record | TEST FIXTURE FAILURE | 500 / 200 | Tenant mock lacks paginated authorization |
| 9 | TEST 9: Spoofed x-organization-id is rejected with 403 Forbidden | TEST FIXTURE FAILURE | 500 / 403 | Tenant mock lacks paginated authorization |
| 10 | TEST 10: 403 response contains clean structured error without server stack leaks | TEST FIXTURE FAILURE | 500 / 403 | Tenant mock lacks paginated authorization |
| 12 | TEST 12: Consumer billing status remains functional and isolated from Gym Owner authorization | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |

### phase8d_member_management.security.test.ts

[Suite source](../../backend/tests/security/phase8d_member_management.security.test.ts)

| Case | Test | Classification | Result | Evidence |
| ---: | --- | --- | --- | --- |
| 1 | TEST 1: Organization Owner can access /api/v1/organizations/current/members (200 OK) | UNKNOWN | 500 / 200 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 2 | TEST 2: Gym Manager can access /api/v1/organizations/current/members (200 OK) | UNKNOWN | 500 / 200 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 3 | TEST 3: Member cannot access /api/v1/organizations/current/members (403 Forbidden) | UNKNOWN | 500 / 403 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 4 | TEST 4: Trainer cannot access /api/v1/organizations/current/members (403 Forbidden) | UNKNOWN | 500 / 403 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 5 | TEST 5: Front Desk cannot access /api/v1/organizations/current/members (403 Forbidden) | UNKNOWN | 500 / 403 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 6 | TEST 6: Nutritionist cannot access /api/v1/organizations/current/members (403 Forbidden) | UNKNOWN | 500 / 403 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 8 | TEST 8: Cross-tenant member access is blocked (403 Forbidden) | UNKNOWN | 500 / 403 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 9 | TEST 9: Spoofed x-organization-id cannot bypass tenant middleware (403 Forbidden) | UNKNOWN | 500 / 403 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 11 | TEST 11: Member search returns matched members within the organization | UNKNOWN | 500 / 200 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 12 | TEST 11b: Non-matching search returns 0 items honestly | UNKNOWN | 500 / 200 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 13 | TEST 12: Pagination parameters limit results and provide accurate metadata | UNKNOWN | 500 / 200 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 14 | TEST 13: Owner can view member details for a member within the organization | UNKNOWN | 500 / 200 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 15 | TEST 14: Member detail does NOT leak passwords, tokens, AI memory, or billing secrets | UNKNOWN | 500 / 200 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 16 | TEST 15: Organization with zero members returns honest empty state without fake mock members | UNKNOWN | 500 / 200 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 17 | TEST 16: DB failure returns structured error and never silently falls back to mock data | UNKNOWN | 500 / 404 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 18 | TEST 17: Consumer billing status endpoint remains functional and isolated | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 19 | TEST 18: Existing Phase 8C overview dashboard endpoint remains fully functional | UNKNOWN | 500 / 200 | Unexpected 500 on historical fixture. Reproduce on current contract |

### phase8e_attendance_operations.security.test.ts

[Suite source](../../backend/tests/security/phase8e_attendance_operations.security.test.ts)

| Case | Test | Classification | Result | Evidence |
| ---: | --- | --- | --- | --- |
| 1 | 1. Owner can view attendance overview | UNKNOWN | 500 / 200 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 2 | 2. Manager can view attendance overview | LEGACY BASELINE FAILURE | 403 / 200 | Current owner/platform route denies the former role |
| 3 | 3. Front Desk can perform allowed check-in | LEGACY BASELINE FAILURE | 403 / 201 | Current owner/platform route denies the former role |
| 4 | 4. Trainer can perform allowed attendance actions | LEGACY BASELINE FAILURE | 403 / 200 | Current owner/platform route denies the former role |
| 8 | 8. Cross-tenant check-in rejected | UNKNOWN | Assertion | Assertion mismatch. Compare the current contract and fixture |
| 9 | 9. Spoofed x-organization-id rejected | UNKNOWN | Assertion | Assertion mismatch. Compare the current contract and fixture |
| 10 | 10. Arbitrary target user rejected when Member attempts to check in another user | UNKNOWN | Assertion | Assertion mismatch. Compare the current contract and fixture |
| 12 | 12. Duplicate active check-in rejected with 409 Conflict | UNKNOWN | 403 / 409 | Status mismatch. Verify actor, tenant, route and fixture |
| 13 | 13. Valid check-in succeeds | UNKNOWN | 500 / 201 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 14 | 14. Valid checkout succeeds | UNKNOWN | 403 / 200 | Status mismatch. Verify actor, tenant, route and fixture |
| 15 | 15. Checkout of another organization session rejected | UNKNOWN | Assertion | Assertion mismatch. Compare the current contract and fixture |
| 16 | 16. Checkout of nonexistent active session rejected | UNKNOWN | 403 / 404 | Status mismatch. Verify actor, tenant, route and fixture |
| 18 | 18. Search is organization scoped | UNKNOWN | 403 / 200 | Status mismatch. Verify actor, tenant, route and fixture |
| 19 | 19. Missing attendanceId during checkout rejected without fallback | UNKNOWN | 403 / 400 | Status mismatch. Verify actor, tenant, route and fixture |
| 20 | 20. Consumer billing remains unaffected by attendance operations | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |

### phase8f_trainer_management.security.test.ts

[Suite source](../../backend/tests/security/phase8f_trainer_management.security.test.ts)

| Case | Test | Classification | Result | Evidence |
| ---: | --- | --- | --- | --- |
| 1 | 1. Owner can view trainers | UNKNOWN | 500 / 200 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 2 | 2. Manager can view trainers | UNKNOWN | 500 / 200 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 3 | 3. Member cannot access Owner trainer management | UNKNOWN | 500 / 403 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 4 | 4. Front Desk cannot view trainer roster | UNKNOWN | 500 / 403 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 5 | 5. Trainer cannot inspect another trainer details | UNKNOWN | 500 / 403 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 6 | 6. Trainer can access permitted own assignment data | UNKNOWN | 500 / 200 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 8 | 8. Cross-tenant trainer lookup rejected | UNKNOWN | 500 / 404 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 9 | 9. Cross-tenant member lookup rejected during assignment | UNKNOWN | 500 / 403 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 10 | 10. Cross-tenant assignment rejected | UNKNOWN | 500 / 403 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 11 | 11. Unauthorized role assignment rejected | UNKNOWN | 500 / 403 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 12 | 12. Member cannot self-assign as trainer | UNKNOWN | 500 / 400 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 13 | 13. Owner can assign member to trainer | UNKNOWN | 500 / 201 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 14 | 14. Manager can assign member to trainer | UNKNOWN | 500 / 201 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 15 | 15. Duplicate active assignment rejected | UNKNOWN | 500 / 409 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 16 | 16. Reassignment is organization scoped | UNKNOWN | 500 / 201 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 17 | 17. Removing assignment is authorized for Owner | UNKNOWN | 500 / 200 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 18 | 18. Unauthorized user cannot remove assignment | UNKNOWN | 500 / 403 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 19 | 19. No unauthorized sensitive member fields returned | UNKNOWN | 500 / 200 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 20 | 20. Nonexistent assignment delete fails cleanly without fallback | UNKNOWN | 500 / 404 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 21 | 21. Consumer billing remains unaffected by trainer operations | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 22 | 22. Attendance remains unaffected by trainer operations | UNKNOWN | 500 / 200 | Unexpected 500 on historical fixture. Reproduce on current contract |

### phase8g_owner_analytics.security.test.ts

[Suite source](../../backend/tests/security/phase8g_owner_analytics.security.test.ts)

| Case | Test | Classification | Result | Evidence |
| ---: | --- | --- | --- | --- |
| 1 | 1. Owner can access own analytics (200 OK) | UNKNOWN | 500 / 200 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 2 | 2. Manager can access own analytics (200 OK) | UNKNOWN | 500 / 200 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 3 | 3. Member cannot access Owner analytics (403 Forbidden) | UNKNOWN | 500 / 403 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 4 | 4. Trainer cannot access Owner analytics (403 Forbidden) | UNKNOWN | 500 / 403 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 5 | 5. Front Desk cannot access Owner analytics (403 Forbidden) | UNKNOWN | 500 / 403 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 6 | 6. Nutritionist cannot access Owner analytics (403 Forbidden) | UNKNOWN | 500 / 403 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 8 | 8. Organization A cannot access Organization B analytics (403 Forbidden) | UNKNOWN | 500 / 403 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 9 | 9. x-organization-id spoofing rejected (403 Forbidden) | UNKNOWN | 500 / 403 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 10 | 10. Analytics queries are strictly organization scoped (no cross-tenant leakage) | UNKNOWN | 500 / 200 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 11 | 11. Global platform counts are not exposed (counts reflect tenant data only) | UNKNOWN | 500 / 200 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 12 | 12. Global revenue is not exposed in Owner analytics (financials deferred notice) | UNKNOWN | 500 / 200 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 13 | 13. Legacy USD revenue cannot leak into Owner analytics | UNKNOWN | 500 / 200 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 14 | 14. Empty organization returns honest empty state (no fabricated numbers) | UNKNOWN | 500 / 200 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 15 | 15. Analytics time windows are bounded (bounds clamped, invalid date format rejected) | UNKNOWN | 500 / 400 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 16 | 16. Previous-period comparisons are mathematically accurate and deterministic | UNKNOWN | 500 / 200 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 18 | 18. Consumer billing routes remain accessible and unaffected by analytics | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 19 | 19. Member dashboard/attendance history remains unaffected | UNKNOWN | 500 / 200 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 20 | 20. Attendance operations remain unaffected | UNKNOWN | 500 / 200 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 21 | 21. Trainer management remains unaffected | UNKNOWN | 500 / 200 | Unexpected 500 on historical fixture. Reproduce on current contract |

### phase8h_organization_billing.security.test.ts

[Suite source](../../backend/tests/security/phase8h_organization_billing.security.test.ts)

| Case | Test | Classification | Result | Evidence |
| ---: | --- | --- | --- | --- |
| 1 | keeps the organization billing alias tenant-scoped in free MVP mode | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 2 | 1. Owner can access organization billing status (200 OK) | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 3 | 2. Platform Super Admin can access organization billing status (200 OK) | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 4 | 3. Gym Manager cannot mutate organization billing (403 Forbidden) | LEGACY BASELINE FAILURE | 410 / 403 | HTTP 410 differs from the historical expectation |
| 5 | 4. Member cannot access organization billing (403 Forbidden) | LEGACY BASELINE FAILURE | 410 / 403 | HTTP 410 differs from the historical expectation |
| 6 | 5. Trainer cannot access organization billing (403 Forbidden) | LEGACY BASELINE FAILURE | 410 / 403 | HTTP 410 differs from the historical expectation |
| 7 | 6. Front Desk cannot access organization billing (403 Forbidden) | LEGACY BASELINE FAILURE | 410 / 403 | HTTP 410 differs from the historical expectation |
| 8 | 7. Nutritionist cannot access organization billing (403 Forbidden) | LEGACY BASELINE FAILURE | 410 / 403 | HTTP 410 differs from the historical expectation |
| 9 | 8. Demo user cannot access organization billing (403 Forbidden) | LEGACY BASELINE FAILURE | 410 / 403 | HTTP 410 differs from the historical expectation |
| 10 | 9. Cross-tenant isolation: Org A owner cannot access Org B billing (403 Forbidden) | LEGACY BASELINE FAILURE | 410 / 403 | HTTP 410 differs from the historical expectation |
| 11 | 10. Organization header spoofing rejected (403 Forbidden) | LEGACY BASELINE FAILURE | 410 / 403 | HTTP 410 differs from the historical expectation |
| 12 | contains organization checkout while settlement is unavailable | LEGACY BASELINE FAILURE | 410 / 503 | HTTP 410 differs from the historical expectation |
| 13 | contains organization verify while settlement is unavailable | LEGACY BASELINE FAILURE | 410 / 503 | HTTP 410 differs from the historical expectation |
| 14 | leaves the organization webhook undelivered at /api/v1/billing/webhook/razorpay/organization | LEGACY BASELINE FAILURE | 410 / 503 | HTTP 410 differs from the historical expectation |
| 15 | leaves the organization webhook undelivered at /api/v1/billing/webhook/organization | LEGACY BASELINE FAILURE | 410 / 503 | HTTP 410 differs from the historical expectation |
| 16 | leaves the organization webhook undelivered at /api/v1/billing/organization/webhook | LEGACY BASELINE FAILURE | 410 / 503 | HTTP 410 differs from the historical expectation |
| 17 | leaves the organization webhook undelivered at /api/v1/organizations/current/billing/webhook | LEGACY BASELINE FAILURE | 410 / 503 | HTTP 410 differs from the historical expectation |
| 18 | 20. Subscription cancellation marks cancel_at_period_end | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 19 | 21. Invoices use integer paise arithmetic | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 20 | 22. Invoices marked as receipt with unconfigured tax status | UNKNOWN | Assertion | Shape mismatch. Identify caller and current contract |
| 21 | 23. Invoice ownership isolation: Org A cannot retrieve Org B invoice (404 Not Found) | LEGACY BASELINE FAILURE | 410 / 404 | HTTP 410 differs from the historical expectation |
| 22 | 24. Consumer billing isolation: consumer subscription remains unaffected | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 23 | 25. Financial metrics scoped strictly to authorized organization | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 24 | 26. Database error propagates clean error without mock data fallback | LEGACY BASELINE FAILURE | 410 / 500 | HTTP 410 differs from the historical expectation |

### phase8i_notifications_attention.security.test.ts

[Suite source](../../backend/tests/security/phase8i_notifications_attention.security.test.ts)

| Case | Test | Classification | Result | Evidence |
| ---: | --- | --- | --- | --- |
| 1 | TEST 1: Organization Owner can list tenant notifications including billing alerts | UNKNOWN | 500 / 200 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 2 | TEST 2: Platform Super Admin can access organization notifications | UNKNOWN | 500 / 200 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 3 | TEST 3: Gym Manager receives operational alerts but NEVER billing notifications | LEGACY BASELINE FAILURE | 403 / 200 | Current owner/platform route denies the former role |
| 4 | TEST 4: Trainer can view general notifications but billing notifications are strictly filtered out | LEGACY BASELINE FAILURE | 403 / 200 | Current owner/platform route denies the former role |
| 9 | TEST 9: Cross-tenant isolation prevents Rival Owner from reading Titan Gym notifications | UNKNOWN | 500 / 200 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 10 | TEST 10: Rival Owner cannot mark Titan Gym notification as read (404 Not Found) | UNKNOWN | 500 / 404 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 12 | TEST 12: Owner can mark an unread notification as read | UNKNOWN | 500 / 200 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 14 | TEST 14: Marking all notifications as read updates all unread notifications | UNKNOWN | 500 / 200 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 18 | TEST 18: Non-existent UUID notification returns 404 Not Found | UNKNOWN | 500 / 404 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 19 | TEST 19: Pagination clamps limit and offset properly | UNKNOWN | 500 / 200 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 20 | TEST 20: Consumer billing status endpoint remains functional and isolated | LEGACY BASELINE FAILURE | 410 / 200 | HTTP 410 differs from the historical expectation |
| 21 | TEST 21: Two authorized recipients read a shared operational notification independently | UNKNOWN | Assertion | Shape mismatch. Identify caller and current contract |
| 22 | TEST 22: Every notification CTA points to an implemented route authorized for recipient role | UNKNOWN | 403 / 200 | Status mismatch. Verify actor, tenant, route and fixture |

### phase8k_final_e2e_verification.security.test.ts

[Suite source](../../backend/tests/security/phase8k_final_e2e_verification.security.test.ts)

| Case | Test | Classification | Result | Evidence |
| ---: | --- | --- | --- | --- |
| 1 | 1.1 should reject requests with missing, malformed, or fake Bearer tokens | LEGACY BASELINE FAILURE | 410 / 401 | HTTP 410 differs from the historical expectation |
| 2 | 1.2 should strictly fail-closed when client provides spoofed x-organization-id | LEGACY BASELINE FAILURE | 410 / 403 | HTTP 410 differs from the historical expectation |
| 3 | 1.3 should prevent cross-tenant access to another organization resources | UNKNOWN | Assertion | Assertion mismatch. Compare the current contract and fixture |
| 6 | 4.1 should enforce recipient-specific read states and prevent global mutation | UNKNOWN | Assertion | Assertion mismatch. Compare the current contract and fixture |

### phase9a_rls_recursion_fix.security.test.ts

[Suite source](../../backend/tests/security/phase9a_rls_recursion_fix.security.test.ts)

| Case | Test | Classification | Result | Evidence |
| ---: | --- | --- | --- | --- |
| 30 | TEST 30: Organization Owner is granted access to member management (200 OK) | UNKNOWN | 500 / 200 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 31 | TEST 31: Gym Manager is granted access to member management (200 OK) | UNKNOWN | 500 / 200 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 32 | TEST 32: Normal Member is denied access to member management (403 Forbidden) | UNKNOWN | 500 / 403 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 33 | TEST 33: Normal Member attempting to update member roles receives 403 Forbidden | UNKNOWN | 500 / 403 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 34 | TEST 34: Cross-tenant spoofing attempt via x-organization-id fails closed (403 Forbidden) | UNKNOWN | 500 / 403 | Unexpected 500 on historical fixture. Reproduce on current contract |
| 35 | TEST 35: Platform Super Admin can select an organization for tenant management (200 OK) | UNKNOWN | 500 / 200 | Unexpected 500 on historical fixture. Reproduce on current contract |

### razorpay_hardening.security.test.ts

[Suite source](../../backend/tests/security/razorpay_hardening.security.test.ts)

| Case | Test | Classification | Result | Evidence |
| ---: | --- | --- | --- | --- |
| 1 | TEST 1: PATCH /api/v1/billing/subscription is completely removed (returns 404) | LEGACY BASELINE FAILURE | 410 / 404 | HTTP 410 differs from the historical expectation |
| 2 | TEST 2: Normal member cannot call any client endpoint to grant itself active paid subscription | LEGACY BASELINE FAILURE | 410 / 404 | HTTP 410 differs from the historical expectation |
| 3 | TEST 3: Legacy POST /api/v1/billing/webhook is deprecated and returns HTTP 410 Gone | LEGACY BASELINE FAILURE | Assertion | Retired webhook uses the current BILLING_RETIRED error contract |

### razorpay.security.test.ts

[Suite source](../../backend/tests/security/razorpay.security.test.ts)

| Case | Test | Classification | Result | Evidence |
| ---: | --- | --- | --- | --- |
| 15 | 15. Frontend PricingPage.tsx does not contain pay_sim_ or sig_sim_ fallback logic | TEST FIXTURE FAILURE | Assertion | Static assertion reads the retired PricingPage path |

### single_plan_pricing.security.test.ts

[Suite source](../../backend/tests/security/single_plan_pricing.security.test.ts)

| Case | Test | Classification | Result | Evidence |
| ---: | --- | --- | --- | --- |
| 1 | TEST 6: Checkout requires authenticated user (fails closed with 401) | LEGACY BASELINE FAILURE | 410 / 401 | HTTP 410 differs from the historical expectation |
| 6 | TEST 17: B2B billing remains isolated from member billing | LEGACY BASELINE FAILURE | 410 / 403 | HTTP 410 differs from the historical expectation |
