# STRIVA owner feedback implementation

## Workspace setup and automatic renewal

The proposed self-service migration adds one service-only transaction to create a gym, primary location and initial owner together. It accepts the verified account from the server, requires a confirmed email and serializes first-workspace claims for the same account. A successful retry returns the existing workspace. The operator’s setup flow remains available. Public setup starts disabled until the reviewed migration, signup verification, and allowed callback URL are configured.

The renewal migration gives active members an explicit opt-in and a term length. A gym owner can enable it when the member has a current valid-through date. At the start of the next gym day after expiry, the job extends the term by the chosen number of months. After downtime it catches up through the current gym date in one transaction. It writes a dedicated history event with the previous date, new date, configuring staff member, and time. Missing timezones, inactive status, and cleared dates pause renewal. The scheduler changes the membership date and writes renewal history. Fees and payments continue through the manual ledger.

Gym workspace creation and auto-renewal require separate feature switches. Neither migration needs a new hosted project.

## Owner workflows

| Request | Implementation |
| --- | --- |
| Excel import | Download an Excel or CSV template, upload a file, review row-level results, then confirm eligible rows. Excel uses the first worksheet and the same server validation and duplicate detection as CSV. |
| Excel and CSV export | Download each available dataset as Excel or CSV. Download one workbook of member records, active trainer assignments, and attendance and fee history for the selected period. Attendance and fees use the existing 90-day window. |
| Member duration and identification | Use a start date and a term in whole calendar months, leave an unknown date blank, or enter an exact date. Copy the member ID from the profile and use it to open that member in the directory. |
| Member removal | Mark a member inactive or reactivate them from the profile. The attendance migration blocks new check-ins for inactive members. An open visit remains available for checkout. Member identity, assignments, attendance, and ledger history remain available. Permanent deletion remains a separate retention decision. |
| Email and WhatsApp | Send individual plain-text emails through Resend from the member profile and check delivery status in the profile. The gym owner's manual WhatsApp link remains available. |
| Callback requests | Create a private seven-day link for a member. The member can submit one request without signing in. The owner can open the profile and mark the request handled from the member directory. |
| Trainer management | The trainer roster links directly to existing staff invitations. Assignment and reassignment continue through the existing trainer workflow. |

## Local verification

| Check | Evidence |
| --- | --- |
| Frontend and focused backend | 70 frontend tests and 222 focused backend tests passed. The tests cover workbook parsing, formula handling, tenant-scoped workbook exports, term math, and setup account validation. |
| Builds and dependency audit | TypeScript and both production builds passed on Node 22.23.5. Public npm audit returned zero known findings after pinning the Excel library and its patched archive dependency. |
| Browser | Headless Chromium loaded the built app with isolated test responses. The signup and first-gym forms rendered at 320 px. The member duration workflow rendered at 1440, 834, 390, and 320 px without document overflow. The browser downloaded a valid Excel workbook template. |
| Database | The two candidate migrations applied to a disposable copy of the local verification schema. A rollback-only fixture checked service-role grants, setup retries, tenant boundaries, opposite gym timezones, opt-in, disable and inactive states, renewal history, and fee-ledger independence. The disposable database was removed. |

## Hosted activation

Hosted verification is pending. Review the dated migrations and keep the server switches off until the corresponding database and application evidence is approved. Self-service also needs Supabase email confirmation and an approved callback URL. The existing Phase 0 release blockers remain open.

### Communications and attendance

- Review the communications migration `20261209084132` and the inactive check-in migration `20261209084153` for the intended database. The attendance guard takes effect when its migration is applied. It preserves checkout of existing visits.
- Set `STRIVA_MEMBER_CALLBACKS=true` when the callback schema and deployed public route are verified. Share links privately, and generate a replacement if an unsubmitted link is misplaced.
- Configure `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, and `RESEND_WEBHOOK_SECRET` on the backend. Use a verified sender and configure the signed provider endpoint at `/api/v1/member-email/resend-webhook`. Subscribe to delivered, bounced, delivery delayed, failed, complained, and suppressed events for this integration. An authorized delivery test is still needed. [Resend send API](https://resend.com/docs/api-reference/emails/send-email) · [Resend webhook verification](https://resend.com/changelog/managing-webhooks-via-api)
- The new SQL fixture verified callback deduplication and tenant boundaries, email preparation and event ordering, and inactive check-in enforcement with open-visit checkout. The test used a disposable local PostgreSQL copy and rolled back the fixtures. The disposable copy was removed.
- The follow-up passed 72 frontend tests, 229 focused backend tests, TypeScript checks, and both production builds. Headless Chromium verified callback submission, the owner queue, link creation, and email compose at the requested widths with loopback fixtures. The fixture rendered a delivery event without contacting Resend.

## Full-stack rollout rehearsal

The working-tree build ran through local GoTrue, PostgREST and PostgreSQL against a disposable copy of the synthetic demo archive. The copy reproduced the five overbroad hosted ACLs. The ledger and gym-data migrations then restored the expected permissions. The gym-data migration passed repeat execution and direct service-role mutation checks. The local `postgres` role had the same `CREATE` access to the `public` and `private` schemas as its hosted counterpart. [Gym-data migration](../../backend/supabase/migrations/20261209085646_restore_gym_data_permissions.sql) · [Permission checks](../../backend/tests/integration/striva_gym_data_permissions.sql)

The actual HTTP and database paths passed member term creation, repeat import confirmation, the four-sheet workbook export, fee recording and reads, and plan version reads and month assignment. The rehearsal also verified inactive check-in denial after a permitted checkout, reactivation, a private callback with another gym denied access, opt-in date renewal with fees preserved, and verified owner setup with retry. The email path dispatched once through an intercepted provider request and accepted a signed delivery event. The disposable database and its Auth and Data API services were removed. The existing demo still responded on port 5290.

## Remaining production gates

1. Review and authorize the ledger and gym-data permission changes on the exact production project before applying the feature migrations. Confirm the required operations are still available once the grants are tightened. The production migration ledger has historical version differences, so select the reviewed files explicitly after reconciling the target. [Hosted privilege evidence](STRIVA-HOSTED-VERIFICATION-RESULTS.md)
2. Record the active and rollback Hostinger revisions and artifacts. Reverify the outstanding release-critical backend findings and agree on the hosted verification approach for the single production-linked Supabase project.
3. Review and approve commercial plan terms separately. Both the local archive and the hosted catalog were empty. The rehearsal seeded repository terms only in the disposable local copy to verify that the authorized assignment path works.
4. Once hosted prerequisites are signed off, activate the features, verify the Supabase signup confirmation flow, and configure the verified Resend sender and signed webhook. The first live delivery test needs an explicitly authorized test recipient.
