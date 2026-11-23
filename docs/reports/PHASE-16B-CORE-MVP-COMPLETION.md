# STRIVA V2 — Phase 16B: Core fitness MVP completion

Date: 18 November 2026 (Asia/Calcutta).

**Core journeys are implemented and verified locally against real PostgreSQL, the application API and Chrome. Shared-project acceptance remains pending the reviewed migration and native Supabase validation.** Consumer access remains free. No shared/production migration, deployment, payment operation, DNS change, commit or push was performed.

## Features completed

### Workouts

- Replaced the active workout view's default exercise list, invented previous-best values and fabricated duration fallback with actual plan/session/set records. Existing visual primitives, shell and navigation were retained; unused older components were not deleted.
- Added an authenticated exercise-library endpoint and a plan builder using real exercise UUIDs, validated set targets and repetition targets. A consumer can create or select a persisted plan.
- Starting a plan verifies ownership, resolves its library exercise names and saves an `exercise_snapshot` with the session. Later plan edits do not rewrite that workout's prescribed exercises.
- Set rows use stable exercise/set slots. The database locks the owned session while saving, rejects closed sessions and invalid exercise/slot associations, and treats identical retries as the same saved set. Conflicting values return an error.
- Exercise completion is derived from persisted completed slots. Workout completion locks the same session and requires all prescribed slots. No optimistic completion screen is shown after a failed write.
- Refresh restores active state, prescribed exercises, completed sets and their actual repetitions/weights. Pausing/resuming preserves the original start time. Notes are retained unless explicitly changed.
- Completion is repeatable without adding a second workout. History has validated pagination and can reopen a completed session using its URL.
- Existing open sessions without a snapshot no longer trap users. Their saved sets remain visible; they can finish an older session with recorded sets or end an unfinished session without deleting it. The browser test verifies that an old session and its set survive this action.

### TRINETRA persistence and cost protection

- Conversation creation, scoped history reads, user-message writes and assistant-message writes now fail explicitly. Storage errors no longer turn into an empty conversation or an apparently successful unsaved response.
- Streaming `done` is deferred until the assistant row has been saved. A write failure produces an error event, including when tokens have already arrived.
- Stored message IDs/timestamps are returned. Selecting or creating a conversation retains its ID in the URL so history can be restored after a full refresh.
- Saved fitness goals and unit preferences reach the system context and profile tool. Failed profile-tool reads return errors rather than a successful blank profile; unknown fitness level and missing hydration are not replaced with invented values.
- Existing provider-reported token counts, model, latency and tools remain in usage accounting. A usage-accounting failure does not return a successful consumer response. Tool audit writes use the server client; returned database errors and thrown failures stop generation explicitly. An audit failure advises checking history before retrying because the domain action may already have finished.
- The consumer daily allowance is now PostgreSQL-backed: one atomic reservation per accepted runtime request, 100 requests per rolling 24 hours per user. The database chooses the window and limit. Independent application instances share the counter.
- Only the server role can consume quota or access its table. Browser headers, body values, metadata and timezones cannot set the allowance. Database unavailability fails closed; exhaustion produces a clear limit/reset message. Failed provider attempts are not automatically refunded.
- Existing minute/failure guards remain. Organization-advisor behavior is independently authorized and unchanged.

### Water and nutrition

- Water reads now filter `profile_id` and the requested calendar day's timestamp interval: inclusive start, exclusive next-day start, in a validated IANA timezone.
- The date helper handles DST day lengths and rejects impossible/skipped dates. Browser daily tracking supplies the device date/zone; omitted API timezone defaults to UTC.
- A successful empty water query means zero. A failed read means `totalWaterMl: null`, `hydrationAvailable: false` and an explicit warning. Valid meal totals remain available. The dashboard also distinguishes unavailable water history from zero.
- Meal creation, editing, date selection and history are connected to persisted records. Input bounds match the canonical numeric storage contract.
- Removed the active fixed nutrition score, fixed calorie/macro targets and unsupported personalized insight. Users can save their own calorie, macro and water targets in Profile. No target yields an explicit unset state, without a fabricated progress bar.
- Target progress averages the capped completion fractions of configured calorie/macro targets. It is labeled target progress, not diet quality or health. Automatic calorie prescription is not implemented.
- A backdated water entry is assigned the selected local day's start; today's entry retains the actual timestamp. This represents the selected logging day, not an invented measurement time.

### Progress and profile

- Weekly and lifetime metrics now derive from completed workout sessions and their completed sets. Repeated events no longer increment a synthetic workout/streak counter.
- Volume is the sum of actual repetitions × recorded kilograms. Unfinished sessions and skipped sets are excluded. Multiple workouts on one local date count as one streak day.
- The weekly chart/table uses seven genuine calendar-day totals, with accurate empty states. Unsupported chart ranges were removed from this view. Elapsed time is based on recorded start/completion timestamps and includes pauses.
- Existing legacy intelligence context wiring no longer supplies hardcoded workout counts, volume or a fake identity; it calls the identity/progress domain services.
- Existing signup-trigger provisioning is exercised locally. A server-only repair function creates only missing profile/fitness/preferences/settings rows, using the existing Auth UUID and `ON CONFLICT DO NOTHING`.
- Account reads repair only genuinely missing rows. Database failures propagate; existing complete profiles do not incur an extra provisioning write on every read.
- Goals, secondary goals, fitness fields, age, training frequency, preferences and daily targets are persisted. Forms await saves and surface errors. Invented biometrics and a fixed membership year were removed from the active profile.
- The profile no longer displays fake connected wearables. Password reset uses the supported Auth flow; unsupported two-factor/connection claims were removed. Unit/notification controls clearly describe saved preferences rather than promising unimplemented conversions or delivery.

## Actual end-to-end evidence

The isolated PostgreSQL 18.3 cluster is inside the workspace at `.tmp/phase16b/pgdata`, bound only to `127.0.0.1:55416`. It is separate from the existing Supabase project. The test target guard rejects other hosts, ports and database names, and initialization refuses an existing application schema without its test marker. Test users have fresh UUIDs on each run; test reruns do not delete/reset previous records.

The harness runs production Express routes, controllers, services, repositories and the Supabase HTTP client. A **test-only, limited PostgREST compatibility transport** executes genuine SQL transactions against this cluster. Core baseline workout/nutrition migrations and the new additive migration are exercised there. Direct SQL assertions independently verify source rows, RLS, counts, quota consumption and preserved history.

Auth responses and the AI provider are fixtures; generated tokens are not real Supabase sessions. Provider fixture usage is explicitly test data used to verify accounting passthrough. No real Groq, Google, email or payment operation was used. Passing harness runs enforce loopback-only fetches and browser network interception. An early failed harness attempt loaded configuration too late; this was corrected by hoisting local configuration before imports and adding the network guard. Passing evidence comes from the corrected isolated harness.

This is stronger than a page-render or mocked-data check: actual API writes create PostgreSQL rows which later API/browser reads must restore. It does **not** establish native PostgREST compatibility, the current shared-project schema, live provider behavior or real Auth/email delivery.

| Journey/check | Evidence and result |
| --- | --- |
| Plan → execution → saved sets → completion → refresh → history | API saves two sets of 8 × 40 kg, yielding 640 kg. Browser independently creates a plan from a real library row, saves 5 × 20 and 6 × 25 kg, reloads mid-workout, completes it and reloads/reopens its 250 kg session. |
| Historical open workout | Browser ends a pre-snapshot open session. SQL confirms the session is retained as abandoned and its existing set remains. It does not inflate completed-workout metrics. |
| Set concurrency | Twenty concurrent identical slot writes produce exactly one set row. Different values for that slot fail. Closed-session writes fail; foreign exercise IDs and out-of-range slots fail. |
| History pagination | Twenty-two persisted workouts return as distinct 20-row and 2-row pages for the owning user. Negative offsets are rejected. |
| Quota concurrency and isolation | Exactly 100 of 125 concurrent database calls succeed across connections. Count is 100 afterward. Another user's allowance remains independent; expired-window consumption resets correctly. Authenticated SQL callers cannot invoke the server-only RPC. |
| Quota API failure/exhaustion | RPC failure denies the request with an allowance error. Exhaustion returns HTTP 429 with a reset message and produces no provider usage record. |
| Conversation and tools | Actual conversation/message rows reload after refresh. The real registered `get_profile` tool retrieves the persisted profile/preferences and has a SUCCESS audit row. Assertions verify the saved goal and unit preference in the actual provider prompt. Provider fixture counts 11+17 prompt and 3+5 completion tokens are stored as 28/8/36, not replaced by local estimates. |
| Persistence failures | Injected conversation creation, history, user-write, assistant-write, usage-write and tool-audit failures return errors. A tool-audit failure returns HTTP 503. An assistant-save failure emits an SSE error and no `done`. |
| Water boundaries | Real API/SQL records just before/at the Indian day's start and just before/at its end produce exactly 750 mL, excluding 1000 mL from the previous day and 2000 mL from the next. DST helpers independently verify New York 23/25-hour days and the skipped Apia date. |
| Nutrition persistence | Meal creation, editing, history and reload work through PostgreSQL. Browser changes its meal from 200 to 400 kcal and reloads its persisted water entry. Missing water telemetry remains null, with valid meal totals intact. |
| Progress source reconciliation | The API workout's 640 kg plus the browser workout's 250 kg equals the displayed/source total of **890 kg**, across two completed workouts. Same-day workouts do not inflate streak days. Empty-history tests return a real empty week. |
| Profile | Browser saves/reloads goals, fitness fields, units and targets. SQL/API tests cover ordinary signup-trigger provisioning, idempotent preservation and repair of a simulated Auth user whose original provisioning did not run, without changing its UUID. |
| Cross-user access | Other-user workout reads/writes and meal mutations are denied. Direct authenticated PostgreSQL reads expose neither the other user's session nor its sets. Conversation reads are scoped and denied to the other user. |
| Mobile | Actual database-backed workout/history and weekly chart/table are tested at 390 px without horizontal overflow. Screenshots were visually inspected; external font requests are blocked in this harness, so local fallback fonts may be used. |

Evidence is under `docs/reports/phase16b-evidence/`, particularly `postgres-browser-tests.txt`, `browser-tests.txt` and the PNG screenshots.

## Tests and checks

| Check | Result/evidence |
| --- | --- |
| Complete backend unit/security suites | **844 passed, 52 files** using `npm.cmd --workspace backend test -- tests/unit tests/security --reporter=dot --maxWorkers=4`; `unit-security-tests.txt`. |
| Phase 16B PostgreSQL/API/browser integration | **12 passed**; `postgres-browser-tests.txt`. The browser subtest contains **11 PASS checks**, recorded separately in `browser-tests.txt`. |
| Backend TypeScript | **Passed.** Checked with `tsc --noEmit -p backend/tsconfig.json`, the full build and a final backend build after the AI-context/audit changes; see `backend-typecheck.txt`, `production-build.txt` and `backend-build.txt`. |
| Frontend production build | **Passed.** `npm.cmd run build` includes Vite frontend and TypeScript/alias backend builds; see `production-build.txt`. The fixture build is separate under `.tmp/phase16b/browser-dist`. |
| Root TypeScript | **Fails:** 459 diagnostic occurrences before, 467 after, with no added normalized diagnostic messages. The eight additional occurrences repeat the existing root alias failure that prevents inherited repository properties from resolving. The actual backend configuration passes. See `frontend-typecheck.txt` and `typecheck-comparison.json`; this check is not green. |
| Preservation | 808 pre-existing files were fingerprinted before edits. No baseline file is missing. All **74 protected billing/migration/config/Phase 16A artifacts** are unchanged; `preservation-and-changes.json`. |
| Whitespace/secret checks | **Passed.** CRLF-aware diff is clean. A targeted scan of 62 production text assets against six configured private values found zero matches and zero service-role JWTs. This is a targeted check, not a complete secret audit; secret values are not printed. |

The old integration suites that require their own PostgreSQL target on port 5433 were not redirected into the core fixture database. Their earlier unavailable-target status is not converted into a passing claim. The new Phase 16B suite provides real PostgreSQL coverage for this change; native shared-project testing remains prohibited.

An initial unrestricted worker run overlapped builds/typechecks and hit existing setup timeouts. The final complete unit/security run uses four workers, preserving assertions and timeouts. PowerShell requires `npm.cmd`/`npx.cmd` on this host. No package was installed and no dependency/lockfile changed.

## Files changed

The complete source inventory is in `phase16b-evidence/changed-files.json`; before-edit hashes and the original dirty-tree listing are retained beside it. Existing working-tree changes were not reset or discarded.

| Area | Files |
| --- | --- |
| New production files | `backend/src/modules/ai/services/AIQuotaService.ts`; `backend/src/shared/time/calendarDay.ts`; `src/design-system/profile/NutritionTargetsForm.tsx`. |
| Database | `backend/supabase/migrations/phase_16b_core_mvp.sql`. |
| Workout backend | Existing workout routes/controller, `WorkoutSchemas.ts`, `WorkoutPlanRepository.ts`, `V2WorkoutSessionRepository.ts`, `WorkoutExecutionService.ts`. |
| AI backend | `AIController.ts`, `ConversationManager.ts`, `ContextBuilder.ts`, `ToolExecutor.ts`, `AgentRunner.ts`, `RateLimitGuard.ts`, and the existing TRINETRA tools' plan/profile handling. |
| Nutrition backend | Existing routes/controller, `NutritionSchemas.ts`, `NutritionRepository.ts`, `NutritionService.ts`. |
| Progress backend | Existing controller, `ProgressRepository.ts`, `ProgressAnalyticsService.ts`; legacy intelligence routes/context service now use actual domain data. |
| Identity backend | Existing identity routes, schema, repository/interface and service. |
| Workout/frontend data | Canonical `WorkoutLayout.tsx`, existing workout page and `useStrivaApi.ts`. |
| Nutrition/frontend tracking | Canonical nutrition layout, meal modal, nutrition hero, hydration section and dashboard water summary. |
| Profile/frontend | Existing profile page/layout, goals, biometrics, preferences, account settings and profile hero, plus the new target form. |
| AI/progress frontend | `useTrinetraCoach.ts`, existing progress layout/hero/trend. |
| New tests | `backend/tests/support/phase16bDatabase.ts`; `backend/tests/integration/phase16b_core_postgres.integration.test.ts`; `backend/tests/integration/phase16b_core.browser.mjs`; `backend/tests/unit/phase16b_calendar_progress.unit.test.ts`. |
| Existing test updates | Transport fixtures now support range filters/RPCs, old “missing water means zero” expectations now require null/unavailable, and the Phase 16A daily in-memory test is replaced by minute protection plus the real PostgreSQL quota tests. Existing scoped-conversation denial expects 404 rather than conflating it with storage failure. |
| Documentation/artifacts | API specification, this report, evidence folder and a narrow `.gitignore` entry for disposable Phase 16B data/build/profile files. |

## Database changes and preservation

The new migration is additive and forward-only:

1. Adds a bounded JSON exercise snapshot to existing workout sessions.
2. Adds nullable explicit nutrition targets, age, training frequency and secondary goal fields to fitness profiles.
3. Adds the server-only quota table with RLS, restricted grants and atomic consumption RPC.
4. Adds server-only set logging/completion RPCs, idempotent missing-profile repair, and water/completed-history indexes.

The migration is authored in the canonical directory and applied **only to the disposable local test cluster**. Existing migration files, real environment files, billing implementation and Phase 16A report/evidence were unchanged. No trial extension, subscription reconciliation, user recreation, UUID replacement, table reset or data deletion was used. Old records remain readable; no unsupported historical exercise schedule was silently rewritten.

The isolated test server was stopped after verification (`postgres-stop.txt`). Its disposable data and browser artifacts are retained under the narrowly ignored `.tmp/phase16b/` directory for local review; the test server is not left running.

The reviewed migration is required before running these new contracts against the existing Supabase database. Missing quota infrastructure intentionally fails closed rather than falling back to an unreliable in-memory allowance. Before any authorized shared application, validate the actual baseline schema and policies, backup/restore procedure and rollout locking implications. This report does not authorize application or deployment.

## Security and performance findings

- Free consumer access remains separate from administrative/organization authorization. No role, tenant or service credential was added to browser authorization decisions. Existing billing/tenant protections remain in place.
- RLS/permission checks are exercised in PostgreSQL for core owner data and quota invocation. Existing broader organization/admin tests pass, but their fixture coverage is not proof of current shared-project RLS.
- Set writes/completion serialize on a session row. Quota consumption serializes on one primary-key row per user, with no process-local read/increment race.
- Session snapshots are bounded to 50 exercises; set targets are bounded, and completion rejects invalid stored targets before expanding slots. Numeric/date/plan inputs have explicit server bounds.
- Date filtering has an owner/timestamp index. Source-history reads paginate 500 rows with deterministic ordering; UI history pages are bounded and caller-scoped.
- Lifetime progress recomputation is linear in owned completed history and includes set rows. It avoids incorrect caches, but a database aggregation/materialization strategy should be evaluated before large-history scale. No production throughput benchmark was performed.
- The minute/failure rate guards remain process-local; the daily consumer cost allowance is durable and shared. Organization-advisor budgets and a separate monthly plan quota were not redesigned.
- Streaming can display provisional tokens before persistence. A final error explicitly marks failure; no final success is emitted until saving succeeds. Retrying a failed AI request can consume another allowance, and failed-provider reservations are not refunded.

## Remaining incomplete functionality and blockers

1. **Shared/native validation:** no shared migration is applied, and real Supabase Auth, native PostgREST, actual RLS deployment state, Google/email delivery and live Groq behavior remain unverified. The test compatibility adapter is deliberately limited.
2. **Diet plans:** there is no persistent diet-plan builder. Nutrition personalization consists of saved user targets and logged records, not an automatic calorie prescription.
3. **Older plan formats:** a plan without canonical persisted exercise IDs/targets needs a newly created executable plan. Its original row and history are preserved; no guessed conversion is performed. The active UI creates/selects plans; advanced plan editing and saved-set correction interfaces remain future work.
4. **Other settings/integrations:** wearable connection management and two-factor setup are not implemented in this profile. Notification delivery requires configured infrastructure. Unit preference persists, while workout entry remains explicitly in kilograms.
5. **AI breadth:** real profile-tool execution/context retrieval and conversation/usage persistence are verified locally. This does not certify every registered tool against the real provider or deployed schema. Existing goal/recovery tools' direct database dependencies remain a separate domain-boundary cleanup item.
6. **TypeScript/scale:** project-wide root TypeScript is still not green. Large-history performance and distributed short-window rate limiting need further review; these are not hidden by mocked totals.

Phase 16B stops here for review. No deployment, shared migration, payment operation, commit or push is part of this completion.
