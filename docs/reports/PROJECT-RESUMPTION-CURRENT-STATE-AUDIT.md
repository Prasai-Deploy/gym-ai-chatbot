# STRIVA V2 — Project Resumption & Current State Audit Report

**Document ID:** `PROJECT-RESUMPTION-CURRENT-STATE-AUDIT`  
**Audit Date / Local Timestamp:** October 29, 2026, 13:15 IST  
**Audit Mode:** Read-Only Codebase, Remote Target & Catalog Audit (Zero Mutations, Zero Deployments)  
**Author / Inspector:** Antigravity AI (Pair Programming Audit)  
**Primary Repository Branch:** `main` (commit `199df7e1c72ca7b9b6f2a6635f5bdac0d869b74f`)  
**Staging Database Reference:** `ymrblyiwohvxptiqjfsi` (`db.ymrblyiwohvxptiqjfsi.supabase.co:5432`)  
**Live Hostinger Deployment:** `https://stirva.space/`  

---

## 1. Executive Summary

A comprehensive, evidence-based audit of STRIVA V2 was conducted to establish the exact state of the project upon resumption, verify running staging and live production infrastructure, evaluate codebase health, and identify remaining launch blockers.

### Key Audit Findings:
1. **Exact Resumption Point:** Project development paused immediately after **Phase 14A** (Public Landing Page Implementation & Local Verification, committed on October 15, 2026, at 20:58 IST in commit `199df7e`). Neither Phase 14B nor Phase 13B-8 was ever drafted or executed.
2. **Critical Live Defect Discovered (P0):** Visiting the live domain `https://stirva.space/` does **not** render the public landing page. Instead, it returns raw JSON: `{"status":"OK","timestamp":"2026-10-29T07:43:33.343Z"}`.
   - **Root Cause Verified:** In [`backend/src/app/app.ts`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/src/app/app.ts#L47), `app.use('/', healthRouter)` was registered before Express static serving and SPA fallback middleware. In commit `199df7e`, [`backend/src/app/health.ts`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/src/app/health.ts#L5) was modified to match `['/health', '/']`. Consequently, Express intercepts `GET /` and immediately terminates the request with JSON health telemetry before static file serving or React Router can execute.
3. **Critical Live OAuth Defect Discovered (P0):** Direct HTTP navigation to `https://stirva.space/auth/callback` returns **HTTP 404 Not Found** (`{"error":{"code":"NOT_FOUND"}}`).
   - **Root Cause Verified:** In [`backend/src/app/app.ts`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/src/app/app.ts#L120), the SPA static fallback handler explicitly bypasses any path starting with `/auth` (`if (req.path.startsWith('/api') || req.path.startsWith('/auth')) return next();`). While `/auth/google` and `/auth/google/callback` exist on Express, `/auth/callback` is exclusively a client-side React route (`AuthCallback.tsx`). Express treats `/auth/callback` as an unmounted backend API endpoint and throws a `NotFoundError`, breaking Google OAuth return flows on live environments.
4. **Staging Database Verified at Baseline 29:** Live, read-only introspection of staging database `db.ymrblyiwohvxptiqjfsi.supabase.co` confirmed:
   - Migration history stands at exactly **29 applied migrations**.
   - The latest migration applied is `phase_13b_foreign_key_indexes.sql` (applied 2026-10-15 14:26:44 UTC).
   - All **16 foreign-key indexes** from Phase 13B-7 are active, valid (`indisvalid = true`), and attached to their intended tables.
   - **0 invalid indexes** exist across schema `public`.
   - **0 public tables** lack Row Level Security (RLS).
5. **Automated Test & Build Integrity:**
   - **Backend Unit Suite:** 8 test files passed, 104 tests passed, 0 failed.
   - **Backend Security Suite:** 39 test files passed, 643 tests passed, 0 failed.
   - **Full Workspace Production Build (`npm run build`):** Clean exit code `0` (Frontend `vite build` completed in 11.44s; Backend `tsc && tsc-alias` passed with zero errors).
   - **Integration Suites:** 7 integration test files fail locally only because they target an offline disposable PostgreSQL instance on `127.0.0.1:5433`.
6. **Commercial & Production Gate Status:** STRIVA V2 remains blocked from production commercial launch due to unconfigured Razorpay production keys, unapproved B2B Gym Tier pricing and Indian GST rules, and absence of managed continuous Point-in-Time Recovery (PITR).

---

## 2. Exact Last Completed Phase

### **Phase 13B-7: Authorized Staging Index Deployment**
- **Completion Date:** 2026-10-15 (19:56 IST / 14:26 UTC)
- **Primary Evidence File:** [`docs/database/PHASE-13B-7-staging-index-deployment-report.md`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/docs/database/PHASE-13B-7-staging-index-deployment-report.md)
- **Database Evidence:** Live staging query `SELECT name, run_at FROM _migrations WHERE name = 'phase_13b_foreign_key_indexes.sql'` returned:
  - `name`: `phase_13b_foreign_key_indexes.sql`
  - `run_at`: `2026-10-15T14:26:44.545Z`
- **Scope Completed:** Successfully applied 16 foreign-key indexes targeting cascading relations across 14 tables via the atomic, advisory-locked runner ([`backend/scripts/apply_staging_migrations.js`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/scripts/apply_staging_migrations.js)). Confirmed zero invalid indexes, unmodified FK delete constraints, and clean regression test passes.

---

## 3. Exact Last Incomplete or Blocked Phase

### **Phase 14A: Public Landing Page & Live-Site Failure Remediation**
- **Status:** **PARTIALLY COMPLETED / BLOCKED AT DEPLOYMENT STAGE**
- **Date:** October 15, 2026 (20:58 IST)
- **Evidence Files:**
  - Git Commit: [`199df7e1c72ca7b9b6f2a6635f5bdac0d869b74f`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT)
  - Report: [`docs/reports/PHASE-14A-live-site-audit-and-landing-page.md`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/docs/reports/PHASE-14A-live-site-audit-and-landing-page.md)
  - Code: [`src/pages/LandingPage.tsx`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/src/pages/LandingPage.tsx), [`src/router/index.tsx`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/src/router/index.tsx), [`backend/src/app/health.ts`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/src/app/health.ts), [`backend/src/app/app.ts`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/src/app/app.ts)
- **What Was Completed:**
  - High-conversion public landing page component built at `src/pages/LandingPage.tsx` (999 lines).
  - Public route decoupling in `src/router/index.tsx` (`/` and `/pricing` made accessible to unauthenticated guests).
  - Preserved return path navigation in `ProtectedRoute.tsx` (`state: { from: location }`) and `Login.tsx`.
  - Added dedicated unit regression suite `landing_page_and_routing.unit.test.ts` (20 passed tests).
- **What Was Blocked / Defective:**
  - **Live Verification Failed:** Phase 14A was scoped as "Local Workspace Verification Only". The code was subsequently uploaded to Hostinger, but live site verification was never formally audited.
  - **Express Route Collision Defect:** Phase 14A modified `healthRouter.get(['/health', '/'])` in `backend/src/app/health.ts`, causing Express to serve JSON `{ status: 'OK' }` at `GET /`, hiding the landing page in production.
  - **SPA Fallback `/auth` Bypass Defect:** Express SPA fallback ignores `/auth/callback`, throwing 404 on Google OAuth redirects.
  - **No Phase 14B Deployment Phase:** A planned deployment verification phase (Phase 14B) was never executed or documented.

---

## 4. Timeline of the Last 10 Meaningful Project Milestones

| # | Milestone ID | Date | Summary & Verified Deliverables | Evidence Source |
|---|---|---|---|---|
| **1** | **Phase 10A / 10B** | 2026-10-12 | Consolidated core nutrition (`phase_10a_nutrition_core_schema.sql`) and workout schemas (`phase_10b_workout_core_schema.sql`) on staging. | `_migrations` rows 24-25; `docs/database/DB-4H-phase10a-staging-deployment-report.md` |
| **2** | **Phase 11 (DB-5)** | 2026-10-14 | Hardened 4 prelaunch routines, removed fallback tenant UUID, enforced demo reset RBAC, verified Baseline 25 logical backup. | `_migrations` row 26; `docs/database/PHASE-11-DB5L-staging-deployment-report.md` |
| **3** | **Phase 12** | 2026-10-14 | Hardened 5 legacy routines with pinned `search_path = pg_catalog, pg_temp`, sealed admin routines, Baseline 26 backup. | `_migrations` row 27; `docs/database/PHASE-12-staging-deployment-report.md` |
| **4** | **Phase 12B** | 2026-10-14 | Dropped `NOT NULL` on `ai_usage_analytics.organization_id`, established consumer AI analytics schema and RLS policies. | `_migrations` row 28; `docs/database/PHASE-12F-post-remediation-closure-audit.md` |
| **5** | **Phase 12D / 12E / 12F** | 2026-10-14 | Discovered and remediated defect DB12D-01 (nutrition analytics column mismatch), verified consumer chat persistence. | `docs/database/PHASE-12F-post-remediation-closure-audit.md`; `AnalyticsEngines.ts` |
| **6** | **Phase 13A** | 2026-10-15 | Full production readiness and risk audit; cataloged 7 risks; formally blocked launch pending commercial/security closure. | `docs/database/PHASE-13A-production-readiness-risk-audit.md` |
| **7** | **Phase 13B-1** | 2026-10-15 | Implemented 15s timeout (`AbortSignal.timeout`) and automatic secondary fallback (`qwen/qwen3.8-27b`) in `GroqProvider.ts`. | `docs/database/PHASE-13B-1-ai-provider-reliability.md`; 16 security tests passing |
| **8** | **Phase 13B-2** | 2026-10-15 | Implemented authenticated consumer AI analytics endpoint `GET /api/v1/ai/user/analytics` with strict session scoping. | `docs/database/PHASE-13B-2-consumer-ai-analytics-api.md`; `aiRouter` |
| **9** | **Phase 13B-7** | 2026-10-15 | Deployed 16 foreign-key indexes to staging `ymrblyiwohvxptiqjfsi`, advancing schema to Baseline 29. | `_migrations` row 29; `docs/database/PHASE-13B-7-staging-index-deployment-report.md` |
| **10** | **Phase 14A** | 2026-10-15 | Implemented public `LandingPage.tsx`, unlocked `/pricing`, fixed auth return redirect state. | Git commit `199df7e`; `docs/reports/PHASE-14A-live-site-audit-and-landing-page.md` |

---

## 5. Current Repository & Git State

### 5.1 Working Tree & Commit Status
- **Current Branch:** `main`
- **Head Commit:** `199df7e1c72ca7b9b6f2a6635f5bdac0d869b74f`
- **Commit Date:** Thu Oct 15 20:58:39 2026 +0530
- **Commit Message:** `feat: implement public landing page, pricing route, and protected route auth redirects`
- **Working Tree Cleanliness:** `git status` reports working tree completely clean; no uncommitted changes, staged files, or untracked modifications.
- **Remote Synchronization:** Local `main` is synchronized with `origin/main` (`Your branch is up to date with 'origin/main'`).
- **Safety Tags Present:**
  - `v1-audit-checkpoint` (commit `79f3329376ab8b698ff57631b0681c7ab2576dc9`)

### 5.2 Branch State Analysis
- All local branches (`khwaab`, `pre-cleanup-backup`, `recovery/v2-runtime`, `update/hostinger`) are either merged into `main` or behind `main`.
- Remote branch `origin/demo` contains 2 commits from Sep 12, 2026 (`600f8a1`, `e94190d`) that precede current `main` development and do not supersede `main`.

---

## 6. Application Implementation Audit

### 6.1 Frontend Routes & Views ([`src/router/index.tsx`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/src/router/index.tsx))

| Route | Component | Access Boundary | Implementation Status | Verification Status |
|---|---|---|---|---|
| `/` | `LandingPage.tsx` | Public | Implemented (999 lines) | **CONFIRMED LOCAL; BROKEN ON LIVE** (Express health collision) |
| `/login` | `Login.tsx` | Public / Auth | Implemented | **CONFIRMED LOCAL; CONFIRMED LIVE** |
| `/pricing` | `PricingPage.tsx` | Public | Implemented | **CONFIRMED LOCAL; CONFIRMED LIVE** |
| `/auth/callback` | `AuthCallback.tsx` | Public | Implemented | **CONFIRMED LOCAL; BROKEN ON LIVE** (Express 404 bypass) |
| `/membership-required`| `MembershipRequired.tsx`| Public | Implemented | **CONFIRMED LOCAL; CONFIRMED LIVE** |
| `/v3/dashboard` | `V3DashboardPage.tsx` | Protected Member | Implemented | Confirmed local; Live requires auth session |
| `/v3/workout` | `V3WorkoutPage.tsx` | Protected Member | Implemented | Confirmed local; Live requires auth session |
| `/v3/coach` | `V3CoachPage.tsx` | Protected Member | Implemented | Confirmed local; Live requires auth session |
| `/v3/nutrition` | `V3NutritionPage.tsx` | Protected Member | Implemented | Confirmed local; Live requires auth session |
| `/v3/progress` | `V3ProgressPage.tsx` | Protected Member | Implemented | Confirmed local; Live requires auth session |
| `/v3/billing` | `V3BillingPage.tsx` | Protected Member | Implemented | Confirmed local; Live requires auth session |
| `/v3/profile` | `V3ProfilePage.tsx` | Protected Member | Implemented | Confirmed local; Live requires auth session |
| `/owner/*` (8 views) | `OwnerDashboardPage`, etc. | Protected Gym Owner | Implemented | Confirmed local; Live requires org owner role |

### 6.2 Backend Modular Architecture ([`backend/src/`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/src/))
- **Architecture Pattern:** Clean architecture with domain-driven modular services, repositories, and Zod-validated controllers.
- **REST Prefix:** All 14 domain routers are correctly mounted under `/api/v1/` in [`backend/src/app/app.ts`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/src/app/app.ts#L79-L95).
- **Authentication Middleware:** [`backend/src/middleware/auth.middleware.ts`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/src/middleware/auth.middleware.ts) enforces server-side Supabase JWT verification. Does not trust client-supplied tenant headers.
- **Multi-Tenant Derivation:** Tenant context is strictly resolved from database organization membership queries, satisfying AGENTS.md Rule 5.
- **Error Handling:** Centralized [`backend/src/middleware/errorHandler.ts`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/src/middleware/errorHandler.ts) returns standardized JSON error envelopes `{ error: { code, message } }` with PII/stack trace stripping in production.

### 6.3 TRINETRA AI Provider & Analytics
- **Provider:** [`backend/src/modules/ai/providers/GroqProvider.ts`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/src/modules/ai/providers/GroqProvider.ts)
- **Primary Model:** `openai/gpt-oss-20b` (configured in `backend/.env`).
- **Secondary Fallback Model:** `qwen/qwen3.8-27b` (supported in code and tests).
- **Network Timeout:** Bounded 15,000 ms timeout enforced via `AbortSignal.timeout(15000)`. Maps cleanly to HTTP 504 `AIProviderTimeoutError`.
- **Secondary Fallback Trigger:** Single-attempt fallback on HTTP 429, 503, 504, 404, or network timeout.
- **Token Accounting:** Live Groq response token counts (`prompt_tokens`, `completion_tokens`, `total_tokens`) are persisted to `public.ai_usage_analytics`. Mocking is strictly absent.
- **Consumer Analytics Endpoint:** `GET /api/v1/ai/user/analytics` aggregates individual member usage scoped strictly to `organization_id IS NULL`.

### 6.4 Core Business Engines
- **Workout Engine:** Supports active workout sessions, set-level logging, 1RM progression tracking, and single active session concurrency constraints.
- **Nutrition & Hydration Engine:** Implements meal logging with macro breakdown and dual-mode hydration tracking (`water_logs` and `v2_nutrition_logs`). Defect DB12D-01 resolved.
- **Billing & Subscriptions:** Implements HMAC SHA-256 webhook signature verification with `crypto.timingSafeEqual` in [`RazorpayProvider.ts`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/src/modules/billing/providers/RazorpayProvider.ts). Consumer plans configured at ₹799/mo and ₹6,999/yr.

---

## 7. Database, Migrations, Security & Backup Status

### 7.1 Live Staging Migration Introspection
Live query of `_migrations` on `db.ymrblyiwohvxptiqjfsi.supabase.co`:
- **Current Total Migrations:** **29**
- **First Migration:** `002_create_fitness_profiles.sql` (2026-06-30)
- **Latest Migration:** `phase_13b_foreign_key_indexes.sql` (2026-10-15 14:26:44 UTC)
- **Custom Migrations Managed by Runner:** 19 migrations in [`backend/scripts/apply_staging_migrations.js`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/scripts/apply_staging_migrations.js).
- **Unapplied Migrations in Runner Queue:** **0**. All registered migrations are applied.

### 7.2 Phase 13B-7 Foreign-Key Index Verification (Live PostgreSQL Introspection)
All 16 indexes created in Phase 13B-7 were introspected in `pg_indexes` on staging:
- `idx_ai_messages_conversation_id` on `ai_messages (conversation_id, created_at)`: **ACTIVE & VALID**
- `idx_ai_tool_executions_conversation_id` on `ai_tool_executions (conversation_id)`: **ACTIVE & VALID**
- `idx_organization_locations_organization_id` on `organization_locations (organization_id)`: **ACTIVE & VALID**
- `idx_organization_roles_organization_id` on `organization_roles (organization_id)`: **ACTIVE & VALID**
- `idx_org_audit_logs_org_created` on `organization_audit_logs (organization_id, created_at DESC)`: **ACTIVE & VALID**
- `idx_trainer_assignments_member_user_id` on `trainer_member_assignments (member_user_id)`: **ACTIVE & VALID**
- `idx_trainer_assignments_trainer_user_id` on `trainer_member_assignments (trainer_user_id)`: **ACTIVE & VALID**
- `idx_attendance_logs_location_id` on `attendance_logs (location_id)` WHERE `location_id IS NOT NULL`: **ACTIVE & VALID**
- `idx_org_members_location_id` on `organization_members (location_id)` WHERE `location_id IS NOT NULL`: **ACTIVE & VALID**
- `idx_org_staff_location_id` on `organization_staff (location_id)` WHERE `location_id IS NOT NULL`: **ACTIVE & VALID**
- `idx_ai_tool_executions_user_id` on `ai_tool_executions (user_id)`: **ACTIVE & VALID**
- `idx_ai_agent_memories_organization_id` on `ai_agent_memories (organization_id)`: **ACTIVE & VALID**
- `idx_v2_workout_sessions_plan_id` on `v2_workout_sessions (plan_id)` WHERE `plan_id IS NOT NULL`: **ACTIVE & VALID**
- `idx_invoices_subscription_id` on `invoices (subscription_id)` WHERE `subscription_id IS NOT NULL`: **ACTIVE & VALID**
- `idx_org_invoices_subscription_id` on `organization_invoices (subscription_id)` WHERE `subscription_id IS NOT NULL`: **ACTIVE & VALID**
- `idx_org_subs_plan_id` on `organization_subscriptions (plan_id)` WHERE `plan_id IS NOT NULL`: **ACTIVE & VALID**
- **Schema-Wide Invalid Indexes:** **0** invalid indexes exist across all public tables (`indisvalid = false`).

### 7.3 Security & RLS Posture
- **Total Tables in Public Schema:** 100 tables.
- **Tables with RLS Disabled:** **0** (100% of public tables enforce `rowsecurity = true`).
- **Fail-Closed Quarantined Tables:** 41 tables have RLS enabled with 0 client policies, safely accessible only by backend services via `service_role`.
- **Database Routines:** 9 routines hardened with pinned `search_path = pg_catalog, pg_temp`. One maintenance routine (`public.rls_auto_enable()`) holds `search_path = pg_catalog` (omitting `pg_temp`, low P2 risk).

### 7.4 Backup & Disaster Recovery Readiness
- **Verified Backups in Repository:**
  - Baseline 25: `scratch/backups/striva_staging_baseline_25_{auth,data,schema}.sql`
  - Baseline 26: `scratch/backups/striva_staging_baseline_26_{auth,data,schema}.sql`
  - Baseline 28: `scratch/backups/striva_staging_baseline_28_{auth,data,schema}.sql`
- **Missing Backup:** No Baseline 29 backup artifact exists in `scratch/backups/` for the post-13B-7 schema state.
- **Point-in-Time Recovery (PITR):** **NOT CONFIGURED FOR PRODUCTION**. Staging resilience relies on transactional DDL atomicity and manual logical dumps. Managed continuous WAL archiving with sub-5-minute RPO requires upgrading production to a managed Supabase Pro plan.

---

## 8. Deployment & Live Website Status

Direct network probes were executed against `https://stirva.space/` and `https://striva.space/` on October 29, 2026:

### 8.1 Domain Resolution & DNS
- `https://stirva.space/`: Resolves to Hostinger Edge CDN (`hcdn`, IP via Mumbai edge `mum-edge7`). HTTPS SSL certificate is valid.
- `https://striva.space/`: **DNS RESOLUTION FAILURE** (`getaddrinfo ENOTFOUND striva.space`). The official canonical brand domain has no active DNS A or CNAME records.

### 8.2 Live Endpoint Probe Matrix

| Tested URL | Method | Expected Result | Actual Live Result | Status |
|---|---|---|---|---|
| `https://stirva.space/` | `GET` | HTML document (`LandingPage`) | HTTP 200 JSON: `{"status":"OK","timestamp":"..."}` | **CRITICAL DEFECT (P0)** |
| `https://stirva.space/health` | `GET` | Health JSON `{ status: 'OK' }` | HTTP 200 JSON: `{"status":"OK","timestamp":"..."}` | **PASS** |
| `https://stirva.space/api/v1/health` | `GET` | Versioned Health JSON | HTTP 200 JSON: `{"status":"OK","timestamp":"..."}` | **PASS** |
| `https://stirva.space/login` | `GET` | HTML document (`Login`) | HTTP 200 `text/html; charset=UTF-8` | **PASS** |
| `https://stirva.space/pricing` | `GET` | HTML document (`PricingPage`) | HTTP 200 `text/html; charset=UTF-8` | **PASS** |
| `https://stirva.space/auth/google` | `GET` | Redirect to Supabase OAuth | HTTP 302 Location: `https://ymrblyiwohvxptiqjfsi.supabase.co/auth/v1/authorize?provider=google&redirect_to=https%3A%2F%2Fstirva.space%2Fauth%2Fcallback` | **PASS** |
| `https://stirva.space/auth/callback` | `GET` | HTML document (`AuthCallback`) | HTTP 404 JSON: `{"error":{"code":"NOT_FOUND","message":"Resource not found"}}` | **CRITICAL DEFECT (P0)** |
| `https://stirva.space/membership-required` | `GET` | HTML document | HTTP 200 `text/html; charset=UTF-8` | **PASS** |
| `https://stirva.space/assets/LandingPage-CXTFLEVB.js` | `GET` | JavaScript Asset | HTTP 200 (Asset exists on Hostinger CDN) | **PASS** |

### 8.3 Analysis of Live Routing Defect
1. **The Root Intercept Bug:** In `backend/src/app/app.ts`:
   ```typescript
   app.use('/', healthRouter);
   app.use('/api/v1/health', healthRouter);
   ```
   And in `backend/src/app/health.ts`:
   ```typescript
   healthRouter.get(['/health', '/'], (_req: Request, res: Response) => {
     res.status(200).json({ status: 'OK', timestamp: new Date().toISOString() });
   });
   ```
   Because `healthRouter` handles path `'/'` and is mounted at `'/'`, Express handles all root requests at line 47 and never executes lines 118-124 where `express.static` and SPA fallback reside. Any browser navigating directly to `https://stirva.space/` or pressing refresh on `/` receives JSON `{ status: 'OK' }`.
2. **The Auth Callback 404 Bug:** In `backend/src/app/app.ts`:
   ```typescript
   app.get('*', (req, res, next) => {
     if (req.path.startsWith('/api') || req.path.startsWith('/auth')) {
       return next();
     }
     res.sendFile(path.join(clientDistPath, 'index.html'));
   });
   ```
   Express skips the SPA fallback for any route starting with `/auth`. Because `/auth/callback` is handled exclusively by the React SPA (`src/router/index.tsx` line 47), Express falls through to the catch-all 404 handler. Users completing Google OAuth are stranded on an unstyled JSON 404 error page.

---

## 9. Tests, Builds & Evidence Record

### 9.1 Test Execution Results (Executed 2026-10-29 13:12 IST)

```
========================================================================================
1. BACKEND UNIT TEST SUITE: npm --workspace backend test -- tests/unit
========================================================================================
Test Files: 8 passed (8)
Tests:      104 passed (104)
Duration:   1.72s
Verified:   Pricing logic, entitlement checks, dashboard resilience, nutrition/workout contracts,
            acceptance remediation, landing page and routing invariants.

========================================================================================
2. BACKEND SECURITY TEST SUITE: npm --workspace backend test -- tests/security
========================================================================================
Test Files: 39 passed (39)
Tests:      643 passed (643)
Duration:   4.63s
Verified:   Groq provider reliability (16/16), TRINETRA tools (16/16), identity bridge (26/26),
            database config (22/22), staging guard (19/19), trial foundation (11/11),
            AI memory (13/13), RLS enforcement (8/8), tenant auth (10/10), admin auth (8/8),
            Razorpay HMAC hardening, attendance, billing, and safety analytics.

========================================================================================
3. FULL WORKSPACE PRODUCTION BUILD: npm run build
========================================================================================
Frontend (Vite v6.4.3): 3241 modules transformed.
Built chunks:
  dist/index.html                               4.25 kB │ gzip:   1.59 kB
  dist/assets/index-bstEkkv2.css              199.06 kB │ gzip:  26.09 kB
  dist/assets/LandingPage-BxqVcC_k.js          88.87 kB │ gzip:  10.97 kB
  dist/assets/PricingPage-CbFQPiyr.js          21.06 kB │ gzip:   3.35 kB
  dist/assets/Login-BIuMDGb4.js                 9.13 kB │ gzip:   2.45 kB
  dist/assets/index-D2hKJMFV.js              1,034.69 kB │ gzip: 296.14 kB
Frontend Build: SUCCESS (0 errors, 11.44s)

Backend (TypeScript v6.0.3): tsc && tsc-alias
Backend Build: SUCCESS (Exit code 0, 0 type errors)
========================================================================================
```

### 9.2 Known Skipped or Failing Tests
- **Integration Test Suite (`npm --workspace backend test -- tests/integration`):**
  - **7 test files fail** with `Error: connect ECONNREFUSED 127.0.0.1:5433`.
  - **Evidence:** [`tests/integration/db4_real_postgres.integration.test.ts`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/tests/integration/db4_real_postgres.integration.test.ts) and related files require a local disposable PostgreSQL 18 container running on port 5433. When this container is stopped, all 68 integration tests fail to connect.
  - **Impact:** Does not affect production code; these are local disposable migration rehearsal tests.

---

## 10. Open Blockers, Risks & Missing Evidence

| Priority | Finding ID | Description | Impact | Evidence Source |
|---|---|---|---|---|
| **P0** | **DEFECT-01** | `GET /` serves JSON health check on live Hostinger deployment instead of React landing page. | Public visitors see raw JSON `{ status: 'OK' }`; cannot access app without typing deep link. | Live HTTP GET `https://stirva.space/`; `backend/src/app/app.ts:47` |
| **P0** | **DEFECT-02** | `GET /auth/callback` returns HTTP 404 JSON on Express server. | Users completing Supabase Google OAuth are stranded on an API 404 error page. | Live HTTP GET `https://stirva.space/auth/callback`; `backend/src/app/app.ts:120` |
| **P0** | **INFRA-01** | Canonical domain `striva.space` has no DNS records (`ENOTFOUND`). Live site operates on misspelled `stirva.space`. | Brand inconsistency, broken bookmarks, security reputation. | Node.js DNS lookup `striva.space` |
| **P0** | **COMM-01** | Razorpay production credentials (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`) unpopulated in production. | All checkout attempts and webhook verifications fail closed. | `backend/.env` inspection; `RazorpayProvider.ts` |
| **P0** | **COMM-02** | B2B Gym Tier pricing and Indian GST (18%) invoicing rules unapproved by executive stakeholders. | Gym owner onboarding and SaaS subscription billing disabled. | `PHASE-13A-production-readiness-risk-audit.md` |
| **P0** | **INFRA-02** | Continuous Point-in-Time Recovery (PITR) with continuous WAL archiving unconfigured on Supabase. | Unacceptable Recovery Point Objective (RPO) in disaster recovery scenarios. | `PHASE-11-DB5E-recovery-runbook.md` |
| **P1** | **INFRA-03** | Groq production tier quota limits unverified; free tier susceptible to TPM/RPM rate limits under load. | AI Coach responses may trigger fallback to secondary model during peak hours. | `GroqProvider.ts`; `backend/.env` |
| **P1** | **OPS-01** | Baseline 29 logical backup snapshot not captured after Phase 13B-7 deployment. | Recovery to Baseline 29 requires replaying Baseline 28 + Phase 13B migration manually. | `scratch/backups/` inventory |
| **P1** | **META-01** | `index.html` OpenGraph meta tags still point to legacy domain `https://striva.ai/`. | Social link unfurling and SEO link to non-existent domain. | `index.html:34-35` |
| **P2** | **DB-01** | 38 unindexed foreign keys remain on lower-priority and legacy quarantined tables. | Minor sequential scan overhead on updates/deletes of quarantined tables. | `docs/database/PHASE-13B-3-database-config-index-readiness.md` |
| **P2** | **DB-02** | Routine `public.rls_auto_enable()` search path pins `pg_catalog` but omits `pg_temp`. | Low risk; superuser table creation trigger only. | `PHASE-13A-production-readiness-risk-audit.md` |

---

## 11. Differences Between Previous Reports & Current State

1. **Phase 14A Declared Pass vs. Live Reality:**
   - *Report Claim:* Phase 14A report stated that `/` renders the landing page and `/pricing` is public.
   - *Audit Finding:* While this was true under Vite dev mode (`localhost:5173`), deploying commit `199df7e` to Hostinger caused Express to intercept `GET /` with `healthRouter`, returning raw JSON. The live site does not work as claimed.
2. **Phase 14B and Phase 13B-8 Status:**
   - *Hypothesis:* Past planning suggested Phase 14B (Hostinger deployment readiness) or Phase 13B-8 (post-deployment index performance audit) might exist.
   - *Audit Finding:* Neither phase was ever created. Resumption must begin by formally creating Phase 14B to resolve the live deployment defects.
3. **Staging Migration Baseline:**
   - *Baseline History:* Baseline was 28 in Phase 13A.
   - *Current Baseline:* Staging database is confirmed at **Baseline 29**, with `phase_13b_foreign_key_indexes.sql` fully active.
4. **Google OAuth Callback Routing:**
   - *Previous Report Assumption:* Previous reports assumed OAuth redirects work because `/auth/google` redirects properly.
   - *Audit Finding:* `/auth/google` redirects correctly, but `/auth/callback` returns HTTP 404 because Express SPA fallback excludes all `/auth` paths.

---

## 12. Recommended Next Phase: Phase 14B

### **Title:** Phase 14B — Express Routing Remediation, SPA Fallback Hardening & Live Deployment Verification

### **Reason for Choosing This Phase:**
Following the safest dependency-first engineering standard:
1. Developing new features while the live public root URL (`https://stirva.space/`) returns raw JSON and Google OAuth callbacks return HTTP 404 is counterproductive and wastes engineering cycles.
2. The code for the landing page and auth already exists in the repository and compiles cleanly; the only barrier preventing users from accessing it is two routing flaws in `backend/src/app/app.ts` and `backend/src/app/health.ts`.
3. Fixing these two Express routing defects and verifying the live Hostinger deployment restores the entire public funnel (landing page, pricing toggle, login redirection, and OAuth callback), establishing a stable foundation for Phase 15.

---

## 13. Exact Files Involved in the Next Phase

1. **[`backend/src/app/health.ts`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/src/app/health.ts):**
   - Remove `'/'` from `healthRouter.get(['/health', '/'])` so it exclusively handles `['/health']` (or only responds to explicit health paths).
2. **[`backend/src/app/app.ts`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/src/app/app.ts):**
   - Unmount `app.use('/', healthRouter)` or ensure `healthRouter` is mounted exclusively at `/health` and `/api/v1/health`.
   - Update SPA fallback regex/predicate so that `/auth/callback` (and any non-API client routes) are served `dist/index.html`, while only backend OAuth API routes (`/auth/google`, `/auth/google/callback`) call `next()`.
3. **[`backend/tests/unit/landing_page_and_routing.unit.test.ts`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/tests/unit/landing_page_and_routing.unit.test.ts):**
   - Add explicit Supertest assertions verifying that `request(app).get('/')` returns HTTP 200 with HTML (`index.html`) when `dist/` is present, and does **not** return `{ status: 'OK' }`.
   - Add explicit assertion that `request(app).get('/auth/callback')` serves `index.html` (HTTP 200) instead of throwing 404.
4. **[`index.html`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/index.html):**
   - Update OpenGraph meta URLs from `https://striva.ai/` to `https://stirva.space/` (or canonical `https://striva.space/`).
5. **[`scratch/create_baseline_29_backup.cjs`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/scratch/create_baseline_29_backup.cjs) (NEW):**
   - Generate Baseline 29 logical backup snapshots (`auth`, `data`, `schema`) to close the gap from Phase 13B-7.
6. **Hostinger Public Web Root Deployment Artifacts:**
   - Fresh production build output in `dist/` and `backend/dist/`.

---

## 14. Short, Ordered Restart Checklist

Before writing any new feature code, execute the following sequence:

- [ ] **Step 1:** Create Git safety checkpoint tag: `git tag -a v2-pause-resumption-audit -m "Safety checkpoint before Phase 14B routing fixes"`.
- [ ] **Step 2:** Execute Phase 14B implementation:
  - Fix `backend/src/app/health.ts` and `backend/src/app/app.ts` (unmount health check from `/`, allow `/auth/callback` to reach SPA fallback).
  - Update `backend/tests/unit/landing_page_and_routing.unit.test.ts` with end-to-end Supertest assertions for `/` and `/auth/callback`.
  - Fix `index.html` OpenGraph URLs.
- [ ] **Step 3:** Run local automated verification:
  - `npm --workspace backend test -- tests/unit/landing_page_and_routing.unit.test.ts`
  - `npm --workspace backend test -- tests/unit`
  - `npm --workspace backend test -- tests/security`
  - `npm run build`
- [ ] **Step 4:** Generate Baseline 29 staging logical backup (`scratch/backups/striva_staging_baseline_29_*`).
- [ ] **Step 5:** Deploy verified build to Hostinger and verify live:
  - `GET https://stirva.space/` -> renders STRIVA Landing Page HTML.
  - `GET https://stirva.space/api/v1/health` -> returns JSON `{ status: 'OK' }`.
  - `GET https://stirva.space/auth/callback` -> renders STRIVA AuthCallback SPA shell.
- [ ] **Step 6:** Resolve DNS records for canonical domain `striva.space` or establish 301 redirect.
- [ ] **Step 7:** Proceed to commercial blockers (Razorpay live keys, B2B pricing, Supabase Pro PITR).

---

## 15. Next Phase Specification & Ready-to-Paste Prompt

### Proposed Phase
**Phase 14B — Routing Remediation, SPA Fallback Hardening & Live Deployment Verification**

### Objective & Expected Outcome
Resolve the Express routing collision that prevents `https://stirva.space/` from serving the React landing page, fix the SPA fallback exclusion that breaks `/auth/callback` with HTTP 404, capture a Baseline 29 staging backup snapshot, deploy the corrected build to Hostinger, and confirm live website operation with direct HTTP probe evidence.

### Scope & Explicit Exclusions
- **In Scope:**
  - `backend/src/app/health.ts` (restrict health probe paths).
  - `backend/src/app/app.ts` (correct mounting order and SPA fallback route predicate).
  - `backend/tests/unit/landing_page_and_routing.unit.test.ts` (Supertest live Express route assertions).
  - `index.html` (metadata cleanup).
  - Generation of Baseline 29 logical backup snapshot.
  - Live deployment and verification against `https://stirva.space/`.
- **Explicit Exclusions:**
  - No database DDL migrations or schema alterations.
  - No mock data insertion.
  - No changes to Razorpay provider or commercial tier logic.

### Acceptance Criteria
1. `request(app).get('/')` against Express returns HTTP 200 with `text/html` (serving `dist/index.html`).
2. `request(app).get('/health')` and `request(app).get('/api/v1/health')` return HTTP 200 with JSON `{ status: 'OK' }`.
3. `request(app).get('/auth/callback')` returns HTTP 200 with `text/html` (serving `dist/index.html`).
4. All unit tests (104+) and security tests (643+) pass with exit code `0`.
5. Full workspace build (`npm run build`) succeeds cleanly with zero errors.
6. Baseline 29 backup files exist in `scratch/backups/`.
7. Live probe to `https://stirva.space/` returns HTTP 200 `text/html` with `<title>STRIVA — Intelligent Fitness & Workout Architecture</title>`.
8. Live probe to `https://stirva.space/api/v1/health` returns HTTP 200 JSON `{ status: 'OK' }`.

---

### Ready-to-Paste Implementation Prompt for Phase 14B

```markdown
# TASK: Execute Phase 14B — Routing Remediation, SPA Fallback Hardening & Live Deployment Verification

## Context & Prior Audit
The STRIVA V2 Current State Audit (docs/reports/PROJECT-RESUMPTION-CURRENT-STATE-AUDIT.md) confirmed that the staging database is verified at Baseline 29, the landing page is fully implemented in src/pages/LandingPage.tsx, and all 643 security tests pass.
However, two critical routing defects prevent production operation:
1. `backend/src/app/app.ts` mounts `healthRouter` at `/`, and `backend/src/app/health.ts` matches `['/health', '/']`, hijacking `GET /` and returning raw JSON `{"status":"OK"}` instead of serving `dist/index.html`.
2. `backend/src/app/app.ts` SPA fallback explicitly bypasses any path starting with `/auth` (`req.path.startsWith('/auth')`), causing `/auth/callback` to fail with HTTP 404 JSON instead of loading the `AuthCallback.tsx` React component.

## Required Actions

### 1. Fix Health Check & Root Route Collision
- In `backend/src/app/health.ts`:
  - Change `healthRouter.get(['/health', '/'], ...)` to strictly match `['/health']`.
- In `backend/src/app/app.ts`:
  - Mount `healthRouter` strictly at `/health` and `/api/v1/health`. Do NOT mount it at root `/`.

### 2. Fix SPA Fallback for `/auth/callback`
- In `backend/src/app/app.ts`:
  - Refine the SPA fallback bypass condition in `app.get('*', ...)`.
  - Only bypass server-side OAuth endpoints (`/auth/google`, `/auth/google/callback`) and API routes (`/api/*`).
  - Allow client-side routes like `/auth/callback` to serve `dist/index.html`.

### 3. Update Regression Tests
- In `backend/tests/unit/landing_page_and_routing.unit.test.ts`:
  - Add Supertest tests for `GET /` verifying that when `dist/index.html` exists, Express serves HTML (HTTP 200, Content-Type `text/html`).
  - Add Supertest test for `GET /auth/callback` verifying that Express serves `dist/index.html` (HTTP 200, Content-Type `text/html`).
  - Verify that `GET /health` and `GET /api/v1/health` continue to return JSON `{ status: 'OK' }`.

### 4. Fix OpenGraph URLs in `index.html`
- Update `og:url` and `og:image` in `index.html` from `https://striva.ai/` to `https://stirva.space/` (or current active domain).

### 5. Generate Baseline 29 Backup Snapshot
- Create and run `scratch/create_baseline_29_backup.cjs` to snapshot `schema`, `auth`, and `data` for Baseline 29 into `scratch/backups/`.

### 6. Verify Local Test & Build Suite
- Execute and confirm:
  - `npm --workspace backend test -- tests/unit/landing_page_and_routing.unit.test.ts`
  - `npm --workspace backend test -- tests/unit`
  - `npm --workspace backend test -- tests/security`
  - `npm run build`

### 7. Deployment Instructions & Live Verification
- Prepare the deployment package for Hostinger.
- Execute live HTTP probes against `https://stirva.space/` and document results in `docs/reports/PHASE-14B-deployment-verification-report.md`.
```

