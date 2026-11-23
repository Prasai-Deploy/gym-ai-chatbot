# STRIVA V2 — Phase 16D-0.2: Docker environment readiness

Date: 19 November 2026 (Asia/Calcutta). Host observations: approximately 11:21–11:24 IST. Scope: read-only diagnostics; this report is the only new repository file.

## 1. System environment summary

**Final verdict: NOT READY for isolated PostgreSQL/native Supabase validation at this checkpoint.** Docker Desktop, Docker CLI, Compose and WSL2 are installed. The selected Docker engine is stopped, both WSL distributions are stopped, available host RAM is below the earlier local preparation gate, and runtime isolation/storage/workload checks cannot be completed while the engine is stopped. Nothing was started to obtain further evidence.

| Item | Verified observation |
| --- | --- |
| Operating system | Microsoft Windows 11 Home Single Language, 64-bit; CIM version 10.0.26300/build 26300. WSL reports Windows version 10.0.26300.9974. |
| Docker Desktop installation | Product version 4.93.0.240920 at C:\Users\priyanashu\AppData\Local\Programs\DockerDesktop. |
| Docker CLI | 29.8.1, build 4a63305; available on PATH in the host execution context. |
| Docker Compose | v5.5.1. |
| WSL | Installed WSL package 2.7.8.0; default distribution Ubuntu, default distribution version 2. |
| Docker/WSL runtime | Docker Desktop/backend/dockerd/vmmemWSL processes absent at the checks; Ubuntu and docker-desktop both Stopped. WslService and vmcompute are Running, which does not mean a Linux Docker engine is running. |
| Repository | C:\Users\priyanashu\Downloads\CHATBOT_PROJECT. No application/test/SQL module was imported or executed. |

Initial restricted-session queries could not see Docker on PATH or its installation path and returned E_ACCESSDENIED for WSL/CIM/port queries. The authorized read-only checks were retried with host access and succeeded. Those initial restrictions are **not** evidence of a broken WSL installation or missing Docker. No configuration or service operation was used to fix them.

Evidence labels in this report: **verified** means an actual successful read-only host observation; **unavailable** means the required daemon/drive/runtime evidence could not be obtained; **capability** means the installed CLI exposes an option, not that a test container demonstrated it; **recommendation** means future work requiring its own authorization.

## 2. Docker CLI and Engine status

The following existing executable was invoked by absolute path, without altering PATH or selecting a different context:

`C:\Users\priyanashu\AppData\Local\Programs\DockerDesktop\resources\bin\docker.exe`

| Requested command | Observed result |
| --- | --- |
| docker --version | Docker version 29.8.1, build 4a63305. |
| docker compose version | Docker Compose version v5.5.1. |
| docker context ls | default → npipe:////./pipe/docker_engine; desktop-linux is selected → npipe:////./pipe/dockerDesktopLinuxEngine. No context error column entry returned. |
| docker info | Exit 1. Client version 29.8.1 and context desktop-linux were returned; connection to the Docker Desktop Linux-engine named pipe failed because the pipe was not found. No server information returned. |

The selected context is a **local Windows named pipe**, not a hosted Docker endpoint. No DOCKER_HOST, DOCKER_CONTEXT, DOCKER_TLS_VERIFY or DOCKER_CERT_PATH override names were present in the host diagnostic environment. Only presence/absence of those names was inspected; their values were not printed. The current context was not modified.

Docker info output was captured and filtered to relevant nonsecret diagnostic fields. Proxy, registry/authentication and arbitrary settings values were not displayed.

| Engine attribute | Current evidence |
| --- | --- |
| Engine running/stopped | **Stopped/unavailable**, supported by missing local engine pipe, absent Desktop/backend/daemon processes and stopped docker-desktop WSL distribution. No start attempt. |
| Server version | Unavailable. The CLI version is not a server-version measurement. |
| Runtime/containerd/runc versions | Unavailable; do not infer them from Docker Desktop or client versions. |
| Actual server OS/kernel | Unavailable. desktop-linux is the selected target, not proof of a currently running Linux server. |
| Engine CPUs and memory | Unavailable; host CPU/RAM readings are not the engine's allocation. |
| Storage driver | Unavailable; neither overlay2 nor a containerd snapshotter is asserted. |
| Docker Root Dir inside engine | Unavailable. Host VHD file locations in section 6 are not this server field. |
| Internal disk usage/free capacity | Unavailable; docker system df was not run after the daemon was confirmed unavailable. Host file lengths do not substitute for it. |

Container/image count queries were also attempted:

| Read-only query | Result |
| --- | --- |
| docker ps -a --format {{.ID}} | Exit 1, same missing Linux-engine pipe. **Container count unknown**, including running/stopped/restart-policy inventory. |
| docker image ls --quiet --no-trunc | Exit 1, same missing pipe. **Image count unknown**, not zero. |

The stopped daemon was left stopped. No image pull, container creation/start/stop, volume/network mutation, prune or cleanup occurred.

## 3. WSL2 status

| Command | Exit/result |
| --- | --- |
| wsl --status | Exit 0: Default Distribution Ubuntu; Default Version 2. |
| wsl --list --verbose | Exit 0: Ubuntu (default), Stopped, version 2; docker-desktop, Stopped, version 2. |
| wsl --version | Exit 0: WSL 2.7.8.0; installed kernel 6.18.33.1-1; WSLg 1.0.73.2; MSRDC 1.2.6676; Direct3D 1.611.1-81528511; DXCore 10.0.26100.1-240331-1435.ge-release. |

Docker Desktop's WSL2 backend distribution is registered. This verifies installation presence, **not** a successful runtime boot or per-Ubuntu Docker socket integration. No explicit WSL-integration/resource setting was returned by the selected nonsecret stored-settings checks, so Ubuntu integration enablement remains unverified. Absent settings do not mean disabled settings.

Only Ubuntu and docker-desktop were enumerated. No additional distribution or error was returned by the successful host queries. No docker-desktop-data distribution was listed; this alone is not evidence of damage, and the host Docker data VHD exists. Distribution contents and health were not inspected by starting a shell. The kernel version above is the installed package reading, not a running Docker kernel measurement.

WSL/CIM initially returned access denied within the restricted session; host-access retries resolved the diagnostic access limitation. No WSL start, terminate, shutdown, unregister, update or installation was attempted.

## 4. CPU, RAM and disk availability

These are point-in-time host observations and fluctuate with unrelated workloads.

| Resource | Verified reading | Assessment |
| --- | --- | --- |
| CPU | 12th Gen Intel Core i5-12450HX; 8 cores, 12 logical processors; CIM MaxClockSpeed 2400 MHz. | Host CPU inventory available; Docker allocation/performance not measured. |
| Installed RAM | Two 8,589,934,592-byte modules: **16.00 GiB** installed. Reported module speed 5600, configured 4800. | Physical module inventory, not available memory. |
| OS-visible RAM | 16,478,072 KiB = **15.715 GiB**. | Reserved hardware/system memory explains that this can differ from installed capacity. |
| Available physical RAM | 4,870,892 KiB = **4.645 GiB**, approximately 4.65 GiB. | Below the previous STRIVA preparation plan's proposed 8 GiB free-headroom gate. That is a local planning gate, not an asserted official Supabase minimum. No workloads were stopped to free RAM. |
| C: capacity | 509,722,226,688 bytes = **474.716 GiB**, NTFS/fixed. | Existing Docker data files are on C:. |
| C: free/available | CIM 247,511,670,784 bytes = **230.513 GiB**; a subsequent DriveInfo reading was 247,505,891,328 bytes, approximately 230.51 GiB. | Above the earlier plan's 50 GiB host-free-space gate. This does not prove Docker internal filesystem headroom. |
| D: | Not returned by Win32_LogicalDisk or DriveInfo; host filesystem PSDrive inventory contained C only. | **Unavailable/not currently visible** in this execution context. No current capacity/free-space figure can be supplied. Do not reuse an earlier report's D: figure as current evidence. No drive was attached or remapped. |
| Hypervisor | Win32_ComputerSystem.HypervisorPresent=true. | A hypervisor is present. |
| CPU virtualization flags | CIM returned VirtualizationFirmwareEnabled=false and SecondLevelAddressTranslationExtensions=false. | Record these as reported; under a hypervisor, they are insufficient to conclude BIOS virtualization is disabled. Do not change firmware/Windows features based on these flags alone. WSL2 registration is separately verified. |

C:\Users\priyanashu\.wslconfig does not exist. Selected Docker stored settings did not supply explicit CPU/memory/disk-limit fields. Effective VM limits therefore remain unknown; no defaults or safe CPU/RAM budget are guessed. No settings were written.

## 5. Port conflict report

Inspected TCP LISTEN sockets and UDP endpoints using host Get-NetTCPConnection/Get-NetUDPEndpoint, then inspected owning process names only. No socket connection, bind test, PostgreSQL protocol request or SQL was issued.

| Port(s) | TCP observation | UDP observation | Disposition |
| --- | --- | --- | --- |
| 46310–46330 inclusive | No listeners observed on any of the 21 requested ports. | No bindings observed on any of the 21 requested ports. | Candidate lab range only. This snapshot is not a reservation or proof that a future bind succeeds. |
| 5432 | LISTEN on 0.0.0.0 and ::, PID 7300, process postgres. | No matching binding observed. | Unrelated PostgreSQL identified exactly as warned. **Do not connect, stop, modify, reuse or restart it.** Its wildcard listeners were observed, not altered. |
| 55416 | No TCP listener observed. | Bound on 127.0.0.1, PID 10720, process svchost. | **Excluded regardless of protocol availability** by the user's instruction. Do not use it for the new lab or interact with the owning service. |

Read-only netsh excluded-port-range checks returned **50000–50059** as an administered exclusion for IPv4/IPv6 TCP and UDP. It does not overlap 46310–46330. No requested candidate port was shown as excluded in those readings. Other processes or system reservations can still change later.

The previous Phase 16B database directory was not opened, mounted, initialized or reused. A later lab must have a fresh, explicit data path and a port manifest entirely distinct from 5432 and 55416. No existing listener or process was interrupted.

## 6. Docker storage and network readiness

### Storage observations

Only host file metadata was read; VHD files were not mounted, opened as filesystems, copied or modified.

| Host artifact | Verified observation |
| --- | --- |
| C:\Users\priyanashu\AppData\Local\Docker\wsl\disk\docker_data.vhdx | Exists, 5,446,303,744-byte file length = approximately **5.072 GiB**. |
| C:\Users\priyanashu\AppData\Local\Docker\wsl\main\ext4.vhdx | Exists, 100,663,296-byte file length = **96 MiB**. |
| Docker settings-store.json | Exists; selected nonsecret AutoStart setting is false. |
| User .docker\daemon.json | Exists; no selected explicit data-root/default-runtime/resource/network-limit setting was returned. Other values were not printed. |

VHD file length is not allocated disk usage, maximum disk size, internal free space, an image count or proof that there are no unrelated workloads. Container restart policies, cached images, volumes, networks and existing subnet overlap cannot be inventoried through the stopped daemon. **AutoStart=false does not prove existing containers will stay stopped if the daemon is later started.** A later startup plan must address that uncertainty without deleting or changing unrelated workloads.

### Isolation capabilities versus validation

Read-only `docker network create --help` and `docker run --help` both exited 0. These were **help requests only**; they created no network/container and made no daemon startup request. They demonstrate installed CLI support for a bridge driver, --internal, --label, --subnet, --network, --publish, --cpus, --memory, --memory-swap, --pids-limit and related options.

| STRIVA requirement | What can be established now | What remains unverified |
| --- | --- | --- |
| Dedicated isolated network | CLI exposes a separate bridge network and --internal option. A uniquely named/labelled network is a feasible design. | Actual network creation, driver health, subnet collision, native Supabase service discovery and effective egress. No network created. |
| Host access only through 127.0.0.1 | CLI exposes explicit --publish mappings. Future mappings must include the loopback host address for every published service and use only reviewed ports. | No running container demonstrated a loopback-only listener. All Supabase service exposures, IPv6 behavior and forwarded/host-network paths require inspection later. Never use automatic publish-all or infer isolation from a local URL. |
| Resource limits | Installed CLI supports CPU, memory/swap and process limits; existing settings can be configured in a later authorized phase. | Effective WSL/Docker VM allocation, enforcement and a complete-stack memory measurement. No limits configured. |
| Docker storage readiness | Existing data disk files and substantial C: free space verified. | Docker Root Dir, storage driver, internal quota/free capacity, image/container/volume usage. Engine is stopped. |
| Existing workload safety | Desktop auto-start preference is false; engine and distros remain stopped. | Per-container restart policies and other startup mechanisms. No guarantee about future engine-start effects. |

No blanket assertion that native Supabase can run on an internal-only network is made. Its complete service graph, required local routes, Auth callbacks/mail capture and any externally fetched resources must be reviewed against a deny-egress design. No test object was created merely to demonstrate a capability.

## 7. STRIVA isolation risks

### Credentials and hosted-target exclusion

No secret or environment-variable value was requested, displayed or used for a connection. Presence of the root/backend .env files was checked, but their values were not inspected. Opaque content hashing for preservation did not print their contents or digests.

Source-only checks identified these concrete launch risks without displaying keys or hosted URLs:

- src/lib/supabase.ts contains a hosted Supabase literal fallback and environment-dependent URL/key selection. Omitting configuration is therefore **not** proof of a local-only browser target.
- backend/src/config/env.ts calls dotenv.config and refers explicitly to backend/.env. Inheriting the usual working directory/configuration could load shared settings.
- vite.config.ts uses loadEnv and a define block, and references a provider-key environment name. A future isolated build must inspect the exact exposed-variable/define allowlist and assets; no current secret exposure is asserted from a name match alone.
- Both repository .env files exist; no native Supabase config.toml exists at either checked repository Supabase path. No new config was created.

**Recommended later launcher boundary:** a fresh external lab/run identity; minimal environment allowlist rather than inherited production/provider variables; synthetic local Auth identities/keys; explicit loopback Supabase/database origins with rejection of hosted fallbacks; no repository .env load, credential directory mount or shared database directory. Client bundles must exclude service credentials/provider keys. These controls are feasible design requirements, **not currently demonstrated or implemented**. No launcher or source/configuration file was modified.

### External provider traffic

A dedicated bridge and loopback-published ports alone do **not** prove outbound traffic is blocked. Internal-network routing is one control; host processes, browsers, another attached network, proxies and host access paths also require enforcement. All Windows firewall profiles were enabled in the read-only query, but no effective lab-specific deny-egress rule or provider-blocking test was demonstrated. The reported outbound-action enum was not taken as proof of a deny policy.

For a later authorized test environment, require independently enforced container and host/browser egress denial, with local-only allowed endpoints and deterministic provider substitutes. Review Supabase Auth settings to avoid external SMTP/OAuth/providers; keep payment/AI/wearable calls blocked even if a source path still exists. Denial tests must not send a real request to a provider. A child process or library must not bypass a JavaScript-only network guard. No firewall rule, network policy, provider setting, credential or request was changed here.

The all-users-free consumer mode and disabled payment enforcement do not disable every retained B2B/provider endpoint or cancel recurring obligations. Those unrelated operational decisions remain outside this diagnostic.

## 8. Blockers and recommendations

| Priority | Verified blocker or uncertainty | Recommended next action — not performed |
| --- | --- | --- |
| Required before runtime validation | Docker Engine stopped; Docker server health/version/limits/storage cannot be measured. | Keep it stopped under this instruction. A separate startup authorization must identify workload-restart risk and the exact intended local context. |
| Required for workload safety | Existing data disk present, restart policies/workload inventory unknown. | Review an approved non-destructive startup/inventory plan before accepting possible unrelated automatic restarts. No prune, reset, replacement VHD or unregister operation. |
| Resource gate | Approximately 4.65 GiB free RAM versus the prior local 8 GiB planning gate; 16 GiB installed. | Owner can later reduce unrelated memory pressure or approve a measured smaller test plan. Do not allocate an assumed safe full-stack budget or stop applications automatically. |
| Resource visibility | D: not currently visible. | Confirm the intended drive/session if D: storage is desired. C: currently has space; do not move Docker data automatically. |
| Isolation gate | Host fallback/dotenv launch paths and no demonstrated deny-egress launcher. | Review a local-only, secret-excluding launch/build/network manifest, then separately authorize enforcement and its local tests. |
| Native validation gate | No runtime network, loopback bind, resource-limit, native Auth/PostgREST or Supabase check performed. | After explicit setup/start approval, inspect effective state and run bounded native tests. This report is not that approval. |
| Port safety | 5432 occupied by unrelated PostgreSQL; 55416 occupied on UDP and explicitly prohibited. | Permanently exclude both from this lab. Recheck/reserve the chosen 46310–46330 subset immediately before any future authorized setup. |
| Database design gate | Prior Phase 16D design/decision reports still distinguish bounded authoring from a complete accepted baseline. | Resolve the named baseline/security/executor approvals separately. Docker installation alone does not approve SQL authoring/application. |

No reinstall, update, image download, WSL change or BIOS change is recommended as a factually required repair from the current evidence. The installed tooling is discoverable and version commands work; the immediate engine state is deliberately stopped.

## 9. Final verdict and preservation

**NOT READY.** The machine has the installed building blocks and a currently unoccupied candidate port range, but this checkpoint does not establish a running/healthy engine, sufficient agreed free memory, safe existing-workload restart behavior or enforced lab isolation. It should not be labelled READY WITH CONDITIONS for actual native validation while these execution and isolation prerequisites remain unmet.

The report target was checked absent before diagnostics and again before creation; creation uses an exclusive new-file operation, preventing overwrite if it appears concurrently. Captured 1,205 existing tracked/nonignored/selected protected-file SHA-256 fingerprints and the original Git path/status list before creating it. Protected files include all 37 canonical SQL migrations, 13 supplemental SQL files, 9 ignored backup SQL artifacts, 2 migration runners and both environment files. Existing report contents are included in that preservation set. Ignored dependency trees are not exhaustively hashed.

Final verification results are recorded below after comparing the original files/status list. Process/WSL/daemon observations describe their sample times; background Windows resource values can naturally change during a diagnostic. No claim of a frozen whole-system state or database validation is made.

| Final preservation/state check | Verified result |
| --- | --- |
| Pre-existing captured files | **1,205 / 1,205 unchanged by SHA-256; zero missing.** |
| Original working-tree entries | All **226** expanded Git status entries retained without changes. |
| Repository additions | Only docs/reports/PHASE-16D-0.2-DOCKER-READINESS.md. No existing project file edited. |
| Document checks | All nine requested sections present; no trailing whitespace. |
| Final runtime check, 19 November 2026 11:27:41 IST | Ubuntu and docker-desktop still Stopped/version 2; zero Docker Desktop/backend/dockerd/vmmemWSL processes. |
| Unrelated PostgreSQL | PID 7300 still present; no database connection or service operation occurred. |
| Prohibited operations | None: no install/update/download, service/container/network/volume startup or mutation, SQL/migration, hosted/provider/database connection, configuration/environment change, deletion, commit or push. |

**Final verdict remains NOT READY. Diagnostic and report complete; stop here. No Supabase initialization or service startup is authorized or performed.**
