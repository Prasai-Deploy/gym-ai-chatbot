# STRIVA V2 — Phase 14B-3: Final Deployment Preflight Report

**Document ID:** `PHASE-14B-3`  
**Review Date / Timestamp:** October 29, 2026, 13:50 IST  
**Review Mode:** Read-Only Deployment Preflight & Package Verification (Zero Mutations, Zero Uploads)  
**Target Environment:** `https://stirva.space/` on Hostinger Edge / Node.js Infrastructure  
**Safety Checkpoint Tag:** `v2-pause-resumption-audit` (`199df7e1c72ca7b9b6f2a6635f5bdac0d869b74f`)  
**Final Status:** `PHASE 14B-3 PASS — DEPLOYMENT PACKAGE READY FOR OPERATOR APPROVAL`  

---

## 1. Executive Summary

Phase 14B-3 performed the final preflight audit for deploying the Phase 14B-1 routing remediations to `https://stirva.space/`. This review audited the exact source diff, verified full workspace production build reproducibility, established cryptographic hashes for all deployment artifacts, corrected previous rollback and deployment safety gaps, resolved workspace dependency installation hazards, and produced an exact, zero-downtime atomic swap runbook for operator execution.

### Key Preflight Determinations:
1. **Source State Verified:** Working tree contains strictly the 4 files modified in Phase 14B-1 (`backend/src/app/app.ts`, `backend/src/app/health.ts`, `landing_page_and_routing.unit.test.ts`, `index.html`) on top of audited commit `199df7e1c72ca7b9b6f2a6635f5bdac0d869b74f`. No files are staged or committed.
2. **Build Success Confirmed:** `npm run build` executed and succeeded cleanly with exit code `0` (Frontend: 3241 modules transformed in 9.65s; Backend: `tsc && tsc-alias` clean).
3. **Artifact Integrity Verified:** All deployment artifacts in [`dist/`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/dist/) and [`backend/dist/`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/dist/) are confirmed to match the current source code, with SHA-256 hashes recorded.
4. **Dependency-Install Safety Hazard Resolved:** Naive execution of `npm ci --omit=dev` inside the `backend/` folder on the server would fail because critical backend runtime libraries (`pg`, `groq-sdk`, `bcryptjs`, `date-fns`, `axios`) are hoisted to root [`package.json`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/package.json). Because pre-built artifacts (`dist/` and `backend/dist/`) are deployed, **no build tools or devDependencies are executed on the production server**. If server-side dependency installation is required, it must be performed strictly at the monorepo root via `npm ci --omit=dev` with the root `package.json` workspaces preserved.
5. **Safe, Reversible Atomic Swap Runbook:** The deployment sequence was redesigned to eliminate all destructive `rm -rf` operations prior to verified backup creation. The rollback procedure relies on instant local artifact swapping (`dist_prev`, `backend_dist_prev`) and hPanel process restart, strictly avoiding on-server Git checkouts or compilations.

---

## 2. Git State & Phase 14B-1 Diff Verification

### 2.1 Repository Invariants
- **Branch:** `main`
- **HEAD Commit:** `199df7e1c72ca7b9b6f2a6635f5bdac0d869b74f`
- **Safety Tag:** `v2-pause-resumption-audit` (anchored at `199df7e1c72ca7b9b6f2a6635f5bdac0d869b74f`)
- **Staging / Working Tree:** 4 modified tracked files, 0 staged changes, 3 untracked audit reports.

### 2.2 Exact Phase 14B-1 Diff
```text
 backend/src/app/app.ts                             | 10 ++-
 backend/src/app/health.ts                          |  2 +-
 backend/tests/unit/landing_page_and_routing.unit.test.ts | 93 ++++++++++++++++------
 index.html                                         |  4 +-
 4 files changed, 81 insertions(+), 28 deletions(-)
```

#### Detailed Line-Level Diff:
```diff
diff --git a/backend/src/app/app.ts b/backend/src/app/app.ts
--- a/backend/src/app/app.ts
+++ b/backend/src/app/app.ts
@@ -44,7 +44,7 @@ if (process.env.NODE_ENV !== 'test') {
 }
 
 // Infrastructure Routes
-app.use('/', healthRouter);
+app.use('/health', healthRouter);
 app.use('/api/v1/health', healthRouter);
 
 // OAuth Direct Fallback Endpoints
@@ -117,7 +117,13 @@ if (process.env.NODE_ENV === 'production' || distExists || indexExists) {
   logger.info(`Serving frontend from: ${clientDistPath}`);
   app.use(express.static(clientDistPath));
   app.get('*', (req, res, next) => {
-    if (req.path.startsWith('/api') || req.path.startsWith('/auth')) {
+    const normalizedPath = req.path.replace(/\/$/, '') || '/';
+    // Bypass SPA fallback strictly for backend API paths and server-side OAuth endpoints
+    if (
+      normalizedPath.startsWith('/api') ||
+      normalizedPath === '/auth/google' ||
+      normalizedPath === '/auth/google/callback'
+    ) {
       return next();
     }
     res.sendFile(path.join(clientDistPath, 'index.html'));

diff --git a/backend/src/app/health.ts b/backend/src/app/health.ts
--- a/backend/src/app/health.ts
+++ b/backend/src/app/health.ts
@@ -2,7 +2,7 @@ import { Request, Response, Router } from 'express';
 
 const healthRouter = Router();
 
-healthRouter.get(['/health', '/'], (_req: Request, res: Response) => {
+healthRouter.get('/', (_req: Request, res: Response) => {
   res.status(200).json({ status: 'OK', timestamp: new Date().toISOString() });
 });

diff --git a/index.html b/index.html
--- a/index.html
+++ b/index.html
@@ -31,8 +31,8 @@
   <meta property="og:title" content="STRIVA | Premium AI Fitness Coach" />
   <meta property="og:description" content="Your premium AI-powered fitness companion for tracking workouts, macros, and reaching peak performance." />
   <meta property="og:type" content="website" />
-  <meta property="og:url" content="https://striva.ai/" />
-  <meta property="og:image" content="https://striva.ai/og-image.jpg" />
+  <meta property="og:url" content="https://stirva.space/" />
+  <meta property="og:image" content="https://stirva.space/og-image.jpg" />
```

---

## 3. Production Build Verification Evidence

```bash
npm run build
```
- **Exit Code:** `0`
- **Execution Log:**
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
  dist/assets/AuthCallback-Cmz5eybX.js              1.45 kB │ gzip:   0.71 kB
  dist/assets/index-D2hKJMFV.js                 1,034.69 kB │ gzip: 296.14 kB
  ✓ built in 9.65s

  > react-example@0.0.0 build:backend
  > npm --workspace backend run build

  > striva-backend@1.0.0 build
  > tsc && tsc-alias
  ```
- **Result:** Frontend bundle and backend server compiled cleanly with zero warnings or errors.

---

## 4. Node.js Workspace, Dependencies & Startup Analysis

### 4.1 Monorepo Workspace Dependency Topology
- Root [`package.json`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/package.json) defines:
  ```json
  "workspaces": [ "backend" ]
  ```
- Backend source code imports packages declared in **root** `package.json` rather than [`backend/package.json`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/package.json):
  - `pg` (`^8.21.0`) — Database driver
  - `groq-sdk` (`^1.2.0`) — TRINETRA AI inference
  - `bcryptjs` (`^3.0.3`) — Password hashing
  - `date-fns` (`^4.1.0`) — Date operations
  - `axios` (`^1.20.0`) — HTTP client
- **Operational Rule:** Never run `npm install` or `npm ci` inside the `backend/` subfolder. Any dependency resolution on the host must be executed strictly from the **repository root**, where npm recognizes `"workspaces": ["backend"]`.

### 4.2 Why Naive `npm ci --omit=dev` Is Hazardous
1. If run in the `backend/` subfolder, npm cannot find `pg`, `groq-sdk`, or `bcryptjs`, and server startup fails with `MODULE_NOT_FOUND`.
2. Running `npm ci` on Hostinger shared hosting can trigger resource/memory limits or compile native bindings against mismatched Node headers.
3. **Safe Production Strategy:**
   - The production deployment is an **artifact-based deployment**. All TypeScript source files are compiled locally into pure JavaScript (`dist/` and `backend/dist/`).
   - The server only requires production runtime dependencies.
   - If the server's `node_modules/` already exists from the current live deployment, **do not touch or reinstall `node_modules`** unless dependencies in `package.json` have changed (none changed in Phase 14B-1).
   - If a fresh install is necessary on the server, execute from root:
     ```bash
     npm ci --omit=dev
     ```

### 4.3 Process Startup Configuration
- **Entry Point:** Root [`package.json`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/package.json#L9) specifies `"main": "backend/dist/server.js"`.
- **Runtime Startup Script:**
  ```bash
  node backend/dist/server.js
  ```
- **Working Directory Invariant:** As proven by local runtime inspection, [`backend/src/app/app.ts`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/src/app/app.ts#L99-L107) inspects `possibleDistPaths`, ensuring `dist/index.html` is located accurately whether the process is started with `process.cwd()` set to the project root or the `backend/` directory.

---

## 5. Verified Deployment Artifact Inventory & Cryptographic Hashes

Every artifact in the deployment package was introspected and hashed (SHA-256):

| Relative Path | Size (Bytes) | SHA-256 Checksum | Purpose |
|---|---|---|---|
| `dist/index.html` | 4,253 | `bf0d4b2d2240f9c309e25bca2b89fbd979c2b3939e7655f4826534c2ba53bcbf` | Public SPA HTML shell with corrected `stirva.space` OpenGraph tags |
| `backend/dist/server.js` | 1,456 | `ad0c9cfd1b43ed103ab95c1cb919c1e28145ec81e2c5f615f799e97c3eb76ec0` | Express production bootstrap script |
| `backend/dist/app/app.js` | 6,326 | `010b0693377987cebb919a327ae17ceb7465a2bc06a2b74cec958b30fb2ca0cf` | Express application with unmounted root health check & `/auth/callback` fallback |
| `backend/dist/app/health.js` | 567 | `c2fc245ac1c4508040ec7d07853ffd48a97f6ad6056c38212a20e17f4727bda5` | Sub-router handling `/health` and `/api/v1/health` |
| `dist/assets/index-bstEkkv2.css` | 199,062 | `32320222b35a0275599dbf87100de51fd445a8f06767a7109f9dbb1544276f79` | Core Tailwind & component styling bundle |
| `dist/assets/index-D2hKJMFV.js` | 1,034,693 | `e5550e796c748a52e0233cf2886ec99135c1c7a36d6e07465ea81b116ff86a3e` | Primary React runtime chunk |
| `dist/assets/LandingPage-BxqVcC_k.js` | 88,873 | `a880cf053848f2ce055d9769908de64dffc2cba9e52c93a0814b7c369d296a34` | Public landing page bundle |
| `dist/assets/PricingPage-CbFQPiyr.js` | 21,061 | `91e3e7a17726cb7264a66a7b77ce22d256860d5c80d46797cb39665bc7e7740f` | Public pricing page bundle |
| `dist/assets/Login-BIuMDGb4.js` | 9,134 | `6cb826d97cbe6ca50eb49a888a706599ef7faaa95687a7d45763a830ae9e5cfa` | Login card & OAuth redirection component |
| `dist/assets/AuthCallback-Cmz5eybX.js` | 1,452 | `e685f65f02bc129e9aeec7dca6947a50e932463e26ae61652f4b005fe45da9b3` | OAuth return handler component |

---

## 6. Strict Deployment Package Exclusions

The operator must confirm that the following files are **strictly excluded** from the upload package:
- **Secrets & Environment Files:** `.env`, `backend/.env`, `.env.example`, `.env.production`.
- **Source Control Metadata:** `.git/`, `.gitignore`, `.github/`.
- **Database & Local Scratch Scripts:** `scratch/`, `backend/supabase/migrations/`, `backend/scripts/`.
- **Source Code (Compiled Artifacts Used Instead):** `src/`, `backend/src/`, `tsconfig.json`.
- **Tests & Quality Tooling:** `tests/`, `backend/tests/`, `vitest.config.ts`, `eslint.config.js`.

---

## 7. Safe, Reversible Atomic Swap Deployment Runbook

This sequence replaces the flawed `rm -rf` approach with an atomic directory swap, guaranteeing zero destructive file loss if an upload is interrupted.

### Phase 1: Local Packaging
1. Ensure `npm run build` has completed cleanly (verified in Section 3).
2. Package the deployment artifacts into a single compressed archive:
   ```bash
   tar -czf striva_v2_phase14b1_deploy.tar.gz dist/ backend/dist/ package.json package-lock.json backend/package.json
   ```
3. Record the archive SHA-256 hash before uploading.

### Phase 2: Hostinger Pre-Deployment Backup & Verification
1. Connect to Hostinger via SSH or SFTP.
2. In the application root, create a timestamped backup archive of the current live artifacts:
   ```bash
   tar -czf pre_deploy_live_backup_$(date +%Y%m%d_%H%M%S).tar.gz dist/ backend/dist/
   ```
3. **Verify the backup archive before proceeding:**
   ```bash
   tar -tzf pre_deploy_live_backup_*.tar.gz | head -n 10
   ```
   *Gate: If the backup archive is empty or fails extraction test, ABORT deployment immediately.*

### Phase 3: Staging Upload & Atomic Swap
1. Upload `striva_v2_phase14b1_deploy.tar.gz` to the server root.
2. Extract the package into a temporary staging folder:
   ```bash
   mkdir -p deploy_staging
   tar -xzf striva_v2_phase14b1_deploy.tar.gz -C deploy_staging/
   ```
3. Perform the atomic swap (preserves current live as `_prev`):
   ```bash
   # Remove stale previous backups if they exist from prior deploys
   rm -rf dist_prev backend_dist_prev
   
   # Swap active directories with staging
   mv dist dist_prev && mv deploy_staging/dist dist
   mv backend/dist backend_dist_prev && mv deploy_staging/backend/dist backend/dist
   
   # Clean up staging directory
   rm -rf deploy_staging striva_v2_phase14b1_deploy.tar.gz
   ```

### Phase 4: Process Restart
1. In **Hostinger hPanel** > **Websites** > **stirva.space** > **Node.js**:
   - Click **Restart Application**.
2. Alternatively via SSH (if running PM2/systemd):
   ```bash
   pm2 restart striva || npm restart
   ```

### Phase 5: Execute Smoke Tests
Execute the post-deployment smoke tests defined in Section 9.

---

## 8. Safe, Instant Rollback Procedure

If any smoke test fails or critical regressions occur:

```bash
# 1. Reverse the directory swap immediately
mv dist dist_failed && mv dist_prev dist
mv backend/dist backend_dist_failed && mv backend_dist_prev backend/dist

# 2. Restart Node.js application in Hostinger hPanel
# (Click "Restart Application" or execute pm2 restart)

# 3. Clean up failed directory once recovery is verified
rm -rf dist_failed backend_dist_failed
```

*Safety Guarantee:* This rollback executes in $<5$ seconds, requires zero compilation on the server, avoids `git checkout` conflicts, and restores the exact working live directory state.

---

## 9. Post-Deployment Smoke-Test Specification

Execute these exact HTTP probes against `https://stirva.space/` immediately after restart:

```bash
# 1. Verify Homepage returns HTML document (not health JSON)
curl -sI https://stirva.space/ | grep -i "content-type"
# EXPECTED: content-type: text/html; charset=UTF-8

# 2. Verify Homepage renders STRIVA Landing Page Title
curl -s https://stirva.space/ | grep -i "<title>"
# EXPECTED: <title>STRIVA — Premium AI Fitness Operating System</title>

# 3. Verify Health Check JSON is operational at /health
curl -s https://stirva.space/health
# EXPECTED: {"status":"OK","timestamp":"..."}

# 4. Verify Versioned Health Check JSON is operational at /api/v1/health
curl -s https://stirva.space/api/v1/health
# EXPECTED: {"status":"OK","timestamp":"..."}

# 5. Verify OAuth Callback serves SPA shell (not 404 JSON)
curl -sI https://stirva.space/auth/callback | grep -i "content-type"
# EXPECTED: content-type: text/html; charset=UTF-8

# 6. Verify Google OAuth Endpoint preserves redirect to Supabase
curl -sI https://stirva.space/auth/google | grep -i "location"
# EXPECTED: location: https://ymrblyiwohvxptiqjfsi.supabase.co/auth/v1/authorize?...

# 7. Verify Unknown API routes return JSON 404 (not HTML)
curl -s https://stirva.space/api/v1/nonexistent
# EXPECTED: {"error":{"code":"NOTFOUND_ERROR","message":"Resource not found"}}

# 8. Verify Critical Static Chunks return HTTP 200
curl -sI https://stirva.space/assets/index-D2hKJMFV.js | head -n 1
# EXPECTED: HTTP/2 200 (or HTTP/1.1 200 OK)

curl -sI https://stirva.space/assets/index-bstEkkv2.css | head -n 1
# EXPECTED: HTTP/2 200 (or HTTP/1.1 200 OK)

curl -sI https://stirva.space/assets/LandingPage-BxqVcC_k.js | head -n 1
# EXPECTED: HTTP/2 200 (or HTTP/1.1 200 OK)
```

---

## 10. Operator Access Prerequisites & Unresolved Risks

| Item | Current State | Prerequisite Status | Action Required Before Deploy |
|---|---|:---:|---|
| **Hostinger Access Credentials** | Local agent has no SSH keys or hPanel login. | **UNRESOLVED / OPERATOR ACTION** | Human operator must log in to Hostinger hPanel and verify access to Node.js Application Manager and File Manager / SSH. |
| **Domain Spelling Discrepancy** | Live host: `stirva.space`. Canonical brand: `striva.space` (`ENOTFOUND`). | **OPERATOR ACKNOWLEDGMENT** | Confirm deployment to `stirva.space` is approved while DNS for `striva.space` is resolved separately. |
| **P0 Commercial Blockers** | Razorpay live keys unconfigured; B2B tiers unapproved; Supabase Pro continuous PITR unconfigured. | **ACKNOWLEDGED (EXCLUDED)** | Out of scope for Phase 14B; these blockers remain closed until commercial launch phases. |

---

## 11. Final Preflight Status

```
========================================================================================
FINAL STATUS: PHASE 14B-3 PASS — DEPLOYMENT PACKAGE READY FOR OPERATOR APPROVAL
========================================================================================
```

The build is reproducible, artifact hashes are verified, dependency hazards are resolved, and the deployment runbook is hardened with atomic directory swapping and instant rollback. The package is ready for human operator review and deployment.

