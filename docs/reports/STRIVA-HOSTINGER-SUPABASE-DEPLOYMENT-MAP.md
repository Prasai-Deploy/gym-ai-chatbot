# STRIVA Hostinger and Supabase deployment map

**Release decision — RELEASE BLOCKED — VERIFIED SECURITY OR DATA-INTEGRITY DEFECT**

Verification window was December 9, 2026 in India. Evidence timestamps below are UTC from the browser or the database itself. The production-facing domain publishes Supabase project `nkbgcepqpxyorrxynmfj`. Supabase lists that exact ref as **STRIVA Staging**. The project was identified by its published ref and matching provider API origin. A separate Hostinger staging deployment and separate database pairing still need confirmation.

## Production-facing domain

| Verification | Status | Evidence and timestamp |
| --- | --- | --- |
| Public production domain | VERIFIED | `stirva.space/health` reported `OK` at 2026-12-08 19:06:19.749 UTC. `/health/ready` reported `READY` at 19:06:20.167 UTC. Both responses were observed in the browser. [Liveness](https://stirva.space/health) · [Readiness](https://stirva.space/health/ready) |
| Supabase public configuration | VERIFIED | The domain's public-config response advertised the origin `https://nkbgcepqpxyorrxynmfj.supabase.co` and a publishable key type at 19:06:09.871 UTC. The authorized Supabase connector returned the same API origin for that project ref. The key value was omitted. |
| Database identity for the published ref | VERIFIED | Supabase project `nkbgcepqpxyorrxynmfj`, provider label **STRIVA Staging**, region `ap-south-1`, status `ACTIVE_HEALTHY`. A catalog-only query scoped to this ref returned database `postgres`, PostgreSQL `17.12` at 19:07:03.527 UTC. The provider project creation date describes the database project, not the app deployment. |
| Served frontend entry assets | VERIFIED | Production HTML referenced `/assets/index-NJE_qsFo.js`, `/assets/index-BMs5GAzl.css`, `/assets/App-0Iwhl1I4.js`, and `/assets/App-D1SMzUiW.css` at 19:06:20.657 UTC. These are served asset names. The complete frontend manifest and its provider artifact ID still require deployment evidence. |
| Hostinger active deploy ID, timestamps and source revision | BLOCKED | The hPanel browser session redirected to Hostinger sign-in immediately before the public checks. An authorized session is needed to read the active deployment and current and previous successful revisions. Git HEAD and the last attempted build are insufficient. |
| Backend artifact ID and live runtime versions | BLOCKED | Obtain the current release pointer, active backend entrypoint and manifest, exact build Node/npm versions, and the live worker Node version from Hostinger. Repo CI's Node 22.x and the local Node 22.23.5/npm 11.8.0 build are references. [Staff CI](../../.github/workflows/staff-pilot.yml) · [Local build baseline](STRIVA-PHASE-0-RELEASE-BASELINE.md) |
| Hostinger environment and compiled frontend pairing | BLOCKED | The public endpoint and Supabase project origin agree. Provider evidence is still needed for the exact worker environment, build-time frontend override versus runtime public configuration, and server credential/project pairing. App readiness supplies health evidence only. |

## Staging

| Verification | Status | Evidence and timestamp |
| --- | --- | --- |
| Supabase project carrying the staging label | VERIFIED | Connector returned **STRIVA Staging** for the verified ref `nkbgcepqpxyorrxynmfj` during the 19:07 UTC collection. The same ref was already observed on the production-facing domain. |
| Independent staging Hostinger app | BLOCKED | No authorized Hostinger app list or active staging deployment was available during the browser check around 19:06 UTC. A database label alone cannot establish which app uses it. |
| Staging deploy ID, revision, timings, artifacts and runtime | BLOCKED | Obtain staging app hostname and site ID, active deploy details, artifacts and exact runtime versions from the authorized operator. A preview URL needs independent confirmation that it is the approved staging app. |
| Staging and production separation | NOT VERIFIED | The production-facing domain points to the project named **STRIVA Staging**. A distinct staging app or separate production project could not be established. Treat the verified ref as production-linked for this review and do not use it as an isolated test target. |

## Configuration references

| Layer | Variable names and source | Status |
| --- | --- | --- |
| Frontend build | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`. If a valid pair is embedded, that pair takes precedence over the public-config fallback. [Frontend bootstrap](../../src/lib/supabase.ts) | VERIFIED in repository source. Hosted build-time settings are BLOCKED. |
| Express runtime | `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `STRIVA_PRODUCT_MODE`, and optional `DATABASE_URL` for direct tooling. Current source builds the public-config response from the runtime public URL and key and checks the key against the configured server secret. [Runtime schema](../../backend/src/config/env.ts) · [Public config route](../../backend/src/app/publicConfig.ts) | VERIFIED in repository source. Effective provider setting values and server-secret pairing are BLOCKED. |
| Environment pairing | The repository staging guide calls for distinct staging and production projects and maps public build config and backend runtime to the same verified project per environment. [Staging guide](../STRIVA_STAGING_SETUP.md) | VERIFIED as repository intent. Hosted separation is NOT VERIFIED. |

## Authorized operator steps

1. In Hostinger hPanel, open Websites and select the production domain. Open Deployments and identify the version currently serving traffic before opening its details. Record site/app ID, source type, branch and full source SHA or upload-archive digest, build ID, start and completion times, and the last known-good deployment with its artifact pair. Check the active runtime root and entrypoint via approved read-only metadata. [Hostinger deployment guide](https://www.hostinger.com/support/how-to-deploy-a-nodejs-website-in-hostinger/)
2. In the matching build metadata and active runtime, record exact Node and npm versions where applicable. Record frontend and backend artifact IDs or full SHA-256 manifests using the Phase 0 procedure. Match the live HTML and asset names above to the active frontend artifact. [Artifact manifest procedure](STRIVA-PHASE-0-CLOSURE-PLAN.md)
3. In the same app's configuration, compare only the hostname/ref for `SUPABASE_URL` and any embedded `VITE_SUPABASE_URL`. Record whether valid public-key types exist and whether the server-only credential belongs to the same project, using provider metadata or private verification. Keep all key values and environment dumps out of evidence.
4. Repeat these steps for the independently identified staging app. Compare the exact project refs and label the result separated or shared. Stop any fixture workflow if a purported staging app shares the project used by the production-facing domain.
5. In each confirmed Supabase project, open Integrations, select Data API, then Settings. Record the list of exposed schema **names only** and compare it with the catalog. Record operator, provider evidence source, deployment ID and UTC timestamp. Use the prepared catalog collector for independently paired targets. The linked project's financial privilege findings must be resolved and reverified before promotion. [Data API exposed schemas](https://supabase.com/kb/troubleshooting/postgrest-error-pgrst002-could-not-query-the-database-for-the-schema-cache-c396e9) · [Read-only collector](STRIVA-HOSTED-DATABASE-VERIFICATION.md#read-only-catalog-collector) · [Hosted verification results](STRIVA-HOSTED-VERIFICATION-RESULTS.md)
