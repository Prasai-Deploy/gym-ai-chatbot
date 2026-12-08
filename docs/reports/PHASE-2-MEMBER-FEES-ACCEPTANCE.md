# STRIVA V2 Phase 2 — Manual member fees

Local acceptance passed on 7 December 2026 using the Phase 1 Supabase predecessor, real Auth and PostgREST, and synthetic gym records. The migration creates an append-only ledger tied to canonical member IDs. Owners enter dues and record cash, UPI, and bank transfers already received by their gym. Partial payments, corrections, and voids update balances while preserving the original entries and verified actor IDs. [Phase 2 migration](../../backend/supabase/migrations/20261207144455_phase2_manual_member_fees.sql)

| Check | Observed result |
| --- | --- |
| Owner reconciliation | The owner added a due in INR paise, recorded partial payments, and saw updated outstanding and overdue amounts. The gym overview listed upcoming renewals and scoped results by member name. |
| History and corrections | Cash and UPI payments and a bank-transfer correction appeared with their actor and recorded time. Voiding payments reopened the associated due. An unpaid due could be voided. |
| Retries and concurrent writes | Exact retries returned the same entry ID. A changed request using the same key conflicted. Two concurrent payments that would exceed the available balance produced one success and one conflict. |
| Tenant isolation | A second gym, trainers, anonymous callers, and browser database roles could not access another gym’s fee ledger or write through its RPC. Cross-member allocation was denied within the same gym. |
| Browser | An owner added a due, recorded a UPI payment, corrected it, and voided it on 1,360 px and 390 px layouts. The displayed balance matched each ledger state. |
| Regression and release checks | 156 focused backend tests, 27 frontend tests, both TypeScript checks, and both production builds passed. The local Supabase security advisor reported zero warning-or-higher findings. |

Hosted rollout is pending. Apply the Phase 0 and Phase 1 prerequisites, apply the fee migration, and deploy the matching app build before repeating acceptance in the release environment. [API contract](../STRIVA_V2_API_SPEC.md#manual-member-fees)
