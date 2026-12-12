# STRIVA V2

STRIVA is a multi-gym management application with a Gym Owner workspace and a read-only Member workspace. Owners manage member records, trainer assignments, attendance, fees, and operations. Members see their own gym records after activating their membership with a gym-issued ID and code. Platform administration is an internal workspace.

The public landing page is at `/`, with proposed monthly gym plans under `/#pricing`. The pricing section describes future packaging and has no subscription activation. Gym owners sign in at `/login`. Members sign in at `/member/login` or activate a membership at `/member/activate`.

The staff MVP includes member onboarding, trainer assignment, attendance, manual dues and payment records, gym exports, staff-authored workout and diet plans, gym switching, and platform gym setup. Consumer fitness, chat, automated coaching, subscription checkout, and payment webhooks are retired from the running app. Historical records are retained.

## Local verification

After installing the workspace dependencies, run these checks from the repository root:

```sh
npm run typecheck
node node_modules/vitest/vitest.mjs run --config src/tests/vitest.config.ts --configLoader native --no-cache
node node_modules/vitest/vitest.mjs run --config backend/tests/phase17.vitest.config.ts --configLoader native --no-cache
npm run build:frontend
npm run build:backend
```

The commands run the staff MVP verification suites. The broader backend suite includes older contracts for the consumer application and its previous role model. The frontend build can run without Supabase settings. When Express serves the app, the browser can load `SUPABASE_URL` and the publishable key from `/api/v1/public-config` at startup. A standalone frontend can supply `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as a pair. For interactive testing, use an isolated Supabase environment with staff accounts and the compatible schema described in the roadmap. Keep `SUPABASE_SERVICE_ROLE_KEY` server-side.

Vite proxies API requests to `127.0.0.1:8080` by default, matching Express. A shared root `PORT` overrides that port. Set `STRIVA_DEV_API_ORIGIN` when the backend runs on a separate origin. `/health` reports process liveness and `/health/ready` returns 503 when the database probe fails.

- [Architecture and database dependencies](docs/STRIVA_V2_ARCHITECTURE.md)
- [Staff API and retired routes](docs/STRIVA_V2_API_SPEC.md)
- [Product transition and handoff](docs/STRIVA_V2_ROADMAP.md)
- [Staging database and environment setup](docs/STRIVA_STAGING_SETUP.md)

## Team

STRIVA was founded at **Prasai Cloud** by Debosmita Ghosh, Kinjal Dutta, and Priyanshu Kumar Paswan.
