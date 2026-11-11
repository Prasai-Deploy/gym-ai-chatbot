# STRIVA V2 — Phase 14B-1: Routing Remediation and Local Verification Report

**Document ID:** `PHASE-14B-1`  
**Execution Date / Timestamp:** October 29, 2026, 13:30 IST  
**Target Environment:** Local Workspace & Test Runner Only (Production & Staging Strictly Untouched)  
**Safety Checkpoint Tag:** `v2-pause-resumption-audit` (`199df7e1c72ca7b9b6f2a6635f5bdac0d869b74f`)  
**Final Status:** `PHASE 14B-1 PASS — LOCAL ROUTING FIXES VERIFIED`  

---

## 1. Executive Summary

Phase 14B-1 resolved the two critical Express routing defects identified in the STRIVA V2 project resumption audit ([`docs/reports/PROJECT-RESUMPTION-CURRENT-STATE-AUDIT.md`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/docs/reports/PROJECT-RESUMPTION-CURRENT-STATE-AUDIT.md)):
1. **Homepage Health Hijack Defect:** The health-check router intercepted `GET /` and returned raw JSON (`{"status":"OK",...}`) instead of allowing Express to serve the public landing page SPA (`index.html`).
2. **OAuth Callback 404 Defect:** The SPA static fallback handler explicitly skipped all paths starting with `/auth`, causing browser redirects to client-side route `/auth/callback` to fail with HTTP 404 JSON instead of loading [`AuthCallback.tsx`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/src/pages/AuthCallback.tsx).
3. **Public Domain Metadata:** OpenGraph and social-sharing meta tags in [`index.html`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/index.html) were updated from stale `https://striva.ai/` to the currently active domain `https://stirva.space/`.

All remediations were proven with dedicated automated regression tests using Supertest against the full Express application. All 110 unit tests, 643 security tests, and workspace production builds (`vite build` + `tsc && tsc-alias`) pass cleanly with exit code `0`.

---

## 2. Initial Git State & Safety Checkpoint

Prior to modifying any files, repository invariants were verified:

- **Branch:** `main`
- **Initial HEAD Commit:** `199df7e1c72ca7b9b6f2a6635f5bdac0d869b74f`
- **Initial Commit Message:** `feat: implement public landing page, pricing route, and protected route auth redirects`
- **Working Tree State:** Clean (only the audit report [`PROJECT-RESUMPTION-CURRENT-STATE-AUDIT.md`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/docs/reports/PROJECT-RESUMPTION-CURRENT-STATE-AUDIT.md) untracked).
- **Safety Checkpoint Tag Created:**
  ```bash
  git tag -a v2-pause-resumption-audit -m "Safety checkpoint before Phase 14B routing fixes"
  ```
  - **Tag Target Commit:** `199df7e1c72ca7b9b6f2a6635f5bdac0d869b74f` (verified via `git show v2-pause-resumption-audit`).

---

## 3. Root Cause Analysis of Both Routing Defects

### 3.1 Defect 1: Homepage Intercepted by Health Router (`GET /`)
- **Observed Behavior:** Direct navigation or browser reload on `https://stirva.space/` returned HTTP 200 JSON:
  ```json
  {"status":"OK","timestamp":"2026-10-29T07:43:33.343Z"}
  ```
- **Root Cause:**
  In [`backend/src/app/app.ts`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/src/app/app.ts), the infrastructure routes were mounted at line 47:
  ```typescript
  app.use('/', healthRouter);
  app.use('/api/v1/health', healthRouter);
  ```
  In commit `199df7e`, [`backend/src/app/health.ts`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/src/app/health.ts) was modified to:
  ```typescript
  healthRouter.get(['/health', '/'], (_req: Request, res: Response) => {
    res.status(200).json({ status: 'OK', timestamp: new Date().toISOString() });
  });
  ```
  Because `healthRouter` was mounted at `'/'` and matched path `'/'`, Express intercepted incoming `GET /` requests at line 47 and immediately sent JSON, terminating the request before reaching line 118 where `express.static` and the SPA fallback reside.
- **Why Local Dev Did Not Catch This:**
  During local development, developers ran Vite directly (`npm run dev:frontend` on port 5173), which bypasses Express entirely. The defect only manifested when Express served production builds (`backend/dist/server.js`).

### 3.2 Defect 2: Google OAuth Callback 404 (`GET /auth/callback`)
- **Observed Behavior:** Direct HTTP navigation to `https://stirva.space/auth/callback` returned HTTP 404 JSON:
  ```json
  {"error":{"code":"NOTFOUND_ERROR","message":"Resource not found"}}
  ```
- **Root Cause:**
  In [`backend/src/app/app.ts`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/src/app/app.ts), the SPA fallback handler had:
  ```typescript
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/auth')) {
      return next();
    }
    res.sendFile(path.join(clientDistPath, 'index.html'));
  });
  ```
  The condition `req.path.startsWith('/auth')` treated any `/auth/*` path as an API route requiring Express backend routing. However, only `/auth/google` and `/auth/google/callback` are Express endpoints. `/auth/callback` is a client-side React Router route defined in [`src/router/index.tsx`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/src/router/index.tsx#L47) rendering [`AuthCallback.tsx`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/src/pages/AuthCallback.tsx).
  Because Express called `next()` on `/auth/callback`, it fell into the catch-all `app.use('*', (_req, _res, next) => next(new NotFoundError()))`, aborting the OAuth authentication handshake.

---

## 4. Files Changed & Architectural Rationale

### 1. [`backend/src/app/health.ts`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/src/app/health.ts)
- **Change:** Changed `healthRouter.get(['/health', '/'], ...)` to `healthRouter.get('/', ...)`.
- **Rationale:** Inside a mounted sub-router, `'/'` represents the mount root. When `healthRouter` is mounted at `/health` and `/api/v1/health`, `'/'` matches `GET /health` and `GET /api/v1/health` perfectly, but prevents `healthRouter` from ever matching the application root `GET /`.

### 2. [`backend/src/app/app.ts`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/src/app/app.ts)
- **Change 1:** Changed line 47 from `app.use('/', healthRouter);` to `app.use('/health', healthRouter);`.
- **Change 2:** In the SPA fallback (`app.get('*')`), replaced `req.path.startsWith('/auth')` with exact path checks for backend-only OAuth endpoints:
  ```typescript
  const normalizedPath = req.path.replace(/\/$/, '') || '/';
  if (
    normalizedPath.startsWith('/api') ||
    normalizedPath === '/auth/google' ||
    normalizedPath === '/auth/google/callback'
  ) {
    return next();
  }
  res.sendFile(path.join(clientDistPath, 'index.html'));
  ```
- **Rationale:** Strictly isolates server-side OAuth endpoints (`/auth/google`, `/auth/google/callback`) while allowing client-side auth routes (`/auth/callback`) to receive `dist/index.html`. Preserves API route isolation (`/api/*`) so unknown API calls return 404 JSON envelopes instead of HTML.

### 3. [`index.html`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/index.html)
- **Change:** Updated `og:url` and `og:image` from legacy `https://striva.ai/` to active resolving domain `https://stirva.space/`.
- **Rationale:** Prevents social cards, SEO scrapers, and preview unfurlers from requesting the non-existent `striva.ai` domain.

### 4. [`backend/tests/unit/landing_page_and_routing.unit.test.ts`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/tests/unit/landing_page_and_routing.unit.test.ts)
- **Change:** Added 6 Supertest routing tests to Part 1 and renumbered all tests sequentially (TEST 1 to TEST 26).
- **Rationale:** Programmatically locks in the Express routing behavior and guarantees that neither `GET /` nor `GET /auth/callback` can regress.

---

## 5. Regression Tests Added & Invariant Proofs

The test suite in [`backend/tests/unit/landing_page_and_routing.unit.test.ts`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/tests/unit/landing_page_and_routing.unit.test.ts) was updated with 8 Part 1 invariants:

| Test ID | Method & Target | Expected Behavior | Verification Status |
|---|---|---|---|
| **TEST 1** | `GET /health` | HTTP 200, Content-Type `application/json`, body `{ status: 'OK' }` | **PASS** |
| **TEST 2** | `GET /api/v1/health` | HTTP 200, Content-Type `application/json`, body `{ status: 'OK' }` | **PASS** |
| **TEST 3** | `GET /` | HTTP 200, Content-Type `text/html`, contains `<!doctype html>`, body status `undefined` | **PASS** |
| **TEST 4** | `GET /auth/callback` | HTTP 200, Content-Type `text/html`, contains `<!doctype html>`, no 404 JSON error | **PASS** |
| **TEST 5** | `GET /auth/google` | HTTP 302 Redirect to Supabase authorize endpoint with `redirect_to` | **PASS** |
| **TEST 6** | `GET /auth/google/callback` | HTTP 302 Redirect to `/auth/callback` | **PASS** |
| **TEST 7** | `GET /api/v1/unknown` | HTTP 404, Content-Type `application/json`, error code `NOTFOUND_ERROR` | **PASS** |
| **TEST 8** | `index.html` Metadata | Contains `https://stirva.space/`, zero occurrences of `striva.ai` | **PASS** |
| **TEST 9–12** | Router Configuration | PublicLayout root mapping, public pricing, catch-all `/`, ProtectedRoute boundaries | **PASS** |
| **TEST 13–15**| Return State Preservation | `state: { from: location }`, login return navigation, Back to Home link | **PASS** |
| **TEST 16–17**| Pricing Public Access | Guest checkout login redirect, dynamic header breadcrumb | **PASS** |
| **TEST 18–26**| Landing Page Specification| Hero typography, capabilities, pricing tiers (₹799/₹6,999), 44px touch targets | **PASS** |

---

## 6. Test & Build Execution Evidence

All four mandatory local verification commands were executed and recorded:

### 6.1 Dedicated Landing Page & Routing Suite
```bash
npm --workspace backend test -- tests/unit/landing_page_and_routing.unit.test.ts
```
**Output:**
```text
 RUN  v4.1.11 C:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend

[Startup Diagnostic] selected clientDistPath: C:\Users\priyanashu\Downloads\CHATBOT_PROJECT\dist
[Startup Diagnostic] fs.existsSync(clientDistPath): true
[Startup Diagnostic] fs.existsSync(index.html): true
Serving frontend from: C:\Users\priyanashu\Downloads\CHATBOT_PROJECT\dist
 ✓ tests/unit/landing_page_and_routing.unit.test.ts (26 tests) 49ms

 Test Files  1 passed (1)
      Tests  26 passed (26)
   Start at  13:29:32
   Duration  1.72s
```
**Exit Code:** `0` (Success).

### 6.2 Full Backend Unit Test Suite
```bash
npm --workspace backend test -- tests/unit
```
**Output:**
```text
 RUN  v4.1.11 C:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend

 ✓ tests/unit/frontend_entitlement.unit.test.ts (20 tests)
 ✓ tests/unit/pricing_frontend_logic.unit.test.ts (11 tests)
 ✓ tests/unit/member_dashboard_resilience.unit.test.ts (4 tests)
 ✓ tests/unit/db4_nutrition_workout_contracts.unit.test.ts (9 tests)
 ✓ tests/unit/db4n_acceptance_remediation.unit.test.ts (16 tests)
 ✓ tests/unit/db4l_remediation_regression.unit.test.ts (15 tests)
 ✓ tests/unit/trinetra_runtime.unit.test.ts (9 tests)
 ✓ tests/unit/landing_page_and_routing.unit.test.ts (26 tests)

 Test Files  8 passed (8)
      Tests  110 passed (110)
   Start at  13:29:40
   Duration  1.87s
```
**Exit Code:** `0` (Success, zero failed tests).

### 6.3 Backend Security Test Suite
```bash
npm --workspace backend test -- tests/security
```
**Output:**
```text
 RUN  v4.1.11 C:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend

 ✓ tests/security/groq_provider_reliability.security.test.ts (16 tests)
 ✓ tests/security/consumer_ai_analytics_api.security.test.ts (10 tests)
 ✓ tests/security/razorpay_hardening.security.test.ts (18 tests)
 ✓ tests/security/cross_user_isolation.security.test.ts (10 tests)
 ✓ tests/security/phase8k_final_e2e_verification.security.test.ts (38 tests)
 ✓ tests/security/phase9a_rls_recursion_fix.security.test.ts (51 tests)
 ✓ tests/security/phase9b_identity_bridge.security.test.ts (26 tests)
 ✓ tests/security/ai_usage.security.test.ts (6 tests)
 ✓ tests/security/phase6c_trinetra_tools.security.test.ts (16 tests)
 ✓ tests/security/ai_provider.security.test.ts (6 tests)
 ✓ tests/security/db5b_demo_reset_authorization.security.test.ts (10 tests)
 ✓ tests/security/phase12a_routine_hardening.security.test.ts (10 tests)
 ✓ tests/security/phase6e_e2e_release_gate.security.test.ts (10 tests)
 ✓ tests/security/ai_memory.security.test.ts (10 tests)
 ✓ tests/security/phase4_tenant_auth.security.test.ts (10 tests)
 ✓ tests/security/phase6d_safety_analytics.security.test.ts (13 tests)
 ✓ tests/security/trial_foundation.security.test.ts (11 tests)
 ✓ tests/security/database_config.security.test.ts (22 tests)
 ✓ tests/security/rls.security.test.ts (8 tests)
 ✓ tests/security/db5k_staging_target_guard.security.test.ts (19 tests)
 ✓ tests/security/ai_memory_phase6b.security.test.ts (13 tests)
 ✓ tests/security/admin_auth.security.test.ts (8 tests)
 ... (all 39 test files)

 Test Files  39 passed (39)
      Tests  643 passed (643)
   Start at  13:29:48
   Duration  5.13s
```
**Exit Code:** `0` (Success, 643/643 passed).

### 6.4 Full Workspace Production Build
```bash
npm run build
```
**Output:**
```text
> react-example@0.0.0 build
> npm run build:frontend && npm run build:backend

> react-example@0.0.0 build:frontend
> vite build

vite v6.4.3 building for production...
transforming...
✓ 3241 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                                   4.25 kB │ gzip:   1.59 kB
dist/assets/index-bstEkkv2.css                  199.06 kB │ gzip:  26.09 kB
dist/assets/LandingPage-BxqVcC_k.js              88.87 kB │ gzip:  10.97 kB
dist/assets/PricingPage-CbFQPiyr.js              21.06 kB │ gzip:   3.35 kB
dist/assets/Login-BIuMDGb4.js                     9.13 kB │ gzip:   2.45 kB
dist/assets/index-D2hKJMFV.js                 1,034.69 kB │ gzip: 296.14 kB
✓ built in 13.01s

> react-example@0.0.0 build:backend
> npm --workspace backend run build

> striva-backend@1.0.0 build
> tsc && tsc-alias
```
**Exit Code:** `0` (Success, zero TypeScript errors, zero bundler warnings).

---

## 7. Remaining Risks & Domain Decisions

1. **Active Domain vs Canonical Brand Spelling:**
   - Active resolving domain on Hostinger CDN: `https://stirva.space/`.
   - Official brand domain: `striva.space` currently has **no active DNS records** (`ENOTFOUND`).
   - Decision required from stakeholders: Either purchase/configure DNS records for `striva.space` and point to Hostinger with a 301 redirect from `stirva.space`, or formally accept `stirva.space` as the operational domain.
2. **Commercial Launch Blockers (P0):**
   - Razorpay production keys (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`) remain unconfigured in the production environment.
   - B2B Gym Tier pricing and Indian GST (18%) invoicing rules require commercial executive sign-off.
3. **Database Recovery (P0/P1):**
   - Production continuous Point-in-Time Recovery (PITR) with continuous WAL archiving requires a managed Supabase Pro plan.
   - Baseline 29 logical snapshot must be created before running any new migrations.

---

## 8. Deployment Architecture, Steps & Rollback Plan

### 8.1 Hostinger Architecture & Process Model
- **Serving Architecture:** Hostinger uses a reverse proxy / CDN edge routing to a Node.js process running Express (`backend/dist/server.js`).
- **Static Asset Delivery:** Express mounts `express.static(clientDistPath)` and falls back to `dist/index.html` for client-side React routes.
- **Artifacts Needing Update:**
  1. `dist/` — Contains updated frontend bundle and `index.html` with corrected metadata.
  2. `backend/dist/` — Contains compiled backend server with the corrected health check routing and SPA fallback.
- **Process Restart Requirement:** A restart of the Node.js process on Hostinger (via Hostinger hPanel Node.js Application Manager) is **mandatory** for the backend changes to take effect.

### 8.2 Proposed Operator Deployment Sequence (Scheduled Window)
1. **Prepare Deployment Package:**
   - Run `npm run build` locally to produce clean `dist/` and `backend/dist/`.
2. **Upload Artifacts to Hostinger:**
   - Upload `dist/` directory contents to the public web root / frontend directory.
   - Upload `backend/dist/` directory contents to the backend application directory.
3. **Restart Node.js Backend Process:**
   - In Hostinger hPanel > Node.js > Click **Restart Application**.
4. **Execute Post-Deployment Smoke Tests** (see Section 9).

### 8.3 Rollback Plan
- If unexpected regressions occur after deployment:
  1. The pre-fix Git state is preserved in tag `v2-pause-resumption-audit` (`199df7e1c72ca7b9b6f2a6635f5bdac0d869b74f`).
  2. The previous working build can be restored by checking out `v2-pause-resumption-audit`, running `npm run build`, and redeploying.
  3. No database rollback is required because Phase 14B-1 introduced zero database migrations or DDL mutations.

---

## 9. Post-Deployment Smoke Tests (For Operator Execution)

Once deployed to Hostinger, execute the following live HTTP smoke tests:

```bash
# 1. Verify Homepage returns HTML document (not health check JSON)
curl -sI https://stirva.space/ | grep -i "content-type"
# Expected: content-type: text/html; charset=UTF-8

# 2. Verify Homepage contains STRIVA Title
curl -s https://stirva.space/ | grep -i "<title>"
# Expected: <title>STRIVA — Premium AI Fitness Operating System</title>

# 3. Verify Health Check JSON is preserved on /health
curl -s https://stirva.space/health
# Expected: {"status":"OK","timestamp":"..."}

# 4. Verify Versioned Health Check JSON is preserved on /api/v1/health
curl -s https://stirva.space/api/v1/health
# Expected: {"status":"OK","timestamp":"..."}

# 5. Verify OAuth Callback serves HTML (not 404 JSON)
curl -sI https://stirva.space/auth/callback | grep -i "content-type"
# Expected: content-type: text/html; charset=UTF-8

# 6. Verify Google OAuth Redirect remains active
curl -sI https://stirva.space/auth/google | grep -i "location"
# Expected: location: https://ymrblyiwohvxptiqjfsi.supabase.co/auth/v1/authorize?...

# 7. Verify Unknown API routes return JSON 404 (not HTML)
curl -s https://stirva.space/api/v1/nonexistent
# Expected: {"error":{"code":"NOTFOUND_ERROR","message":"Resource not found"}}
```

---

## 10. Local vs. Live Verification Matrix

| Behavior / Capability | Locally Verified? | Live Hostinger Verified? | Notes |
|---|:---:|:---:|---|
| `GET /` serves Landing Page HTML | **YES (Supertest PASS)** | *Unverified (Pending Deploy)* | Defect verified resolved in Express |
| `GET /auth/callback` serves SPA shell | **YES (Supertest PASS)** | *Unverified (Pending Deploy)* | Defect verified resolved in Express |
| `GET /health` returns JSON `{ status: 'OK' }` | **YES (Supertest PASS)** | **YES (Already live)** | Endpoint operational |
| `GET /api/v1/health` returns JSON `{ status: 'OK' }` | **YES (Supertest PASS)** | **YES (Already live)** | Endpoint operational |
| `/auth/google` redirect to Supabase | **YES (Supertest PASS)** | **YES (Already live)** | Endpoint operational |
| Unknown API returns 404 JSON | **YES (Supertest PASS)** | *Unverified (Pending Deploy)* | Verified against local Express app |
| `index.html` OpenGraph points to `stirva.space` | **YES (Build verified)** | *Unverified (Pending Deploy)* | Built in `dist/index.html` |
| Full Workspace Build passing | **YES (Exit code 0)** | N/A | Vite + TypeScript compiled |

---

## 11. Final Status

```
========================================================================================
FINAL STATUS: PHASE 14B-1 PASS — LOCAL ROUTING FIXES VERIFIED
========================================================================================
```

