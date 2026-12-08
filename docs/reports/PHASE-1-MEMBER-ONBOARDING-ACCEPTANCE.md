# STRIVA V2 Phase 1 member onboarding

Local acceptance passed on 7 December 2026 on the Phase 0 Supabase predecessor with native Auth, PostgREST, and PostgreSQL 17.12. The migration backfilled 5,988 synthetic legacy member records using existing membership IDs and linked legacy attendance and assignments by gym and Auth user ID. The new roster, attendance, and assignment flows use canonical membership IDs. [Phase 1 migration](../../backend/supabase/migrations/20261207132952_phase1_member_onboarding.sql)

| Check | Observed result |
| --- | --- |
| Member creation and updates | Owners created accountless members, updated status and renewal dates, and shared contacts among distinct members. Matching name and contact in the same gym returned a conflict. Existing linked records and their history were readable. |
| CSV | Preview reported valid, duplicate, and invalid rows with row numbers before writing. Concurrent confirmation of the same import returned the same outcome and inserted one set of records. A separate 2,000-row fixture passed local PostgREST preview and confirmation. |
| Attendance and trainers | An accountless member was checked in, checked out, and found in attendance history and analytics. Trainer assignment and concurrent reassignment retained one active assignment. The trainer’s roster and direct database reads were scoped to assigned members. |
| Tenant boundaries | Unauthenticated requests, unauthorized trainers, and a second gym were denied member writes. Browser roles could not read the member details table or execute onboarding write routines. The directory returned an exact count for the legacy 1,501-row fixture and returned an empty out-of-range page. |
| Browser | The owner signed in, added a member, saved an inactive status, saw the overdue renewal indicator, and completed CSV preview and confirmation at 1,360 px and 390 px. |
| Release checks | 141 focused backend tests, 27 frontend tests, both TypeScript checks, and both production builds passed. The local Supabase security advisors reported zero warning-or-higher findings. |

Hosted rollout is pending. Apply the Phase 0 prerequisites before the Phase 1 migration, deploy the matching app build, and repeat the acceptance checks in the target environment. [API contract](../STRIVA_V2_API_SPEC.md#member-onboarding)
