# Phase 15C-2 Payment Reversal & Dispute Policy

**Policy** STRIVA V2 v1.0, approved for implementation  
**Scope** Monthly and annual consumer Pro subscriptions  
**Status** Local implementation and verification complete, pending review

## Implementation

- The consumer Razorpay webhook verifies the HMAC signature over the original bytes and validates the configured provider account before recording the delivery. A fresh provider lookup checks the captured payment, its paid invoice, the payment’s refund collection, and relevant disputes. PostgreSQL matches the provider identifiers, checkout mode, owner, amount, currency, and invoice dates to the original STRIVA receipt.
- Processed refunds are stored by unique Razorpay refund ID in integer paise. Pending and failed refunds are recorded as delivery outcomes. The total of successfully processed refunds must match the current payment’s refunded amount and must fit within the captured amount. A verified partial refund preserves access. Once the verified total equals the captured amount, the affected invoice’s cutoff is the latest successful refund timestamp in that total.
- An opened or under-review dispute creates a billing review item and preserves paid coverage. A verified win clears the resolved dispute’s review flag and preserves the original period. A verified loss cuts off the affected invoice and leaves a review item for acknowledgment. Closed and withdrawn disputes remain in review until a final outcome is verified. Multiple disputes on one payment require an operator recheck.
- The effective time uses an explicit provider resolution time when supplied and valid. The signed `created_at` of the corresponding final webhook is the fallback after a fresh provider lookup confirms the outcome. Each cumulative refund needs its own verified timestamp. Missing or conflicting evidence enters review. The event record and ledgers retain the original timestamp, its source, and the calculated UTC cutoff. [Refund events](https://razorpay.com/docs/webhooks/refunds/) · [Dispute events](https://razorpay.com/docs/webhooks/disputes/)
- The reversal transaction locks the signed delivery and uses the same user advisory lock as renewal. Unique provider refund and dispute IDs prevent repeated financial effects across delivery IDs. A single per-payment cutoff uses the earlier of a verified full refund and verified dispute loss. Original invoice rows and paid amounts are preserved.
- Billing status and premium middleware read verified invoice periods and cutoffs in the same database snapshot. Access ends at the cutoff. Separately verified periods continue on their own dates, and failed-renewal grace cannot extend a reversed invoice. The billing page displays the paid coverage end, keeps the original receipt visible, and offers cancellation when the subscription is still set to renew.
- The Platform Super Admin review API lists unresolved evidence, open disputes, and unacknowledged losses. An operator can recheck fresh provider evidence, dismiss an evidence review, or acknowledge a verified loss. PostgreSQL rechecks the operator’s current Auth role on decisions and records the operator ID, reason, outcome, and decision time. An operator cannot supply a replacement cutoff through the API. [API specification](../STRIVA_V2_API_SPEC.md#29-consumer-billing-and-subscriptions-apiv1billing)

## Migration requirements

1. The target schema must already contain Phase 15B (`phase_15b_consumer_billing_integrity.sql`) and Phase 15C-1 (`phase_15c1_billing_state_corrections.sql`). Apply `phase_15c2_consumer_reversal_policy.sql` in that order during an approved rehearsal.
2. Refresh the PostgREST schema cache and verify that an authenticated subscription read can select `*,paid_coverage`. The backend requires that field. The migration adds RLS-protected reversal tables, service-only access for the transaction and review view, and an owner-scoped computed field for coverage. [PostgREST computed fields](https://docs.postgrest.org/en/stable/references/api/computed_fields.html)
3. Existing verified receipts are read in place. The migration copies known provider cancellation timestamps to their checkouts so the cutoff survives a replacement subscription. Historical reversal review entries remain available. The migration applies no historical reversal automatically.

## Verification

| Check | Result |
| --- | --- |
| Disposable loopback PostgreSQL 18.3 | 20 tests passed, including eight Phase 15C-2 cases. The suite applies the Phase 15B, 15C-1, and 15C-2 migrations in order. |
| Reversal and entitlement coverage | The PostgreSQL suite covers annual cumulative partial refunds, identical and distinct deliveries, concurrent and out-of-order refunds, exact UTC cutoffs, refund after renewal, open/won/lost and closed disputes, refund and loss on the same payment, excess amounts, owner isolation, operator audit, and transaction rollback and retry. |
| Mounted HTTP routes | The suite uses real HMAC validation and PostgreSQL with local Razorpay and PostgREST fixtures. It exercises pending and failed refunds, a stale dispute outcome, a verified operator recheck, missing and provider-confirmed timestamps, status reads, review authorization, and premium route denial. |
| Billing security regressions | 121 tests passed across seven suites covering consumer billing, entitlement, Razorpay, lifecycle, and pricing. |
| Backend type check and frontend production build | Passed with fixture configuration. |
| Mobile browser | Headless Chromium at 390 CSS pixels showed expired paid coverage, the original paid receipt, and the auto-renew cancellation control, with no expired-trial message or horizontal overflow. |

The PostgreSQL suite uses `PHASE15B_DATABASE_URL` and accepts only a fresh loopback database named `striva_phase15b_test`. Run it from `backend` with `npm exec -- vitest run tests/integration/phase15b_consumer_billing_postgres.integration.test.ts`. PostgreSQL runs the actual migration and transaction. The provider and REST gateway in the mounted tests use fixture transport.

## Unresolved risks

- Merchant Razorpay Test-mode validation remains open. Confirm genuine signed refund and dispute payloads, the payment and invoice shapes after a full refund, whether the provider exposes explicit resolution timestamps, and whether the configured merchant can retrieve dispute and refund records with Test credentials. Provider documentation shows entity creation and webhook timestamps. [Refund entity](https://razorpay.com/docs/api/refunds/entity/) · [Dispute entity](https://razorpay.com/docs/api/disputes/entity/)
- A full cumulative refund with a missing final timestamp for any contributing refund remains in review until a final signed delivery or explicit provider timestamp is available. Legacy deliveries with no retained signed linkage or corresponding verified invoice require historical reconciliation. A payment already showing a refund before STRIVA verifies the first receipt still follows Phase 15B’s checkout guard and needs reconciliation.
- Razorpay disputes are retrieved through the paginated account collection and filtered by payment. Confirm paging behavior and response times at merchant volume. Incomplete or unavailable provider evidence enters the queue.
- Actual Supabase/PostgREST schema-cache behavior and production data shape remain unverified. The isolated PostgreSQL suite exercises the computed field and database permissions directly.

## Phase 15C-2.1 dispute outcome transition audit

### Provider contract and reproduced behavior

Razorpay documents `won` and `lost` as issuing-bank outcomes, distinct webhook types for each, and an API to fetch current dispute state by ID. Its documented pre-arbitration and arbitration paths describe a customer challenging a merchant win. The public contract gives no guarantee about whether Razorpay can later report `won` for the exact same dispute ID previously reported as `lost`. Razorpay also documents that webhook delivery order can differ from event order. Merchant behavior for this specific transition remains unverified because this audit used local fixtures. [Dispute lifecycle](https://razorpay.com/docs/payments/disputes/#dispute-states) · [Dispute API](https://razorpay.com/docs/api/disputes/) · [Dispute webhooks](https://razorpay.com/docs/webhooks/disputes/) · [Webhook ordering](https://razorpay.com/docs/webhooks/validate-test/#order-of-webhook-events)

Before the fix, a mounted-route regression submitted a newer HMAC-signed `payment.dispute.won` after a committed loss. The fixture lookup confirmed `won` for the same dispute and payment, but PostgreSQL treated opposing final states as a ledger conflict. The webhook returned `RECONCILIATION_REQUIRED` and the loss cutoff still blocked access. That run passed 19 tests and failed the new transition assertion.

### Implementation

- The webhook still requires a fresh Razorpay lookup that agrees with the signed final event. Under the existing user advisory lock, the transaction requires strictly newer evidence before replacing a final outcome. Older confirmed evidence is recorded as `SUPERSEDED`. Opposing outcomes with the same ordering timestamp enter review. The transaction also checks any supplied signed event time so an older signed delivery cannot borrow a newer cutoff from a fresh lookup.
- The ledger keeps outcome ordering separate from the effective cutoff. An explicit provider timestamp can move a cutoff earlier while preserving the latest accepted ordering time. Prior final outcome, timestamp source, and delivery ID are recorded in the winning delivery’s audit evidence. The earlier delivery remains available for audit.
- A win recomputes the earliest cutoff across the payment’s remaining lost disputes. If none remain, it clears the dispute cutoff. The refund aggregate and refund cutoff stay in force independently. Restored access uses the original verified invoice window. Other disputes retain their own review state.
- This update revises the pending, undeployed Phase 15C-2 migration. The local suite installs it after Phase 15C-1 in a fresh database.

### Regression evidence

| Scenario | Actual PostgreSQL result |
| --- | --- |
| Open → Lost → Won on one dispute ID | The signed webhook and fresh lookup produced `DISPUTE_WON`. Billing status and the premium workouts route restored access, and the complete invoice row matched its pre-win snapshot. A win submitted while the fixture still reported `lost` stayed in review. |
| Open → Won | Access and the original period were preserved. The resolved dispute left the review queue. |
| Lost → duplicate Lost | Same delivery returned `DUPLICATE`. A distinct delivery of the same loss preserved one cutoff and one review item. |
| Lost → Won with a full refund | The dispute cutoff cleared and the verified refund cutoff continued to deny access. The prior loss was recorded in the winning event’s audit evidence. |
| Multiple disputes on one payment | The existing operator recheck path verified the win. Another open dispute stayed in review. A remaining lost dispute retained its own cutoff. |
| Stale events and conflicting timestamps | A stale loss after a win with mismatched current provider state entered review. Older opposing evidence that reached PostgreSQL returned `SUPERSEDED`. Tied opposing evidence entered review. A more precise effective timestamp did not move outcome ordering backward. |
| Concurrent loss and win | Two independent PostgreSQL connections contended for the user advisory lock in both commit orders. Both ended with the newer win. |
| Rollback and retry | A forced delivery-audit write failure rolled back the win and cutoff together. The retry restored access once and the repeated delivery returned `DUPLICATE`. |

The final disposable PostgreSQL 18.3 run passed 27 integration tests. The seven focused billing security suites passed 121 tests. Backend TypeScript checking and `git diff --check` passed.
