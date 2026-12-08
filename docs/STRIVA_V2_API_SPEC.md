# STRIVA V2 staff API

## Identity and tenant authorization

Staff sign in with email and password. Password reset links use `/auth/callback?flow=recovery`.

Before sign-in, `GET /api/v1/public-config` supplies `supabaseUrl` and `supabasePublishableKey`. The response uses `Cache-Control: no-store` and returns `503` when the public settings are unavailable.

Staff endpoints under `/api/v1` require a bearer token verified with Supabase Auth. The server resolves the organization from active staff membership or direct ownership. Trusted platform administrators can request a gym that the server verifies exists. A tenant selector is checked against server-side authorization, and conflicting selectors produce `403`.

`GET /api/v1/identity/workspace` returns the verified workspace:

```json
{
  "success": true,
  "data": {
    "userId": "<verified Auth user ID>",
    "role": "Trainer",
    "organizationId": "<verified organization ID>",
    "gyms": [
      { "id": "<verified organization ID>", "name": "West Gym", "role": "Trainer" }
    ]
  }
}
```

The supported roles are `Organization Owner`, `Trainer`, and `Platform Super Admin`. A platform administrator without a selected gym may receive a null organization ID. Missing or invalid authentication returns `401`. A user without qualifying staff access receives `403`.

The workspace lists gym choices based on direct ownership and active owner or trainer membership. Staff can pass `organization_id` to select a gym and receive their role in that gym. After verification, the app sends the selected gym in `X-Organization-ID` on requests for the current workspace, including roster, attendance, fees, plans, analytics, and notifications. The server rechecks the selection and role on each request. An unassigned, suspended, or conflicting selection returns `403`.

When an expired session sends staff back to sign-in, the client retains the allowed workspace route. A Fees link can retain one canonical member UUID. Access to the ledger is checked again after sign-in.

## Gym operations

| Route family | Scope |
| --- | --- |
| `/organizations`, `/organizations/current`, and explicit organization paths | Verified owners and scoped platform administrators. Includes member and staff records, branding, and location reads. |
| `POST /organizations/invitations/accept` | Verified signed-in invitee. Only owner and trainer invitations can grant staff access. |
| `/organizations/current/notifications` | Verified owners and scoped platform administrators. |
| `GET /trainers/:trainerUserId` | Verified owners and scoped platform administrators, or the signed-in trainer reading their own roster. |
| `GET /trainers`, `POST /trainers/assignments`, `DELETE /trainers/assignments/:assignmentId` | Verified owners and scoped platform administrators. |
| `/attendance` and attendance aliases under `/analytics` | Verified owners and scoped platform administrators. Check-ins reject members and supplied locations outside the verified gym. |
| `/analytics` operational views | Verified owners and scoped platform administrators. Owner metrics page through tenant-scoped inputs so counts include rows beyond a single Data API page. Retained reports cover attendance, workouts, and nutrition. |

`GET /health` and `GET /api/v1/health` are health checks. Existing authorized admin exercise and workout catalog routes remain.

### Trainer roster

`GET /trainers` returns the roster in `data` and gym-wide coverage in `summary`. The summary contains `registeredTrainers`, `activeTrainers`, `assignedMembers`, and `unassignedMembers`. Coverage counts active enrolled members and uses distinct member IDs across valid active assignments. The optional `search` filters `data` by trainer name or email without changing `summary`. A storage failure returns an error for retry.

### Member directory

`GET /api/v1/organizations/current/members` and the verified explicit-organization equivalent accept `page` (1–10,000), `limit` (1–100), `search` (literal name or email substring), `status`, and `role`. The response keeps the existing `data` array and `pagination` object. The database calculates the filtered total even when the requested page has no items. During migration rollout, a compatibility read rejects truncated results with retryable `503 GYM_DIRECTORY_UPGRADE_REQUIRED`.

### Member onboarding

The member directory returns the canonical gym membership `id`, a nullable legacy `userId`, and optional `phone` and `renewalDate`. Search covers name, email, and phone. Phone lookups accept the stored international form or contiguous local digits without spaces or separators. Owners and scoped platform admins manage roster records through the verified gym paths below. Substitute `/organizations/:id` for `/organizations/current` when explicitly selecting a gym.

| Method and path under `/api/v1` | Behavior |
| --- | --- |
| `POST /organizations/current/members` | Creates a member and returns `201`. Send `name`, with optional `email`, `phone`, `status`, and `renewalDate`. |
| `PATCH /organizations/current/members/:memberId` | Updates the supplied fields of a member in the verified gym. Explicit `null` clears email, phone, or renewal date. |
| `POST /organizations/current/members/import/preview` | Accepts a UTF-8 `text/csv` body and returns row status and counts. The template fields are `name,email,phone,status,renewal_date`. The limit is 2,000 records and 1 MiB. |
| `POST /organizations/current/members/import/confirm` | Revalidates the CSV and creates eligible rows. Repeating the same file returns the recorded outcome for that gym. |

New members default to active. Membership status accepts `active` or `inactive`; renewal dates use `YYYY-MM-DD`. Matching name and contact within a gym produces `409` on a manual create or contact change. CSV import also flags a name-only match for review. Invalid data returns `400`, out-of-scope member IDs return `404` on edits, and oversized uploads return `413 CSV_TOO_LARGE`.

`POST /attendance/checkin` and `GET /attendance/history` accept `memberId` or the legacy `userId`. `POST /trainers/assignments` accepts `trainerUserId` with either `memberId` or the legacy `memberUserId`. Trainer and attendance responses include the canonical member ID where available. Owner attendance analytics count accountless and linked members.

### Front-desk attendance reporting

The primary location's timezone defines the gym's reporting day, with the organization's branding timezone as a fallback. A day starts at local midnight and ends just before the next local midnight. Check-ins count on their check-in day. Completed visits count on their checkout day.

| Endpoint | Response |
| --- | --- |
| `GET /attendance/today` | `data.reportingDay` gives the local `date` (`YYYY-MM-DD`) and `timezone`. `totalCheckInsToday` and `completedVisitsToday` are separate counts. `activeSessions` and `currentlyInsideCount` include open visits from every date. `recentActivity` contains up to 30 visits with a check-in or checkout today, newest event first, with `checkedInToday` and `checkedOutToday` flags. |
| `GET /attendance/trend` | `data.reportingDay` identifies the same gym day. `data.days` contains seven `{ date, checkIns }` rows from oldest to newest, ending today. |
| `GET /organizations/current/overview` | `metrics.todayCheckIns` follows the gym's reporting calendar. `metrics.currentlyInFacility` counts open visits independently. |

When neither timezone setting is valid, `reportingDay` and daily counts are `null`, and `recentActivity` and trend `days` are empty. Open-session reads and checkout remain available.

### Gym record exports

`GET /api/v1/organizations/current/exports/:dataset` downloads a UTF-8 CSV for verified owners and scoped platform administrators. The verified explicit-organization route provides the same capability. Each export includes the gym’s own records.

| Dataset | Contents |
| --- | --- |
| `members` | Member IDs, contact details, status, and renewal dates. |
| `attendance` | Visit times, status, member IDs, and gym location for check-ins in the selected period. |
| `trainer-assignments` | Current assignments for active trainers and their member IDs. |
| `fees` | Fee ledger entries recorded in the selected period, including paise amounts, corrections, and the recording actor. |

Attendance and fee exports require `from` and `to` dates in `YYYY-MM-DD`, covering up to 90 inclusive India calendar days. The export returns `413 GYM_EXPORT_LIMIT` if it exceeds 20,000 rows. CSV text that would be interpreted as a spreadsheet formula is escaped, and download responses use `Cache-Control: private, no-store`.

### Manual member fees

Verified gym owners and scoped platform administrators can record membership dues and log money the member has already paid to the gym. The API uses integer INR paise. Its gym and actor values come from the verified server request.

| Method and path under `/api/v1/organizations/current` | Behavior |
| --- | --- |
| `GET /fees` | Returns outstanding and overdue amounts, active memberships renewing in the next 30 days, and a page of member balances. Accepts `page` and optional member-name `search`. |
| `GET /members/:memberId/fees` | Returns member totals, dues, and payment and correction history. Accepts independent `duePage` and `historyPage` parameters. |
| `POST /members/:memberId/fees` | Appends a fee entry and returns its ID. Each action requires a UUID `requestKey` for idempotent retry. |

The same routes support the verified explicit-organization path. The request body also requires `kind` and these action fields.

| Action | Fields |
| --- | --- |
| `due` | `label`, `amountMinor`, `dueOn` |
| `payment` | `dueId`, `amountMinor`, `receivedOn`, `method`, optional `reference` |
| `correction` | `targetId` for the current payment or correction, replacement `amountMinor`, `receivedOn`, `method`, optional `reference`, and `reason` |
| `void` | `targetId` for an unpaid due or current payment, and `reason` |

Payment methods are `cash`, `upi`, and `bank_transfer`. Dates use `YYYY-MM-DD`. The India calendar determines overdue dates and the latest permitted payment date. Partial payments reduce the outstanding balance. Corrections and voids append to history with the actor and timestamp. Exact request retries return their original ID. Requests that reuse a key with changed details, exceed the balance, or target a superseded entry return `409 GYM_FEE_CONFLICT`.

### Staff-authored member plans

Gym owners can view and edit plans for members of their gym. Trainers can view and edit plans only for their actively assigned, active members. Plans use the gym membership UUID, including for members without a login. Each member can have a current workout plan and a current diet plan.

| Method and path under `/api/v1/organizations/current` | Behavior |
| --- | --- |
| `GET /members/:memberId/plans` | Returns the current plans as an array in `data`. A member with no plans has an empty array. |
| `PUT /members/:memberId/plans/:kind` | Creates or updates the current workout or diet plan and returns it in `data`. |

A save requires title (1–100 characters), instructions (1–6,000 characters), and `expectedRevision`. Use 0 to create a plan and the last returned revision to edit it. Each saved plan includes kind, title, instructions, revision, and updatedAt. An identical retry by the same staff member can recover the current saved response. A conflicting revision returns `409 MEMBER_PLAN_CONFLICT`. A nonexistent or inaccessible member returns 404. The server resolves the gym and staff identity, and the database records the actor and revision in the gym audit log.

If a plan read or save confirms that access is unavailable, the client clears the cached content and closes the editor for that member. Staff can retry to recheck access from the server.

### Gym plan ledger

- `GET /api/v1/organizations/current/plan` and `GET /api/v1/organizations/:id/plan` return the current calendar-month plan for an authorized owner or scoped platform administrator. A gym with no current assignment receives `data: null`. Dates follow the India calendar, and `endsOn` is exclusive. Prices are integers in paise.
- `POST /api/v1/organizations/:id/plan-periods` records a plan month for a verified gym. Only a platform super administrator may call it. The body takes `plan` (`starter`, `growth` or `pro`), `version`, `startsOn` (the first day of a month, `YYYY-MM-01`), and `requestKey` (UUID). Submitting the same key and terms again succeeds without another record. A different assignment for the same month, or reusing the key with different terms, returns `409 GYM_PLAN_MONTH_CONFLICT`.
- A recorded month is an operator assignment. Checkout and recurring payment collection remain retired. The plan’s price and limits describe its commercial terms. Existing membership operations retain their current access rules until plan enforcement is implemented.

## Platform gym administration

Only a verified Platform Super Admin can use these routes. They do not require a selected gym.

| Method and path under `/api/v1/platform` | Behavior |
| --- | --- |
| `GET /gyms` | Returns 20 gyms per page in `items`, with `total` and `page`. Supports `page` (1–10,000) and literal `search` by gym name or slug. |
| `POST /gyms` | Creates a gym, its first location, and the initial owner in one transaction. Takes `name`, `slug`, `locationName`, and `ownerId`. Returns `201` with the new ID, or `200` for an exact retry by the same operator. |
| `PUT /gyms/:gymId/owner` | Assigns the first owner of an existing unowned gym. Takes `ownerId`. An identical assignment can be retried. |

`ownerId` is the UUID of an active Supabase Auth account with confirmed email. A gym slug contains 3–80 lowercase letters, digits, and single hyphens. Names and primary location labels contain 1–100 characters. An ineligible owner or unknown gym returns `404`. A duplicate slug, an existing different owner, or an incompatible membership returns `409 PLATFORM_GYM_CONFLICT`. Provisioning and owner assignment record the operator in the organization audit log.

## Retired routes

- `410 AI_RETIRED` for AI, coach, intelligence, and current-organization advisor routes.
- `410 CONSUMER_APP_RETIRED` for consumer profile/identity, exercise, workout, nutrition, progress, and integration routes. The legacy inbound wearable webhook continues to return `410 WEARABLE_WEBHOOK_DISABLED`.
- `410 BILLING_RETIRED` for consumer and organization billing, payment webhooks, and standalone financial analytics endpoints. Retired report types on the shared report endpoint return the same code after staff authorization.

The retired route prefixes reject before authentication or storage access. The shared report endpoint first authenticates the caller because it also serves active operational reports.
