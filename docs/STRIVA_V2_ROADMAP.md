# STRIVA V2 product transition

STRIVA is moving to a multi-gym management product. The staff roles are organization owner, trainer, and platform super admin. Member records are managed by authorized gym staff. Trainer access is limited to each trainer's assigned roster.

## Phase 0 scope

- Rebuild staff sign-in and navigation around the retained gym workspace.
- Retire consumer fitness, AI, automated coaching, payment processing, and checkout from the application.
- Keep gym operations and reusable workout, exercise, nutrition, trainer, attendance, and analytics code.
- Preserve the existing database, migration history, records, and historical payment references.

## Development status

Phase 0 passed acceptance in isolated local Supabase on 7 December 2026. [Phase 0 acceptance report](reports/GYM-SAAS-DATABASE-READINESS.md#phase-0-acceptance--7-december-2026)

Phase 1 passed local acceptance for member records without login accounts, manual onboarding, CSV import, renewal tracking, attendance, and trainer assignment. [Phase 1 acceptance report](reports/PHASE-1-MEMBER-ONBOARDING-ACCEPTANCE.md)

Phase 2 passed local acceptance for manual dues, cash, UPI, and bank-transfer payment records, and audited corrections. [Phase 2 acceptance report](reports/PHASE-2-MEMBER-FEES-ACCEPTANCE.md)

Phase 3 is the **gym pilot**. The local rehearsal passed with three synthetic gyms. The Phase 0 through Phase 3 database migrations are installed in the existing hosted STRIVA Supabase project as of 8 December 2026. The live pilot awaits staff assignment, deployment of the matching app, and acceptance with participating gyms. [Pilot readiness and hosted database checks](reports/PHASE-3-GYM-PILOT-READINESS.md)

Phase 4 adds **staff-authored workout and diet plans**. A member can have one current plan of each type, including members without a login. Owners can edit plans in their gym and trainers can edit only plans for their actively assigned members. Local Supabase and browser acceptance passed. Hosted rollout is pending. [Member plans API](STRIVA_V2_API_SPEC.md#staff-authored-member-plans)

Phase 5 adds **multi-gym switching**. Staff can select a gym they own or serve, and the app opens a fresh workspace with the role and records for that gym. Local acceptance covered two owner gyms, an assigned trainer gym, revoked access, and selection persistence after refresh. Hosted rollout is pending. [Workspace API](STRIVA_V2_API_SPEC.md#identity-and-tenant-authorization)

Phase 6 adds **platform gym administration**. A verified platform administrator can search the gym directory, create a gym with its primary location and first owner, assign a first owner to an unowned gym, and open the gym workspace. Local acceptance verified role enforcement, duplicate submissions, concurrent owner assignment, audit records, and the mobile setup form. Hosted rollout is pending. [Platform administration API](STRIVA_V2_API_SPEC.md#platform-gym-administration)

## Production roadmap

The first production release is an invite-only staff pilot on the existing Hostinger and Supabase setup. Use a separate staging target and synthetic records to verify the release candidate. Keep trial memberships, public self-service onboarding, and subscription activation outside the pilot.

| Phase | Work and exit gate |
| --- | --- |
| 1. Reliability and staff UX | Cover successful zero versus failed member counts, independent membership and attendance failures, and staff workflow accessibility. Complete the additional workflow designs in the existing Figma file and approve them before porting. Verify 320, 390, 834, and 1440 px, one physical phone, and one screen-reader walkthrough. |
| 2. Release candidate and staging | Reconcile the release branch against the latest remote main. Require the **Staff pilot checks** workflow and a passing runtime dependency audit before merging. Confirm the Node major on Hostinger and use it in CI, staging, and production. Build the frontend against explicitly selected public environment values and package both builds and locked runtime dependencies from one reviewed commit. Reconcile the hosted migration history and verify both clean installation and upgrade in staging. Verify staff Auth, two-gym isolation, permissions and RLS, workflows, readiness, load, backup restoration, and application rollback. |
| 3. Invited production pilot | After staging sign-off, merge through a reviewed pull request and deploy the verified candidate. Confirm domain, TLS, Auth redirects, monitoring, recovery ownership, and the production target. Remove demo access before adding approved staff and any real roster data. Start with one or two gyms and review an operating week before widening access. Pause onboarding for isolation, integrity, sign-in, or daily workflow failures. |

### Release status

- The local dashboard now propagates failed member counts and retries membership and attendance analytics independently. The attendance desk distinguishes unavailable totals from valid zeros. Trainer details and assignments share one keyboard-accessible drawer.
- Local release checks passed against a clean lockfile install on 8 December 2026. Both TypeScript checks, both builds, 44 frontend tests, and 192 focused backend tests passed. GitHub branch protection and the hosted runtime still need verification.
- The current release candidate uses Zod 4.6.7 in both workspaces. Compatibility checks covered validation defaults, partial updates, PostgreSQL IDs, and the staff API. The follow-up runtime audit reported zero vulnerabilities, down from one High finding. [Zod advisory](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5)
- Figma access for the additional workflow layouts is pending. The existing approved Owner Dashboard is the visual baseline.
- The hosted Supabase ledger reported seven applied migrations on 8 December 2026. The local Phase 4 member plans migration `20261208075459` and Phase 6 platform gym administration migration `20261208082427` were absent from that ledger. The connected STRIVA project showed only its default branch. Resolve a separate staging target and verify its migration baseline before changing the hosted project. Staging sign-off, a current production recovery rehearsal, and real-gym acceptance remain release gates. [Hosted pilot rehearsal](reports/PHASE-3-GYM-PILOT-READINESS.md) · [Dashboard review](reports/STRIVA-OWNER-DASHBOARD-IMPLEMENTATION-REVIEW.md)
- The fresh local staging rehearsal installed the staff schema against native Supabase, restored a synthetic backup to a separate database, and verified owner, trainer, platform admin, notification, and database permission boundaries. The seven owner screens passed Edge layout checks at 320, 390, 834, and 1440 px. Hosted staging credentials, phone and screen-reader acceptance, email delivery, and deployment checks are pending. [Staging setup and verification commands](STRIVA_STAGING_SETUP.md)
