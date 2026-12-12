# STRIVA V2 staging setup

Staging uses a new Supabase project, a separate Hostinger Node app, and fictional gym records. The current hosted STRIVA project is the production candidate until the upgrade and recovery rehearsals decide whether it should be replaced. The local owner demo has its own database. [Owner demo walkthrough](STRIVA_OWNER_DEMO.md)

## Install a fresh staff database

Use a native Supabase project with no application tables, an empty Auth user list, and the platform's managed schemas. Apply the SQL below in order to the verified new staging project. Record each applied migration in that project's ledger. The checkpoint is an application schema export from the Phase 3 local rehearsal. It contains no exported customer rows or Auth identities. It grants staff product data access through Express, with application Data API privileges reserved for the server and RLS retained on gym records.

1. [Phase 3 staff checkpoint](../backend/supabase/migrations/staff-staging/phase3-checkpoint.sql)
2. [Remove redundant indexes](../backend/supabase/migrations/20261208070000_remove_redundant_indexes.sql)
3. [Member plans](../backend/supabase/migrations/20261208075459_phase4_gym_member_plans.sql)
4. [Platform gym administration](../backend/supabase/migrations/20261208082427_phase6_platform_gym_administration.sql)
5. [Gym owner staff access](../backend/supabase/migrations/20261208122741_gym_owner_staff_access.sql)
6. [Staff-only signup defaults](../backend/supabase/migrations/phase_16e4b_signup_subscription_removal.sql)
7. [Archive unused staging tables](../backend/supabase/migrations/20261208142755_archive_unused_staff_staging_tables.sql)
8. [Member portal and owner-only workspaces](../backend/supabase/migrations/20261211092719_gym_member_portal.sql)

The checkpoint expects native Auth helpers and managed extensions. It refuses to run against an existing STRIVA schema. Keep its routine text unchanged because the signup migration verifies the exact predecessor. Existing-project upgrades use their independently reconciled ledger and permissions. Use an isolated restore to prove that upgrade before modifying a hosted project.

## Application tables

The staff app keeps its tables in `public`. The staging archive migration moves 42 empty legacy tables to `striva_archive`, which is inaccessible to application API roles. The migration lists every archived table and aborts if it finds rows or an application dependency.

| Staff feature | Main tables |
| --- | --- |
| Sign-in and staff access | `auth.users`, `profiles`, `users`, `organization_members`, `organization_staff`, `organization_invitations` |
| Gym and member operations | `organizations`, `organization_locations`, `gym_member_details`, `gym_member_imports` |
| Attendance and trainer assignments | `attendance_logs`, `trainer_member_assignments` |
| Plans and manual fees | `gym_member_plans`, `gym_member_fee_entries`, `gym_plan_periods`, `gym_plan_versions` |
| Member portal access | `gym_member_portal_links`, `gym_member_portal_codes`, `gym_member_portal_attempts` |
| Notifications and audit history | `organization_notifications`, `organization_notification_reads`, `organization_audit_logs` |

Some older tables still support the Auth trigger, database functions, or API routes. Before moving any of those tables, update and verify the callers. To restore an archived table, use a follow-up migration with `ALTER TABLE striva_archive.<table> SET SCHEMA public` and refresh the Data API schema cache. Restore related tables together if their foreign keys require it.

## Configure environment variables

For local development, copy `backend/.env.example` to `backend/.env`. Use `backend/.env.staging.local` when selecting staging explicitly. Git ignores both live paths.

- For a standalone frontend, copy `.env.example` to `.env.staging.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to the staging project's API URL and publishable key. The variable accepts a legacy anon key as well. Express deployments can use the runtime settings below instead.
- Set `SUPABASE_URL` to that same URL, `SUPABASE_ANON_KEY` to a publishable key, and `SUPABASE_SERVICE_ROLE_KEY` to the server secret from **Settings → API Keys**. Set `STRIVA_PRODUCT_MODE=mvp_free` and keep the server secret exclusively in the backend environment. Leave `DATABASE_URL=` in the app's staging file so an older direct database URL cannot be inherited from the local configuration. Hostinger supplies production runtime values in its environment settings. [Supabase API keys](https://supabase.com/docs/guides/getting-started/api-keys)
- Set `STRIVA_STAGING_PROJECT_REF` and `STRIVA_PRODUCTION_PROJECT_REF` in the current shell or the ignored staging backend file. The verifier requires distinct project references and checks the expected URL and both key types without displaying the values.

From the repository root, use the staged values explicitly.

```powershell
node --env-file=backend/.env.staging.local backend/scripts/verify-staff-environment.mjs
npm run build:frontend -- --mode staging
npm run build:backend
node --env-file=backend/.env.staging.local backend/dist/server.js
```

Keep each Hostinger deployment on the same Node major as CI. Set `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` in the app runtime. Start Express with `npm start` and verify `/health`, `/health/ready`, and `/api/v1/public-config` on the staging domain. In Supabase Auth, set the Site URL to that domain. Allow the app’s `/auth/callback` destinations with `flow=recovery`, `flow=member-setup`, and `flow=member-recovery`. Enable email signup with email confirmation required. Verify member email confirmation and password reset through an approved inbox. [Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls) · [Custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp)

## Test and sign off

Use fictional owners and members in two gyms and an independently verified platform administrator account. Rehearse owner operations, member activation and revocation, read-only member records, gym switching, and platform gym creation. Verify direct database grants and tenant denial tests separately from the browser. Share the preview link and credentials only with approved testers.

Before rollout, run the Staff pilot checks, rehearse restoring a database backup outside the source project, and prove application rollback. Owner sign-off on staging gates the reviewed production release. Removing the old project requires a stable replacement, a verified external backup, and confirmation of the exact project to delete.

## Local rehearsal on 8 December 2026

- The fresh native Supabase install passed with two fictional gyms. Auth account creation produced zero legacy subscription records. Owner and trainer workflow checks, notification privacy and read state, platform gym creation, and direct Data API grants passed.
- A synthetic database backup restored into a separate local database with the expected Auth, gym, and member counts. Edge passed seven owner routes at 320, 390, 834, and 1440 px, including the Staff invitation and revocation workflow.
- Workspace TypeScript checks, 45 frontend tests, 196 focused backend tests, both builds, and the production dependency audit passed. The runtime audit found zero vulnerabilities.
- The clean local rehearsal uses `staff@example.test`, `trainer.asha@example.test`, or `admin.staging@example.test`, with the fictional password `local-test-password`. [Open the local staging rehearsal](http://127.0.0.1:5390/owner/dashboard)

Hosted project provisioning, Hostinger access and deployment, SMTP delivery, physical phone and screen-reader acceptance, and production rollout are separate release checks.
