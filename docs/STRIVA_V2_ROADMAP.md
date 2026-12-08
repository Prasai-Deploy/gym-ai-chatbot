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
