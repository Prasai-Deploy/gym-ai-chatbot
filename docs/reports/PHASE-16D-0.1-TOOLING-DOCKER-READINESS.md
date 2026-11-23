# STRIVA V2 - Phase 16D-0.1: Tooling setup and Docker readiness

Date: 19 November 2026 (Asia/Calcutta).

## 1. Decision

**Portable tools: GO / complete. Docker engine readiness and native-environment startup: NO-GO.** The requested portable versions were downloaded, verified before extraction and executed successfully for version checks. Docker was not started.

Stage 2 could not exclude automatic restart of unrelated existing workloads. The existing Docker data disk is approximately 5.07 GiB, but its contents and per-container restart policies are not available from the inspected offline configuration. After that finding, the user explicitly selected **“Keep Docker stopped and finish the readiness report.”** Stage 3 was therefore not performed. Available host memory also remains below the preparation report's proposed 8 GiB free-headroom gate.

This follows [Phase 16D-0](PHASE-16D-0-ENVIRONMENT-PREPARATION.md). Its migration, application-launcher and network-isolation prerequisites remain unresolved; portable tool installation does not satisfy them.

## 2. New isolated lab

Run ID: `striva16d-20261119-046d7e5b6f3c`.

Absolute lab root:

```text
C:\Users\priyanashu\Downloads\STRIVA_NATIVE_VALIDATION\striva16d-20261119-046d7e5b6f3c
```

Created fresh `downloads`, `tools`, `manifests`, `evidence` and `private` directories. The private directory's inherited ACL was removed and access granted to the current Windows identity and SYSTEM. No existing lab directory was reused. No application source, `.env`, credentials, database files or browser profile was copied. No `runtime`, Supabase project, Supabase configuration or migration staging directory was created.

The original system Node/npm installation, repository dependencies/lockfiles and global PATH were not modified. Portable tools were invoked by absolute path. CLI telemetry was disabled in the version-check process; the npm update notifier was disabled. No npm install or repository script was run.

## 3. Download and checksum verification

Downloaded the two pinned Windows x64 archives and their official checksum documents. Each archive's SHA-256 matched **both** the corresponding downloaded checksum entry and the independently reviewed pinned hash from Phase 16D-0. Verification completed before extraction. Archive paths were checked for root escapes, absolute paths, alternate-stream syntax, symlinks and overwriting existing tool content.

| Archive | Size in bytes | Official and actual SHA-256 | Result |
| --- | --- | --- | --- |
| `supabase_3.2.0_windows_amd64.zip` | 65,364,655 | `1ca731039b1537ee4cceb9ea757ebcccee109f5eddc39228001a853c1fbe8122` | Match; one safe entry extracted |
| `node-v24.22.3-win-x64.zip` | 37,762,649 | `e612af99f626ab415ea225af6bce5c971feb448cb5cae250bb1c3fa50c5f7d9f` | Match; 2,459 safe entries extracted |

Official sources: [Supabase 3.2.0 assets](https://github.com/supabase/cli/releases/expanded_assets/v3.2.0), [Supabase checksum document](https://github.com/supabase/cli/releases/download/v3.2.0/checksums.txt), [Node 24.22.3 release/checksums](https://nodejs.org/en/blog/release/v24.22.3), [Node checksum document](https://nodejs.org/dist/v24.22.3/SHASUMS256.txt). These checks establish content matching the published SHA-256 records; no separate PGP/Authenticode validation is claimed.

Files retained under `downloads` include both archives, `supabase-3.2.0-checksums.txt` and `node-24.22.3-SHASUMS256.txt`.

## 4. Executable paths and actual versions

Paths below are relative to the absolute lab root above.

| Tool | Path | Executed check | Observed output |
| --- | --- | --- | --- |
| Supabase CLI | `tools\supabase-3.2.0\supabase.exe` | Absolute executable with `--version` | **3.2.0** |
| Node.js | `tools\node-v24.22.3-win-x64\node.exe` | Absolute executable with `--version` | **v24.22.3** |
| Bundled npm | `tools\node-v24.22.3-win-x64\node_modules\npm\bin\npm-cli.js` | Invoked with the portable Node executable and `--version` | **11.19.1** |
| Existing system Node | `C:\Program Files\nodejs\node.exe` | Existing PATH resolution and `--version` | **v25.6.0**, unchanged |
| Existing system npm | Existing `npm.cmd` resolution | `--version` | **11.8.0**, unchanged |

The resulting versions were explicitly compared with the requested versions. No Supabase command other than its version check was executed.

Extracted binary fingerprints for future integrity checks:

| File | SHA-256 |
| --- | --- |
| Portable `supabase.exe` | `cd69db4cee6810f22da035e506f449a0d4fba1ecc952b29eb57ff6db994037bb` |
| Portable `node.exe` | `86fc4785327db5f5c7558dc6156c543b433c313e813a222e088086222ab4afa6` |

`manifests/tool-files-sha256.json` also records executable sizes and the bundled npm CLI fingerprint. These are local extracted-file hashes, distinct from the officially verified archive hashes.

## 5. Docker preflight and startup decision

| Item | Finding |
| --- | --- |
| Installation | Existing per-user Docker Desktop **4.93.0.240920**, at `C:\Users\priyanashu\AppData\Local\Programs\DockerDesktop` |
| Docker client | `resources\bin\docker.exe --version`: **29.8.1**, build `4a63305` |
| Compose plugin | Same absolute CLI with `compose version`: **v5.5.1** |
| Intended context | **desktop-linux** |
| Context endpoint | **npipe:////./pipe/dockerDesktopLinuxEngine**; local Windows named pipe |
| Context inspection boundary | Context metadata was inspected without contacting the engine. No remote context was selected. No relevant `DOCKER_HOST`/context/TLS override names were present in the inspected command environment. |
| Desktop/backend processes | No Docker Desktop or `com.docker.backend` process observed |
| WSL state | `Ubuntu` and `docker-desktop` both **Stopped**, WSL version 2 |
| Supporting Windows services | `WslService` and `vmcompute` running; this does not establish a running Docker Linux engine |
| Desktop startup preference | `%APPDATA%\Docker\settings-store.json` has **AutoStart=false** |
| Windows login startup | A Docker Desktop entry exists under the user's Windows Run key. Its presence alone does not establish whether Windows will execute it at login; no startup entry was changed. |
| Scheduled startup | No Docker-named scheduled task returned in the inspected task listing; other external workload managers were not exhaustively audited |
| Existing data disk | `%LOCALAPPDATA%\Docker\wsl\disk\docker_data.vhdx`: **5,446,303,744 bytes** (about 5.07 GiB file length) |
| Existing system disk | `%LOCALAPPDATA%\Docker\wsl\main\ext4.vhdx`: **100,663,296 bytes** (96 MiB file length) |
| Workload inventory/restart policies | **Unknown**. Neither disk was mounted, parsed as a filesystem, modified or attached. No container/volume/network inventory was obtained through a daemon. Disk size is not proof that containers exist or that none can restart. |

Desktop login startup preferences and individual container restart policies are separate controls. In particular, existing `always` policies can restart containers when the daemon starts; `AutoStart=false` does not disable them. The offline settings do not prove those policies are absent. [Docker restart-policy behavior](https://docs.docker.com/engine/containers/start-containers-automatically/)

The user was informed of this uncertainty and selected keeping Docker stopped. There was no approval to accept possible unrelated restarts. No Docker Desktop launch, daemon request, WSL distribution start, configuration change or automatic repair was attempted. No claim is made that Docker failed to start: **startup was deliberately not attempted**.

### Engine health and limits

| Stage 3 check | Status |
| --- | --- |
| Local context identity | Metadata verified; intended Linux-engine pipe is local |
| Client/server connectivity | **Not tested**; no server response obtained |
| Actual engine OS type | **Not tested**; context name does not prove an active Linux engine |
| Docker server version / health | **Unknown / unverified**, held stopped |
| Compose version | Client/plugin version verified above; engine integration untested |
| Effective CPU/memory limits | **Unknown**. No explicit CPU/memory limit fields were found in the inspected stored settings, and `C:\Users\priyanashu\.wslconfig` does not exist. Defaults/effective runtime limits were not inferred. |
| Docker disk quota / internal free capacity | **Unknown**; VHDX file length and host free space do not establish its maximum size or filesystem free capacity |

The inspected `%USERPROFILE%\.docker\daemon.json` contains no matching explicit restart/resource-limit settings. Its other values were not printed. No resource limits, WSL settings, Windows features, BIOS settings or software versions were changed.

## 6. Memory, storage and port readings

Final recorded snapshot: **19 November 2026, 00:47:54 Asia/Calcutta** (18 November 2026, 19:17:54 UTC). Values fluctuate with other applications.

| Resource | Final reading | Gate assessment |
| --- | --- | --- |
| Host visible RAM | **15.71 GiB** | Same overall host capacity as Phase 16D-0 |
| Host free RAM | **4.35 GiB**, approximately 3.96-4.35 GiB observed during this phase | **Fails** the preparation plan's proposed **8 GiB free-headroom** gate. No applications/processes were stopped to free it. |
| C: available | **235.02 GiB** | Passes proposed **50 GiB host-space** gate |
| D: available | **914.52 GiB** | Available alternative; no disk/data move performed |
| Docker internal free space/quota | Not available without further approved runtime inspection | Cannot certify the runtime-space gate |

All **21 TCP ports 46310-46330** had **no observed listening sockets** in repeated read-only inventory. IPv4 and IPv6 TCP exclusions listed **50000-50059**, outside the proposed range. No port was bound or reserved; check again before any future startup. UDP availability was not tested or claimed.

Existing PostgreSQL continued listening on **0.0.0.0:5432**, PID **7464**, and was left untouched. It was not connected to, queried, stopped or repurposed.

## 7. Evidence and preservation

Within the new lab:

- `manifests/lab.json`: fresh run identity and portable-tool-only scope.
- `manifests/verified-downloads.json`: archive byte sizes, official/pinned/actual hashes and match results.
- `manifests/tool-versions.json`: actual absolute executable paths and version output.
- `manifests/tool-files-sha256.json`: extracted executable/npm CLI fingerprints.
- `evidence/docker-preflight.json`: sanitized startup/context/resource observations and the user's keep-stopped decision.
- `evidence/resources-ports.json`: timestamped host capacity, proposed-port inventory and TCP exclusions.

Docker configuration byte fingerprints remained unchanged after tool setup:

| File | SHA-256 before and after |
| --- | --- |
| `%APPDATA%\Docker\settings-store.json` | `375c29c0e4edeec96dc2710826e3d954131350670a8ae36bb271b35152bc7abc` |
| `%USERPROFILE%\.docker\daemon.json` | `27369c832f1be7d067b379f3236a203993e7bec45135e58829a9273c3209f53c` |

No existing source, configuration, environment file, dependency, lockfile, migration or prior evidence was edited. No credentials were copied or printed. Only public software downloads/release metadata were fetched; no real email, Google, Groq, Razorpay or shared Supabase operation occurred. No container, volume, network or Supabase project was created. No existing process/resource was stopped or removed. No Hostinger/DNS change, commit or push occurred.

Repository preservation verification: **1,191/1,191 baseline files unchanged, zero missing files; this report is the only repository addition.** Both `.env` files, all 37 canonical migrations and all prior reports/evidence remain unchanged. The report has no trailing whitespace, and the CRLF-aware existing tracked diff check passed. Final inspection found no Docker Desktop/backend process and no Supabase project beneath the new lab.

## 8. Next-phase gate

**GO:** reuse these verified portable tools by absolute path for subsequently authorized preparation.

**NO-GO:** Docker readiness certification, native Supabase startup, migration application and application validation.

To reconsider Docker readiness, obtain a separate owner decision about the existing workload restart uncertainty and explicit Docker-start approval, provide sufficient agreed memory headroom, and then perform the restricted Stage 3 checks. The user's current keep-stopped decision remains in force. If a separate runtime is preferred later, propose it without modifying the existing Docker/WSL installation. Do not automatically repair, upgrade, reset, change restart policies or delete any data to achieve readiness.

Even a later healthy Docker engine would not authorize creating containers/networks or starting Supabase: those remain separate phases, together with the Phase 16D-0 isolation-launcher, unique-key, baseline-reconciliation and migration-review gates. **This phase stops with this report.**
