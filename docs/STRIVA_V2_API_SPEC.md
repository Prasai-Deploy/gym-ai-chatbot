# STRIVA V2 — REST API SPECIFICATION

## Current submission contract

Authenticated consumers can use the fitness and TRINETRA APIs without a subscription, regardless of retained billing configuration. The consumer AI allowance still uses the Phase 16B quota RPC.

Razorpay mandate setup returns `410 BILLING_RETIRED` at the checkout service and provider boundaries. Existing payment history and provider references are retained.

The application returns 410 with code BILLING_RETIRED for the consumer billing endpoints, organization billing endpoints, and the legacy financial and mixed executive analytics routes. Only attendance, workout, and nutrition report types remain available through the legacy report exporter. Pricing, checkout, and old billing pages redirect to supported pages. The billing sections below document retained historical behavior and are not part of the current application contract. The unapplied signup migration is required to stop historical subscription provisioning at the database layer.

## 1. GLOBAL API STANDARDS

- **Base Endpoint URL**: `/api/v1`
- **Format**: JSON (`Content-Type: application/json`)
- **Authentication**: `Authorization: Bearer <Supabase_JWT_Token>`
- **Error Format**: All non-2xx responses return a standardized `AppError` JSON body:
  ```json
  {
    "status": "error",
    "statusCode": 401,
    "message": "Invalid or expired token",
    "correlationId": "req_123456789"
  }
  ```

---

## 2. DOMAIN ENDPOINTS INVENTORY

### 2.1 Identity & Profile (`/api/v1/identity`)
- `GET /profile`: Fetch authenticated user profile details.
- `PUT /profile`: Update profile attributes (fitness level, primary goal).
- `GET /goals`: Fetch current active targets (weight, calories, macros).
- `PUT /goals`: Update active targets.

### 2.2 Multi-Tenant Gym Organizations (`/api/v1/organizations`)
- `GET /`: List gym organizations owned by or assigned to authenticated user.
- `POST /`: Create new gym organization (Gym Owner tier required).
- `GET /:id`: Fetch detailed organization profile.
- `GET /:id/members`: List organization members (Gym Manager role required).

### 2.3 Member Directory & Management (`/api/v1/members`)
- `GET /`: Search and list gym members with pagination & filtering.
- `GET /:id`: Fetch member progressive disclosure detail drawer data.
- `PATCH /:id/status`: Update member membership status (Active, Paused, Expired).

### 2.4 Workout Engine (`/api/v1/workouts`)
- `GET /plans`: List member routine plans.
- `POST /plans`: Create new workout routine plan.
- `POST /sessions/start`: Start an active workout session.
- `POST /sets`: Record completed set (weight, reps, rpe).
- `POST /sessions/:id/complete`: Complete workout session & generate volume summary.
- `GET /sessions/current`: Fetch active in-progress workout session.

### 2.5 Nutrition & Hydration (`/api/v1/nutrition`)
- `GET /daily`: Fetch today's calorie, macro, and hydration totals.
- `POST /meals`: Log a meal with calories and macros.
- `POST /water`: Log water intake (`{ "amountMl": 250 }`).

### 2.6 Progress Analytics (`/api/v1/progress`)
- `GET /summary`: Fetch health score, streak, 1RM progression, and weight delta.
- `POST /snapshots`: Log body composition measurement snapshot.
- `GET /benchmarks`: Fetch 1RM strength curves for major compound lifts.

### 2.7 TRINETRA AI Engine (`/api/v1/coach`)
- `POST /chat`: Send user prompt to TRINETRA.
  - Request: `{ "message": "What should I do today?", "conversationId": "optional-uuid" }`
  - Response: `{ "reply": "...", "conversationId": "uuid", "toolExecuted": "get_today_workout" }`
- `GET /history`: Fetch TRINETRA conversation message timeline.

### 2.8 Gym Operations & Attendance (`/api/v1/attendance`)
- `GET /live`: Fetch real-time gym occupancy and total check-ins today.
- `POST /checkin`: Record member QR code or turnstile check-in.

### 2.9 Consumer Billing and Subscriptions (`/api/v1/billing`)

- `GET /status` and `GET /invoices` require a Supabase bearer token and read only the caller's data. Status includes `hasAccess`, `hasVerifiedPaidAccess`, and the recorded trial and coverage dates. An unavailable database read returns an explicit server error.
- `POST /razorpay/checkout` accepts `{"interval":"monthly"}` or `{"interval":"yearly"}`. The server selects the plan, checks Razorpay pricing and returns `checkoutId`, `subscriptionId`, the public Checkout key, and the amount and currency. Monthly is 79,900 paise and annual is 699,900 paise, both INR. An existing active or unresolved subscription can return HTTP 409. `POST /checkout` returns HTTP 410.
- `POST /razorpay/verify` accepts `checkout_id`, `razorpay_payment_id`, `razorpay_subscription_id`, and `razorpay_signature`. A successful response confirms verified payment evidence. The ownership check can return HTTP 404. An unconfirmed or conflicting provider payment returns HTTP 409. The callback cannot select the paid interval or coverage dates.
- `DELETE /subscription` requests cancellation at the end of the current provider cycle for the caller's bound subscription. Scheduled cancellation retains verified access through the paid period. Confirmed provider cancellation caps access at the earlier of the verified period end and the provider termination timestamp. The invoice retains its original dates.
- `POST /webhook/razorpay` requires `X-Razorpay-Signature` over the original JSON bytes and `X-Razorpay-Event-Id`. The configured Razorpay account must match the signed payload. Required subscription and invoice writes commit with the event outcome. A provider subscription state or cancellation timestamp that has not caught up returns HTTP 503 and remains retryable. A confirmed later transition can supersede an older event with `processed: false` and `reason: SUPERSEDED`.
- Verified reversal deliveries return `processed: true` with a reason of `REFUND_STATUS_RECORDED`, `PARTIAL_REFUND_VERIFIED`, `FULL_REFUND_VERIFIED`, `DISPUTE_REVIEW_OPEN`, `DISPUTE_WON`, or `DISPUTE_LOST`. Unresolved evidence returns `processed: false` and `reason: RECONCILIATION_REQUIRED` after the review record commits. An older verified dispute outcome superseded by a committed outcome returns `processed: false` and `reason: SUPERSEDED`. A repeated delivery of a completed event returns `DUPLICATE`. A reused delivery ID with a different digest returns HTTP 409. Full refunds and verified dispute losses cap coverage for the affected invoice. A newer signed and provider-confirmed win clears that dispute’s cutoff. Any independent refund or other lost dispute continues to apply. Invoice history retains the original amounts and dates.
- `GET /admin/reversal-reviews?offset=0&limit=50` lists unresolved evidence, open disputes, and unacknowledged losses. It requires Platform Super Admin authorization. `limit` accepts 1–100. The response includes the signed event metadata, digest, provider verification evidence, review reason, and any operator decisions for each item.
- `POST /admin/reversal-reviews/decision` requires Platform Super Admin authorization. It accepts `eventId`, `action` (`recheck` or `dismiss`), and a nonempty `reason` of up to 1,000 characters. `recheck` fetches fresh provider evidence and applies the same financial rules, including for previously dismissed evidence. `dismiss` closes an evidence review or acknowledges a verified loss. Acknowledgment leaves the verified coverage cutoff in effect. For closed or withdrawn disputes, dismissal requires a verified final outcome. The server records the authenticated operator and decision time.

---

## 3. Authorization for administrative and organization routes

All protected routes validate the Supabase bearer token. Administrative access comes from server-managed `app_metadata.role` for platform administrators, or active membership or recorded ownership in the selected organization. Tenant routes accept an organization ID through the route, `x-organization-id` header, or `organization_id` query or body field where applicable. All supplied selectors must agree. Unavailable or unauthorized organization selections return HTTP 403. An invalid bearer token returns HTTP 401.

| Endpoints | Authorization |
| --- | --- |
| `POST /api/v1/admin/workouts/programs` and `POST /api/v1/admin/workouts/programs/:programId/versions/:versionId/publish` | Platform Super Admin. The shared catalog has platform-wide scope. |
| `POST /api/v1/admin/exercises`, `PUT /api/v1/admin/exercises/:id` and `DELETE /api/v1/admin/exercises/:id` | Platform Super Admin. Exercise edits use the existing update route. |
| `POST /api/v1/admin/assign-plan` | Platform Super Admin. The legacy assignment uses a platform-wide user key. |
| `GET /api/v1/billing/admin/metrics` | Platform Super Admin. Returns platform subscription aggregates. |
| `GET /api/v1/organizations/current/billing/financials`, `GET /api/v1/billing/organization/financials` and `GET /api/v1/analytics/financials` | Owner of the selected organization or Platform Super Admin with a verified organization selection. The organization aliases expose the same scoped financial summary. |
| `/api/v1/organizations/current/advisor/*` | Owner or active gym manager of the selected organization, or Platform Super Admin with a verified organization selection. Advisor conversations and messages are scoped to the caller and organization. |

Member workout plan changes accept `title`, `description`, `schedule`, and `is_active` on the existing personal routes. The server binds the plan to the caller, rejects a supplied organization assignment, and checks ownership of any plan referenced when starting a session.

## 4. PROHIBITION OF FRONTEND MOCK FALLBACKS

**STRICT RULE**: Frontend API clients (`httpClient.ts`, `useStrivaApi.ts`) must **NEVER** catch network or HTTP errors and silently return fake JSON data in production. All API failures must propagate clean error notifications to the UI.

## 5. Phase 16A consumer product mode

The server configuration `STRIVA_PRODUCT_MODE` accepts `mvp_free` (default) or `subscription` (retained billing behavior for future reviewed reactivation). Unknown values fail configuration validation. Request headers, bodies, query strings and user-editable Auth metadata cannot select the mode.

In `mvp_free`, a verified Supabase identity receives the `MVP_FREE` entitlement for consumer fitness features. Access does not read or write subscription records, extend trials, reconcile payments or grant an administrative/organization role. Missing, expired, canceled and historically paid subscriptions produce the same free entitlement. Authentication, ownership, tenant selection, RBAC, Zod validation and rate limits remain enforced.

`GET /api/v1/billing/status` is an authenticated compatibility read. Core fitness routes do not request this endpoint or construct a subscription repository in free mode. The status response is:

```json
{
  "success": true,
  "data": {
    "productMode": "mvp_free",
    "consumerBillingEnabled": false,
    "state": "MVP_FREE",
    "hasAccess": true,
    "hasVerifiedPaidAccess": false,
    "entitlement": {
      "state": "MVP_FREE",
      "hasAccess": true,
      "tier": "free",
      "reason": "AUTHENTICATED_MVP_ACCESS"
    },
    "subscription": null,
    "limits": { "ai_queries_daily": 100, "ai_plans_monthly": 10, "pt_assignment": false, "history_days": null },
    "daysRemaining": 0,
    "trialEndsAt": null,
    "currentPeriodEnd": null,
    "tier": "free",
    "status": "mvp_free",
    "cancelAtPeriodEnd": false
  }
}
```

`subscription: null` and `hasVerifiedPaidAccess: false` describe the free access decision; they do not assert the absence of historical records. Historical invoice reads at `GET /api/v1/billing/invoices`, protected platform billing metrics and reversal review tools remain available under their existing authorization.

The following consumer mutations return HTTP 410 with `error.code: CONSUMER_BILLING_DISABLED` before provider or database side effects:

- `POST /api/v1/billing/checkout`
- `POST /api/v1/billing/razorpay/checkout`
- `POST /api/v1/billing/razorpay/verify`
- `DELETE /api/v1/billing/subscription`
- `POST /api/v1/billing/webhook/razorpay` (including previously signed consumer callbacks)
- `POST /api/v1/billing/webhook` (legacy unsigned endpoint)

Purchase and cancellation requests still require bearer authentication. Consumer reconciliation application is disabled at the operator command and service boundaries. Organization billing has separate tenant and role checks.

Free-mode chat uses the Phase 16B PostgreSQL allowance documented below, plus per-process minute and failure protection. The compatibility status limit `ai_plans_monthly` describes a legacy setting. Chat has no separate atomic monthly plan counter. Free access places no subscription-based time restriction on fitness history (`history_days: null`).

Retired pricing and membership URLs redirect signed-in users to `/v3/dashboard`. Old consumer billing and checkout returns redirect to authenticated `/past-payments`. That screen reads only `GET /api/v1/billing/invoices`, which scopes history to the verified account using its bearer token and user ID. There is no consumer invoice lookup by ID or write endpoint.

## 6. Phase 16B persisted fitness contracts

Phase 16B preserves `mvp_free` access. The additive `backend/supabase/migrations/phase_16b_core_mvp.sql` is a review artifact; it must not be applied to a shared project without separate authorization. Feature routes continue to require verified authentication and enforce the caller's UUID. Existing user IDs, trials, billing records and migration files are preserved.

### Workouts

- `GET /api/v1/workouts/exercises` returns up to 500 actual exercise-library IDs/names for plan selection.
- `POST /api/v1/workouts/plans` and `PATCH /api/v1/workouts/plans/:id` accept a canonical `schedule.exercises` array of `{ exercise_id: UUID, target_sets: 1..20, target_reps: 1..100 }`. An array has 1..50 unique exercises. Titles are trimmed and limited to 255 characters. An old plan without this schedule is retained but cannot be started as an executable plan.
- `POST /api/v1/workouts/sessions/start` accepts `{ planId?: UUID, title?: string }`. A supplied plan must belong to the caller; actual library names and prescribed sets/reps are stored in the new `exercise_snapshot` column. Later plan edits do not change this snapshot. The existing unique active-session index arbitrates concurrent starts; an existing session can be resumed.
- `GET /api/v1/workouts/today` and `GET /api/v1/workouts/sessions/:id` include persisted sets for the active/selected session. Cross-user detail access is denied before set retrieval.
- `POST /api/v1/workouts/sets` accepts `{ sessionId, exercise_id?, set_number?, reps, weight_kg, rpe? }`. The actual executable UI always supplies the library ID and stable set number. `log_consumer_workout_set` locks the owned session, rejects closed sessions, rejects exercises/slots outside the session snapshot, and makes an identical retry idempotent. A retry with conflicting values returns HTTP 409.
- `POST /api/v1/workouts/sessions/:id/complete` checks every prescribed slot under the same session lock before committing completion. Missing slots return HTTP 409. Repeating an already completed request returns its saved state. Resume no longer resets the original start timestamp.
- `GET /api/v1/workouts/history?limit=20&offset=0` returns owned session rows, ordered by creation time and ID. Limit is 1..100; offset is 0..1,000,000. The UI loads older pages and can reopen a completed session via `/v3/workout?session=<id>`.

Older ad hoc sessions remain readable without invented exercise names or restored fake set state. Their existing set records are retained. New plan execution uses the canonical saved snapshot.

### Conversations and AI cost protection

Conversation creation, scoped history reads, user writes and assistant writes must succeed. JSON chat returns an explicit error on failure. Streaming tokens may arrive while generation is in progress, but `event: done` is sent only after the assistant row is saved; a persistence failure sends `event: error` without a success event. Persisted history includes message IDs and creation timestamps. The selected conversation is retained in `/v3/coach?conversation=<id>` for refresh restoration.

The Phase 16A in-memory daily counter is superseded by `consume_consumer_ai_quota(user_id)`. This server-only RPC atomically reserves one of 100 consumer AI requests in a 24-hour window starting with the first accepted request after the previous window expires. A PostgreSQL upsert enforces the counter across backend instances. The database chooses the limit and window. Only the service role can invoke the function, and browser roles have no access to the quota table. Database failure denies the request with a retryable allowance error. Exhaustion returns HTTP 429 or an SSE error containing the reset time. Failed provider attempts are not refunded automatically. Per-process minute and failure protections still apply. The organization advisor has its own rate-limit path.

Usage accounting retains provider-reported token counts, model, latency and tools. A usage-record failure does not produce a successful consumer response. Tool audit writes use the server client; a failed audit write stops generation with HTTP 503 (or an SSE error). The underlying tool may already have finished, so the error advises checking history before retrying. A provider fixture used in tests is confined to test code and is not a production fallback.

### Meals, water and profile targets

`GET /api/v1/nutrition/daily?date=YYYY-MM-DD&timezone=Asia%2FKolkata` and `GET /api/v1/nutrition/water` use the requested IANA calendar day. Default timezone is UTC; an omitted date means today in that zone. Timestamp filtering is inclusive at the day's start and exclusive at the next day's start, including 23/25-hour DST days. Impossible dates, invalid zones and skipped civil dates are rejected. Browser tracking requests provide the browser's date/zone.

Daily summaries return `hydrationAvailable`, `hydrationError` and `totalWaterMl: number | null`. An empty successful query means zero; unavailable telemetry means null and an explicit warning. A water-only failure does not erase valid meal totals. `POST /nutrition/water` accepts a bounded integer `amount_ml` and optional date/timezone; a backdated entry is recorded at the requested local day's start, while today's entry retains the actual timestamp.

Meal create/edit uses persisted `date`, food name, calories and macros. `GET /api/v1/nutrition/history` returns the latest 200 owned meals. The UI supports date selection and editing. A persistent diet-plan builder is not available.

`PATCH /api/v1/identity/profile/fitness` additionally accepts nullable `calorie_target_kcal`, `protein_target_g`, `carbs_target_g`, `fat_target_g`, `water_target_ml`, `age_years`, `training_frequency` and `secondary_goal`, with server validation. These are explicit user targets, not a medical estimate. Daily `targetProgress` is the rounded average of each configured calorie/macro target's completion fraction, capped at 100%; no targets yields null. Missing targets do not get fixed default scores or progress bars.

`GET /api/v1/identity/me` reads persisted profile, fitness and preferences. Only missing rows trigger the server-only `ensure_consumer_profile` repair RPC. Repair uses the existing Auth UUID and inserts missing personal rows with `ON CONFLICT DO NOTHING`; existing fields are not overwritten. Query failures propagate instead of appearing as a blank profile. Notification/unit preferences are stored; workout entry currently uses kilograms and notification delivery still requires configured infrastructure.

### Progress

`GET /api/v1/progress/statistics?timezone=<IANA zone>` derives lifetime volume, completed workout count, elapsed time, day-based streaks and `weekly_series` from persisted completed sessions and their completed sets. Lifetime reads paginate source rows in batches of 500. Volume is `sum(reps * weight_kg)`; skipped sets and unfinished sessions are excluded. Multiple workouts on the same local date count as one streak day. Elapsed time includes pauses. Seven calendar-day entries contain `{ date, volume_kg, workout_count }`; a day with no completed source records has a genuine zero. Query failure returns an error, rather than fabricated progress. The weekly chart and accessible table use that same series.
