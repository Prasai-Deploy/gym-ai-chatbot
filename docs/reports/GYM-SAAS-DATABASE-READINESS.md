# Gym SaaS database handoff

## Migrations

| Migration | Purpose | Existing data |
| --- | --- | --- |
| `202612020001_gym_member_directory.sql` | Tenant-scoped filtering, exact counts, and sorted pagination in PostgreSQL. The latest attendance lookup runs only for the requested page. | Adds two indexes and a server-only read function. |
| `202612020002_gym_plan_ledger.sql` | Versioned INR pricing and one append-only plan assignment per gym and calendar month. The database resolves terms and handles duplicate records and retries. | Creates two tables and a server-only write function. Historical payment and subscription tables are untouched. |
| `20261207104902_phase0_gym_access_boundaries.sql` | Requires active tenant memberships and limits trainer access to active assignments in the same gym. Preserves direct-owner access. | Replaces authorization policies and helpers in one transaction. |

All three migrations were applied in isolated local Supabase. The hosted STRIVA database supplied schema metadata over a read-only connection. No hosted migration was applied and no application rows were copied. Schedule the directory indexes with an appropriate maintenance window before a hosted rollout because regular index creation blocks writes to the indexed tables while the indexes build.

The public plan catalog and the migration seed are checked against each other in tests. Prices are in paise and existing period records are tied to a specific version. Introduce a new version for future pricing changes and pass that version when recording a later month. The current period uses India calendar dates with an exclusive end. An operator may record a month through the platform-authorized API. A billing system, payment receipt, and paid status are separate concerns.

## Phase 0 acceptance — 7 December 2026

The disposable stack used PostgreSQL 17.12, Supabase Auth, and PostgREST. The reviewed source schema was PostgreSQL 17.6. The schema-only public export had SHA-256 `bffd1eedcfc8570b181cb5b4a3ed9f30a7cd3184ac1e1fdd1b3e463f92312c53`. The app-owned Auth trigger was restored from catalog metadata after the local platform provisioned its Auth schema. The source exposed no applied migration identifiers, so the export and its checksum identify the predecessor.

| Scenario | Observed result |
| --- | --- |
| Staff sign-in and tenant access | Real sign-in resolved owner, trainer, and platform super admin roles. Direct owner access survived a suspended membership row. Unrelated, inactive, suspended, unauthenticated, and cross-gym callers were denied as appropriate across two synthetic gyms. |
| Trainer roster | The API and PostgREST returned the trainer's active assignment and scoped membership rows. The same signed-in session lost roster and tenant access immediately after suspension. An owner could assign a local member and was denied a foreign member assignment. |
| Directory | Exact count of 1,501 memberships, stable sampled pages across duplicate names, an empty out-of-range page, one result for literal `100%_`, and current attendance from a 5,000-visit fixture. A nested plan used `gym_directory_member_page_idx` for the 100-row page. The representative instrumented call took 4.936 ms locally. |
| Attendance and analytics | Check-in, checkout, and owner analytics worked through authenticated API routes. Cross-gym members, locations, visits, and analytics requests were denied. The volume fixture returned 1,496 member rows and 5,001 visits for its gym, and one member and zero visits for the other gym. |
| Monthly ledger | A second database session waited on an uncommitted same-month assignment. It received a conflict after the first committed. An exact retry preserved the original actor and terms, changed data was rejected, and the adjacent month succeeded. Browser roles could neither read the ledger tables nor execute either service-only routine. |
| Browser and regressions | Owner sign-in, directory, and attendance loaded at desktop and mobile widths. The mobile trainer saw the assigned member, and suspended staff saw the access denial screen. 133 focused backend tests, 27 frontend tests, both TypeScript checks, and both production builds passed. The local Supabase security advisor returned zero warning-or-higher findings. |

Phase 0 local acceptance passed. The next development phase is member onboarding. Applying the migrations to a hosted environment and verifying them there are release work.
