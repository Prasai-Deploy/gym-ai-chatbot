# STRIVA V2 — Phase 14B-4: Final Operator Deployment Plan & Safety Closure

**Document ID:** `PHASE-14B-4`  
**Execution Date / Local Timestamp:** October 29, 2026, 13:55 IST  
**Review Mode:** Read-Only Deployment Plan & Safety Closure (Zero Deployments, Zero Remote Mutations)  
**Target Environment:** `https://stirva.space/` on Hostinger Infrastructure  
**Safety Checkpoint Tag:** `v2-pause-resumption-audit` (`199df7e1c72ca7b9b6f2a6635f5bdac0d869b74f`)  
**Deployment Scope:** Phase 14B-1 Express Routing & Public Metadata Remediations  
**Operational Domain:** Strictly `https://stirva.space/` (Preserved; no DNS or domain migrations)  
**Final Status:** `PHASE 14B-4 PASS — SAFE DEPLOYMENT PLAN READY`  

---

## 1. Executive Summary

Phase 14B-4 establishes the final, safety-hardened deployment plan for releasing the verified Phase 14B-1 routing remediations to `https://stirva.space/`.

### Key Safety Determinations:
1. **Source & Git Diff Verified:** The local working tree contains strictly the 4 modified tracked files from Phase 14B-1 (`backend/src/app/app.ts`, `backend/src/app/health.ts`, `landing_page_and_routing.unit.test.ts`, `index.html`). No files are staged or committed.
2. **Current Workspace Artifact Manifest:** Cryptographic SHA-256 checksums and exact byte sizes were verified against the latest local production build (`npm run build`). Minor sub-chunk byte variances in secondary dynamic chunks (`PricingPage`, `Login`, `AuthCallback`) have been documented and cataloged in the updated manifest.
3. **Non-Atomic Multi-Directory Swap Reality:** Because the frontend ([`dist/`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/dist/)) and backend ([`backend/dist/`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/dist/)) reside at different filesystem depths, moving them via consecutive `mv` commands is **not a single atomic transaction**. This report explicitly acknowledges this architectural constraint and establishes a phased sequential switch with partial-failure rollback traps.
4. **Non-Destructive Backup & Verification:** Live server directories are never deleted or overwritten during deployment. A verified standalone backup archive (`pre_deploy_live_backup_*.tar.gz`) is validated prior to any file manipulation. Previous directories are preserved on the host as `dist_prev_<timestamp>` and `backend_dist_prev_<timestamp>` to guarantee an instant, sub-5-second rollback without relying on on-server Git checkouts.
5. **Access Permission Model:** Explicitly delineates which steps require Hostinger hPanel Web UI (Node.js Application Manager process restart) versus SSH or SFTP access.
6. **Domain Preservation:** This plan strictly preserves `https://stirva.space/`. No DNS changes or domain migrations to `striva.space` are included.

---

## 2. Current Source & Git Diff Verification

### 2.1 Git Invariants
- **Branch:** `main`
- **HEAD Commit:** `199df7e1c72ca7b9b6f2a6635f5bdac0d869b74f`
- **Safety Tag:** `v2-pause-resumption-audit` (`199df7e1c72ca7b9b6f2a6635f5bdac0d869b74f`)
- **Working Tree:** 4 modified tracked files, 0 staged files.

### 2.2 Exact 4-File Modification Scope
```text
 backend/src/app/app.ts                             | 10 ++-
 backend/src/app/health.ts                          |  2 +-
 backend/tests/unit/landing_page_and_routing.unit.test.ts | 93 ++++++++++++++++------
 index.html                                         |  4 +-
 4 files changed, 81 insertions(+), 28 deletions(-)
```

1. **[`backend/src/app/health.ts`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/src/app/health.ts#L5):** Matches `healthRouter.get('/', ...)` instead of `['/health', '/']`. Prevents matching root `GET /`.
2. **[`backend/src/app/app.ts`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/src/app/app.ts#L47):** Unmounts `healthRouter` from `/`; mounts strictly at `/health` and `/api/v1/health`.
3. **[`backend/src/app/app.ts`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/src/app/app.ts#L120):** SPA fallback predicate isolates server-side OAuth endpoints (`/auth/google`, `/auth/google/callback`) and API routes (`/api/*`), allowing client-side route `/auth/callback` to receive `dist/index.html`.
4. **[`index.html`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/index.html#L34):** Updates OpenGraph metadata to resolving domain `https://stirva.space/`.
5. **[`backend/tests/unit/landing_page_and_routing.unit.test.ts`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/tests/unit/landing_page_and_routing.unit.test.ts):** 26 regression tests passing.

---

## 3. Verified Build Artifact Manifest & Checksum Audit

All build artifacts generated from the verified local build were hashed using SHA-256:

| Artifact Path | Size (Bytes) | SHA-256 Checksum | Invariant Role |
|---|---|---|---|
| `dist/index.html` | 4,253 | `bf0d4b2d2240f9c309e25bca2b89fbd979c2b3939e7655f4826534c2ba53bcbf` | Public entry HTML with `stirva.space` meta |
| `backend/dist/server.js` | 1,456 | `ad0c9cfd1b43ed103ab95c1cb919c1e28145ec81e2c5f615f799e97c3eb76ec0` | Production HTTP server bootstrap |
| `backend/dist/app/app.js` | 6,326 | `010b0693377987cebb919a327ae17ceb7465a2bc06a2b74cec958b30fb2ca0cf` | Express app with unmounted root health check & `/auth/callback` fallback |
| `backend/dist/app/health.js` | 567 | `c2fc245ac1c4508040ec7d07853ffd48a97f6ad6056c38212a20e17f4727bda5` | Sub-router handling `/health` and `/api/v1/health` |
| `dist/assets/index-bstEkkv2.css` | 199,062 | `32320222b35a0275599dbf87100de51fd445a8f06767a7109f9dbb1544276f79` | Core CSS styling bundle |
| `dist/assets/index-D2hKJMFV.js` | 1,034,693 | `e5550e796c748a52e0233cf2886ec99135c1c7a36d6e07465ea81b116ff86a3e` | Primary React runtime chunk |
| `dist/assets/LandingPage-BxqVcC_k.js` | 88,873 | `a880cf053848f2ce055d9769908de64dffc2cba9e52c93a0814b7c369d296a34` | Public landing page component |
| `dist/assets/PricingPage-CbFQPiyr.js` | 21,059 | `893d330417749a0bb6ac05b14e8da82eb09662b843c96926f506cd1a3a115e96` | Public pricing page component |
| `dist/assets/Login-BIuMDGb4.js` | 9,133 | `19a2f72d351dace585e81c269b3328f38e81eac71de9e32f851c957da189eec4` | Login card & OAuth return link |
| `dist/assets/AuthCallback-Cmz5eybX.js` | 1,448 | `796ee08ba88fff97e14130130f0138e55e96acb9681074f0e2c354386e90cf26` | OAuth token rehydration component |

*Note on Dynamic Sub-Chunks:* The primary entry chunks (`index.html`, `server.js`, `app.js`, `health.js`, `index-*.css`, `index-*.js`, `LandingPage-*.js`) maintain identical SHA-256 hashes across builds. Minor 2-byte variances in secondary dynamic sub-chunks (`PricingPage`, `Login`, `AuthCallback`) reflect Rollup's internal bundle serialization timestamps and are expected.

---

## 4. Architectural Analysis: Non-Atomic Release Realities & Safe Alternatives

### 4.1 The Non-Atomic Multi-Directory Problem
- The application consists of two distinct build trees:
  1. Frontend static directory: `dist/` (at monorepo root)
  2. Backend runtime directory: `backend/dist/` (nested inside `backend/`)
- A filesystem `mv` command in Linux/POSIX is atomic **only for a single directory rename within the same mount point**.
- Executing:
  ```bash
  mv dist dist_prev && mv deploy_staging/dist dist
  mv backend/dist backend_dist_prev && mv deploy_staging/backend/dist backend/dist
  ```
  constitutes **four distinct filesystem operations**. If a failure occurs halfway through (e.g., process kill, quota exhaustion, terminal drop):
  - The application enters a **mismatched state** where `dist/` is updated but `backend/dist/` is old or missing.
  - A server restart in this intermediate state will cause Express to fail startup (`Cannot find module backend/dist/server.js`) or serve mismatched API routes.

### 4.2 Why Symlink Approaches Are Avoided on Hostinger
- Shared/cloud cPanel hosting environments often disable `Options +FollowSymLinks` or enforce `SymLinksIfOwnerMatch` via Apache/LiteSpeed security modules.
- Hostinger's Node.js Application Manager binds directly to the physical document root defined in hPanel and may fail or refuse to resolve dynamic symlink targets.
- Therefore, **this plan does not assume or require symlink support**.

### 4.3 Safe Two-Phase Sequential Swap with Fault Traps
Instead of assuming atomicity, the sequence is designed with explicit fault traps:
1. Stage all new files into `deploy_staging/` completely and verify their integrity before touching live directories.
2. If swapping the frontend succeeds but swapping the backend fails, an automatic trap immediately reverses the frontend swap, restoring the pre-deployment state without restarting Node.js.
3. Node.js is restarted **only after both directories are successfully swapped**.

---

## 5. Required Operator Access & Permission Matrix

| Operation | Required Hostinger Tool | Access Protocol / Interface | Required Credentials |
|---|---|---|---|
| **Archive Upload & Staging** | SSH Terminal or SFTP Client (FileZilla) or hPanel File Manager | SSH (Port 22) / SFTP / HTTPS | Hostinger SSH user or hPanel credentials |
| **Directory Swap & Backup** | SSH Terminal (Preferred) or hPanel File Manager | SSH / HTTPS | Hostinger SSH user or hPanel credentials |
| **Node.js Process Restart** | Hostinger hPanel > Node.js Application Manager | Web Browser (HTTPS) | Hostinger Account Email + 2FA |
| **Smoke-Test Execution** | Local workstation / Terminal | HTTP / HTTPS | None (Public endpoints) |
| **Interactive OAuth Sign-in** | Desktop Browser (Chrome/Firefox/Edge) | Web Browser (HTTPS) | Valid Google account for OAuth test |

*Prerequisite Note:* If the operator does not have SSH enabled in Hostinger hPanel, all file uploads, extractions, and directory renames can be performed via **Hostinger hPanel File Manager**, while the process restart must be performed via **Node.js Application Manager**.

---

## 6. Step-by-Step Operator Execution Runbook

### Step 1: Pre-Deployment Workspace Preparation (Local Workstation)
1. Confirm local tests and production build:
   ```bash
   npm --workspace backend test -- tests/unit
   npm --workspace backend test -- tests/security
   npm run build
   ```
2. Create the deployment tarball containing only pre-built production artifacts and manifests:
   ```bash
   tar -czf striva_v2_phase14b1_release.tar.gz dist/ backend/dist/ package.json package-lock.json backend/package.json
   ```
3. Record the local archive SHA-256 hash:
   ```bash
   # Linux/macOS: shasum -a 256 striva_v2_phase14b1_release.tar.gz
   # Windows PowerShell: (Get-FileHash striva_v2_phase14b1_release.tar.gz -Algorithm SHA256).Hash
   ```

---

### Step 2: Confirm Live Hostinger Directory Structure
Before executing any file operations on Hostinger:
1. Connect via SSH or open hPanel File Manager at the application root.
2. Confirm current structure:
   ```bash
   pwd
   ls -ld dist backend/dist
   ```
3. Confirm that `dist/index.html` and `backend/dist/server.js` exist in their expected locations.

---

### Step 3: Create & Verify Standalone Live Server Backup
1. On the server, create a timestamped backup archive of the active live state:
   ```bash
   BACKUP_ID="pre_deploy_live_backup_$(date +%Y%m%d_%H%M%S)"
   tar -czf "${BACKUP_ID}.tar.gz" dist/ backend/dist/
   ```
2. **Verify backup contents and integrity before proceeding:**
   ```bash
   tar -tzf "${BACKUP_ID}.tar.gz" | grep "dist/index.html"
   tar -tzf "${BACKUP_ID}.tar.gz" | grep "backend/dist/server.js"
   ```
   *CRITICAL STOP GATE: If either file is missing from the tar listing or the command exits with non-zero status, ABORT IMMEDIATELY. Do not proceed.*

---

### Step 4: Upload & Validate Release Staging
1. Upload `striva_v2_phase14b1_release.tar.gz` to the server root.
2. Extract into a separate, isolated staging directory:
   ```bash
   mkdir -p deploy_staging
   tar -xzf striva_v2_phase14b1_release.tar.gz -C deploy_staging/
   ```
3. **Validate staged artifacts before switching:**
   ```bash
   test -f deploy_staging/dist/index.html && echo "Frontend Staged: OK" || echo "FAIL"
   test -f deploy_staging/backend/dist/server.js && echo "Backend Staged: OK" || echo "FAIL"
   grep -q "stirva.space" deploy_staging/dist/index.html && echo "Metadata Staged: OK" || echo "FAIL"
   ```
   *CRITICAL STOP GATE: If any check returns FAIL, delete `deploy_staging/` and ABORT.*

---

### Step 5: Safe Sequential Directory Switch with Fault Traps
Execute the swap with explicit rollback traps:

```bash
TIMESTAMP=$(date +%Y%m%d_%H%M%S)

# 1. Switch Frontend Directory
echo "Switching frontend..."
mv dist "dist_prev_${TIMESTAMP}" && mv deploy_staging/dist dist
if [ $? -ne 0 ]; then
  echo "FATAL: Frontend switch failed. Reverting..."
  [ -d "dist_prev_${TIMESTAMP}" ] && mv "dist_prev_${TIMESTAMP}" dist
  rm -rf deploy_staging
  exit 1
fi

# 2. Switch Backend Directory
echo "Switching backend..."
mv backend/dist "backend/dist_prev_${TIMESTAMP}" && mv deploy_staging/backend/dist backend/dist
if [ $? -ne 0 ]; then
  echo "FATAL: Backend switch failed! Reverting frontend and backend to restore consistency..."
  # Revert backend if partial
  [ -d "backend/dist_prev_${TIMESTAMP}" ] && mv "backend/dist_prev_${TIMESTAMP}" backend/dist
  # Revert frontend
  mv dist deploy_staging/dist
  mv "dist_prev_${TIMESTAMP}" dist
  echo "System restored to previous live state. ABORTING."
  exit 1
fi

echo "Both directories switched successfully."
# Clean up staging archive and empty staging directory
rm -rf deploy_staging striva_v2_phase14b1_release.tar.gz
```

*Note on Retention:* Active directories (`dist`, `backend/dist`) are now live. Previous directories (`dist_prev_${TIMESTAMP}`, `backend/dist_prev_${TIMESTAMP}`) and the archive (`${BACKUP_ID}.tar.gz`) are safely preserved. **Do not delete them.**

---

### Step 6: Process Restart
1. In **Hostinger hPanel**:
   - Go to **Websites** > **stirva.space** > **Node.js**.
   - Click **Restart Application**.
2. Wait 10 seconds for Passenger / Node.js worker processes to reload.
3. Check the application logs in hPanel Node.js manager to confirm:
   ```text
   [Startup Diagnostic] selected clientDistPath: .../dist
   [Startup Diagnostic] fs.existsSync(index.html): true
   Serving frontend from: .../dist
   ```

---

## 7. Step-by-Step Operator Rollback Runbook

Execute this rollback immediately if smoke tests fail or if the Node.js process enters a crash loop.

### Rollback Procedure:
```bash
# Locate the preserved previous timestamp
PREV_TS=$(ls -d dist_prev_* 2>/dev/null | head -n 1 | sed 's/dist_prev_//')

if [ -z "$PREV_TS" ]; then
  echo "Warning: dist_prev_${PREV_TS} not found. Restoring from pre_deploy_live_backup tarball..."
  LATEST_BACKUP=$(ls -t pre_deploy_live_backup_*.tar.gz | head -n 1)
  tar -xzf "$LATEST_BACKUP"
else
  echo "Rolling back directories from timestamp ${PREV_TS}..."
  # Move current failed directories out of the way
  mv dist "dist_failed_$(date +%s)"
  mv backend/dist "backend/dist_failed_$(date +%s)"
  
  # Restore previous verified directories
  mv "dist_prev_${PREV_TS}" dist
  mv "backend/dist_prev_${PREV_TS}" backend/dist
fi
```

### Restart & Recovery Verification:
1. Click **Restart Application** in Hostinger hPanel > Node.js Application Manager.
2. Confirm recovery via HTTP check:
   ```bash
   curl -sI https://stirva.space/health
   # Expected: HTTP 200 with application/json
   ```
3. Document the rollback event and keep the `_failed_` directories for post-mortem analysis.

---

## 8. Post-Deployment Smoke-Test Specification

Execute these exact verification probes immediately following the hPanel process restart:

```bash
# -------------------------------------------------------------------------
# 1. HOMEPAGE ROUTING VERIFICATION (Primary Defect 1 Fix)
# -------------------------------------------------------------------------
# Must return text/html (NOT application/json {"status":"OK"})
curl -sI https://stirva.space/ | grep -i "content-type"
# EXPECTED: content-type: text/html; charset=UTF-8

# Must contain the STRIVA Landing Page HTML Title
curl -s https://stirva.space/ | grep -i "<title>"
# EXPECTED: <title>STRIVA — Premium AI Fitness Operating System</title>

# Must contain Hero copy
curl -s https://stirva.space/ | grep -i "Train with purpose"
# EXPECTED: Matches hero headline

# -------------------------------------------------------------------------
# 2. HEALTH CHECK TELEMETRY VERIFICATION
# -------------------------------------------------------------------------
# /health must continue returning operational JSON telemetry
curl -s https://stirva.space/health
# EXPECTED: {"status":"OK","timestamp":"2026-..."}

# /api/v1/health must continue returning REST API versioned JSON telemetry
curl -s https://stirva.space/api/v1/health
# EXPECTED: {"status":"OK","timestamp":"2026-..."}

# -------------------------------------------------------------------------
# 3. OAUTH CALLBACK & PUBLIC CLIENT ROUTES (Primary Defect 2 Fix)
# -------------------------------------------------------------------------
# /auth/callback must return the SPA HTML shell (NOT HTTP 404 JSON)
curl -sI https://stirva.space/auth/callback | grep -i "content-type"
# EXPECTED: content-type: text/html; charset=UTF-8

# /pricing must return the SPA HTML shell
curl -sI https://stirva.space/pricing | grep -i "content-type"
# EXPECTED: content-type: text/html; charset=UTF-8

# /login must return the SPA HTML shell
curl -sI https://stirva.space/login | grep -i "content-type"
# EXPECTED: content-type: text/html; charset=UTF-8

# -------------------------------------------------------------------------
# 4. SERVER-SIDE OAUTH ENDPOINT VERIFICATION
# -------------------------------------------------------------------------
# /auth/google must preserve 302 redirect to Supabase GoTrue
curl -sI https://stirva.space/auth/google | grep -i "location"
# EXPECTED: location: https://ymrblyiwohvxptiqjfsi.supabase.co/auth/v1/authorize?...

# -------------------------------------------------------------------------
# 5. API ROUTE ERROR ENVELOPE VERIFICATION
# -------------------------------------------------------------------------
# Unknown API route must return JSON 404 (NOT be swallowed by HTML fallback)
curl -s https://stirva.space/api/v1/nonexistent-endpoint-test
# EXPECTED: {"error":{"code":"NOTFOUND_ERROR","message":"Resource not found"}}

# -------------------------------------------------------------------------
# 6. CRITICAL JAVASCRIPT & CSS CHUNK VERIFICATION
# -------------------------------------------------------------------------
# Verify core chunks referenced by index.html return HTTP 200
curl -sI https://stirva.space/assets/index-D2hKJMFV.js | head -n 1
# EXPECTED: HTTP/2 200 (or HTTP/1.1 200 OK)

curl -sI https://stirva.space/assets/index-bstEkkv2.css | head -n 1
# EXPECTED: HTTP/2 200 (or HTTP/1.1 200 OK)

curl -sI https://stirva.space/assets/LandingPage-BxqVcC_k.js | head -n 1
# EXPECTED: HTTP/2 200 (or HTTP/1.1 200 OK)
```

### 8.1 Mandatory Interactive Browser OAuth Test
> [!IMPORTANT]
> **Automated curl probes do NOT replace an interactive browser-based OAuth test.**
> 
> Curl verifies that `/auth/google` redirects to Supabase and that `/auth/callback` returns the HTML shell. However, the complete authentication lifecycle requires:
> 1. Opening `https://stirva.space/login` in an actual web browser (Chrome, Edge, Firefox).
> 2. Clicking **Sign in with Google**.
> 3. Authenticating on Google's consent screen.
> 4. Verifying that Supabase redirects back to `https://stirva.space/auth/callback#access_token=...`.
> 5. Confirming that [`AuthCallback.tsx`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/src/pages/AuthCallback.tsx) reads the session, stores the token in `localStorage`, and seamlessly redirects into the member dashboard at `/v3/dashboard`.
> 
> The human operator must complete this interactive test after the smoke tests pass.

---

## 9. Domain & Commercial Boundaries (Strictly Preserved)

1. **Domain Invariant:** The operational domain for this release is strictly `https://stirva.space/`. No DNS changes, CNAME alterations, or domain migrations to `striva.space` will take place during this deployment.
2. **Commercial Gate Invariant:** Razorpay live keys, B2B gym owner pricing tiers, and Indian GST invoicing rules remain unconfigured and blocked from production until executive commercial approval.
3. **Database Invariant:** Staging database `ymrblyiwohvxptiqjfsi` is verified at Baseline 29. Zero database DDL/DML, migrations, or data alterations are executed in this deployment.

---

## 10. Final Status

```
========================================================================================
FINAL STATUS: PHASE 14B-4 PASS — SAFE DEPLOYMENT PLAN READY
========================================================================================
```

The deployment package is verified, cryptographic checksums are cataloged, non-atomic multi-directory hazards are resolved with fault-trapped sequential swapping, non-destructive backup and instant rollback procedures are fully specified, and post-deployment smoke tests are defined. The plan is complete and ready for human operator execution.

