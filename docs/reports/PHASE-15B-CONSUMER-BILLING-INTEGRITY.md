# STRIVA V2 Phase 15B consumer billing and payment integrity

**Status** Implemented and verified locally on 12 November 2026 IST. Razorpay calls were mocked and the database migration ran on disposable PostgreSQL. Release remains gated on the prerequisites below.

## Findings and remediation

| Finding | Root cause | Remediation |
| --- | --- | --- |
| Consumer billing and entitlement reads lost the signed-in identity | Express verified the Supabase bearer token, then used a shared anonymous PostgREST client. RLS hid valid trial and invoice records. Billing status also substituted data when a lookup failed. | Status, invoices, cancellation ownership lookup and premium entitlement reads use a request-scoped client carrying the verified bearer. Read failures produce explicit errors. Consumer payment writes use the server-only repository behind verified checkout or webhook entry points. The build no longer defines the legacy backend `SUPABASE_KEY` in browser code. HTTP logs redact bearer, cookie and webhook-signature headers. |
| Checkout verification trusted callback identity and commercial terms | No durable checkout bound the Razorpay subscription to the caller. A valid HMAC could be paired with a different account or interval. Paid periods were calculated from the verification time. | The server reserves the checkout before calling Razorpay. Verification resolves it for the authenticated account, checks the HMAC against the stored subscription ID, and fetches the subscription, captured payment and paid invoice. The records must agree on provider subscription, plan, amount and currency. Coverage dates come from the verified invoice. |
| Unpaid rows could grant premium access | `active`, `past_due`, and `canceled` were sufficient when a stored end date was in the future. | Paid access requires an immutable verified payment receipt and its covered interval. Trial access still ends at the exact persisted timestamp. Billing and checkout confirmation distinguish paid coverage from a trial or an administrative access exception. |
| Webhook failures could be acknowledged as completed | Event IDs were inferred from payload fields, the event was marked processed before mutations, and handlers continued after failed writes. Event ordering was unguarded. | The webhook validates the HMAC over the captured request bytes, the configured account, the event ID header and the signed event shape. The event starts in `PENDING`. A PostgreSQL transaction commits its outcome, receipt and subscription changes together. Failed processing remains retryable and returns a non-2xx response. |
| Provider configuration was permissive | The provider used placeholder plan IDs and returned local advertised pricing without verifying the Razorpay plan. The legacy checkout endpoint returned a simulated session. | The service requires explicit canonical plan IDs and confirms INR price, one-unit cadence and quantity. Test credentials are the default mode, and live credentials require explicit live mode. The legacy checkout route returns 410. The hosted checkout receives only the public Checkout key and the bound subscription details. |

Sources for the Razorpay callback, invoice dates, and webhook delivery contract. [Subscription integration](https://razorpay.com/docs/payments/subscriptions/integration-guide) · [Subscription invoices](https://razorpay.com/docs/api/payments/subscriptions/fetch-invoices) · [Webhook verification](https://razorpay.com/docs/webhooks/validate-test) · [Subscription events](https://razorpay.com/docs/payments/subscriptions/subscribe-to-webhooks)

## Checkout ownership and pricing

1. The API takes the user from verified Supabase Auth and treats `interval` as a plan selection. The server checks the configured Razorpay plan before reserving a row. The single consumer plan stores `pro`. Legacy `elite` requests are accepted as an alias for the same Pro entitlement.
2. The pending row binds the Auth user UUID, checkout UUID, configured plan ID, interval, paise amount, INR, mode, cycle count and creation and expiry timestamps. One open attempt per account and unique provider subscription IDs prevent concurrent creation of a second payable subscription.
3. The provider receives the checkout UUID and Auth user UUID in server-written notes. Once its subscription ID is saved, the app can return the checkout. A still-created checkout can be reused before expiry. A provider-created subscription whose database binding failed can recover through a signed webhook and a verified match against those notes. An ambiguous create stays reserved for reconciliation and blocks a blind retry.
4. The callback looks up the checkout for the authenticated user and checks the HMAC with the server-bound subscription ID. Legacy verification callers may select their own already-bound checkout by subscription ID. The callback cannot change price, currency, tier, interval or dates. The payment must be captured, have zero refunded amount at verification, and belong to a paid provider invoice with a matching amount and covered period.
5. The same callback returns a replay-safe result. Unique Razorpay invoice and payment IDs prevent duplicate receipt records and cross-account reuse. An old receipt cannot extend coverage by changing its period or replace a newer provider subscription.

| Plan | Amount | Razorpay cadence | Cycle count |
| --- | --- | --- | --- |
| Monthly | ₹799 / 79,900 paise | Every month | 12 |
| Annual | ₹6,999 / 699,900 paise | Every year | 5 |

Five annual cycles enable annual renewal. Both counts are finite and require confirmation against the approved merchant setup. [Razorpay create subscription](https://razorpay.com/docs/api/payments/subscriptions/create-subscription)

## Webhook retry and ordering

- The audit ledger keys events by Razorpay mode, account and `X-Razorpay-Event-Id`. It keeps a SHA-256 digest of the exact payload and a minimal audit summary. Reusing a delivery ID with different content returns a conflict. A completed delivery can be acknowledged without reapplying it.
- The transaction locks the event and the checkout owner's billing state. It verifies the checkout revision, inserts the unique receipt, updates the bound subscription and only then marks the event `PROCESSED`. A failed transaction rolls back each required write. A retry can resume a `PENDING` or `FAILED` event.
- The service fetches Razorpay's current subscription state before applying an event. A conflicting checkout revision causes a fresh read and retry. Older webhook timestamps and regressing paid counts cannot rewind recorded state. Cancelled, completed and expired provider states stay terminal. A late genuine receipt can enter the ledger while the subscription and period guards prevent it from overwriting newer access.
- Payment-only events need a provider-verified invoice that links to an account-bound subscription. An invoice with no subscription is recorded as ignored. Missing or conflicting evidence on a supported subscription event leaves it retryable. Unsupported event types are recorded as ignored.
- Organization billing routes and Phase 15A platform metrics authorization retain their existing boundaries.

## Entitlement state rules

| State | Access rule |
| --- | --- |
| Trial | The existing one-time signup trigger provisions the trial. Access expires at `now >= trial_ends_at`. Checkout, replays and renewals preserve the original dates. |
| Paid active or resumed | The verified Razorpay receipt must cover the current instant. Coverage ends at the invoice end unless a verified renewal supplies a later paid period. Contiguous paid periods retain continuous coverage. |
| Past due | A Razorpay `pending` state with verified paid history permits access before the covered end plus 72 hours. The cutoff is exclusive. |
| Halted or paused | Access continues only through a verified already-paid period. The pending-payment grace window does not apply. |
| Cancelled or completed | Scheduled cancellation or completion preserves verified coverage until its recorded end. An immediate cancellation without scheduled coverage does not grant access. |
| Expired, incomplete or unpaid | No paid access. A future period, a paid tier or an authenticated mandate alone cannot activate it. |
| Demo or trusted administrative access | The Phase 15A identity exceptions remain. Billing confirmation requires separately verified paid coverage. |

## Migration and files

The additive, transactional migration is [phase_15b_consumer_billing_integrity.sql](../../backend/supabase/migrations/phase_15b_consumer_billing_integrity.sql). It adds `consumer_checkouts` with RLS, verified provider fields and receipt identifiers, and delivery digest and outcome fields in the existing audit ledger. Reservation, historical binding and event application functions grant execution only to `service_role`. Existing owner-only subscription and invoice SELECT policies remain, and browser roles cannot write billing records or access checkout and event internals. Existing rows and the one-time trial trigger are preserved.

| Area | Files changed in Phase 15B |
| --- | --- |
| Billing module | `backend/src/modules/billing/routes.ts`, `controllers/BillingController.ts`, `domain/BillingSchemas.ts`, `providers/IPaymentProvider.ts`, `providers/RazorpayProvider.ts`, `repositories/SubscriptionRepository.ts`, `services/BillingService.ts`, `services/EntitlementService.ts` |
| Request and credential boundaries | `backend/src/app/app.ts`, `backend/src/logger/index.ts`, `backend/src/middleware/billing.ts`, `backend/src/middleware/entitlement.middleware.ts`, `src/lib/supabase.ts`, `vite.config.ts` |
| Browser billing flow | `src/api/billingApi.ts`, `src/api/entitlementApi.ts`, `src/hooks/useEntitlement.ts`, `src/features/billing/pages/PricingPage.tsx`, `src/features/billing/pages/CheckoutSuccessPage.tsx` |
| Migration and operator tooling | `backend/supabase/migrations/phase_15b_consumer_billing_integrity.sql`, `backend/scripts/reconcile_consumer_subscription.ts`, `backend/scripts/apply_staging_migrations.js`, `.gitignore`, `.env.example`, `backend/.env.example` |
| API and verification | `docs/STRIVA_V2_API_SPEC.md`, the Phase 15B mounted security and PostgreSQL suites, and existing backend security and unit fixtures for entitlement, payments, protected routes, tenant isolation and staging safeguards. Tests that expected signature-only activation or synthetic local payment periods were replaced by mounted-route and transaction cases. |

## Actual verification

| Check | Result |
| --- | --- |
| Backend unit and security suites | **800 passed across 50 files**, including **23 tests in the Phase 15B route and billing suite** and the Phase 15A HTTP regression suite. Legacy optional PostgreSQL probes on port 5433 skipped. |
| Phase 15B PostgreSQL integration | **9 passed** on PostgreSQL 18.3. Applied the checked-in Phase 7A, 7B, 11 and 15B migrations to an isolated fixture. Exercised real `authenticated`, `anon`, and `service_role` grants and RLS, concurrent reservation and webhook delivery, uniqueness, forced rollback and retry, stale updates, legacy reconciliation, monthly and annual renewals, and trial and paid expiry. |
| Clean source snapshot | **800 passed across 50 files** from a source-only copy without local env files or an ignored migration runner. The snapshot reused installed dependencies and built its own frontend. |
| TypeScript, frontend build and Git whitespace | **Passed.** Backend no-emit typecheck and Vite build. Test sentinels for the legacy Supabase key and the server credential were absent from built browser assets. |

From the workspace root, the backend typecheck and whitespace check used:

```powershell
node node_modules/typescript/bin/tsc -p backend/tsconfig.json --noEmit
git diff --check
```

The test run used the following from `backend/`. The temporary Node preload supplied dummy configuration, blocked external fetch and left local HTTP listeners available. `PHASE15B_DATABASE_URL` pointed to the freshly created local `striva_phase15b_test` database. The test rejects other database names and remote targets.

```powershell
node --require ../.phase15b-test-env.cjs ../node_modules/vitest/vitest.mjs run tests/security tests/unit tests/integration/phase15b_consumer_billing_postgres.integration.test.ts --reporter=dot
```

A final focused rerun of the four historical billing suites passed all 57 tests after removing obsolete test doubles. The source snapshot ran `node ../node_modules/vite/bin/vite.js build` from its root and the same Vitest unit and security targets from its backend directory, with the corresponding relative paths to the shared dependencies and temporary preload. A fresh clone can install its lockfile dependencies with `npm ci`, supply fixture `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` and browser `VITE_SUPABASE_*` values, build with `npm run build:frontend`, and run `npm run test --workspace striva-backend -- tests/security tests/unit`.

### Clean-checkout runner

The Git ignore exception makes `backend/scripts/apply_staging_migrations.js` available to a source checkout. Its import has no environment or network side effects. Running it requires distinct configured staging and production project references, an exact staging hostname, and verified TLS. Connection-string query overrides and fragments are rejected. Test fixtures use synthetic project references. The existing historical migration allowlist remains separate from the standalone Phase 15A and 15B migrations.

## Production prerequisites and remaining risks

- Confirm environment mapping and approve an isolated Razorpay Test-mode and Supabase rehearsal. Exercise the actual hosted checkout, mobile callback, mandate-only and paid invoice payloads, renewal, webhook delivery and cancellation against the merchant's configured plans. Provider transport was mocked in this phase.
- Provision the canonical monthly and annual plan IDs and the mode-matched key pair, webhook secret and account ID. Verify the amounts, currency, cadence and cycle counts. Keep Test and Live secrets and webhook endpoints separated. Use the canonical consumer webhook path for subscription events.
- Apply and verify the migration before enabling the new billing code. Reconcile any historical paid subscriptions before enabling stricter entitlement checks. The operator script uses the stored user and subscription binding, current provider notes and plan, and a fetched paid invoice. It runs the same verification transaction as checkout and webhooks. A historical row without matching evidence receives no paid grant. A matching signed charge replay also uses the reconciliation path. The operator entry point is `node node_modules/tsx/dist/cli.mjs --tsconfig backend/tsconfig.json backend/scripts/reconcile_consumer_subscription.ts <user-uuid> <subscription-id>`.
- A provider create timeout can leave an unresolved reservation. A later signed provider event can bind an orphan created by that request. If no event arrives, use the provider-side record and checkout audit evidence to reconcile the reservation before issuing another subscription.
- Monitor retryable event rows and provider delivery failures. Post-capture refunds and disputes require separate entitlement handling. Existing commercial reporting formulas and broader premium route policy were outside this remediation.
- The staged target guard was tested offline. The migration ledger and grants in shared Supabase, live Razorpay credentials, real payment behavior and production release readiness remain unverified.

No production or shared database migration, charge, deployment, infrastructure change, commit or push was made. Phase 15B stops here for review.
