# STRIVA V2 Phase 16E-4B — Signup migration implementation

20 November 2026 · Asia/Calcutta

The migration was authored locally and remains unapplied. It replaces the signup function body so that ordinary and demo accounts provision the same four personal records. Future signup no longer creates a consumer subscription. `mvp_free` remains the supported product mode.

[Migration](../../backend/supabase/migrations/phase_16e4b_signup_subscription_removal.sql) · [Supporting tests](../../backend/tests/security/phase16e4b_signup_migration.security.test.ts) · [Phase 16E-4A audit](PHASE-16E-4A-SIGNUP-MIGRATION-DESIGN.md)

## Predecessor and behavior

The inspected predecessor is the zero-argument `public.handle_new_user()` definition in [phase_11_prelaunch_hardening.sql](../../backend/supabase/migrations/phase_11_prelaunch_hardening.sql#L141), with its routine ACL at lines 185–188. [Phase 7B](../../backend/supabase/migrations/phase_7b_trial_foundation.sql#L122) last attaches `on_auth_user_created` as an `AFTER INSERT FOR EACH ROW` trigger on `auth.users` in the canonical source. Phase 11 replaces the function and preserves that attachment.

| Signup outcome | Phase 11 source | New migration |
| --- | --- | --- |
| Profile | `public.profiles` uses `NEW.id`, `NEW.email`, and optional `full_name` and `avatar_url` from Auth metadata. | Same insert and `ON CONFLICT (id) DO NOTHING`. |
| Fitness, preferences and settings | Inserts `public.v2_fitness_profiles`, `public.user_preferences`, then `public.member_settings` using the same UUID and each table’s defaults. | Same order, values and conflict handling. |
| Ordinary subscription | Inserts a monthly `pro` / `trialing` row with a 14-day period. | Branch removed. |
| Demo subscription | Inserts a monthly `free` / `active` row with a 100-year period and null trial dates. | Branch removed. |
| Trigger return | `RETURN NEW`. | Same. |

The four inserts are part of the function body and run only for future signup events after an authorized apply. The migration has no top-level DML, billing table references, new role assignments, RLS changes, trigger DDL or organization writes.

## Catalog preconditions and preservation

The new identifier is `phase_16e4b_signup_subscription_removal`. It sorts after the Phase 11 predecessor and Phase 16B in the existing filename scheme. The routine replacement depends on the hardened Phase 11 contract and the expected Phase 7B attachment. The static sort check does not establish a runnable migration sequence or an applied database ledger.

The migration uses one PL/pgSQL `DO` statement for the catalog checks and in-place `CREATE OR REPLACE FUNCTION`. An exception from the preconditions, replacement or postconditions aborts the statement. It has no internal commit or ledger write. The checked-in staging runner uses an explicit allowlist and a name-based ledger without a checksum contract. It was left intact, and this migration is not registered with it. A separately approved runner must serialize migration DDL and coordinate the enclosing transaction with ledger recording.

- **Definition and configuration.** Resolve `public.handle_new_user()` and require the expected PL/pgSQL trigger signature, security-definer mode and `search_path = pg_catalog, pg_temp`. The body check uses an MD5 fingerprint of Phase 11’s extracted body with carriage returns removed. It is a strict drift check against the source, including interior whitespace, and is neither a security signature nor a ledger checksum. A differently formatted stored body can fail the gate and requires review.
- **Ownership.** The migration contains no ownership DDL. In-place replacement keeps the function’s identity and owner. The postcondition compares every routine catalog field except the body, including OID, owner, settings and stored ACL, and separately checks that the intended body is installed. Phase 11 does not assign a named owner. The owner on a real target and its effective insert privileges must be confirmed independently before application.
- **Execute privileges.** The expected direct ACL permits execution only for the owner and Phase 11’s listed roles `supabase_auth_admin`, `service_role` and `postgres`. The guard checks for expected direct grants for non-owner listed roles and effective execution for all three. It rejects PUBLIC or other unexpected direct execute grantees and grant options for non-owner grantees. It also checks that `anon` and `authenticated` lack effective execute access, including inherited execution. No grant or revocation is issued by this migration. Effective membership for other target roles, including role-switch capabilities, cannot be inferred from repository source.
- **Trigger.** Require the named ordinary-enabled, non-internal, argumentless, unconditional `AFTER INSERT` row trigger on `auth.users` bound to the existing routine, and reject any additional trigger bound to that routine. Compare the original and final trigger catalog rows. A missing, disabled, differently bound or duplicate attachment raises an error. A separate trigger calling a different function can still exist and must be reviewed on the target.

## Demo identity evidence

- `EntitlementService` grants `MVP_FREE` for verified identity in free mode. Its retained subscription-mode demo branch returns `DEMO` before subscription access. `BillingService.getSubscriptionStatus` also skips the row read for the demo decision. The new HTTP fixture receives both decisions with storage blocked. [EntitlementService](../../backend/src/modules/billing/services/EntitlementService.ts#L173) · [BillingService](../../backend/src/modules/billing/services/BillingService.ts#L39)
- Free-mode checkout returns 410 before provider work. In explicit subscription mode, the demo email or role is rejected before Razorpay plan resolution. The regression exercised both paths. [BillingService checkout](../../backend/src/modules/billing/services/BillingService.ts#L94)
- The organization router has no organization-create endpoint. The test recorded HTTP 404 on the authenticated collection POST, and verified the existing demo staff intake restriction returns 403 before storage access. Organization administration stays behind its existing tenant and role boundaries. This check does not establish native database insert permissions. [Organization routes](../../backend/src/modules/organization/organization.routes.ts) · [Staff intake guard](../../backend/src/modules/organization/organization.service.ts#L176)
- The reset controller uses verified identity’s exact demo email, and the historical SQL reset keeps existing subscriptions. Existing demo reset authorization checks passed. [IdentityController](../../backend/src/modules/identity/controllers/IdentityController.ts#L138) · [Phase 11](../../backend/supabase/migrations/phase_11_prelaunch_hardening.sql#L51)

## Local verification

| Check | Baseline | Final |
| --- | --- | --- |
| Focused historical and runtime security suites | 181 passed across 9 files | Same 181 passed across 9 files |
| New signup contract and demo fixture suite | Pending authoring | 10 passed |
| Historical canonical migrations | SHA-256 captured for 37 files | 37 byte-identical |
| Draft naming, order and SQL contract | Predecessor and directory inspected | Unique new identifier and order checked. Static SQL/source assertions passed. |
| Whitespace | Existing working tree preserved | `git --no-optional-locks -c core.safecrlf=false diff --check` passed. New files also checked separately. |

The two local test commands were `node .tmp/phase16e4b/run.cjs` and `node .tmp/phase16e4b/run.cjs phase16e4b_signup_migration.security.test.ts`. The disposable wrapper ran the installed Vitest from `backend` with `--configLoader native --no-cache --reporter=default --no-color --maxWorkers=4`, an env-file-disabled config reproducing the backend aliases and subscription test default, and synthetic environment values. The preload stubbed dotenv and blocked outbound fetch and sockets other than in-process Supertest loopback listeners. Payment fixtures supplied their own in-memory responses. The wrapper and temporary files were removed.

The focused files, under `backend/tests/security`, were `trial_foundation`, `global_trial_subscription_lifecycle`, `monetization_lifecycle`, `entitlement`, `single_plan_pricing`, `db5b_demo_reset_authorization`, `phase8b_organization_staff`, `phase15b_consumer_billing` and `phase16a_mvp_product_mode`. All existing test files were preserved byte for byte. Frontend and backend application source were outside the change, so this phase did not run builds or an application typecheck.

The SQL tests read text, compare the intended body with Phase 11’s personal writes, and assert the source shape of the guards and replacement. PostgreSQL did not parse or execute the new file. No database integration suite ran.

## Native verification required before application

Confirm the target uses the expected applied predecessor, its exact stored body and owner, the approved effective ACLs, one intended enabled Auth trigger and compatible table keys and defaults. Review any other installed Auth triggers for billing side effects. Confirm the applying role can replace the function without changing its owner and that the native Auth writer can provision the four personal rows under the installed permissions. Resolve any mismatch before applying, with separate approval for attachment changes.

On an independently authorized disposable native target, apply and verify the catalog postconditions, then exercise ordinary and demo Auth signup. Inspect the four rows before the profile repair RPC can fill gaps. Confirm zero new subscriptions or financial records, preservation of existing demo and financial rows, and the same effective role restrictions. Rehearse the corrective migration and confirm that accounts created during the new function’s period retain their data. Keep the approved Free MVP mode for accounts with no billing row.

## Rollback

If a future apply fails before commit, abort the transaction and reconcile the ledger and catalog before retrying if the commit state is ambiguous. After commit, use a new versioned corrective migration that restores only the verified predecessor routine body and security contract in place. Retain the same Auth trigger attachment and confirm metadata and privileges after the rollback.

Restoration affects future Auth inserts. Accounts created between apply and rollback keep their four personal rows and any billing history they legitimately accumulated. The corrective migration must not backfill missing subscriptions, reset demo records, delete accounts or replay Phase 11.

## Repository preservation

Start and end were on `main` at `89096a54d00ac1695896c294e6e4136c4a91731c`. Expanded working-tree status began with 154 modified tracked files and 97 untracked files. It ended with the same 154 modified files and 100 untracked files. The three added files are the migration, its test and this report. All 1,206 pre-existing inventoried files were byte-identical, including the 37 historical migrations and prior untracked work. No files were staged.

No migration was applied or executed. No database connection, database runtime, external provider operation, credential read, commit, push or deployment occurred.
