# STRIVA V2 — Phase 16D-0.4: Independent runtime feasibility assessment

Date: 19 November 2026 (Asia/Calcutta). Scope: read-only assessment and this report only.

## 1. Final architectural recommendation

**Prefer a dedicated Linux runtime on a different, owner-approved nonproduction machine.** Use an already-owned suitable machine if one is available; otherwise evaluate a separately approved Linux VM on another host or an ephemeral private cloud VM. Availability, ownership, budget and access to such a machine are **not established**. No remote system or account was contacted.

**Local fallback:** a fresh Linux VM using the installed VirtualBox is plausible after memory headroom and hypervisor coexistence are verified. It need not start Docker Desktop or mount its VHDs. It is **not ready now**: only 4.548 GiB RAM is available, less than an eight-GiB guest before virtualization/test overhead.

Recommend an initial reduced-profile provisioning target of **4 vCPUs, 8 GiB RAM and 80 GiB SSD-backed capacity** on the selected Linux environment. This is a project planning estimate anchored to published guidance, not a measured reduced-stack minimum, a performance guarantee, verified capacity elsewhere or approval to provision. Section 4 separates these concepts.

A second context or project name pointing to the existing daemon does not provide independence. Another engine removes the Desktop startup dependency only when its process, data, socket and lifecycle are genuinely separate. It does **not** remove host RAM/CPU/disk consumption.

**Current execution verdict: NO-GO.** Only the assessment is complete; no startup, acquisition, configuration, connections or SQL is authorized.

## 2. Evidence, current capacity and uncertainty

Reviewed the four requested reports:

- [Phase 16D-0 — environment preparation](PHASE-16D-0-ENVIRONMENT-PREPARATION.md): proposed native services, ports and isolation, initial resource estimates.
- [Phase 16D-0.1 — tooling readiness](PHASE-16D-0.1-TOOLING-DOCKER-READINESS.md): verified portable tools, Docker disks and unresolved restart-policy risk.
- [Phase 16D-0.2 — Docker readiness](PHASE-16D-0.2-DOCKER-READINESS.md): stopped engine, host inventory and protected ports.
- [Phase 16D-0.3 — startup safety](PHASE-16D-0.3-DOCKER-STARTUP-SAFETY.md): pre-start containment, resource/backup gates, lab-only stop/recovery and separate approvals.

Fresh host observation: **19 November 2026, 13:24:59 IST**. Later read-only inspection confirmed hypervisor presence and installed VirtualBox metadata. Resource values fluctuate.

| Item | Verified fact | Interpretation |
| --- | --- | --- |
| OS | Windows 11 Home Single Language, version 10.0.26300. | WSL availability does not prove the full Hyper-V VM-management role is supported. |
| CPU | Core i5-12450HX; 8 cores, 12 logical processors. | Four guest vCPUs are plausible to evaluate; no load/headroom benchmark or dedicated-core guarantee. |
| Installed RAM | Two 8,589,934,592-byte modules: **16 GiB**. | Not available RAM. |
| OS-visible RAM | 16,478,072 KiB, approximately **15.715 GiB**. | Preserve Windows/unrelated workload footprint. |
| Available RAM | 4,768,944 KiB = **4.548 GiB**. | Below the earlier 8 GiB free-headroom gate and proposed guest allocation. |
| C: | 509,722,226,688 bytes total, approximately 474.716 GiB; **246,960,357,376 bytes available, approximately 230.00 GiB**. | New disk capacity plausible; snapshots/exports/host growth remain separate. |
| D: | Not returned by current drive inventory. | Do not reuse historical D: capacity as current evidence. |
| Docker/WSL | No Desktop/backend/dockerd/vmmemWSL process; Ubuntu and docker-desktop Stopped/version 2. | No daemon health/inventory/restart-policy proof. |
| VirtualBox | Registry: Oracle VirtualBox 7.2.6; executable version **7.2.6.172322**. No queried VirtualBoxVM/VBoxHeadless/VBoxSVC or other VM process returned. | Installation only; no manager/CLI launched, registered guests or successful operation inferred. |
| Hypervisor | HypervisorPresent=true. | Coexistence/performance must be tested later without disabling security. |
| Candidate ports | No TCP/UDP binding on 46310–46330. | Snapshot, not reservation. |
| Protected ports | TCP 5432 on 0.0.0.0/::, PID 7300; UDP 55416 on 127.0.0.1, PID 10720. | Preserve/exclude both; no connection/probe sent. |
| Docker disks | docker_data.vhdx: **5,446,303,744 bytes**; main/ext4.vhdx: **100,663,296 bytes**. | Metadata only; no mount, copy, content parsing or modification. |
| Settings | Docker settings-store/daemon.json fingerprints match prior evidence; .wslconfig absent. | No setting change. |

Original disk paths are C:\Users\priyanashu\AppData\Local\Docker\wsl\disk\docker_data.vhdx and C:\Users\priyanashu\AppData\Local\Docker\wsl\main\ext4.vhdx. Never adopt/attach them to a new runtime or infer workloads/counts from file lengths.

No other machine/cloud account, price quote, hypervisor boot, guest resource peak, image cache, running native services or database catalog was inspected. No secrets were printed/sourced. Public official documentation was read; no cloud control-plane, database, Supabase project or application-provider API was contacted.

## 3. Comparison matrix

Options overlap unless boundaries are explicit. **Option 2** means an additional daemon/user namespace or fresh Linux WSL environment on this hardware. A full independent VM proposed under option 2 inherits **option 3** costs. **Option 3** is a separate guest OS/disk/kernel on this laptop. **Option 4** moves the workload to other physical hardware, whether physical or virtual.

| Criterion | 1. Existing Desktop + containment | 2. Separate local engine | 3. Separate Linux/Windows VM here | 4. Other machine/cloud environment |
| --- | --- | --- | --- | --- |
| RAM/CPU | Native services plus Desktop/WSL and unknown resumed workloads; current free RAM inadequate. | Same host pays for services, daemon and WSL/network overhead; not a resource escape. | Linux target 8 GiB/4 vCPUs plus hypervisor/host overhead; Windows adds layers. Current headroom fails. | Target capacity must be verified/provisioned there. Laptop browser/tunnel still consumes local resources. |
| Storage | Fresh volumes still share the existing VHD/failure domain; internal quota/free space unknown. | Exclusive data/exec roots/socket/disk required; same C: physical capacity. | Fresh proposed 80-GiB Linux guest disk plus snapshots/exports; original VHDs never attached. | Fresh 80-GiB dedicated SSD/block capacity and retention policy; no original Docker disk involvement. |
| Network/provider isolation | Must contain existing startup effects before daemon start, then enforce lab/host/browser controls. | Engine namespaces/routes/firewall/socket and host/browser controls needed; another socket is not a firewall. | Guest firewall/internal bridge plus restricted management; no uncontrolled NAT/bridged NIC/host shares. | Private management/tunnels, loopback services and guest/container/browser egress denial; no public DB/API. |
| Risk to old Docker data/workloads | Highest direct dependency: existing VHD writes/automatic restarts may precede inventory. | Lower only if truly independent; shared kernel/WSL/privilege/settings and resource pressure remain. | Separate kernel/disk/lifecycle reduces coupling; host pressure, hypervisor changes and shared mounts remain risks. | Strongest separation when no data/credential mounts or original disk transfer; source-export/account risks replace local coupling. |
| Native compatibility | Installed Linux-container path plausible, untested. | Real pinned stack possible; rootless permissions/cgroups/network/volume/CLI behavior need proof. | Linux guest/direct Docker Engine is simpler. Windows guest needs extra virtualization/support checks. | Dedicated supported Linux x86-64 suitable in principle; generic cloud devcontainer must prove engine/storage/network control. |
| PostgreSQL/Auth/PostgREST | All possible only with genuine services, native roles/JWTs and accepted schema/grants/tests. | Same acceptance; plain PostgreSQL alone is insufficient. | Same; Linux Docker Engine needs no nested hypervisor merely for containers. Windows guest may need nested virtualization. | Same; tunnel access does not justify fake Auth/REST or an existing managed hosted project. |
| Setup complexity | Fewest acquisitions, greatest unresolved existing-workload containment burden. | High data-root/socket/privilege/network/lifecycle engineering. | Moderate/high guest, resources and compatibility work; VirtualBox installed but not certified working. | Owned suitable machine moderate; cloud adds provisioning/access/privacy/region/budget review. |
| Ongoing cost | Electricity, shared capacity, backups, license eligibility and operator time; no new rental does not mean free. | Duplicated storage, host capacity and daemon maintenance. | Electricity/disk/snapshots/OS or hypervisor rights; possible RAM upgrade. | Owned machine maintenance/opportunity cost; cloud compute, persistent disk/snapshots/IP/network/tax and administration. |
| Recovery/cleanup | Most coupled: whole-VHD restore may discard unrelated writes; exact lab IDs only. | Exact daemon/run/data identity; no global WSL shutdown/unregister or old Ubuntu reuse. | Owned VM/disk can be stopped/exported/restored under approval; snapshots need consistency/storage policy. | Exact host/project IDs aid teardown; retained disks/backups still cost. Shared/borrowed machines need lab-only operations. |
| Present feasibility | **NO-GO:** resource/risk/containment gates open. | **Not presently justified:** added uncertainty, no proven lean budget. | **Conditional fallback:** installation exists; capacity/compatibility approval absent. | **Preferred direction, availability unverified:** identify actual host/region/budget first. |

### 3.1 Option-specific findings

**Existing Desktop:** Phase 0.3 risk/backup/containment gates remain if selected. AutoStart=false is not a container restart guarantee. A later project/network cannot prevent earlier startup effects. Do not start it to discover whether it is empty, repoint its data root, factory-reset it or modify unrelated policies.

**Independent engine:** a new context pointing at desktop-linux or Docker-in-Docker hosted by that Desktop still depends on the original runtime; reject both as independence solutions. A real additional daemon needs separate data/exec roots, socket, PID/configuration and networking. Docker calls multiple daemons on one host experimental and identifies networking-rule conflicts. This is avoidable complexity for the first accepted baseline. [Docker multiple-daemon guidance](https://docs.docker.com/reference/cli/dockerd/#run-multiple-daemons)

Rootless mode reduces daemon privilege but not kernel/resource sharing. Its resource controls require suitable cgroup/systemd/controller support; flags can be ignored if prerequisites are absent. Native service permissions and enforcement must be demonstrated. [Rootless resource controls](https://docs.docker.com/engine/security/rootless/tips/#limiting-resources)

Fresh WSL can avoid Desktop's disk but shares the WSL control/resource domain; .wslconfig applies globally across WSL2 distributions. Existing Ubuntu is not disposable. Do not install into it or change/shutdown shared WSL to obtain an independent-looking engine. [Microsoft WSL scope](https://learn.microsoft.com/en-us/windows/wsl/wsl-config)

**Local VM:** prefer a minimal Linux guest/direct Docker Engine, fresh disk and no raw disks, shared folders, clipboard/drag-and-drop or Desktop socket. Oracle documents possible VirtualBox performance degradation with a running Windows hypervisor. This host reports one; no coexistence test occurred. Do not disable VBS/Memory Integrity/WSL/Windows virtualization features to make it work. If safe coexistence is unavailable, choose other hardware. [VirtualBox 7.2 hypervisor guidance](https://docs.oracle.com/en/virtualization/virtualbox/7.2/user/AdvancedTopics.html)

Windows Home does not support the standard Hyper-V role described for Pro/Enterprise. WSL availability does not change the edition rule; no OS upgrade or unsupported workaround is proposed. [Microsoft Hyper-V requirements](https://learn.microsoft.com/en-us/windows-server/virtualization/hyper-v/get-started/Install-Hyper-V#check-requirements-for-windows)

A Windows guest adds OS memory/licensing/patching and a Linux backend/nested-virtualization check. STRIVA's database contract does not require Windows in the guest, so it is the least attractive local VM profile here.

**Other machine/cloud:** first identify an owner-approved nonproduction Linux host with sufficient exclusive capacity; do not assume a spare is available. A fresh guest on other hardware works if its resources/storage are reserved. Otherwise consider a private ephemeral cloud Linux VM with explicit access/spend/source-transfer approval. Reject a generic devcontainer that injects organization secrets, auto-publishes ports or cannot enforce egress. No existing managed Supabase/hosted database is substituted.

## 4. Resource budget: measurements, vendor guidance and estimates

### 4.1 Minimum practical provisioning target

Supabase CLI recommends at least **7 GB RAM for all services** and permits exclusions. It does not publish a measured minimum for this exact reduced STRIVA graph/host. [CLI startup guidance](https://supabase.com/docs/reference/cli/supabase-start)

The separate self-hosted Docker guide lists **4 GB RAM/two cores/40 GB SSD minimum**, and **8 GB+/four cores+/80 GB+ SSD recommended**. These are deployment guidance, not proof that a Windows guest plus the reduced pinned CLI stack fits into 4.548 GiB available host RAM. [Self-hosted requirements](https://supabase.com/docs/guides/self-hosting/docker#system-requirements)

**Recommended minimum practical planning allocation: 8 GiB RAM, 4 vCPUs and 80 GiB SSD-backed disk for the dedicated Linux environment.** It is an estimated provisioning target anchored to that guidance, not the empirical lowest working allocation. vCPUs need not be dedicated physical cores; GB and GiB differ. Measure the exact pinned graph/workload before calling any allocation safe.

| Profile | Planning allocation | Scope/status |
| --- | --- | --- |
| P0: reduced native core | **8 GiB RAM, 4 vCPUs, 80 GiB SSD capacity** in Linux, including its OS/engine. | First target for genuine PostgreSQL, gateway, native Auth, PostgREST and local mail. Browser/heavy builds/two-backend load are not proven to fit. No per-service minimum or hard 6/2-GiB split invented. |
| P1: colocated acceptance | **16 GiB RAM, 4 vCPUs initially, 100 GiB SSD capacity** on other adequately sized hardware/guest. | Estimate if browser/builds/two backend instances are colocated. Not this laptop's available capacity, not mandatory for P0; concurrency/CPU/storage require profiling. |
| Experimental lean | Earlier six-GiB/four-processor candidate only under separately approved profiling. | Not accepted baseline or certified minimum; exceeds current free RAM before overhead. |
| DB only | No unmeasured safe allocation asserted. | Later PostgreSQL profiling possible, but not full Auth/PostgREST validation or justification for fake platform objects. |

P0 retains native PostgreSQL, GoTrue/Auth, PostgREST, gateway and captured mail. Exclude optional Studio/postgres-meta only if pinned dependencies permit, and unused Realtime, Storage/imgproxy, Edge Runtime, analytics/vector and pooler. Excluded functionality remains unvalidated. Never remove Auth/PostgREST or suppress health checks to fit RAM.

Use a supported Supabase PostgreSQL major compatible with the design's PostgreSQL 15+ features. The earlier major-17 proposal still needs an exact image/digest choice. Published guidance may cover a different release/profile; verify actual pinned CLI 3.2.0 service/dependency behavior.

### 4.2 Same-host capacity equation

Current F = **4.548 GiB available RAM**. An eight-GiB guest is short by **3.452 GiB before hypervisor, host tests or reserve**. The six-GiB experiment is short by approximately **1.452 GiB** before those extras. Dynamic memory, swap, sparse disks and independent engine names are not additional unused physical RAM.

For a local VM require:

**F ≥ required guest peak/allocation + incremental hypervisor overhead + host browser/backend/test peak + unrelated-workload growth allowance + agreed safety reserve.**

Do not count the already running Windows baseline twice. Do not count advertised remote RAM as local free RAM. The older eight-GiB *host-free* gate alone cannot guarantee an eight-GiB guest plus overhead. No numerical overhead/reserve is invented. No application or service was stopped to free resources.

A WSL engine may have lower overhead than a full guest, but its OS/daemon/container peak still consumes this laptop and is unknown. A Windows guest adds layers. CPU/storage contention remains on shared hardware even with separate disks.

### 4.3 Storage and snapshot budget

C: has approximately **230.00 GiB free**. A new 80-GiB disk becoming fully allocated would leave approximately **150.00 GiB** before snapshots/exports/logs/host growth. This arithmetic is not a reservation, proof of internal Docker free space or complete backup plan. Budget dynamically growing disks for growth, not initial file size.

Record OS/images/data/WAL/log/build/backup footprints and retain an agreed free-space floor. The prior 50-GiB free-space target must be checked after OS/image acquisition; an 80-GiB nominal disk does not ensure it. Add approved capacity if needed; never prune existing data. Multiple full-size copies may exhaust C:. D: is not currently verified as an alternative.

Off-host 80/100-GiB targets must be measured or provisioned **there**; no external disk capacity was inspected. Backing up existing Desktop can be prudent separately, but is not a prerequisite for an independent off-host runtime that never starts, mounts or changes it. Do not carry the original engine's startup-inventory blocker into a genuinely independent path unnecessarily.

### 4.4 Evidence required to accept sizing

After separate setup/start approval, profile cold start, idle, native signup/local mail, SQL/RPC persistence, representative concurrency and browser/tool-loop peaks. Capture host/guest available and committed RAM, paging, VM/container residency/limits/OOM, CPU, health/restarts and disk/WAL/log growth. Container accounting and VM residency differ.

Agree reserve/abort thresholds before tests. OOM, restart loops, unhealthy services, persistent pressure or lost reserve block progression. Do not silently raise limits, stop unrelated workloads, weaken native correctness or derive a safe minimum from idle startup. The exact empirical minimum and production sizing remain unknown.

## 5. Recommended isolation architecture

### 5.1 Preferred independent Linux topology

Proposed, **not created**:

`Fresh laptop browser / restricted management client → authenticated private channel → dedicated Linux host/guest → loopback publications → fresh internal Docker network → native PostgreSQL + Auth + PostgREST + gateway + captured mail`

Keep original Desktop, Ubuntu, VHDs, PostgreSQL, source tree and Phase 16B cluster untouched. Prefer dedicated nonproduction hardware or a fresh guest elsewhere; a sibling container on a production daemon is not the recommended boundary.

Generate a unique future run ID such as striva16d04-<date>-<random-suffix>, fresh run root, empty volumes and independent socket/storage/lifecycle. Record host/guest identity, image/tool versions/digests, project ID, resource IDs/labels/mounts, ports, budgets and approvals. Labels alone do not prove ownership before stopping/deleting.

Phase 0.1 Windows portable binaries are not Linux binaries. A Linux environment requires separately authorized verification/acquisition of compatible pinned Linux CLI/Node tools and images. No executable/image was acquired or installed here.

### 5.2 Private access, binding and egress

Publish only on the **execution host's 127.0.0.1**, using reviewed ports within 46310–46330. No public/LAN wildcard database/API. If off-host, a later explicitly approved authenticated tunnel may map selected laptop loopback ports to execution-host loopback ports. Freeze origins/forwarding/Auth issuer/callback configuration so the browser still exercises real native Auth. No tunnel or database connection was opened now.

Host/client ports **5432 and 55416 remain excluded**, TCP and UDP. Container-internal ordinary numbering never authorizes contacting/publishing the unrelated host service. No broad allow-localhost, host-gateway shortcut, old volume or raw Docker socket.

An internal bridge is one layer, not comprehensive provider isolation. Require guest/container egress denial and host/browser exact-target guards, no extra external network, and no secrets. Host-only VM networking can reach host services; NAT normally allows outbound traffic. Neither proves provider/host-database denial. Prohibit unreviewed bridged/default NAT paths, host.docker.internal/gateway access, shared credentials/folders and clipboard transfer. Permit only a precise reviewed management exception.

Cloud also requires blocked production networks and metadata/instance-credential endpoints, no production-capable attached identity, no public Supabase ports or automatic IDE forwarding, and no implicit organization-secret injection. Provisioning is a separate control-plane permission, not application-provider authorization. Registry/package acquisition needs a bounded window/allowlist, followed by offline validation. Test denial using offline cases/owned canaries, never providers or port 5432.

### 5.3 Source and data preservation

A future approved source snapshot must allowlist the actual modified/untracked STRIVA implementation, rather than silently omitting it with a HEAD-only archive. Exclude root/backend .env, .npmrc, .git/credential caches, provider/service/management secrets, backups, existing databases/browser profiles and old generated bundles. Source export to another host/region needs explicit confidentiality/access approval; none occurred.

Use synthetic Auth identities and fresh per-run local keys/passwords. No real user/financial/Auth export, cloned Docker disk, production schema connection, hosted Supabase fallback, real OAuth/SMTP/SMS, Groq/Razorpay/wearable request or external email. Preserve billing structures for later synthetic tests without importing financial records. Keep local secrets private and give browser code only approved public local credentials.

Use clean child environments and a sanitized app copy without either environment file. Exact-target guards must precede imports/client creation. The prior dotenv/hosted fallback/Vite/server-bind risks remain unfixed; another machine does not fix them automatically. Guard assets, redirects, WebSockets and subprocess/network paths. Positive AI tests use deterministic AIProvider fixtures/domain tools, not external calls.

## 6. Native validation capability

All four choices can in principle run the **same genuine pinned native stack** on a supported Linux runtime. Runtime location alone proves no schema/security correctness. Later acceptance requires:

- Actual Supabase PostgreSQL/Auth roles and real GoTrue-issued verified JWTs, with no substitute Auth tables, fake roles or compatibility REST server.
- Reviewed native signup trigger, function owners/search paths/default ACLs/grants/RLS and UUID-preserving repair.
- Real PostgREST cache/relationships/RPC arguments/defaults/composite/numeric/error behavior and direct JWT denials.
- Consumer/org/deactivation/cross-user isolation, workout/water invariants and service-only quota concurrency.
- Local captured confirmation/recovery mail with external providers disabled. No claimed real payment/Google/AI-provider/email-delivery success.

Start only a separately authorized empty native platform, with no STRIVA migrations/automatic seed. Built-in platform initialization writes are included only in that later startup approval. SQL authoring/execution, synthetic fixtures and real app/browser tests remain separate [product-contract gates](PHASE-16D-1.2-PRODUCT-CONTRACT-DECISIONS.md). Do not redirect old Phase 16B compatibility initializers to it or equate engine startup with acceptance.

## 7. Ongoing cost and trade-offs

No chosen vendor/region/instance/term, current quote, spare-machine ownership or spending authority exists in the supplied evidence. No monthly price, free-tier eligibility, credits or license entitlement is fabricated. No provider account was accessed.

| Option | Costs requiring review |
| --- | --- |
| Existing Desktop | Electricity/shared capacity, private cold backup/restore planning, applicable license eligibility and operator time. No new rental does not mean free. |
| Separate local engine | Duplicated images/storage, host capacity/electricity and Linux/daemon/isolation maintenance. |
| Local VM | Disk/snapshots/backups, electricity, OS/hypervisor rights/support and possible RAM upgrade. Installed VirtualBox may avoid acquisition; optional extension/license terms not assessed. |
| Other owned machine | Availability/opportunity cost, electricity, patching, storage/admin time; purchase separate if necessary. No rental only if owned capacity is established. |
| Cloud/devbox | Compute hours, persistent disks/snapshots/backups/IP/network/taxes/admin. Stopping compute can leave other billable resources. |

Later quote formula: **compute-hours × instance rate + disk-capacity-months × disk rate + retained snapshot/storage/IP/network/tax charges**. Usage example only: 8 hours/day × 20 days = 160 compute hours, versus roughly 730 for continuous monthly use. No monetary rate is assumed. Require a current regional quote, total budget cap/owner, expiry/idle policy, retained-resource inventory and alerts before purchase; a billing alert is not necessarily a hard spending limit.

Off-host isolation exchanges local workload risk for source/access/cost administration. A local VM avoids new hosting but retains RAM/hypervisor constraints. Rootless/second-daemon options reduce some disk coupling while adding configuration uncertainty. Select actual owned capacity and total risk, not an installed binary alone.

## 8. Required approvals and decision path

These are future gates, not requests to execute them now.

| Gate | Exact decision/artifact required | Boundary |
| --- | --- | --- |
| R1: architecture/ownership | Identify an actual dedicated nonproduction host or choose local Linux-VM fallback, with exclusive runtime/data scope. | No assumed spare/account, old guest/daemon/volume adoption. Desktop stays stopped for independent paths. |
| R2: capacity | Measure selected host resources; adopt P0 or a measured revised graph, reserve/abort policy. | Current 4.548 GiB free fails proposed local budget. No unrelated process stop, RAM upgrade or shared WSL setting change inferred. |
| R3: hypervisor/software | Local VM: supported coexistence and exact guest/tool image approval. Other Linux host: approved runtime/CLI/image acquisition/checksums. | No BIOS/VBS/Windows feature change, installation, download or VM creation here. No Windows upgrade required merely to evaluate installed VirtualBox. |
| R4: source/privacy | Exact snapshot allowlist, destination/region/owner/access/retention and secret scan. | No original .env, user/financial records, Docker VHD or credentials transferred. |
| R5: access/isolation | Private management/loopback/tunnel/egress manifest, generated per-run key handling and controlled denial tests. | No production/hosted Supabase/provider target; cloud management separately scoped if chosen, not blanket remote-database permission. |
| R6: spend | If paid resources needed: current quote/region/budget/cost owner/expiry and persistent-resource/backup policy. | No purchase, cloud login/provisioning/billing API call or assumed free tier. |
| R7: creation/start | Fresh run/path/guest/engine/disk/network/volume/container manifest, pinned images, limits and lab-only stop authority. | Resource creation and empty native platform start require explicit approval; no automatic STRIVA DDL. |
| R8: SQL/tests | Approved authoring/execution hashes/order/transaction/ledger/security manifest, synthetic Auth/data and real app/browser scope. | Healthy infrastructure does not authorize SQL, old test initializers or production migration. |
| R9: recovery/retention | Owned-resource stop/export/restore/delete scope, recovery point, private evidence retention and cloud expiry handling. | No global prune/unregister, existing VM/engine reset, whole-VHD rollback or unrelated PostgreSQL stop. |

Option 1 additionally requires the complete Phase 0.3 pre-start workload-risk/backup/containment decision before Desktop launch. Independent off-host selection removes that specific startup blocker because the original engine is not involved; it does not waive the new environment's approvals. Local WSL needs separate shared-resource/daemon-ownership review.

## 9. Final recommendation and next reviewable step

1. **First choice:** identify a dedicated nonproduction Linux machine or guest on other hardware; verify it, then prepare an exact P0 resource/isolation manifest. No such host is presently certified available.
2. **If absent:** compare a private ephemeral Linux cloud VM with the owner's budget/privacy constraints. Obtain infrastructure/access/source-transfer approval before any provisioning or remote service connection. If the restriction forbids even a new isolated remote DB target, cloud is excluded until that exact boundary changes.
3. **Local fallback:** fresh Linux VM through installed VirtualBox only after RAM headroom and safe hypervisor coexistence are proven. Do not start now or disable host security to make it work.
4. **Do not default to:** existing Desktop, another context on it, Docker-in-Docker on it, or an experimental shared-host rootful second daemon. These retain startup risk or add avoidable uncertainty.

P0 is the recommended minimum practical **planning allocation**, not a demonstrated reduced-stack minimum. Storage/socket/credential/lifecycle separation is necessary for genuine independence. Different hardware is the strongest route around this laptop's limited VM headroom, while still requiring source/network/cost controls.

**Assessment complete; runtime execution remains NO-GO.** No Docker/WSL/VM/PostgreSQL/Supabase/application startup, container/network/volume creation, software acquisition, database/provider connection, configuration change, migration, commit or push occurred. Stop after this report.

## 10. Preservation and verification

Before creating this report, captured **1,207 existing file fingerprints** and **228 expanded Git status entries**. Includes tracked/nonignored files, both environment files without printing values/digests, 37 canonical migrations, 13 supplemental SQL files, 9 ignored backup artifacts, 2 runners and prior reports/evidence. Ignored dependency/build trees were not exhaustively hashed. Confirmed target absence and created it exclusively; no existing report overwritten.

Host inspection read capacity/installed-application/process/listener metadata, VHD file sizes and opaque Docker configuration fingerprints. No VHD contents or registered VM configuration was inspected, no VM-management executable launched, and no existing source/config/environment/data file edited. Public documentation was consulted for cited requirements/compatibility; no software/image download, provider account or API operation.

Final independent filesystem/document/state verification follows. Resource readings are timestamped samples, not a frozen-system or successful-native-validation claim.

### Final preservation verification

| Check | Verified result |
| --- | --- |
| Existing captured files | **1,207 / 1,207 SHA-256 fingerprints unchanged; zero missing files.** |
| Original working tree | All **228** expanded pre-existing Git status entries retained without alteration. |
| Only repository addition | docs/reports/PHASE-16D-0.4-INDEPENDENT-RUNTIME-FEASIBILITY.md. No prior report/source/config/environment/dependency/migration/runner/backup edits. |
| Host configuration | Both Docker configuration fingerprints unchanged; .wslconfig remains absent. |
| Final runtime check, 19 November 2026 13:37:46 IST | Ubuntu and docker-desktop Stopped/version 2; zero queried Docker/WSL-VM and VirtualBox/other VM-manager/VM processes. No VM executable launched. |
| Unrelated PostgreSQL | PID 7300 still listens on host 5432 at IPv4/IPv6 wildcard addresses; no database connection or service operation occurred. Port 55416 remains excluded. |
| Document checks | All four options, nine requested comparison criteria, ten sections and nine approval gates covered; local links resolve; no trailing whitespace or prohibited legacy AI name. |
| Acceptance boundary | No native runtime, resource-load, network, database, Auth, PostgREST or provider test performed. Static checks do not certify readiness. |

**Final recommendation: select a genuinely independent Linux environment on other suitable nonproduction hardware if available; retain a local Linux VM only as a capacity/compatibility-gated fallback. Runtime execution remains NO-GO. Stop here.**
