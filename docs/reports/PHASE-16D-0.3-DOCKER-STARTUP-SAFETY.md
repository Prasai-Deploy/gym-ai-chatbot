# STRIVA V2 — Phase 16D-0.3: Docker startup safety and resource planning

Date: 19 November 2026 (Asia/Calcutta). Status: read-only investigation and proposed future runbook. **No startup or configuration authorization is granted by this report.**

## 1. Executive decision and evidence boundary

**NO-GO for starting the existing Docker Desktop now. GO for review of this plan only.** Startup can resume existing workloads before a read-only inventory is available. Their restart policies, volume/bind dependencies and external effects remain unknown; current free RAM also remains below the earlier agreed planning target. An isolated lab network created afterwards cannot prevent effects that occur during daemon startup.

Read the complete [Phase 16D-0.2 readiness report](PHASE-16D-0.2-DOCKER-READINESS.md), [Phase 16D-0.1 tooling report](PHASE-16D-0.1-TOOLING-DOCKER-READINESS.md), and [Phase 16D-0 environment preparation report](PHASE-16D-0-ENVIRONMENT-PREPARATION.md). Their existing contents are unchanged. Public official Docker, Microsoft and Supabase documentation was consulted for restart, backup, resource and networking behavior; this involved documentation access only, not a hosted database, merchant or application-provider API call.

Labels used below: **current observation** is a fresh read-only host result; **prior evidence** is explicitly attributed to the older reports; **documented behavior** is cited vendor guidance; **proposal** is future work requiring approval. Unknown values remain unknown. No software, image, network, volume, lab directory, executable launcher, Docker/WSL setting or SQL artifact was created in this phase. The report is the only repository addition.

### 1.1 Current observations

Host sample: **19 November 2026, 11:32:13 IST**. Resource readings fluctuate.

| Item | Current verified observation | Consequence |
| --- | --- | --- |
| Host | Core i5-12450HX, 8 cores/12 logical processors; OS-visible RAM 16,478,072 KiB, approximately 15.715 GiB. Phase 0.2 measured two 8 GiB RAM modules. | Host capacity is not the Docker VM allocation. |
| Available RAM | **5,340,132 KiB = 5.093 GiB**, versus 4.645 GiB in Phase 0.2. | Improved snapshot; still below the prior 8 GiB free-headroom planning gate. |
| C: free | **247,524,188,160 bytes = 230.525 GiB**. | Host space available; internal Docker quota/free space unknown. |
| D: | Not returned by current DriveInfo inventory. | Do not plan storage on the historical D: reading without a new visibility check. |
| Docker/WSL runtime | No Docker Desktop/backend/dockerd/vmmemWSL process observed. Ubuntu and docker-desktop both Stopped, version 2. WslService and vmcompute are Running. | Supporting services do not establish a running engine; no distribution was started. |
| Existing engine connection | Phase 0.2 verified desktop-linux → local npipe:////./pipe/dockerDesktopLinuxEngine; docker info failed with missing pipe. No new daemon query needed to resolve the present plan. | Server version, driver, effective limits and inventory remain unverified. |
| Candidate ports | No TCP listener or UDP binding on any port 46310–46330. | Point-in-time availability, not reservation or permission to bind. |
| Protected ports | TCP 5432 listens on 0.0.0.0 and ::, PID 7300; UDP 55416 on 127.0.0.1, PID 10720. | Unrelated PostgreSQL and prohibited compatibility port remain untouched. No connection/probe was sent. |
| Docker data VHD | C:\Users\priyanashu\AppData\Local\Docker\wsl\disk\docker_data.vhdx exists, 5,446,303,744 bytes, approximately 5.072 GiB file length. | Unknown workloads/volumes can be present; file length is not their count or internal disk usage. |
| Docker system VHD | C:\Users\priyanashu\AppData\Local\Docker\wsl\main\ext4.vhdx exists, 100,663,296 bytes, 96 MiB. | Preserve; do not attach, rename, replace or edit it. |
| Desktop startup preference | Selected nonsecret setting AutoStart=false. | Does not control container restart policies or establish login-start behavior. |
| Other startup controls | A Docker Desktop value name exists in the current user's Windows Run key. No Docker-named scheduled task returned. Registry value contents/task actions were not read. | Actual enabled login behavior and other orchestrators remain unverified. Names alone are not an exhaustive startup audit. |
| Resource configuration | No .wslconfig exists; selected stored Docker CPU/memory/disk-limit fields were not present. | Defaults/effective resource allocation are not certified. No settings changed. |

### 1.2 Existing tools and directories

The already approved tooling directory from Phase 0.1 exists:

`C:\Users\priyanashu\Downloads\STRIVA_NATIVE_VALIDATION\striva16d-20261119-046d7e5b6f3c`

The existing portable Supabase and Node binaries match their Phase 0.1 extracted-file SHA-256 fingerprints in this pass:

| Binary beneath that directory | Current digest |
| --- | --- |
| tools\supabase-3.2.0\supabase.exe | cd69db4cee6810f22da035e506f449a0d4fba1ecc952b29eb57ff6db994037bb |
| tools\node-v24.22.3-win-x64\node.exe | 86fc4785327db5f5c7558dc6156c543b433c313e813a222e088086222ab4afa6 |

Phase 0.1 verified Supabase 3.2.0, Node 24.22.3 and bundled npm 11.19.1. These binaries were hashed, not executed again here. No runtime/supabase/config.toml exists at that older tooling root. Reusing verified tools read-only is distinct from reusing a database, credentials, runtime directory or run identity. A future validation run must get its own fresh directory and resource manifest. No new download/reinstallation is presently justified solely to plan startup.

## 2. Startup effects, existing-workload risk and preservation

### 2.1 What starting Desktop can do

Starting Desktop can boot its WSL VM, mount/write Docker's existing disks, initialize networking and resume managed services. Unknown workloads can then write volumes, bind host ports, consume memory or perform their configured external work. Startup is therefore not equivalent to a read-only inspection even if the first command afterwards is docker ps.

Docker documents these restart distinctions:

| Container policy | Relevant documented effect |
| --- | --- |
| no | No automatic container restart. |
| on-failure | Restarts on a process failure; a daemon restart alone does not trigger it. |
| always | Can resume on daemon restart even after an earlier manual container stop. |
| unless-stopped | Can resume previously running workloads; an explicitly stopped container stays stopped across daemon restart. |

These policies differ from Desktop login startup and live-restore. The actual policies and preceding stop states of this machine's containers are unknown. [Docker restart policies](https://docs.docker.com/engine/containers/start-containers-automatically/)

Additional startup controllers, extensions, Kubernetes/Swarm state, external schedulers or Compose automation have not been exhaustively excluded. A new project name, AutoStart=false or a backup does not suppress them. No claim of an empty or harmless Docker disk is made.

**Critical ordering:** any possible unrelated restart precedes post-start inventory. Do not start Docker “just to find out,” promise to stop unknown workloads afterwards, edit offline Docker internals to change policy, or globally disable restart behavior. A disk backup cannot reverse emails, payments or other external effects of a resumed workload.

### 2.2 Existing-workload decision branches

| Branch | Required evidence/owner decision before startup | Result |
| --- | --- | --- |
| Existing runtime with trustworthy workload records | Owner supplies recent resource IDs/compose records, owners, prior running/stopped states, restart policies, volume/bind dependencies and external-side-effect expectations. A pre-start containment plan and resource envelope must cover those workloads too. | Reviewer may consider one bounded Desktop start; inventory still verifies the records. |
| Existing runtime, incomplete records | Owner explicitly acknowledges that unrelated containers may resume, identifies an incident owner and approves effective pre-start containment that prevents prohibited external effects. Backup and resource gates still apply. | Conditional proposal only; accepting uncertainty is not permission for provider/production operations. If containment cannot be established, do not start. |
| Zero unrelated resumption required, or ownership/containment unresolved | No reliable way has been demonstrated to certify this stopped runtime's workload behavior without startup or disk forensics. | Keep this installation stopped. Propose a separately authorized independent runtime/VM/host; do not reset, repoint or overwrite the existing data root to simulate a clean engine. |

Restarting existing workloads is not lab-only startup. A later startup authorization must name that distinction. Creating a dedicated network afterwards addresses only new lab attachments, not existing workloads' networks. Host-wide containment/resource changes may themselves affect unrelated systems and need explicit approval; do not apply them silently.

### 2.3 Cold backup and recovery prerequisites — proposal only

Before an approved first start, agree preservation scope, backup destination, access controls, recovery owner and acceptable recovery point. Docker's VM-backup guidance requires Desktop fully stopped and treats WSL distributions and volume/bind data as separate considerations. [Docker Desktop backup guidance](https://docs.docker.com/desktop/settings-and-maintenance/backup-and-restore/)

Proposed preservation checklist:

1. Reconfirm Desktop/daemon/VM absence and distribution state; never obtain a cold copy by force-stopping unrelated work. If something has started, suspend this plan for owner review.
2. With separate backup authorization, copy the existing data/system VHDs and nonsecret configuration/context metadata to a new protected destination. Preserve original files in place; record paths, byte lengths, timestamps, source/destination hashes and copy result. Do not mount or edit the original VHD to enumerate workloads. Backup material can contain private application/user data and needs a private ACL and approved encrypted storage/retention.
3. Identify bind mounts outside Docker's disk and separate Ubuntu/other owner data from owner records. A VHD copy alone cannot certify these are covered. Do not export a distribution, read unrelated database contents or copy credentials under this report's authority.
4. Record configuration fingerprints, tool versions and a restoration procedure. Verify the copied bytes; any restore rehearsal must use a separately approved isolated destination/runtime and avoid starting copied workloads with uncontrolled egress.
5. Preserve pre-start copies and later application-consistent exports if owners authorize them. Do not call a cold disk copy a verified per-database logical backup. No backup exists from this phase.

The two observed VHD file lengths total approximately 5.166 GiB, but backup-space planning must include other required data, copy allocation, retention and overhead. Current C: space is not evidence of backup completeness or restorability. D: is not an approved destination while invisible.

Restoring an entire Docker disk can discard unrelated writes made since backup. It is a last-resort owner-led recovery with separate impact review, never automatic lab rollback. No upload to a registry/cloud, Docker commit, factory reset, prune, VHD compaction, disk relocation or software upgrade is part of this plan.

## 3. Resource plan and staged feasibility

### 3.1 Published guidance versus the earlier proposal

| Evidence | Scope and interpretation |
| --- | --- |
| Supabase CLI recommends at least **7 GB RAM for starting all services** and supports excluding unnecessary services. | Relevant to the local CLI stack; it is not a measured reduced-stack requirement on this laptop. [CLI startup guidance](https://supabase.com/docs/reference/cli/supabase-start) |
| Supabase's separate self-hosted Docker guide lists minimum 4 GB RAM/2 cores/40 GB SSD and recommended 8 GB+/4 cores+/80 GB+ SSD. | Different deployment profile. Its 4 GB minimum does not prove a Windows Desktop VM plus STRIVA/browser fits into 5.093 GiB free RAM. [Self-hosted requirements](https://supabase.com/docs/guides/self-hosting/docker#system-requirements) |
| Phase 0 proposed 8 GiB free host headroom, roughly 6 GiB runtime/four processors and 50 GiB free disk as local planning targets. | Retain the 8 GiB headroom gate until a reviewed measured alternative exists. Six GiB/four processors was a **reduced-stack candidate**, not evidence-backed safe limits or sufficient capacity for the full CLI stack. |
| Current free RAM is 5.093 GiB; current engine/container peaks are unknown. | No approved full-stack budget. Even the prior six-GiB candidate exceeds current free RAM before host test overhead. Do not start to manufacture evidence under this phase. |

Do not equate GB/GiB, vCPUs/physical cores, installed RAM/free RAM, configured maximum/actual peak, or host free disk/Docker internal free disk. Container memory figures may treat cache differently from host VM residency; capture both when profiling later. Swap is not proof of adequate physical headroom.

### 3.2 Proposed limits: evidence-driven, not configured

For a future approved reduced-stack experiment, retain **up to 6 GiB VM memory and four logical processors only as a hypothesis to review**, not a recommendation to apply now. It needs owner acceptance, sufficient host headroom and measurement of the exact selected images/services. A full-stack profile must be budgeted independently from the published CLI guidance and actual host demand. No safe per-service memory/swap/PID limits or CPU quotas can be certified from the stopped engine.

Microsoft documents .wslconfig as global to WSL2 distributions; memory/processors settings can affect Ubuntu as well as Docker. Published defaults do not prove this host's effective allocation. Settings require a WSL lifecycle boundary to take effect. Do not use a global shutdown or assume a lab limit is confined to one project. [WSL configuration scope](https://learn.microsoft.com/en-us/windows/wsl/wsl-config)

Prefer limits on explicitly identified lab containers, plus an owner-approved shared VM ceiling where needed. Freeze values in a resource manifest with scope, rationale, expected impact on other workloads and rollback procedure. If the pinned CLI cannot apply limits before first start, review a compatible lab deployment/launcher or an independent runtime; a post-start docker update is not evidence that the initial startup was bounded. Do not change limits/restart policies for existing containers.

A future capacity decision should record these quantities:

- F: available host memory immediately before the stage.
- V: incremental peak VM memory for Docker, all its workloads and other WSL activity, beyond its already resident allocation.
- H: incremental host backend/browser/test-tool peak.
- G: measured allowance for unrelated workload growth and instrumentation.
- R: owner-approved reserve supported by observations and stop thresholds.

Require **F ≥ V + H + G + R**, plus the accepted planning floor. Avoid counting already allocated host OS memory twice. No numerical R/V/H is invented here. Agree a dated sampling window/load profile and both host/VM/container measurements before authorizing a smaller exception. An idle healthy stack alone is insufficient.

### 3.3 Small-stage feasibility and claims

| Stage | Proposed scope | Feasibility/limits |
| --- | --- | --- |
| R0 — offline preparation | Manifests, image/service specification, launcher/guard review, no daemon/container start. | Feasible now as separately scoped authoring/review; this turn creates only the report. |
| R1 — engine-only observation | One Desktop start and read-only inventory, no new lab services or pulls. | Still gated by unknown auto-resuming workloads; not automatically low-memory or side-effect free. Resource/startup-risk approval required. |
| R2 — isolated DB-only stage | Fresh native-compatible PostgreSQL image/data solely for storage/resource profiling and later separately approved SQL behavior. | Smaller than a full service graph, but no measured minimum is claimed. Cannot validate native Auth/JWT/PostgREST or emulate them with fake objects. No app migrations by default. |
| R3 — minimum intended native contract | Genuine Supabase PostgreSQL, gateway, native Auth/GoTrue, PostgREST and local captured mail. Include required pinned dependencies, not substitute services. Studio/postgres-meta optional only if dependency review permits. | Preferred first functional profile after approvals. Exclude Realtime, Storage/imgproxy, Edge Runtime, analytics/vector and pooler unless a specific test needs them. Exact image/dependency list and memory remain unmeasured. |
| R4 — STRIVA acceptance | One backend first, then browser and a second backend only for approved shared-quota/concurrency tests, with deterministic local AIProvider fixtures. | Adds host RAM and CPU. Gate each increment on measurements, database/security acceptance and scoped application/test authorization. Excluded services/provider behavior remain unvalidated. |

Future profiling must cover cold start, sustained idle, native signup/local mail, persistence/RPC workload, concurrent requests and browser peak, including cleanup/restart behavior. Log host available/committed memory and paging, Docker VM residency, per-container usage/limits/OOMKilled state, health/restart count, CPU and disk. Stop advancing stages on OOM/restart loops, sustained pressure, loss of the agreed reserve, health failure or disk exhaustion risk. Only identified lab workloads may be paused/stopped; owner permission is required to close or stop unrelated applications.

If the reduced graph cannot stay healthy within the approved budget, do not suppress health checks, silently raise limits, drop native Auth/PostgREST, reduce correctness assertions or claim success from a compatibility transport. Increase capacity under approval or use a different isolated host. No component-specific minimum or guaranteed safe configuration has been invented.

## 4. Isolation architecture — design only

### 4.1 Identity, directory and data boundaries

Proposed new run root:

`C:\Users\priyanashu\Downloads\STRIVA_NATIVE_VALIDATION\striva16d03-<IST-date>-<fresh-12-hex-id>`

Generate the run ID only at approved creation; reject an existing path, network/project/volume collision or reparse-point escape. The older Phase 0.1 tools can be referenced read-only by verified absolute path. Do not adopt that run's runtime/data/private state.

| New-run directory | Intended content and boundary |
| --- | --- |
| manifests | Exact run/project ID, local context endpoint, tool/image digests, resources/IDs/labels, port map, budgets, approvals and source snapshot hashes. |
| runtime | Lab-only Supabase configuration with empty application migrations and disabled automatic seed until separate approval. No remote link/management credential cache. |
| app | Reviewed allowlist snapshot of the actual dirty source, including required modified/untracked files. Exclude .env files, .git, credential caches, backups, clusters, scratch executors and prior builds/browser profiles. Do not use HEAD-only export as a replacement for the current implementation. |
| harness | Separately reviewed real-app launchers, local-target guards, provider fixtures and browser policy. Not authored by this report. |
| evidence | Redacted manifests, resource/health/listener observations and later acceptance results. |
| private | Protected per-run synthetic credentials, raw startup/status output and local mail; never committed, published or copied into browser output. |

New database volumes must be created for this run, empty at first use, and recorded by exact Docker identity plus run/project labels. No external/shared volume declaration, prior Phase 16B cluster, existing Supabase data, existing bind path or copied Auth/user backup. Do not mount the repository, host home/credential directories, Docker socket/named pipe or unrelated host disk into workloads. Approved new bind mounts must resolve strictly beneath the fresh run root.

Logical fresh volumes still share the existing Docker VM disk/engine and its disk-pressure/failure domain. A dedicated network/volume is not a separate security host. If physical/runtime isolation from existing workloads is required, use a separately approved independent engine/VM/host rather than promise it from labels.

### 4.2 Network, endpoints and publication manifest

Use a fresh user-defined **internal bridge**, with a unique name/run label, no foreign attachments and no additional default/external/host network. Choose its subnet after comparing existing Docker IPAM and Windows/VPN routes; do not invent a nonconflicting CIDR before inventory. Internal networking restricts external routes but still permits certain gateway/host communication. Block unapproved host/gateway services too. [Docker internal-network behavior](https://docs.docker.com/reference/cli/docker/network/create/#network-internal-mode---internal)

Require explicit IPv4 loopback HostIP **127.0.0.1** on every published port. A bridge default binding option is defense in depth, not an override for an explicit wildcard publication. Reject 0.0.0.0, ::, host networking and automatic publish-all. [Docker bridge binding behavior](https://docs.docker.com/engine/network/drivers/bridge/#default-host-binding-address)

| Candidate host port | Intended use | Initial publication policy |
| --- | --- | --- |
| 46310 | Lab frontend | Only when R4 approved; explicit loopback. |
| 46311/46312 | Backend A/B | R4; backend B only when required and measured. |
| 46313 | Browser debugging | Disabled unless explicitly needed; fresh profile. |
| 46314 | Optional local provider fixture transport | Prefer in-process AIProvider fixture; otherwise loopback only. |
| 46315–46319 | Unassigned | Keep unused; any later canary/testing allocation needs an updated manifest. |
| 46320 | Shadow DB reservation | Unpublished/disabled until separately needed. |
| 46321 | Native API gateway/Auth/PostgREST | Explicit loopback, only after native-start approval. |
| 46322 | Fresh native database | Explicit loopback if DB access is separately authorized; never fall back to host 5432. |
| 46323 | Studio | Disabled for initial reduced profile; loopback only if later approved. |
| 46324 | Local mail inbox UI | Loopback if used; no external SMTP. |
| 46325/46326 | SMTP/POP3 reservations | Container-internal SMTP preferred; no POP3/unused publication. |
| 46327–46330 | Analytics/vector/pooler/edge reservations | Disabled/unpublished in R3. |

**5432 and 55416 are never lab host ports or client connection targets, TCP or UDP.** Native services may use their ordinary container-internal port numbers only inside their fresh network; this never authorizes publication on host 5432, use of its existing service or a host-gateway connection to it. Recheck all candidate bindings/exclusions before each stage and fail on conflict; never kill a port owner.

Before introducing application credentials/users/data, statically review effective deployment bindings and establish the approved ingress/egress barrier. Then compare actual container HostIp/HostPort and Windows IPv4/IPv6 listeners immediately after start. Do not temporarily expose wildcard ports and repair them after discovery. If the pinned CLI cannot honor the manifest, stop and review a controlled compatible deployment; do not relax isolation or hand-build fake Supabase roles/Auth.

### 4.3 Credential, application and provider exclusion

Source risks already identified in Phase 0 remain relevant: frontend hosted Supabase fallback, backend dotenv loading, Vite environment substitution, unrestricted server bind and retained real AI/payment/integration paths. They were not fixed here.

The future launcher must build a clean child environment from an OS/tool allowlist before importing the app. Supply only the new local endpoint/port and fresh locally generated keys; reject hosted origins/remote flags/project refs, inherited database defaults/service files, proxies, unrelated NODE_OPTIONS and provider/management credentials. No root/backend .env is sourced or copied. Use a sanitized app snapshot with no environment files at either loader location, a lab-only Vite env/config path and exact local URL validation. Bind the real app explicitly to 127.0.0.1, not merely a PORT value. Scan browser output for private material and hosted fallbacks before opening it; use a fresh browser profile.

Per-run keys/passwords must be synthetic and newly generated by a supported pinned configuration; default local keys are not assumed unique. Verify role/signature/target provenance without printing keys. Only browser-safe local credentials reach browser code. Disable external Auth/OAuth/SMTP/SMS/hooks; capture mail inside the run. Do not call providers even to test a denial rule. Free consumer mode is not a network barrier or a cancellation of financial obligations.

For native services, host Node/test processes and browsers, require enforceable egress denial in addition to exact-target application guards. Reject redirects, WebSockets, TCP/TLS, subprocess bypass, host.docker.internal/gateway access and all other loopback services outside the approved manifest. Internal bridge alone does not cover host/browser traffic. A future controlled, owner-created local canary and offline policy cases may test denial without contacting providers or unrelated PostgreSQL. No broad host firewall/route change is implied; any host-wide impact requires separate approval.

Image acquisition is a distinct approved phase with explicit registry endpoints/digests and private authentication handling. Finish it before offline validation; runtime must fail on a missing image rather than silently pull or auto-update. Do not copy production credentials to authenticate registry or provider traffic. Docker Desktop's own external/background behavior and existing workloads also need pre-start containment; lab application guards cannot constrain them retroactively.

## 5. Detailed future sequence — not executed

Each stage has a hold point. Completing one does not authorize the next. No command in this section was run as part of Phase 0.3.

| Step | Proposed action | Required evidence and hold point |
| --- | --- | --- |
| S0. Freeze scope | Owner/reviewer selects existing-runtime or independent-runtime branch; assigns workload, security, recovery and execution owners. | Exact approvals in section 7. “Inspect Docker” alone never means start it. |
| S1. Refresh preflight | Re-read resource/port/exclusion/process/distribution state, verified local context metadata and installed tool fingerprints. | Confirm 127.0.0.1 candidate ports, no reuse of 5432/55416, no daemon/VM accidentally started, resource gate passed or a specific measured exception approved. Abort on drift. |
| S2. Review existing workloads | Review owner records, external dependencies, restart-state uncertainty, expected service health/ports and backup scope. | Owner signs the startup impact/containment decision before any Desktop launch. No promise that an after-start ps command prevents auto-resumption. |
| S3. Preserve recovery point | Perform only approved cold backup while runtime remains stopped; verify copied files and restoration ownership. | Private destination/retention and source/destination checksums; bind/owner data coverage declared. Any uncovered critical data keeps the gate closed. |
| S4. Adopt controls | If separately approved, apply exact resource/ingress/egress settings to their declared scope with rollback records. | No automatic WSL shutdown, policy disable or disk-root switch. Global impacts and any required lifecycle change are independently approved. Test control logic offline first. |
| S5. Start Desktop once | Only after explicit startup approval, launch the existing installed Desktop executable by verified absolute path, using normal operator workflow. Do not start Ubuntu or a second daemon. | Known local desktop-linux endpoint; no remote/default context fallback, unattended update/download, repair or repeated restart. If no healthy engine appears within the approved timeout, stop advancing and capture diagnostics. |
| S6. Inventory read-only | Query the now-running local engine, containers/images/volumes/networks and resource state with projected safe fields. Do not start, exec into, stop or update any inventoried workload. | Compare actual IDs/states/restart policies/bindings/mounts with expected owner records. Unexpected running workloads trigger the incident hold in section 6, not automatic cleanup. |
| S7. Measure engine baseline | Observe Windows/VM/container memory, CPU, disk, health and restart state without launching lab workloads. | Verify actual server Linux/version/driver/root directory/internal free space, effective limits and total demand including resumed workloads. Record runtime-only result; still no Supabase/network permission. |
| S8. Approve images/manifests | Resolve exact native service images/digests, dependencies, resource envelope, project ID and supported pinned CLI behavior. Obtain separate acquisition permission if needed. | No missing image auto-pull; no moving tags as acceptance evidence. Software acquisition and offline validation are distinct. |
| S9. Create fresh lab | Under separate authoring/filesystem approval, create the unique external directory, private ACLs, sanitized source snapshot and reviewed manifests/launchers. | No existing run/data/config adoption; verify absolute paths and exclusions. Original repository and old tooling root remain unchanged. |
| S10. Initialize config only | Run only the reviewed pinned CLI local initialization against the new explicit runtime workdir, then validate its configuration. | Initialization writes files and needs approval. No engine-resource start, SQL staging, seed, remote link/login/pull, management project ref or hosted operation. Review all generated defaults. |
| S11. Review effective deployment | Inspect the pinned service graph/launcher, intended network, volumes, bindings, limits, restart policy, credentials, disabled services and cache/image policy before first container. | If an option cannot be proven for CLI 3.2.0, review its installed help/source or a controlled deployment instead. Do not assume a start dry-run exists or bypass health checks. |
| S12. Create owned resources | Only with explicit resource-creation approval: fresh network/empty volumes and any approved pre-creation barrier. Record exact resource IDs and labels as they appear. | No foreign attachments/mounts, subnet clash or pre-existing data; no default-network escape. Lab restart policy should be no; any CLI-created different policy must be reviewed before start and reconciled only on owned lab resources under approval. |
| S13. Start empty native profile | Start only the approved R2/R3 graph using cached pinned images and the exact local project/workdir/context. | Native image/platform initialization writes are explicitly included in this startup approval. Empty STRIVA migration/seed inputs; no existing runner, shared schema pull or automatic STRIVA DDL. No app/users/test data yet. |
| S14. Verify containment/health | Immediately inspect only new-run resources and host listeners; confirm network Internal state, attachments, explicit loopback publication, configured limits, mounts and real service health. | If actual state differs, isolate/stop only identified lab resources under the preapproved stop plan. No temporary wildcard exposure accepted, no ignore-health-check. Record limitations of excluded components. |
| S15. Native platform acceptance | With separate test/data approval, acquire local credentials privately, confirm native Auth/PostgREST behavior and controlled local mail, and exercise offline/canary guard cases. | No provider or unrelated database probe. Native platform acceptance does not establish STRIVA schema/RLS correctness. |
| S16. Application schema/tests | Separately authorize the exact B1/I1–I6/S1/S2 artifact hashes/ledger/executor, synthetic fixtures and real-app/browser launchers. | Existing baseline/product/security approvals remain open. No SQL, integration initializer or app import merely because Docker is healthy. No application traffic against an intermediate unaccepted schema. |

### 5.1 Read-only post-start inventory specification

The later operator must pin every Docker invocation to the already verified desktop-linux **local named-pipe endpoint**. A context name alone is not sufficient if its metadata has changed. Queries should capture only these fields:

| Query family | Required projected fields | Handling |
| --- | --- | --- |
| version/info | Client/server versions, OSType, kernel, runtime/driver, CPUs, memory, DockerRootDir, counts and relevant daemon state. | Exclude proxy/authentication/registry values. Unknown or unhealthy server → no lab stage. |
| container list/inspect | Exact ID/name, image digest, state/health/restart count, created/started times, restart policy, selected project/service/run labels, effective port mappings, networks and mount identities/type/read-write flags. | Do not dump Config.Env, process arguments or full inspect JSON into a public report. Privately redact sensitive paths/labels. Do not exec inside unrelated containers. |
| volume list/inspect | Name/ID-equivalent identity, driver, known ownership labels, creation metadata and necessary mount ownership. | Never mount volumes merely to inspect contents. No raw driver options/credentials published. |
| network list/inspect | ID/name/driver/Internal, approved labels, IPAM subnets, attached container IDs and binding defaults. | Compare Docker and host/VPN routes; no connect/disconnect mutation. |
| image/storage | Immutable image identities/digests, counts, system df usage, internal capacity through approved read-only host/engine observations. | No image pull, save, load, build, deletion or prune. CLI disk usage is not filesystem free capacity. |
| resources | One-shot stats and timestamped host/VM measurements; limits from HostConfig, OOM/restarts and owner workload footprint. | No load generation at this inventory gate. Any additional measuring container needs its own creation approval. |

Read-only examples for the **later authorized inventory only** are docker --context desktop-linux version, docker --context desktop-linux ps -a with a safe format, image ls, volume ls, network ls, system df and stats --no-stream. Full inspect/status/log output may contain secrets: use a reviewed field projection and private evidence storage. A failed query is not an empty inventory. Any existing Swarm/Kubernetes/extension or scheduler control plane discovered is an additional owner review, not permission to manage it.

## 6. Stop, abort and recovery procedures — proposal only

### 6.1 Exact ownership rule

Before stopping anything, match the immutable creation manifest's local engine identity, resource ID, creation time, run/project labels, image and fresh mounts/network membership. Labels or a broad name prefix alone are insufficient. Refresh current state to catch replacement IDs or foreign attachments. If ownership is uncertain, stop the procedure and contact the owner; do not guess.

The stop authority must be granted when the lab is approved. It covers only enumerated lab container IDs and explicitly launched lab host-process IDs. It does not include Desktop/WSL shutdown, unrelated postgres processes, other projects, a shared network, existing volumes or global process termination.

### 6.2 Normal lab stop

1. Stop admission of new test traffic and cancel only this run's test/browser/backend processes after recording pending outcomes and private log locations. Preserve redacted evidence/correlation IDs; do not print keys or mail contents.
2. Revalidate the lab manifest and actual mounts/attachments. Capture health/resource/error metadata for the run. Do not open original databases.
3. Gracefully stop the approved lab ingress/workers, then its API/Auth/mail dependencies, and its own native DB container last according to the reviewed dependency graph. Use exact container IDs and an approved timeout. No broad name globs, all-project command or host postgres kill. This sequence does not stop the unrelated host PostgreSQL on 5432.
4. Verify those IDs are stopped and this run's publications are gone. Verify protected host listeners/other project state through read-only metadata. Preserve all volumes, VHDs, credentials/evidence for the approved retention period; no automatic data removal.
5. Leave Docker/WSL running if they are serving other work; quitting the entire engine needs a separate owner decision. Re-enable/revert any specifically approved temporary host control only after reviewing remaining workloads; do not silently restore a global policy while a lab component is still active.

Prefer explicit known container IDs to an unreviewed project-wide CLI stop. If a future Supabase stop is selected, verify pinned behavior and exact project/workdir first; do not use all-project or data-reset flags. Even a normally data-preserving stop can change container/resource state, so it is not part of the present read-only task.

### 6.3 Abort conditions and bounded response

| Trigger | Response within the proposed bounded authorization |
| --- | --- |
| Unknown workloads resume during Desktop start | Do not modify/stop them or create the lab. Capture safe IDs/state and notify the designated workload/incident owner. A global shutdown is not an automatic rollback. |
| Resource reserve lost, OOM, unhealthy/restarting lab service or severe I/O pressure | Stop advancing and gracefully stop only proven lab consumers in dependency order. Preserve data/logs. Do not raise budgets, suppress health errors or stop unrelated applications. |
| Wrong endpoint, missing/hosted config, foreign volume, wildcard publication or network escape | Do not introduce users/data. Stop only the implicated owned lab resources under the preapproved stop plan; retain evidence and revise configuration only with authorization. |
| Attempted external provider access | Fail the test/acceptance gate, preserve a redacted denial/correlation event and stop affected lab execution. Do not let a blocked request through for diagnosis. No charge, email, OAuth or hosted database call as a probe. |
| Startup fails before lab exists | Preserve bounded redacted diagnostics; no retry loop, auto-update/repair, factory reset, disk edit, resource cleanup or attempt to launch Ubuntu. Escalate the owner decision. |
| Uncertain resource identity or foreign attachment | Stop automation, not the foreign resource. Owner resolves ownership before another action. |
| Host becomes unsafe/unresponsive | Hand control to the owner/incident procedure. This runbook does not authorize a global process kill, forced WSL shutdown or unrelated database interruption. |

### 6.4 Recovery and retention

Default recovery from a failed lab attempt is **forward review with data preserved**. A new attempt gets a fresh run/data identity and separately approved creation; do not silently reuse partially initialized volumes, alter a migration ledger or reset original data. A known lab may be resumed only under a reviewed recovery plan proving its provenance and transaction state.

If the existing Desktop installation/data is damaged, preserve current and pre-start artifacts and obtain owner approval for restoration scope, affected unrelated writes and restore rehearsal. Do not overwrite docker_data.vhdx in place as routine test recovery. Byte-verified cold copies do not prove application consistency or undo external effects.

No prune, all-project cleanup, unregister, VHD compaction, factory reset, broad container stop/removal, volume deletion or network deletion is proposed as routine recovery. Later disposable resource deletion requires another exact-ID/retention approval; a network with foreign attachments must never be removed. Any later filesystem cleanup requires verified absolute paths beneath the intended run, no reparse escapes and native PowerShell LiteralPath operations. Backups remain outside the disposable cleanup scope.

## 7. Remaining blockers and exact approval boundaries

The following are **future approval requirements, not questions or approvals granted in this report**. An owner can authorize separate stages; no stage implies all subsequent stages.

| Gate | Present blocker | Exact future approval/artifact required |
| --- | --- | --- |
| A1 — workload/startup risk | Restart policies, previous running states, data owners and external effects unknown. | Select section 2.2 branch; name existing Desktop executable/context and incident owner; explicitly address possible unrelated resumption and pre-start prohibited-egress containment. If zero resumption is mandatory without evidence, select independent runtime instead. |
| A2 — preservation | No cold backup, full bind-mount coverage or restore rehearsal was performed here. | Exact source scope/destination/private ACL/retention/copy operation, checksum validation, recovery point and restoration owner. No permission to alter original disks or export unrelated data inferred. |
| A3 — resources | 5.093 GiB free versus earlier 8 GiB gate; aggregate startup/runtime demand and internal disk space unknown. | Owner-approved budget, profiling workload/reserve/abort thresholds and any explicitly scoped changes to WSL/Docker/container limits. A measured smaller-stage exception must name its limits and excluded claims. Global WSL impact/lifecycle changes need separate consent. |
| A4 — host/network controls | No demonstrated pre-start/post-start ingress/egress boundary covering existing engine and future host/browser/container traffic. | Concrete enforceable rule/launcher design, exact process/interface/scope and rollback, with unrelated-service impact review and controlled local/offline tests. No broad firewall modification implied. |
| A5 — one Desktop start + inventory | Engine held stopped; health/server/storage/inventory unknown. | Explicit one-time start under A1–A4, timeout and read-only field-projected inventory only. No new containers, networks, downloads, repairs or project startup. |
| A6 — software acquisition | Native service images/digests/cache availability not inventoried. | Named pinned image list/digests, dependency graph, source/registry allowlist, download budget and offline cache policy. Existing verified portable tools need no automatic reinstall. No live provider credentials/operations. |
| A7 — lab authoring/creation | Fresh runtime, source snapshot, launcher and manifests do not exist for this new run. | Exact external lab path/run ID, file allowlist/private ACLs, immutable source mapping and permitted new files. Separately name network/empty volumes/container IDs as created, ports/bindings, limits and stop authority. No existing project/config/data change. |
| A8 — empty native Supabase start | Pinned configuration/service graph and real containment/health unverified. | Review generated config and CLI behavior; approve only named fresh local services and built-in platform initialization writes. Empty STRIVA migrations/seed, no hosted link/provider calls, exact loopback endpoints, health and private-credential handling. |
| A9 — SQL/Auth/app acceptance | Baseline/product/security/executor and real-app test gates remain separate. | Exact approved SQL artifacts/checksums/order/ledger/transaction protocol, synthetic Auth/data scope, retained API/security assertions and per-run app/browser launcher. SQL authoring and SQL execution are distinct permissions; neither follows from this infrastructure report. |
| A10 — stop/recovery/deletion | No operational stop/restore/removal is authorized now. | Preapprove exact lab-only graceful-stop procedure at creation; any Desktop/WSL control, restoration or later deletion requires its own named scope and owner approval. Never affect unrelated PostgreSQL or historical Phase 16B data. |

[Phase 16D-1.2 product-contract decisions](PHASE-16D-1.2-PRODUCT-CONTRACT-DECISIONS.md) and earlier baseline/security reports remain independent authoring/execution gates. Free consumer access, preserved user UUIDs/data and financial history are unchanged. None of the controls above closes native RLS/Auth/PostgREST, provider or release findings merely because a process starts.

## 8. Current inspection and preservation record

Read-only work performed: the three requested reports and repository guidance; host RAM/CPU/drive/port/process/distribution inventory; nonsecret stored setting projection, startup entry names and Docker-named task names; existing binary/configuration fingerprints; VHD file metadata; public official documentation; repository fingerprint/status comparison. No configuration/environment value containing a secret was printed, no original environment file was sourced, and neither VHD was mounted or parsed as a filesystem.

| Protected nonsecret artifact | Current fingerprint matched earlier Phase 0.1 evidence |
| --- | --- |
| Docker settings-store.json | 375c29c0e4edeec96dc2710826e3d954131350670a8ae36bb271b35152bc7abc |
| User .docker/daemon.json | 27369c832f1be7d067b379f3236a203993e7bec45135e58829a9273c3209f53c |

Before creating this report, captured **1,206 existing file fingerprints** and **227 expanded Git status entries**, including all tracked/nonignored files, two environment files without printing contents/digests, 37 canonical SQL files, 13 supplemental SQL sources, 9 ignored SQL backups and 2 runners. Existing reports, evidence, source/configuration and prior uncommitted changes are inside the preserved set. Ignored dependency/build trees were not exhaustively content-hashed. The target report was checked absent and exclusively created; no existing report was overwritten.

Final independent document/filesystem/state verification is appended below. Host resource/process values are timestamped samples, not a promise that background Windows state stayed frozen. No database/data validation or recovery rehearsal is claimed.

## 9. Final decision

**Keep Docker and WSL stopped.** The detailed design is ready for review, but actual startup remains **NO-GO** pending the named workload-risk, preservation, resource and containment approvals. A smaller native profile is plausible for later measurement; no safe numerical reduced-stack minimum or guarantee is established.

The next narrowly reviewable action is owner review of A1–A4 and the proposed one-start/read-only-inventory scope, or selection of an independent runtime. It is not a request to start anything in this turn. No services, networks, volumes, containers, applications, PostgreSQL, Supabase, migrations or provider operations were started or executed. Stop after this report.

### Final preservation verification

| Check | Verified result |
| --- | --- |
| Existing repository/protected files | **1,206 / 1,206 SHA-256 fingerprints unchanged; zero missing files.** |
| Existing working-tree changes | All **227** original expanded Git status entries preserved without alteration. |
| Only repository addition | docs/reports/PHASE-16D-0.3-DOCKER-STARTUP-SAFETY.md. No prior report/source/configuration/environment/dependency/SQL/runner/backup edit. |
| Docker/WSL settings | Both captured Docker configuration hashes match; .wslconfig remains absent. |
| Runtime check, 19 November 2026 11:43:56 IST | Ubuntu and docker-desktop still Stopped/version 2; zero Desktop/backend/dockerd/vmmemWSL processes. |
| Protected PostgreSQL | Same PID 7300 still listens on host 5432 at IPv4/IPv6 wildcard addresses; no connection or service action performed. |
| Static report checks | All nine sections, 17 future stage rows and 10 approval rows present; local links resolve; no trailing whitespace or prohibited legacy AI name. No runtime/security test result inferred. |
| Prohibited operations | None: no service start/stop, Docker/WSL resource-setting change, software/image acquisition, network/container/volume creation, app/DB/Supabase launch, SQL/migration, hosted/provider operation, commit or push. |

**Final state: Docker and WSL remain stopped; startup is still NO-GO. Planning/report work is complete. Stop here.**
