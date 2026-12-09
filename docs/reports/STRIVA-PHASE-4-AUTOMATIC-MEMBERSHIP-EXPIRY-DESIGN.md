# STRIVA V2 Phase 4 automatic membership expiry design

**Proposed policy.** Automatic expiry was selected for design on December 9, 2026. The rules below require approval before implementation. Production remains gated by Phase 0. [Release blockers](STRIVA-PHASE-0-CLOSURE-PLAN.md)

## Proposed policy

The expiry rule applies to new gym attendance check-ins by a member's canonical membership ID or linked user ID.

| Member record | Effective state and new check-in |
| --- | --- |
| Manually inactive | Show **Inactive** and deny check-in. Staff explicitly reactivate the member. |
| Active with no date | Show **No expiry date** and allow check-in. Staff can deliberately choose this state. |
| Active with a future date | Show **Active** and the valid-through date. Allow check-in. |
| Active on the valid-through date | Show **Expires today**, and allow check-in throughout that gym-local day. |
| Active after the valid-through date | Show **Expired** and deny new check-ins from the start of the next gym-local day. |
| Active with a date and no valid gym timezone | Show **Expiry unavailable** and return an actionable retryable error for check-in. Existing authorized checkout remains available. |

Use zero grace days in the initial policy. Staff can extend the valid-through date through the normal renewal action. A new date of today or later restores expiry eligibility for a manually active member. An inactive member requires a separate reactivation. Trainer assignment and plan access keep their existing eligibility rules. A visit already in progress remains visible and can be checked out under existing authorization. Trial handling stays outside this phase. Preserve historical rows and reconcile any stored legacy statuses before enabling enforcement.

Use the valid primary location timezone, then the existing organization branding timezone, in the same order as attendance reporting. Validate each gym's configured timezone before rollout because legacy defaults can be valid timezone names for a different region. Compare calendar dates in the selected timezone. For a valid-through date of December 15, 2026 in `Asia/Kolkata`, the member can check in at `18:29:59Z` on December 15 and is expired at `18:30:00Z`. Verify both daylight-saving transitions with the same policy. [Attendance calendar](../../backend/src/modules/attendance/attendanceCalendar.ts) · [Legacy defaults](../../backend/supabase/migrations/008_multi_tenant_saas_foundation.sql)

## Current behavior and local evidence

The member editor and database save the manual status and optional renewal date independently. The profile and directory compare the date with India time, the Fees overview also uses India time for its renewal count, and the dashboard counts manual Active records. The check-in RPC currently validates the gym, optional location, and duplicate check-ins. Its membership lookup has no expiry or manual-status condition. [Member form and date indicator](../../src/design-system/owner/MemberOnboarding.tsx) · [Check-in RPC](../../backend/supabase/migrations/20261207132952_phase1_member_onboarding.sql#L278) · [Fee overview](../../backend/supabase/migrations/20261207144455_phase2_manual_member_fees.sql#L176) · [Dashboard counts](../../backend/src/modules/analytics/ownerAnalytics.service.ts#L179)

On December 9, a guarded rollback-only PostgreSQL rehearsal in the local owner demo accepted check-in for both a past-date active fixture and a manually inactive fixture. It kept manual status unchanged on a date extension or clear, kept the renewal date unchanged after full fee settlement, and recorded only generic member-update audit rows. All 23 focused onboarding and manual fee tests passed on Node 22.23.5. These results describe the existing local implementation.

## Proposed implementation and data changes

### Enforcement and reporting

1. Keep manual status and `gym_member_details.renewal_date` as the durable inputs. Derive effective state from those values and the gym calendar, including at midnight.
2. Apply expiry in the canonical check-in transaction after acquiring the existing membership row lock. Capture the decision time after the lock. Preserve existing gym, location, role, and duplicate checks. Verify both membership identifiers take the same path. While enforcement is active, the Express fallback must refuse to write if the guarded RPC is unavailable. Inventory effective direct `INSERT` paths on `attendance_logs`, including previous app artifacts and browser roles. The permission review must establish that every reachable writer enforces the rule. If any direct writer must remain supported, include a narrowly scoped database insert guard and prove rollback compatibility before activation. Keep checkout and previous visits outside the expiry rule. [Attendance route](../../backend/src/modules/attendance/attendance.routes.ts) · [Legacy fallback](../../backend/src/modules/attendance/attendance.service.ts#L41)
3. Have the backend supply the verified gym day and effective states to the directory, profile, attendance candidate list, and dashboard. Label manual **Active/Inactive** separately where staff can edit it. Keep total member records independent of expiry. Count expired and inactive memberships separately, and mark date-dependent counts unavailable when the timezone is invalid. Make the Fees **renewals in 30 days** metric use the gym calendar while preserving the existing financial posting and overdue-debt calendar. Ensure long-lived pages revalidate near the cutoff, and always recheck at submission.

### Renewal and history

1. Reuse the scoped member edit flow for a clearly labelled **Renew membership** action. The owner or authorized scoped administrator chooses a new valid-through date. The normal editor may correct an existing date or explicitly clear it. For date changes, compare the expected previous date under the existing lock. Return a redacted conflict and ask staff to reload if a concurrent edit won. Contact or status-only edits should omit the date so an old form cannot restore it. Keep older callers and CSV-created records compatible during rollout. [Scoped member edit](../../backend/src/modules/organization/memberOnboarding.controller.ts) · [Current API contract](../STRIVA_V2_API_SPEC.md)
2. Store the gym, actor, member, timestamp, previous and new date in the same transaction as the successful edit. Review reuse of `organization_audit_logs` and its existing metadata column first. Write an event for an initial set, an actual change or an explicit clear. Repeated identical values and unrelated edits create no date-change event. Roll back both changes if the transaction fails. Automatic expiry follows the date and requires no row update, so there is no synthetic `member updated` event at midnight. [Existing audit schema](../../backend/supabase/migrations/008_multi_tenant_saas_foundation.sql#L108)
3. Verify that browser roles cannot insert, edit or delete the proposed history events or spoof the actor. The existing audit insert policy checks gym membership. A new event name alone does not prove event authorship. Review effective permissions and the narrowest event-specific safeguard before reusing this table. If trusted events cannot be isolated while preserving other audit callers, present a separate server-only history storage proposal for approval. Bounded, owner-authorized history display is optional pending approval. Earlier overwritten dates cannot be reconstructed. [Audit policies](../../backend/supabase/migrations/phase_8b_organization_staff_foundation.sql#L229)
4. Keep fee settlement, voids, corrections and allocation behavior independent. Renewal edits update the membership date and its audit history. Fee operations continue through the existing ledger.

## Acceptance checks before enforcement

| Check | Required evidence |
| --- | --- |
| Calendar and status | Final second of the valid-through day and first second of the next day agree across the check-in API, profile, directory and dashboard. Test a 23-hour and 25-hour day, an undated member, manual inactivity, invalid timezone and legacy defaults. Verify exactly which gyms would gain newly expired members before activation. |
| Attendance and tenant scope | Verify both identifier forms, foreign gym and location denial, existing role checks and duplicate prevention. Confirm checkout can close a visit that started before expiry. Exercise a check-in waiting on a renewal transaction at midnight and confirm the committed date determines eligibility. Test the currently deployed and candidate app artifacts for any unguarded write path. |
| Renewal and fees | Verify create, extend, clear, unchanged values, a backdated correction, an inactive member's renewal, two competing edits, audit-failure rollback and payment independence in an isolated database. |
| Audit evidence | Verify actor identity is server-derived, only authorized staff can see member history, and crafted browser events cannot be confused with server-recorded renewal history. Test append and row visibility with separate roles. |
| Release and rollback | Validate the schema, role privileges, operational timezone and both artifacts before enforcing expiry. A rollback to an earlier app must preserve the database eligibility boundary. If that artifact depends on an unguarded path, pause affected check-ins and use an approved forward fix. |

Approval is needed for valid-through semantics and grace days, the treatment of undated and manually inactive records, unavailable timezones, date overrides and audit visibility. Review the exact forward migration separately after those choices. Local fixture testing is available. The single hosted STRIVA project remains production-linked, and no hosted staging project is planned under the current instruction.
