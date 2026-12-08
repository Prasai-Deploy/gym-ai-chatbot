# STRIVA V2 Phase 3 — Gym pilot readiness

The local rehearsal passed on 7 December 2026 using native Supabase Auth and PostgREST and three synthetic gyms. On 8 December 2026, the existing STRIVA Supabase project was upgraded in place for the pilot.

## Rehearsal results

| Check | Observed result |
| --- | --- |
| Daily operations | Each gym completed CSV onboarding, trainer assignment, check-in and checkout, recording a fee payment, and correcting the payment. Trainers saw their own rosters. A second gym and anonymous callers were denied access. |
| Roster and attendance volume | A 1,499-row import brought one gym to 1,501 members with an exact count and correct last page. The attendance desk returned all 1,252 visits in its total, showed one active session, and displayed the latest 30 activities. |
| CSV exports | Member, attendance, active trainer assignment, and fee history CSVs matched their gym’s records. Fee exports retained correction and actor information. Formula-like text was escaped. An owner downloaded the 1,501-row member CSV and fee history at 1,360 px and 390 px. |
| Regression checks | 160 focused backend tests, 27 frontend tests, both TypeScript checks, and both production builds passed. |

### Local response times

Each endpoint was sampled 12 times in batches of three simultaneous requests against the synthetic data. These timings include the localhost HTTP response and are a baseline for the live pilot.

| Endpoint | Median | P95 |
| --- | ---: | ---: |
| Member directory | 36 ms | 53 ms |
| Attendance desk | 34 ms | 38 ms |
| Trainer roster | 29 ms | 32 ms |
| Fee overview | 281 ms | 299 ms |
| 1,252-row attendance CSV | 90 ms | 109 ms |

## Backup and recovery

A 3,335,953-byte local logical backup was restored into a fresh, separate Supabase stack. Backup took 523 ms and database restoration took 1,116 ms after the stack was provisioned. The SHA-256 was `e50661f19872159a3fab9deb32260778120cfa0dd5c9ecb925f178d86987bdea`. The raw archive stays in the ignored local workspace cache.

Scoped record counts and content fingerprints matched for 1,508 membership rows, 1,505 member detail rows, four imports, 1,254 attendance records, three assignments, nine fee entries, six Auth users, and six Auth identities. The rehearsal loaded Auth users before identities and restored application schema objects and data around the target’s managed Auth schema. Staff authenticated afresh on the recovered service. The recovered app served the roster, attendance counts, fee balances, and CSV exports, enforced gym boundaries, and accepted a new member write. [Supabase backup and restore overview](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore)

## Hosted database upgrade

The six versioned Phase 0 through Phase 3 migrations were applied atomically on the default branch of `gym-ai-chatbot` (`ymrblyiwohvxptiqjfsi`). Supabase migration history lists all six versions. The hosted schema matched the baseline used for the local rehearsal. Before applying the migrations, an encrypted application backup was saved in the ignored local workspace cache. The archive was read in full and verified. Its plaintext SHA-256 is `768f6d61a6d6d4e30d3af8e62e4b772f4882d0ff8f012e77f7cd5d5dcd2fd01c`.

The release transaction compared counts and contents of existing rows across 99 application tables plus Auth users and identities. It preserved all seven Auth accounts and the existing gym. All five new tables have row-level security, and the eleven new gym RPCs are restricted to the server role. The hosted Data API returned the expected empty export for a nonexistent gym using the server role and denied the anonymous request. All seven existing identities were denied access to the gym because it has no owner or staff memberships. Positive staff sign-in and hosted workflow acceptance are pending staff assignment.

At the time of the upgrade, four Google accounts had no password. Those accounts were included in the later owner-approved account cleanup.

### Hosted database cleanup

Migration `20261208070000_remove_redundant_indexes.sql` removed 15 non-unique indexes covered by equivalent unique indexes. Each removal checks the table, key columns, sort options, operator classes, and index state. A local rehearsal confirmed that the cleanup preserves all 15 unique constraints and aborts if a replacement index is missing. Hosted checks confirmed the migration history, all 15 retained constraints, row-level security on the five new gym tables, and server-only export access.

The inventory found 104 application tables, 74 of them empty. Empty tables include the new dues ledger and member imports, plus workout, nutrition, and exercise tables retained for later phases. Before the approved account cleanup, all seven Auth accounts had profiles and five had signed in within 30 days.

### Hosted account cleanup

With the project owner's approval, the six non-demo Auth accounts and their linked records were permanently deleted from the hosted database in one transaction. A rollback rehearsal confirmed the scope first. The cleanup removed six profiles, five linked subscription records, six Auth identities, 16 Auth sessions and 27 refresh tokens, as well as three matched legacy accounts and their associated access-list entries. Three unrelated legacy user rows were outside the approved deletion scope.

An independent read after commit confirmed that `demo@sweatfix.com` was the only remaining Supabase Auth account. Its identity, profile, subscription and existing UUID were preserved. The existing gym, its location, gym plans and seven database migrations were preserved.

### Hosted rehearsal with demo staff

At the project owner's request, two confirmed email-and-password demo accounts were created and given owner and trainer access to the existing `striva-default` gym. Both signed in using hosted Supabase Auth and opened the Phase 3 workspace on the private release preview. The owner opened the member directory. The trainer opened their own roster and was denied the member directory.

A rolled-back hosted database rehearsal verified member import, trainer assignment, attendance check-in, manual dues and payment correction, and all four scoped export datasets. A separate read confirmed the rehearsal left zero members, imports, visits, trainer assignments or fees. The release bundle was built against the hosted project. The public Hostinger deployment still needs the Phase 3 app, and real staff acceptance remains pending.

## Live pilot entry and exit

1. Confirm participating gyms and their owners and trainers. Assign staff access to the approved accounts and obtain approval for any real roster data used there.
2. Deploy the matching app and repeat sign-in, two-gym isolation, exports, and recovery checks on the hosted environment.
3. Have the gym staff onboard their roster, record attendance, make a trainer assignment, reconcile a manual fee payment, and export their records during normal use. Log blocked tasks, balance discrepancies, access issues, and hosted response times.
4. Close the pilot when staff can finish those workflows without developer help, the hosted recovery rehearsal passes, and the issues blocking daily operations are resolved.
