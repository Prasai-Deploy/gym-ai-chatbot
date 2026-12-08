# STRIVA V2 release checklist

## Local candidate

- [x] Inspect the current Git revision, starting working tree, CI and migration inventory.
- [x] Build the local implementation snapshot and run the MVP smoke checks with isolated loopback configuration. Record the local artifact hashes and signed-out browser results.
- [ ] Review the exact candidate revision and artifact manifests. Build with locked dependencies on the selected Node 22/npm toolchain and capture the full output checksums.
- [ ] Verify MVP runtime mode. Check health, readiness, staff sign-in configuration, and the retired surfaces in the release build.
- [ ] Verify the frontend public Supabase settings or same-origin public configuration endpoint. Confirm the backend and frontend reference the same approved project and server-only configuration stays server-side.
- [ ] Classify broad-suite failures and resolve active contract failures. Re-run focused, curated, broad, isolated PostgreSQL/PostgREST, browser, TypeScript, build and diff checks. Review authorization, sensitive caches and financial changes.
- [ ] Record product deferral or approval of the membership policy. Keep a separately reviewed migration request for any approved schema or grant change.

## Staging

- [ ] Obtain separate approval naming the staging app, database, release artifact, synthetic write scope and isolated mailbox.
- [ ] Compare ledger and catalog metadata with the release source. Verify browser and service-role grants, RLS and tenant isolation.
- [ ] Verify `/health`, `/health/ready`, public config and staff sign-in.
- [ ] Complete the populated workflow and accessibility matrix. Reconcile synthetic attendance, fee entries and balances, trainer assignments and plan revisions. Record fixture cleanup.
- [ ] Rehearse the previous artifact against the staged schema and confirm that either version safely reads records produced by the candidate.

## Production and rollback

- [ ] Obtain separate approval for the artifact, production database, release operator and recovery owner. Match the runtime revision and database to the reviewed pair.
- [ ] Verify actual production grants, RLS, schema compatibility, configuration, health, previous artifact availability and a recoverable backup or restore point.
- [ ] The authorized operator promotes the candidate. Record the deploy ID and verify read-only owner and trainer access, dashboards, lists and histories. Any production synthetic write requires additional explicit authorization.
- [ ] If the rollout fails, restore the previous approved application artifact when schema compatibility permits. Pause the affected workflow if compatibility is uncertain and escalate to the database recovery owner. The recovery plan must preserve records written after release and include reconciliation before operations resume.

## Observation

- [ ] Assign a release operator, on-call owner and database recovery owner before cutover.
- [ ] Proposed observation window is 48 hours. Check at cutover, after 15 and 60 minutes, and at 4, 24 and 48 hours. Monitor API errors, app and database availability, owner and trainer sign-in, dashboards, directory, attendance, trainer assignment, ledger recording and reconciliation, plans and authorization errors.
- [ ] Escalate confirmed tenant exposure, financial discrepancies, duplicate or missing writes, or two readiness failures in five minutes. Preserve sanitized evidence. Pause affected writes where needed and have the release owner invoke the rehearsed rollback if compatible.
