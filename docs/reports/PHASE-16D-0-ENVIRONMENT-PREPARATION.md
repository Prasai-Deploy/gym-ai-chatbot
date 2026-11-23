# STRIVA V2 - Phase 16D-0: Isolated native Supabase environment preparation

Date: 19 November 2026 (Asia/Calcutta).

## 1. Verdict and scope

**NO-GO for starting the disposable environment now. GO for review of the preparation plan below.** No Supabase CLI is installed in the inspected locations; Docker is installed but stopped and has not been health-checked; current free memory is insufficient for the proposed workload; and reviewed isolation launchers/configuration and a reconciled migration baseline do not yet exist.

This phase assessed the machine and prepared instructions only. **No software was installed, Docker daemon/distribution/container started, Docker network created, database connected to, migration applied, Auth user created, test suite run, source/configuration/environment file changed, provider called, payment operation performed, or DNS/Hostinger action taken. No commit or push was made.** This report is the only repository addition. Public official software documentation/release metadata was read; no shared Supabase or merchant API was contacted. Existing changes and evidence were preserved.

Read and followed:

- [Phase 16C release review](PHASE-16C-RELEASE-READINESS.md): migration collisions/order/runner transaction problems, native-validation gaps, RLS findings and provider safety boundaries remain open.
- [Phase 16B completion](PHASE-16B-CORE-MVP-COMPLETION.md): its PostgreSQL 18.3 compatibility adapter and fixture Auth/provider are not native Supabase. Its 12 integration passes and 11 browser assertions remain prior evidence, not results of this phase.
- [Phase 16A product mode](PHASE-16A-MVP-PRODUCT-MODE.md): preserve free consumer access and independent authorization; consumer billing shutdown does not disable every organization/provider path.

Current inspection found the **per-user Docker installation**, which was not established by Phase 16C's PATH/conventional-directory checks. This report supplements that earlier inventory; the earlier report/evidence were not edited.

## 2. Local environment inventory

| Item | Observed state | Assessment |
| --- | --- | --- |
| Operating system | Windows 11 Home Single Language, x64, build 26300; WSL reports Windows build 26300.9974 | Linux-container/WSL route proposed. Exact Docker compatibility and a successful engine start remain future checks. |
| CPU | Intel Core i5-12450HX; 12 logical processors | Adequate CPU capacity in principle; reserve four processors for the lab as a planning target. |
| Memory | 15.71 GiB visible RAM; approximately 3.78-3.92 GiB free across snapshots | Total capacity is usable for a reduced stack, but current free headroom is a start blocker. |
| Disk C: | 474.72 GiB total, 235.04 GiB available | Sufficient for the proposed 50 GiB lab headroom. Docker's existing virtual-disk quota/location/free capacity were not inspected. |
| Disk D: | 926.73 GiB total, 914.52 GiB available | Available alternative, but no data move or Docker disk relocation is proposed in this phase. |
| Supabase CLI | Not found on PATH or in root/backend `node_modules/.bin`; no root/backend Supabase `config.toml` or `config.json` | Missing prerequisite. No `npx` auto-download was attempted. |
| Docker Desktop | **4.93.0.240920**, per-user installation at `C:\Users\priyanashu\AppData\Local\Programs\DockerDesktop` | Present, outside PATH. No Docker Desktop/backend process was observed. Registry metadata and executable version agree. |
| Docker CLI | **29.8.1**, build `4a63305`; absolute executable under `resources\bin\docker.exe` in that installation | Client version command succeeded. This does not verify a running daemon or installed server version. |
| Docker Compose | **v5.5.1**, via the same CLI's `compose version` | Available as a plugin, outside PATH; a separate legacy `docker-compose` installation is unnecessary. |
| Other container clients | `podman`/`nerdctl` not found on PATH; no alternative runtime established | Use the existing Docker installation rather than assume another runtime. |
| WSL | **2.7.8.0**, kernel **6.18.33.1-1**; default version 2 | `Ubuntu` and `docker-desktop` are both **Stopped**, version 2. Listing/version/status commands did not start them. |
| Virtualization | `HypervisorPresent=true`; `vmcompute` and `WslService` running. Processor firmware/SLAT/monitor flags reported false | Mixed guest/host reporting is not enough to conclude firmware virtualization is disabled. Do not change BIOS/Windows features on that evidence. Validate Docker's WSL engine after separate start approval. |
| PostgreSQL tools | `C:\Program Files\PostgreSQL\18\bin\psql.exe` and `pg_ctl.exe`, both **18.3** | Present outside PATH. Only `--version` was executed; no server control or connection was attempted. |
| Existing PostgreSQL server | PID **7464**, TCP **5432**, bound on **0.0.0.0** and **::**; additional postgres processes observed | Existing unrelated local database service. Do not inspect, stop, reconfigure or reuse it. This is not evidence of a Supabase stack. |
| Retained Phase 16B database | `.tmp/phase16b/pgdata/PG_VERSION` contains **18** | Preserve it and its evidence. Port 55416 was not observed listening. Do not restart/reuse the cluster for native validation. |
| Node.js | **v25.6.0**, `C:\Program Files\nodejs\node.exe` | Existing reproduction runtime. A separate pinned supported LTS runtime is proposed below; do not replace the system installation. |
| npm | **11.8.0**, using `npm.cmd` | Present. Avoid PowerShell script-policy changes. No package operation was run. |
| Browser | Earlier evidence uses installed Chrome; version was not rechecked | Future browser runner must use a fresh profile and record its exact version. No browser was opened. |

Initial sandbox CIM/WSL queries returned access denied, and filesystem free-space fields were incomplete. Read-only inventory outside that restriction confirmed OS/WSL/registry/tool information; Node's local OS/statfs APIs supplied memory/disk observations. No daemon connection was made. A stopped distribution or present CLI is **not** a successful Docker health test.

### Existing listeners and proposed reservations

Read-only `netstat` and elevated TCP inventory found PostgreSQL 5432 as above, loopback listeners on 9080, 10089 and 61056, plus ordinary Windows listeners including 135, 139, 445, 5040, 7680 and ports in 49664-49670. Those listeners were left untouched. Neither standard local Supabase ports 54321-54329 nor compatibility ports 5433/55416 were observed listening. IPv4/IPv6 TCP exclusion ranges listed **50000-50059**.

Propose **46310-46330**, outside those observed listeners/exclusions. These ports are not reserved by this report; recheck immediately before creation and fail on a collision rather than terminate an existing process.

| Host port | Proposed service | Exposure |
| --- | --- | --- |
| 46310 | STRIVA test frontend | `127.0.0.1` only |
| 46311 / 46312 | Backend instances A/B for shared-quota tests | `127.0.0.1` only |
| 46313 | Browser debugging, only when required | `127.0.0.1`, fresh profile, temporary |
| 46314 | Optional local deterministic AI fixture transport | `127.0.0.1`; prefer provider-interface injection |
| 46320 | Supabase shadow database reservation | Disabled until specifically needed; loopback if enabled |
| 46321 | Native Supabase API gateway: Auth/PostgREST | `127.0.0.1` only |
| 46322 | Disposable native PostgreSQL | `127.0.0.1` only; never 5432 |
| 46323 | Local Studio | `127.0.0.1` only, optional |
| 46324 | Mailpit local inbox web UI | `127.0.0.1` only |
| 46325 | Local SMTP testing reservation | Container-internal preferred; loopback only if published |
| 46326 | POP3 reservation | Disabled/unpublished |
| 46327 / 46328 | Analytics/syslog reservations | Disabled/unpublished |
| 46329 | Pooler reservation | Disabled/unpublished |
| 46330 | Edge debugging reservation | Disabled/unpublished |

## 3. Missing prerequisites and version plan

| Component | Exact proposed baseline | Action needed later |
| --- | --- | --- |
| Supabase CLI | **3.2.0**, Windows AMD64 portable ZIP | Download/verify/extract into the lab only. Official release dated 16 November 2026; pin it, not a moving `latest` command. |
| Docker Desktop/CLI/Compose | Reuse **4.93.0 / 29.8.1 / 5.5.1** initially | Approve starting the installed desktop/WSL engine and verify a local Linux daemon. No mandatory reinstall. If unhealthy, stop and propose repair separately. |
| WSL | Reuse **2.7.8.0** | Already above Docker's documented WSL minimum 2.1.5; engine operation is still unverified. No WSL install/update required on present evidence. |
| Node/npm for the lab | Portable **Node 24.22.3 LTS**, bundled **npm 11.19.1** | Approved separate ZIP extraction and per-child PATH only. Keep existing Node 25.6.0/npm 11.8.0 unchanged. Rerun relevant checks under the lab runtime before claiming compatibility. |
| Native database | Supabase-managed **PostgreSQL major 17** as the initial disposable target | Resolve and record the exact image tag/digest and PostgREST/Auth/Mailpit images from CLI 3.2.0 before startup. Do not substitute the standalone PostgreSQL 18.3 server. |
| PostgreSQL client | Reuse **psql 18.3** by absolute path | Restrict every future connection explicitly to `127.0.0.1:46322`; no local-default connection strings. Record server version after authorized startup. |

The native database major is a **proposed validation choice**, not a claim about the shared project's version. CLI 3.2.0 lists supported local majors including 15 and 17; the canonical nutrition view needs PostgreSQL 15+. If the owner later supplies an authoritative different target major, approve and repeat that compatibility matrix. Do not connect to the shared database to discover it during this phase. [Supabase CLI 3.2.0 release](https://github.com/supabase/cli/releases/tag/v3.2.0)

Node 25 is EOL in the current official release listing. The proposed LTS ZIP is independently published, and its tagged npm manifest identifies 11.19.1. [Node releases](https://nodejs.org/en/about/previous-releases), [Node 24.22.3 release/checksums](https://nodejs.org/en/blog/release/v24.22.3), [bundled npm manifest](https://raw.githubusercontent.com/nodejs/node/v24.22.3/deps/npm/package.json)

Docker's current public release is 4.99.0, but upgrading a stopped, untested installation is not required merely to inventory it. Any upgrade would need a separate decision that preserves existing Docker data. Windows/WSL engine readiness is an explicit gate. [Docker Windows requirements](https://docs.docker.com/desktop/setup/install/windows-install/), [Docker release notes](https://docs.docker.com/desktop/release-notes/)

### Resources

Supabase recommends at least 7 GB RAM for its full local stack. For this 16 GiB machine, propose a reduced stack retaining PostgreSQL, API gateway, native Auth, PostgREST and local Mailpit; Studio/postgres-meta may be retained if memory permits. Disable/exclude Realtime, Storage/image proxy, Edge Runtime, analytics/vector and pooler for the initial consumer/database scope. Excluded features cannot subsequently be claimed validated. [Supabase CLI start/resources](https://supabase.com/docs/reference/cli/introduction#supabase-start)

Planning targets, not vendor guarantees: at least **8 GiB free host memory before start**, approximately **6 GiB runtime budget / four processors**, and **50 GiB free capacity** on the host and Docker virtual disk, allowing roughly 15-25 GiB for initial images plus synthetic data, builds and logs. Measure actual usage; stop if the OS is paging heavily or health checks fail. Current C: disk satisfies the host-space target; current free RAM does not. Do not close applications, stop services or change `.wslconfig` automatically. Obtain owner agreement before any runtime resource setting change.

## 4. Isolation design and configuration risks

### Unique identity and directory

Create, only after approval, a new sibling workspace:

```text
C:\Users\priyanashu\Downloads\STRIVA_NATIVE_VALIDATION\
  striva16d-20261119-<fresh-12-hex-run-id>\
    tools\supabase-3.2.0\
    tools\node-v24.22.3-win-x64\
    downloads\
    runtime\supabase\config.toml
    runtime\supabase\migrations\       # reviewed timestamped execution copies only
    app\                               # sanitized snapshot of the actual dirty source
    harness\                           # reviewed launchers/guards, not authored in this phase
    manifests\                         # source/migration hashes, versions and resource IDs
    evidence\                          # redacted catalog/results/screenshots
    private\                           # access-restricted local credentials/raw start output
```

Use the complete run ID as `project_id`, Docker network/labels and manifest identity. Never adopt an existing directory/network/volume just because its name looks suitable. Docker project resources must be new and belong only to this run. No symlink/junction or bind mount to original `.env`, `.git`, credential stores or compatibility database. Use a reviewed allowlist to snapshot current modified/untracked application files; `git archive HEAD` would omit the required local implementation. Omit `.env*`, `.npmrc`, `.git`, scratch scripts, backups, data clusters, prior builds/browser profiles and dependency caches from the app snapshot. Preserve package/lockfile bytes; dependency preparation is a separate approved step.

Authoritative SQL stays in `backend/supabase/migrations/` of the reviewed source. A manifest may map those files/checksums to timestamped disposable execution copies; do not create a second independently edited DDL history. Do not stage all existing files before reconciling Phase 16C M1-M3. Preserve original Phase 16A/16B evidence separately from new lab evidence.

### Source risks found, without editing them

| Source | Observed risk | Required future containment |
| --- | --- | --- |
| `src/lib/supabase.ts:3-4` | Explicit frontend variables fall back to backend URL substitution and then a checked-in hosted URL/anon key | Require exact local frontend URL **and** freshly generated local anon key. Abort on missing values. Do not rely on the source fallback. |
| `backend/src/config/env.ts` | Loads `.env` from CWD and backend-relative paths; Zod accepts hosted URLs and validates PostgreSQL protocol, not isolated host/port | Use a sanitized app snapshot with no environment files; inject a complete allowlisted child environment **before imports**. Add an independent exact-endpoint guard. |
| Existing root/backend `.env` | Both Supabase/database URL categories are hosted; private provider/service-key variable names are present | Never source, copy or use these files. Values were not printed or used for connections. |
| `backend/src/app/app.ts:56` | Google redirect has a hosted Supabase URL fallback | Inject local Supabase URL; keep Google disabled; browser/server egress guards reject any external redirect. |
| `vite.config.ts` | Reads project environment; substitutes backend URL and a provider-key field; dev proxy hardcodes localhost:5000 | Separate build/config wrapper in the future lab, explicit loopback proxy to backend A, no provider keys, clean env directory, fail on hosted references. Do not run the repository's generic dev command. |
| `backend/src/server.ts:8` | `listen(PORT)` has no host argument; a port variable alone does not ensure loopback | Test-only launcher must import the actual app after preflight and call `listen(port, '127.0.0.1')`. Do not use the ordinary `start` script. |
| AI/billing/integration wiring | Production providers remain real implementations; free mode leaves organization billing/other ingress reachable | Blank provider credentials plus blocking egress; positive AI tests inject a deterministic `AIProvider` test fixture. Do not test payments or real integrations. |
| Phase 16A/16B harnesses | Hardcoded fixture ports, compatibility REST/Auth transport and database initialization | Do not point these suites at the new native stack. Native tests need a separately reviewed target guard and real local Auth/JWTs. Preserve the old harness unchanged. |

No relevant provider/connection override names were present in the inspected command process environment. That observation is temporary, not a substitute for future environment sanitation.

### Enforceable boundaries, not assumptions

1. **Local Docker engine only:** inspect context metadata before any daemon operation; require a Windows local named-pipe Linux-engine endpoint. Explicitly select the verified local context for every Docker call. Reject TCP/SSH/remote daemon endpoints and inherited `DOCKER_HOST` overrides. Existing Docker resources are not inventory evidence until a later authorized local daemon check.
2. **Inbound binding:** custom Docker bridge defaults to `127.0.0.1`; every published lab port must be loopback, with IPv6 wildcard publication forbidden. The network option does not override an explicit wildcard HostIP. Review the pinned CLI's effective publication behavior before startup and establish a reviewed host ingress barrier for all non-loopback interfaces before creating containers if needed. If loopback publication cannot be established, stop and revise the deployment method; never temporarily expose the stack to discover its bindings. Verify actual publications/listeners immediately on start, before credentials/users/data are introduced. [Docker bridge binding](https://docs.docker.com/engine/network/drivers/bridge/)
3. **Container egress:** use a unique `--internal` bridge, no extra network attachments, no host networking, no host filesystem/socket access inside test application containers. Pre-fetch approved images in a separate acquisition stage, then keep validation offline. Internal networking restricts external connectivity; it is not the host Node/browser firewall. [Docker internal networks](https://docs.docker.com/reference/cli/docker/network/create/)
4. **Host-process egress:** future Node launchers must guard fetch, HTTP(S), TCP/TLS, WebSocket and child processes. Allow only exact lab hosts/ports, not every loopback port: otherwise the existing PostgreSQL 5432 could be contacted. Browser automation intercepts all non-lab requests, redirects and WebSockets, uses a fresh profile, disables background networking and accepts only local test origins. Add an OS-level process/VM egress boundary if browser/background traffic cannot be proven covered. A blocked request fails the test; it must not fall back to real services.
5. **No inherited credentials:** construct child environments from an OS-variable allowlist; remove hosted URLs, Supabase management token/project refs, PostgreSQL service/default connection variables, proxy settings, unrelated `NODE_OPTIONS` and all provider keys. Allow only the new local DB/API endpoint and generated local keys. Disable CLI telemetry with `SUPABASE_TELEMETRY_DISABLED=1`/`DO_NOT_TRACK=1`. No CLI login/link/remote flags; no existing management credential cache copied. CLI v3 changes targeting/config precedence, so pin commands and inspect their resolved local target. [CLI v3 targeting](https://supabase.com/docs/guides/local-development/cli/migrating-to-v3), [telemetry opt-out](https://supabase.com/docs/guides/local-development/cli/getting-started#telemetry)
6. **Data:** only synthetic `.example.test` users, native local Auth-issued tokens and new records. No production UUID/key/row export or real inbox; no fabricated signatures masquerading as native Auth. Any provider fixture is labeled test-only. The new native stack is the only authoritative local database for these tests.

**These controls are a proposed design, not implemented isolation.** A startup authorization must cover creating/reviewing the guard and binding barrier. Missing coverage is a NO-GO condition; it must not be waived because a URL looks local.

### Environment injection contract

| Consumer | Required injected values |
| --- | --- |
| Backend only | `SUPABASE_URL=http://127.0.0.1:46321`; `SUPABASE_ANON_KEY=<new-local-anon>`; `SUPABASE_SERVICE_ROLE_KEY=<new-local-service-role>`; explicit local database URL with port **46322** and a fresh local password; `STRIVA_PRODUCT_MODE=mvp_free`; `NODE_ENV=test`; per-instance `PORT=46311`/`46312`; `APP_URL=http://127.0.0.1:46310`. |
| Frontend build only | `VITE_SUPABASE_URL=http://127.0.0.1:46321`; `VITE_SUPABASE_ANON_KEY=<same-new-local-anon>`; `SUPABASE_URL` local too, to eliminate the Vite substitution fallback. No service-role/password/management token in frontend variables or defines. |
| Provider settings | Empty Groq primary credential/fallback, Razorpay consumer **and organization** key/secret/webhook variables, Google/OAuth client credentials, Gemini/OpenAI/SMTP/SMS/integration credentials. Empty values alone do not replace network blocking. No real provider endpoint is allowed. |
| CLI | Unique local project/workdir, verified local Docker context, telemetry off; no hosted refs/access token, remote options or unattended confirmation overrides. |

Acquire local keys from the new stack's status output into an access-restricted file or memory, never the console/transcript. Validate endpoint, issuer/audience/role as applicable, generation provenance and independence from existing keys without printing values. Never decode a JWT and treat decoding alone as signature verification. Raw startup/status logs may contain local secrets and must stay private; publish only redacted evidence. Separate browser profiles prevent reuse of hosted Auth sessions/service workers. Scan the new frontend output for known hosted fallback strings, private values and service-role tokens before opening it; a match stops acceptance. Build-time substitution may leave unreachable fallback strings in a bundle, so use a reviewed lab-only transform/config or fail-closed client validation rather than merely assuming the injected value wins. No such transform was made here.

### Native Auth and local email

Keep native GoTrue/Auth and its ordinary signup/session/password flow. Enable email signup and **email confirmation** locally; set site URL to `http://127.0.0.1:46310` and allowlist only its callback/recovery paths. Mailpit captures all mail inside the lab; configure no external SMTP provider, forwarder, SMS service, Auth hook or external OAuth provider. Google remains disabled: testing a disabled-provider error is allowed later, real Google consent/account linking is not in this plan. Local email confirmation/reset tests establish mechanics, not real email delivery. CLI 3.2 uses `[local_smtp]`, not the obsolete `[inbucket]` configuration. [Local Auth/email configuration](https://supabase.com/docs/guides/local-development/cli/config)

## 5. Windows setup commands for later approval only

**NOT EXECUTED. These are gated stages, not a single script to paste and run.** All writes belong to the proposed lab; original source/configuration remains untouched. Initial image/package downloads are software acquisition, not provider validation, and require explicit permission. Do not fetch anything during the offline validation stage.

### A. Create the disposable identity and portable tool directories

```powershell
$labParent = 'C:\Users\priyanashu\Downloads\STRIVA_NATIVE_VALIDATION'
$labId = 'striva16d-20261119-' + [guid]::NewGuid().ToString('N').Substring(0,12)
$labRoot = Join-Path $labParent $labId
if (Test-Path -LiteralPath $labRoot) { throw 'Refusing an existing lab directory' }
New-Item -ItemType Directory -Path $labRoot | Out-Null
foreach ($labPart in @('downloads','tools','runtime','app','harness','manifests','evidence','private')) {
  New-Item -ItemType Directory -Path (Join-Path $labRoot $labPart) | Out-Null
}
$labPrincipal = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
$labPrivate = Join-Path $labRoot 'private'
icacls.exe $labPrivate /inheritance:r /grant:r "${labPrincipal}:(OI)(CI)F" 'SYSTEM:(OI)(CI)F'
if ($LASTEXITCODE -ne 0) { throw 'Private directory ACL setup failed' }
```

Record resolved absolute paths and reject reparse points. The owner must approve writes to this sibling directory; it is outside the current repository's writable root. No directories above were created in Phase 16D-0.

### B. Acquire and verify pinned portable tools

```powershell
$labSupabaseZip = Join-Path $labRoot 'downloads\supabase_3.2.0_windows_amd64.zip'
Invoke-WebRequest -Uri 'https://github.com/supabase/cli/releases/download/v3.2.0/supabase_3.2.0_windows_amd64.zip' -OutFile $labSupabaseZip
if ((Get-FileHash -LiteralPath $labSupabaseZip -Algorithm SHA256).Hash.ToLowerInvariant() -ne
    '1ca731039b1537ee4cceb9ea757ebcccee109f5eddc39228001a853c1fbe8122') {
  throw 'Supabase archive checksum mismatch'
}
Expand-Archive -LiteralPath $labSupabaseZip -DestinationPath (Join-Path $labRoot 'tools\supabase-3.2.0')

$labNodeZip = Join-Path $labRoot 'downloads\node-v24.22.3-win-x64.zip'
Invoke-WebRequest -Uri 'https://nodejs.org/dist/v24.22.3/node-v24.22.3-win-x64.zip' -OutFile $labNodeZip
if ((Get-FileHash -LiteralPath $labNodeZip -Algorithm SHA256).Hash.ToLowerInvariant() -ne
    'e612af99f626ab415ea225af6bce5c971feb448cb5cae250bb1c3fa50c5f7d9f') {
  throw 'Node archive checksum mismatch'
}
Expand-Archive -LiteralPath $labNodeZip -DestinationPath (Join-Path $labRoot 'tools')
$labSupabase = Join-Path $labRoot 'tools\supabase-3.2.0\supabase.exe'
$labNode = Join-Path $labRoot 'tools\node-v24.22.3-win-x64\node.exe'
& $labSupabase --version
& $labNode --version
& $labNode (Join-Path $labRoot 'tools\node-v24.22.3-win-x64\node_modules\npm\bin\npm-cli.js') --version
```

Compare hashes again with the official release asset/checksum records before approved execution, inspect archive paths and verify expected binary location. Stop on a layout/version mismatch. No npm dependency, global PATH, original package/lockfile or system Node installation needs changing. [Supabase published assets](https://github.com/supabase/cli/releases/expanded_assets/v3.2.0), [Node published checksums](https://nodejs.org/en/blog/release/v24.22.3)

### C. Local runtime verification and empty project initialization

After separately approving a Docker Desktop start, start the installed desktop normally. **Do not issue a generic engine start with an unknown context.** Review its startup policy first so unrelated prior workloads do not automatically restart; if they could, obtain a separate disposable runtime instead. Do not start Ubuntu just to run a Windows CLI.

```powershell
$labDocker = 'C:\Users\priyanashu\AppData\Local\Programs\DockerDesktop\resources\bin\docker.exe'
$labDockerEndpoint = & $labDocker context inspect desktop-linux --format '{{.Endpoints.docker.Host}}'
if ($LASTEXITCODE -ne 0 -or $labDockerEndpoint -notmatch '^npipe://') {
  throw 'Refusing a missing or nonlocal Docker endpoint'
}
# These assignments belong only to the clean lab child process.
Remove-Item Env:DOCKER_HOST -ErrorAction SilentlyContinue
$env:DOCKER_CONTEXT = 'desktop-linux'
& $labDocker --context desktop-linux version
& $labDocker --context desktop-linux compose version
& $labDocker --context desktop-linux info --format '{{.OSType}}'
# Gate: daemon healthy, OSType=linux; review existing resource names without altering them.

$labRuntime = Join-Path $labRoot 'runtime'
$env:SUPABASE_TELEMETRY_DISABLED = '1'
$env:DO_NOT_TRACK = '1'
$env:SUPABASE_EXPERIMENTAL_STACK = '0'
# Execute subsequent CLI commands only in a clean child environment as described above.
& $labSupabase --workdir $labRuntime init
```

Do not bypass missing `desktop-linux` by selecting a remote/default context. Recheck free memory/disk, exact port availability/exclusions and approved Docker resource capacity. CLI v3.2 supports `config validate`; use it after preparing the lab-only config. Exact service images/digests must be recorded before downloading/startup. Starting the empty project must not apply any STRIVA DDL: leave its migrations directory empty and automatic seed disabled until baseline approval.

### D. Lab-only configuration proposal

Merge the following into **the new runtime's generated configuration only**, validate with CLI 3.2.0 and review all generated defaults. This is not a complete drop-in replacement; preserve required CLI defaults while explicitly disabling unneeded/external capabilities. No existing Supabase configuration was edited.

```toml
project_id = "<the freshly generated labId>"

[api]
enabled = true
port = 46321
schemas = ["public", "graphql_public"]

[db]
port = 46322
shadow_port = 46320
major_version = 17

[db.seed]
enabled = false

[db.pooler]
enabled = false
port = 46329

[studio]
enabled = true
port = 46323
api_url = "http://127.0.0.1:46321"
openai_api_key = ""

[auth]
site_url = "http://127.0.0.1:46310"
additional_redirect_urls = ["http://127.0.0.1:46310/auth/callback", "http://127.0.0.1:46310/auth/callback?flow=recovery", "http://127.0.0.1:46310/login?recovery=1"]
enable_signup = true
enable_anonymous_sign_ins = false

[auth.email]
enable_signup = true
enable_confirmations = true

[auth.sms]
enable_signup = false

[auth.external.google]
enabled = false

[local_smtp]
enabled = true
port = 46324
smtp_port = 46325
pop3_port = 46326

[realtime]
enabled = false

[storage]
enabled = false

[edge_runtime]
enabled = false
inspector_port = 46330

[analytics]
enabled = false
port = 46327
vector_port = 46328

[experimental]
stack = false
```

Keep all external Auth providers, outbound SMTP overrides/hooks and remote project blocks disabled/absent, not just Google. Use a newly generated local DB password and signing/key material supported by the pinned CLI; do not copy a hosted JWT secret or assume a default local key is unique. If CLI defaults reuse static local credentials, configure supported per-run key rotation before introducing app users or declare this gate unmet. POP3 and unused reservations must be unpublished even if the generated mail-service template supports them; inspect the pinned service publication configuration. If `local_smtp` publishes unwanted ports, remove their publication through the reviewed lab deployment configuration before start. Configuration docs describe the supported port/Auth fields, but actual loopback/network enforcement must be checked separately.

### E. Network and guarded startup

Only after image acquisition, validated configuration, empty application-migration directory, reviewed binding barrier and clean credentials:

```powershell
$labNetwork = $labId + '-internal'
& $labDocker --context desktop-linux network create --driver bridge --internal `
  --opt com.docker.network.bridge.host_binding_ipv4=127.0.0.1 `
  --label "striva.validation.run=$labId" $labNetwork
if ($LASTEXITCODE -ne 0) { throw 'Lab network creation failed' }

& $labSupabase --workdir $labRuntime config validate
if ($LASTEXITCODE -ne 0) { throw 'Lab config validation failed' }
# Gate: reviewed launcher must select the verified local Docker context for this child.
& $labSupabase --workdir $labRuntime --network-id $labNetwork start `
  --exclude realtime,storage-api,imgproxy,edge-runtime,logflare,vector,supavisor `
  *> (Join-Path $labPrivate 'supabase-start.raw.log')
if ($LASTEXITCODE -ne 0) { throw 'Native stack startup failed; preserve private logs' }
```

No `--ignore-health-check`. No experimental `stack` backend, global `--all`, remote flags or hosted link. Before proceeding, inspect only this run's network/container metadata and require Internal=true, no foreign attachments, loopback publications and native service health. Capture `status -o json` into private memory/file, not terminal output. The host Node/browser guards must reject every non-lab endpoint; no Groq/Razorpay/Google/email destination should be contacted even as an isolation probe. Test the guard with synthetic offline inputs, not a live provider request. If internal networking/loopback publication fails under this Docker Desktop/CLI pairing, stop and review a dedicated deployment alternative rather than relaxing isolation.

Application launch remains a **future implementation gate**: review a lab-only launcher that imports the real app with injected local configuration, native Auth and native PostgREST, binds instances to 127.0.0.1:46311/46312, and supplies deterministic provider fixtures only for AI tests. A lab frontend config must use 127.0.0.1:46310 with `strictPort=true` and proxy only to 46311. Do not run `npm run dev`, `npm start`, `npm run deploy`, the original server entrypoint or existing database integration initializers. No launcher/config files were created here.

## 6. Proposed future validation sequence - not executed

| Step | Proposed work and exit evidence |
| --- | --- |
| 1. Create disposable native environment | Obtain setup approval; satisfy software/resource/ingress/egress gates; use new run identity and empty native stack. Record versions, image digests, network/publication metadata and synthetic-target fingerprint. No app migration yet. |
| 2. Reconcile migration baseline | Resolve Phase 16C M1-M3 from the local source: old/new `exercise_sets`, incompatible identity-map columns, missing legacy prerequisites and record-specific assertions, order dependencies and runner transaction ownership. Prepare a reviewed baseline/upgrade manifest and synthetic historical shapes. No shared schema pull or real-data export. A schema approximation must be labeled as such. |
| 3. Apply reviewed migrations locally | Obtain separate approval for the exact baseline/ordered SQL checksums and transactional runner. Stage execution copies only after review; point only to 127.0.0.1:46322. Choose one transaction owner; test interruption/ledger recovery. Do not use the existing staging runner unchanged or automatically run all 37 files. CLI `migration up` may be used only after the mapped history and its transaction semantics are reviewed. |
| 4. Inspect effective database security | Capture catalogs before/after: tables/column types/defaults, FKs/delete actions, indexes/constraints, triggers, schema/default/table/column/function grants, all RLS policies, FORCE RLS, definer ownership/search paths and role inheritance. Include native Supabase defaults, not fabricated fixture roles. Verify restore/recovery locally. |
| 5. Create native local Auth identities | Native email signup/confirmation/login/reset/refresh/logout via local Auth and Mailpit. Create distinct consumers A/B, active/inactive org peers, owner, manager and platform-admin test identities; admin role provisioning is server-only local Auth administration. Record aliases/UUID mapping privately; no real email/OAuth operation. Test the actual signup trigger, missing-profile repair and preservation. |
| 6. Exercise native PostgREST/RPC | Real local JWTs, anon/service separation, schema-cache discovery, named/default/null args, composite/object/array return shapes, numeric precision, FK embeddings, pagination and error mapping. Browser-role denial for all four new RPCs; two app instances consume one shared quota. No compatibility REST adapter or fixture Auth. |
| 7. Test ownership and deactivation | Direct Data API and Express tests across A/B and organizations, after membership deactivation. Cover Phase 16C A1-A8: peer reads/deletes, direct closed-session/snapshot/duplicate-slot mutation, water dual-identity ownership, usage forgery, integration ingress, role/invitation escalation and conversation scope. Baseline failures should be recorded before separately approved fixes. |
| 8. Accept core journeys | Plan/create/select/execute/set/save/complete/reload/history; representative old plans/open sessions; meals/edit/targets/water/timezones; weekly/lifetime reconciliation; profile/preferences and UUID preservation; long chat/history/stream failure/tool auditing/usage with local provider fixture; 320/390/768px and error states. Record excluded features, production-typecheck failures and remaining launch blockers honestly. |

The existing Phase 16B suites initialize schema and install an HTTP compatibility transport; redirecting their database URL is neither safe baseline reconciliation nor native validation. A new native suite must refuse any host/port/project fingerprint mismatch before client creation, use real local Auth tokens and never load hosted `.env` files. Positive AI fixture results establish application persistence/tool behavior, not real Groq behavior. Google and payment success/renewal testing remain excluded. Do not mark Phase 16C P0/P1 findings resolved merely because the stack starts.

## 7. Cleanup, preservation and approval gates

Cleanup after future validation must be **scoped to the recorded lab ID and resource IDs**. Stop only that project's stack; preserve redacted evidence and manifests first. Default project stop can preserve its data; deleting disposable volumes is a separate explicit retention decision. Never use `supabase stop --all`, Docker system/volume prune, WSL unregister/shutdown, global process kills or deletion of the original project/Phase 16B cluster. Remove the custom network only after its lab containers have stopped and its recorded ownership is confirmed. Revoke/destroy local credentials and remove the fresh browser profile when approved. Before any recursive filesystem cleanup, resolve the absolute path, verify it is strictly beneath this run's lab root, reject reparse points and use native PowerShell `-LiteralPath`; never delete by a loose name glob. No cleanup action was executed here.

Required before an actual start:

- [ ] Owner approves portable tool acquisition/extraction and the sibling lab directory, Docker Desktop start and any required resource/binding changes; no approval for production is implied.
- [ ] Supabase 3.2.0 and lab Node/npm versions/checksums verified; Docker local Linux daemon healthy without restarting unrelated workloads.
- [ ] At least 8 GiB host memory headroom and approved Docker disk/memory capacity; proposed ports rechecked and free.
- [ ] Reviewed lab config, unique project/credentials, private-log permissions, no hosted/management/provider credentials, no copied environment files or remote links.
- [ ] Binding/egress barriers and exact-endpoint guards reviewed before startup; all publications remain loopback and no unrelated network/host service can be reached by tests.
- [ ] Native application/browser launchers prepared separately, with actual Auth/PostgREST and explicit provider-fixture boundary.
- [ ] Migration work remains gated until a separate baseline/order/checksum/transaction review and local-application approval.

**Stop point:** environment assessment and preparation report complete. Immediate native-start verdict remains **NO-GO**. The next authorized work, if approved, is prerequisite/tool setup and review of the lab isolation implementation; startup and application migration validation remain separate gates. No question or approval request in this report has been treated as authorization to proceed.

Preservation verification: **1,190/1,190 baseline files unchanged, zero missing files; this report is the only repository addition.** Both environment files, all 37 canonical migrations and all existing reports/evidence are unchanged. This report has balanced code fences, no trailing whitespace and no secret values. The CRLF-aware existing tracked diff check passed. A final listener inventory showed none of the proposed 46310-46330 ports listening; availability must still be rechecked at future startup.
