# STRIVA V2 — Phase 14B-2: Hostinger Deployment Readiness Review

**Document ID:** `PHASE-14B-2`  
**Review Date / Timestamp:** October 29, 2026, 13:40 IST  
**Review Scope:** Read-Only Deployment Architecture, Artifact Audit, Smoke-Test Checklist & Rollback Specification  
**Target Environment:** `https://stirva.space/` on Hostinger Infrastructure  
**Safety Checkpoint Tag:** `v2-pause-resumption-audit` (`199df7e1c72ca7b9b6f2a6635f5bdac0d869b74f`)  
**Final Status:** `PHASE 14B-2 PASS — READY FOR OPERATOR DEPLOYMENT`  

---

## 1. Executive Summary

Phase 14B-2 conducted an exhaustive, evidence-based deployment readiness review to prepare for deploying the Phase 14B-1 routing remediations to `https://stirva.space/`.

### Key Review Findings:
1. **Serving Architecture Established:** Repository evidence confirms that a single Node.js Express process serves both the backend REST API (`/api/v1/*`) and the static frontend build (`dist/index.html`, `dist/assets/*`). Hostinger's edge CDN/reverse proxy routes all incoming HTTPS traffic directly to this Node process.
2. **Artifact Verification:** Both the frontend build output ([`dist/`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/dist/)) and the backend build output ([`backend/dist/`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/dist/)) were compiled cleanly with zero TypeScript errors and verified to contain the Phase 14B-1 routing fixes.
3. **Artifact Coupling:** Frontend and backend artifacts **must be deployed together**. The backend build fixes the Express route hijacking on `GET /` and `GET /auth/callback`, while the frontend build updates OpenGraph metadata and references the matching script chunks.
4. **Zero Remote Mutations:** Staging and production databases remain untouched. No database migrations, DDL statements, or secret changes are included or required in this deployment.
5. **Readiness Determination:** The codebase and build artifacts are fully verified locally and ready for scheduled operator deployment.

---

## 2. Repository & Git State Verification

### 2.1 Branch and Working Tree Invariants
- **Current Branch:** `main`
- **Base Commit:** `199df7e1c72ca7b9b6f2a6635f5bdac0d869b74f` (`feat: implement public landing page, pricing route, and protected route auth redirects`)
- **Safety Tag:** `v2-pause-resumption-audit` (anchored at `199df7e1c72ca7b9b6f2a6635f5bdac0d869b74f`)
- **Working Tree Status:** 4 modified tracked files (Phase 14B-1 implementation) and 2 untracked reports.

### 2.2 Exact Diff to Be Deployed
The exact changes to be committed and deployed comprise 4 files (`+81 / -28` lines):

```text
 backend/src/app/app.ts                             | 10 ++-
 backend/src/app/health.ts                          |  2 +-
 backend/tests/unit/landing_page_and_routing.unit.test.ts | 93 ++++++++++++++++------
 index.html                                         |  4 +-
 4 files changed, 81 insertions(+), 28 deletions(-)
```

#### Detailed Change Audit:
1. **[`backend/src/app/health.ts`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/src/app/health.ts#L5):**
   - Changed: `healthRouter.get(['/health', '/'], ...)` -> `healthRouter.get('/', ...)`
   - Effect: Prevents `healthRouter` from ever matching application root `GET /`.
2. **[`backend/src/app/app.ts`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/src/app/app.ts#L47):**
   - Changed: `app.use('/', healthRouter)` -> `app.use('/health', healthRouter)`
   - Effect: Health endpoints are mounted exclusively on `/health` and `/api/v1/health`.
3. **[`backend/src/app/app.ts`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/src/app/app.ts#L120):**
   - Changed: Generic `req.path.startsWith('/auth')` bypass replaced with exact normalized checks for `/auth/google` and `/auth/google/callback`.
   - Effect: Client-side route `/auth/callback` falls through to `res.sendFile(index.html)` instead of throwing 404 JSON.
4. **[`index.html`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/index.html#L34):**
   - Changed: `og:url` and `og:image` updated from `https://striva.ai/` to `https://stirva.space/`.
5. **[`backend/tests/unit/landing_page_and_routing.unit.test.ts`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/tests/unit/landing_page_and_routing.unit.test.ts):**
   - Added 6 Supertest routing tests (26 passed total) locking in Express routing behavior.

---

## 3. Hostinger Deployment Architecture

Evidence gathered from git history (commits `34e0f68`, `45b4d83`, `d440fe0`, `e8d65bc`), configuration files, and live HTTP response headers reveals the exact deployment architecture:

```
[Browser / Public Visitor]
             │
             ▼
[Hostinger Edge CDN / hPanel Reverse Proxy] (mum-edge7 / server: hcdn)
             │ (Routes all requests)
             ▼
[Node.js Express Server: backend/dist/server.js]
             ├── /api/v1/* ──────────────► Domain Routers (Workouts, Nutrition, AI, Billing)
             ├── /health, /api/v1/health ─► healthRouter (HTTP 200 JSON { status: "OK" })
             ├── /auth/google ───────────► 302 Redirect to Supabase GoTrue
             ├── /auth/google/callback ──► 302 Redirect to /auth/callback
             └── (All Other Routes) ─────► express.static + res.sendFile(dist/index.html)
                                                      │
                                                      ▼
                                           [React SPA Client Router]
                                           ├── /               -> LandingPage
                                           ├── /pricing        -> PricingPage
                                           ├── /login          -> Login
                                           ├── /auth/callback  -> AuthCallback
                                           └── /v3/*, /owner/* -> Protected Views
```

### 3.1 Architectural Details
- **Unified Process:** Hostinger does **not** serve `dist/` via an independent Apache or Nginx static directory. Express itself mounts `express.static(clientDistPath)` and provides the SPA fallback via `app.get('*')`.
- **Dynamic Dist Resolution:** In [`backend/src/app/app.ts`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/src/app/app.ts#L99-L107), `possibleDistPaths` inspects multiple candidate paths (`process.cwd()/dist`, `../dist`, `../../dist`), ensuring `dist/index.html` is found whether the process is started from the project root or the `backend/` folder.
- **Process Entry Point:**
  - Root [`package.json`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/package.json#L9): `"main": "backend/dist/server.js"`
  - Start command: `"start": "node backend/dist/server.js"`
- **Live Proof:** Live HTTP requests to `https://stirva.space/` return the custom header `x-correlation-id`, which is generated exclusively by [`backend/src/middleware/security.middleware.ts`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/src/middleware/security.middleware.ts) inside the Express app.

---

## 4. Build Artifacts & File Inventory

### 4.1 Artifacts That MUST Be Uploaded
| Directory / File | Description | Generation Command | Local Verification |
|---|---|---|---|
| `dist/` | Complete compiled frontend bundle (`index.html`, `assets/*.js`, `assets/*.css`, `icons/`, `videos/`) | `npm run build:frontend` | Verified generated: 2026-10-29 13:30 (4,253 bytes `index.html`) |
| `backend/dist/` | Complete compiled backend JavaScript application | `npm run build:backend` | Verified compiled: 2026-10-29 13:30 (zero TypeScript errors) |
| `package.json` | Root workspace and script definitions | Repository | Contains `"main": "backend/dist/server.js"` |
| `package-lock.json` | Pinned dependency tree | Repository | Version-locked dependencies |
| `backend/package.json` | Backend workspace manifest | Repository | Contains `"main": "dist/server.js"` |

### 4.2 Files That MUST NOT Be Uploaded
- **`.git/`:** Source control metadata, commit history, and potential development credentials.
- **`node_modules/`:** Platform-specific binary packages (`esbuild`, `bcryptjs`, `pg`). Dependencies must be installed on the Linux target host via `npm ci --omit=dev`.
- **`.env` and `backend/.env`:** Must **never** be copied into plain files in web directories. Environment variables must be entered via the Hostinger hPanel Environment Variable manager.
- **`scratch/`:** Development debug scripts, local database dumps, and temporary logs.
- **`src/` and `backend/src/`:** TypeScript source code (only compiled `dist/` is required at runtime).
- **`tests/` and `backend/tests/`:** Test files not needed in production runtime.
- **`docs/`:** Documentation and phase reports.

---

## 5. Step-by-Step Operator Deployment Runbook

### Step 1: Pre-Deployment Verification
1. Ensure working directory is clean and matches the local verification in Phase 14B-1.
2. Commit the changes to `main`:
   ```bash
   git add backend/src/app/app.ts backend/src/app/health.ts backend/tests/unit/landing_page_and_routing.unit.test.ts index.html docs/reports/
   git commit -m "fix(routing): prevent health check hijacking root and allow SPA fallback on /auth/callback"
   ```
3. Run the clean production build:
   ```bash
   npm run build
   ```
4. Confirm `dist/index.html` and `backend/dist/server.js` exist and have current timestamps.

### Step 2: Create Hostinger Server Pre-Deployment Backup
Before modifying the server:
1. Connect via SSH or SFTP / File Manager to Hostinger.
2. Create a timestamped backup copy of the current server artifacts:
   ```bash
   cp -r dist dist_backup_$(date +%Y%m%d_%H%M%S)
   cp -r backend/dist backend_dist_backup_$(date +%Y%m%d_%H%M%S)
   ```

### Step 3: Upload New Artifacts
1. Upload the fresh `dist/` directory contents to the server's root `dist/` directory.
2. Upload the fresh `backend/dist/` directory contents to the server's `backend/dist/` directory.
3. If package dependencies changed (none in this phase), run `npm ci --omit=dev` on the server.

### Step 4: Restart the Node.js Process
1. In **Hostinger hPanel**:
   - Navigate to **Websites** > **stirva.space** > **Node.js**.
   - Click **Restart Application**.
   - *(Alternative via SSH/PM2 if running under custom process manager):* `pm2 restart striva || npm restart`.
2. Check startup logs in Hostinger Application Manager to confirm:
   ```text
   [Startup Diagnostic] selected clientDistPath: .../dist
   [Startup Diagnostic] fs.existsSync(index.html): true
   Serving frontend from: .../dist
   ```

### Step 5: Execute Smoke Tests
Execute the smoke-test suite defined in Section 6 below.

---

## 6. Comprehensive Post-Deployment Smoke-Test Checklist

Execute these tests immediately after restarting the server. Every test must pass before declaring the deployment successful.

| # | Test Scenario | Command / URL | Target Response | Pass Criteria |
|---|---|---|---|---|
| **ST-01** | **Root URL Serves Landing Page** | `curl -sI https://stirva.space/` | HTTP 200 `content-type: text/html` | Must **not** return `application/json` or `{"status":"OK"}`. |
| **ST-02** | **Landing Page HTML Content** | `curl -s https://stirva.space/` | HTML contains `<title>STRIVA` and `Train with purpose` | Landing page DOM rendered. |
| **ST-03** | **Health Check Preserved** | `curl -s https://stirva.space/health` | HTTP 200 `{"status":"OK","timestamp":"..."}` | JSON health telemetry operational. |
| **ST-04** | **Versioned REST Health Check** | `curl -s https://stirva.space/api/v1/health` | HTTP 200 `{"status":"OK","timestamp":"..."}` | REST conventions satisfied. |
| **ST-05** | **Public Pricing Route** | `curl -sI https://stirva.space/pricing` | HTTP 200 `content-type: text/html` | Served via SPA fallback. |
| **ST-06** | **Public Login Route** | `curl -sI https://stirva.space/login` | HTTP 200 `content-type: text/html` | Served via SPA fallback. |
| **ST-07** | **OAuth Callback Serves SPA** | `curl -sI https://stirva.space/auth/callback` | HTTP 200 `content-type: text/html` | Must **not** return HTTP 404 JSON. |
| **ST-08** | **Google OAuth Endpoint** | `curl -sI https://stirva.space/auth/google` | HTTP 302 Redirect | Location header points to `https://ymrblyiwohvxptiqjfsi.supabase.co/auth/v1/authorize?...`. |
| **ST-09** | **Unknown API Route 404** | `curl -s https://stirva.space/api/v1/nonexistent` | HTTP 404 `{"error":{"code":"NOTFOUND_ERROR"}}` | API routes return JSON errors; not swallowed by SPA fallback. |
| **ST-10** | **Browser Refresh on Client Route**| Navigate to `https://stirva.space/pricing` in browser, press Ctrl+F5 | Page reloads cleanly | No 404 or white screen. |
| **ST-11** | **Live Google OAuth Sign-in** | In browser, go to `/login`, click "Sign in with Google" | Completes OAuth cycle, returns to `/auth/callback`, redirects to `/v3/dashboard` | End-to-end authentication verified without exposing tokens. |
| **ST-12** | **Mobile Responsive Rendering** | Open `https://stirva.space/` in Mobile emulation (width $\le$ 390px) | Navigation collapsed, touch targets $\ge$ 44px, no horizontal scroll | Responsive layout verified. |

---

## 7. Rollback Plan & Recovery Specification

### 7.1 Rollback Trigger Conditions
Rollback to the safety checkpoint is mandatory if any of the following occur:
1. `GET https://stirva.space/` returns HTTP 500, 502, 503, or 504.
2. The Node.js application enters a crash-restart loop on Hostinger.
3. `dist/assets/*` fail to load with HTTP 404 (chunk hash mismatch).
4. `GET /auth/google` fails to redirect to Supabase.
5. Critical regression detected in backend API routes (`/api/v1/workouts`, `/api/v1/nutrition`).

### 7.2 Immediate Rollback Procedure
1. **Restore Server Files from Backup (Fastest Recovery):**
   ```bash
   # On the Hostinger server
   rm -rf dist backend/dist
   cp -r dist_backup_<timestamp> dist
   cp -r backend_dist_backup_<timestamp> backend/dist
   ```
2. **Alternative Git Rollback:**
   ```bash
   git checkout v2-pause-resumption-audit
   npm run build
   # Upload dist/ and backend/dist/ to server
   ```
3. **Restart Node.js Application:**
   - In Hostinger hPanel > Node.js > Click **Restart Application**.
4. **Confirm Rollback Recovery:**
   - Run `curl -sI https://stirva.space/health` -> verify HTTP 200.
   - Run `curl -sI https://stirva.space/login` -> verify HTTP 200.

---

## 8. Unresolved Operator Decisions & Known Risks

| # | Item | Current State | Required Decision / Action | Impact |
|---|---|---|---|---|
| **1** | **Hostinger Access Mechanism** | Deployment method depends on operator credentials (hPanel File Manager vs SSH/Git). | Operator must determine preferred upload mechanism (SSH git pull + build vs SFTP tarball upload). | Operational convenience; no code impact. |
| **2** | **Canonical Domain Mismatch** | Live site is on `https://stirva.space/`. `striva.space` has no DNS records (`ENOTFOUND`). | Executive decision: Add DNS records for `striva.space` and point to Hostinger with a 301 redirect, or formally retain `stirva.space`. | SEO and branding. |
| **3** | **Commercial Razorpay Keys** | `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` unpopulated in production. | Obtain live credentials from Razorpay dashboard and add to Hostinger Node.js Environment Variables. | P0 commercial launch blocker (checkout disabled). |
| **4** | **Supabase Continuous PITR** | Only manual logical backups exist in `scratch/backups/`. Continuous WAL archiving requires Supabase Pro. | Upgrade Supabase staging/production project to Pro plan to enable continuous Point-in-Time Recovery. | P0 disaster recovery blocker. |
| **5** | **B2B Pricing & GST Approval** | B2B tiers unconfigured (`amount_paise = NULL`); GST 18% rules unapproved. | Obtain executive commercial sign-off on gym owner tier pricing. | P0 gym owner SaaS blocker. |

---

## 9. Final Readiness Decision

```
========================================================================================
FINAL STATUS: PHASE 14B-2 PASS — READY FOR OPERATOR DEPLOYMENT
========================================================================================
```

The Phase 14B-1 routing remediations have been verified locally across all test suites and production builds. The deployment runbook, smoke-test checklist, and rollback procedures are fully specified. The changes are safe to deploy to Hostinger during the scheduled maintenance window.

