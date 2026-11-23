# STRIVA V2

STRIVA V2 is a free fitness app with TRINETRA coaching. Signed-in members can use the dashboard, workout plans and set tracking, meals and hydration, progress, and profile settings. Gym operations remain a separate area with role-based access.

## Submission scope

The active application has no pricing or checkout screens. Consumer and organization billing endpoints, webhooks, and billing reports are retired. Existing checkout bookmarks redirect to a supported page. Core fitness endpoints require authentication and do not check subscription state. TRINETRA still applies its server-side consumer quota.

STRIVA has disabled Razorpay mandate setup. Historical payments and provider references are retained, and future organization billing remains separate from consumer access. Existing provider-side mandate status is managed separately. This version is intended for review in an isolated environment.

## Local review

After installing the root workspace dependencies, run these checks from the repository root. The focused tests use fixtures and do not need provider credentials or a running application.

```sh
npm run typecheck
node node_modules/vitest/vitest.mjs run --config src/tests/vitest.config.ts --configLoader native --no-cache
node node_modules/vitest/vitest.mjs run --config backend/tests/phase17.vitest.config.ts --configLoader native --no-cache
```

For an isolated interactive review, use test-only Supabase and Groq settings from the checked-in environment examples. The root scripts provide separate frontend and backend builds. The current API surface and database prerequisites are in [the API specification](docs/STRIVA_V2_API_SPEC.md).

Phase 16B supplies the workout RPCs, fitness fields, and durable AI quota. The prepared Phase 16E signup migration removes subscription creation from new signups after it is applied to a compatible database. The Phase 17 write-policy migration also requires native validation. The historical migration directory must not be replayed as a fresh-install baseline.

Public launch remains gated on native signup and role-based database checks, including suspended organization members. Review the local fixture results separately from actual Auth, PostgREST, and provider behavior.

## 👥 The Team
This project is the result of a collaborative, equal-effort initiative by the founding team at **Prasai Cloud**:

* **Debosmita Ghosh**
* **Kinjal Dutta**
* **Priyanshu Kumar Paswan**

Each member contributed equally to the research, development, AI integration, and strategic deployment of this ecosystem.

---
