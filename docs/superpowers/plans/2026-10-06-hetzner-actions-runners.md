# Hetzner Actions Runners Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Run the monorepo's Actions workloads on automatically removed Hetzner workers with no GitHub-hosted minutes after activation.

**Architecture:** A restricted Python controller on lpst-kuma polls queued jobs and creates one JIT runner per VM. Separate build/control pools reserve CI capacity. Persistent ownership state and actual provider inventory drive cleanup independently of workflow success.

**Tech Stack:** Python 3.12 standard library, GitHub REST/JIT runners, Hetzner Cloud API, Ubuntu 24.04, systemd, Docker, Vitest 5/YAML workflow contracts.

**Spec:** `docs/superpowers/specs/2026-10-06-hetzner-actions-runners-design.md`

## Global Constraints

- Repository: `Le-Petit-Saint-Thomas/lepetitsaintthomas`, private; Kuma: `lpst-kuma`, protected server 168645401.
- Pools: `lpst-build` CX33/max 2/lifetime 90 minutes; `lpst-control` CX23/max 1/lifetime 45 minutes; startup/idle timeout 15 minutes. Explicit operator selection can use same-size CPX32/CPX22 when CX capacity is unavailable, after checking the price; no automatic type fallback or increased limits.
- Never execute workflow code, expose a Docker socket, or give the controller sudo on Kuma.
- Preserve every deployment gate, trigger, protected resource and existing runtime identity.
- No long-lived tokens in worker user data, logs, Git, PRs or process arguments.
- Runner lock: 2.337.0, Linux/x64 SHA-256 `70920811a4f8ad4328818682bca5c6469c1c942fab52448868071d0063816613`, checked against GitHub release metadata.
- Use Node 24 for workspace verification. No new production Python dependency.
- The owner explicitly requested planning and execution; execute inline without repeating design/plan approval prompts. Independent whole-branch review is required.

## Review Focus

- Lost server-create responses must not create duplicate workers or destroy a runner still bootstrapping.
- API outages and pagination must never turn partial inventory into permission to delete or overspend.
- A canceled or stalled job must leave no billable VM/IP after its bounded lifetime, including controller restart.
- Main CI must retain build capacity while deploy gates wait for it.
- Operator installation must preserve monitoring and refuse symlink/unsafe credential inputs.

---

### Task 1: Validated configuration and disposable worker bootstrap

**Files:** Create `deploy/github-runners/config.py`, `worker.py`, `runner-lock.json`, `config.example.json`, `test_worker.py`.

**Interfaces:** Produces `load_config(path) -> dict`, `validate_config(config) -> dict`, and `render_worker(jit_config: str, lock: dict, lifetime_seconds: int) -> str`; the bootstrap is cloud-init with base64 file contents.

- [x] **Step 1:** Write tests for private/validated credential files, fixed repository/pools, rejected malformed lock/JIT inputs, native dependency setup, checksum verification, writable tool cache, single-job JIT startup and shutdown. Assert no supplied controller/cloud secret reaches the rendered worker.
- [x] **Step 2:** Run `python3 -B -m unittest discover -s deploy/github-runners -p 'test_worker.py' -v`. Expected: failures identifying the missing configuration/renderer.
- [x] **Step 3:** Implement strict configuration validation, root/dedicated-user private-file loading, pinned runner lock and cloud-init renderer. Install only reviewed dependencies; no SSH keys, private network or controller credentials.
- [x] **Step 4:** Repeat the test command. Expected: all tests pass; extract rendered shell and run `bash -n` in the test.
- [x] **Step 5:** Commit `feat(ci): add isolated Hetzner worker bootstrap`.

### Task 2: Restart-safe controller and bounded provider lifecycle

**Files:** Create `deploy/github-runners/api.py`, `controller.py`, `test_controller.py`, `test_api.py`.

**Interfaces:** Consumes Task 1 renderer/config. Produces `Api.request(method, path, body=None) -> dict|list`, `Api.pages(path, key) -> list`, `Controller.tick() -> None`, and a CLI `controller.py CONFIG [--once|--drain|--check]`. Tests inject API peers, a clock and a temporary state path.

- [x] **Step 1:** Write behavior tests with synthetic provider peers: queued label matching, separate capacity, actual runner reservations, cancellation/poweroff/lifetime cleanup, protected/unowned server rejection, verified IP auto-delete, pagination, failed deletes, restart adoption, lost create responses, stale JIT and credentials absent from worker data. Assert `max(build)=2` and `max(control)=1` independently.
- [x] **Step 2:** Run `python3 -B -m unittest discover -s deploy/github-runners -p 'test_*.py' -v`. Expected: lifecycle/API assertions fail because those components are missing.
- [x] **Step 3:** Implement authenticated bounded HTTPS requests without automatic POST retries or secret error bodies. Persist reservations atomically before mutations; read all inventories before decisions, reconcile cleanup first, then allocate only the deficit for each pool. Bound all worker lifetimes and retry cleanup through actual ownership checks.
- [x] **Step 4:** Repeat the test command. Expected: all pass, including an HTTP fixture exercising the real transport rather than only fake request methods.
- [x] **Step 5:** Commit `feat(ci): reconcile ephemeral runner lifecycle on Hetzner`.

### Task 3: Restricted service installation and operator runbook

**Files:** Create `deploy/github-runners/install.sh`, `lpst-runner-controller.service`, `test_install.py`, `README.md`; modify `docs/operations/kuma-monitoring.md` with the authoritative pointer.

**Interfaces:** Consumes controller CLI. Produces `install.sh CONFIG_FILE` (root, trusted staged files, no implicit enable); installed runtime `/usr/local/lib/lpst-runners`, private configuration `/etc/lpst-runners/config.json`, private state `/var/lib/lpst-runners`.

- [x] **Step 1:** Write tests for service isolation, modes/account groups, trusted source/configuration checks, `bash -n`, and absence of Kuma/Caddy/Docker restart commands. Include refusal of symlink and world-readable inputs.
- [x] **Step 2:** Run the Python suite. Expected: installer/service requirements fail before implementation.
- [x] **Step 3:** Implement bounded idempotent installation under its own lock. Preserve existing service state and keep first installation disabled until preflight succeeds. Document credential permissions/rotation, resource caps, health, draining, incident cleanup and rollback.
- [x] **Step 4:** Run suite and `systemd-analyze verify` on the target Ubuntu host without installing the unit. Expected: all local checks pass and unit validation succeeds.
- [x] **Step 5:** Commit `feat(ci): install restricted runner controller service`.

### Task 4: Workflow routing, end-to-end qualification and review

**Files:** Modify all `.github/workflows/*.yml` runner selectors/timeouts, `infra/package.json`, `package.json`, `README.md`, `AGENTS.md`; create `.github/workflows/runners.test.mjs` and `runner-smoke.yml`.

**Interfaces:** Consumes pool labels and controller test command. Produces `LPST_RUNNERS_ENABLED` routing switch and `pnpm test:runners`. Includes runner contracts in the existing unconditional `infra:test:workflows` gate.

- [x] **Step 1:** Write YAML contracts asserting both modes, exact pool mapping, bounded timeouts, no controller-host routing, unchanged deploy gates, credential-free smoke and unconditional controller tests. Run the contracts through `pnpm --filter @lpst/infra test:workflows`. Expected: new routing contracts fail.
- [x] **Step 2:** Implement selectors with hosted fallback until activation, build/control timeouts, smoke job and verification wiring. Update the health summary to distinguish self-hosted execution and the billing model. Preserve current behavior otherwise.
- [x] **Step 3:** Run `pnpm test:runners`, `pnpm test:tooling`, `pnpm --filter @lpst/infra test:workflows`, infra typechecking/tests and `pnpm check`. Expected: all pass; verify no Graft-generated AGENTS/opencode changes or lockfile drift.
- [x] **Step 4:** Commit `feat(ci): route Actions workloads through disposable Hetzner pools`.
- [x] **Step 5:** Obtain the authorized scoped GitHub credential, transfer credentials through verified SSH/private stdin, preflight provider permissions/capacity and install the service. Record baseline/after monitoring identity and seven fresh UP checks. Expected: no monitoring restarts; controller healthy and idle with no worker cost. If capacity is unavailable, retain drain mode and defer routing/qualification.
- [ ] **Step 6:** Push only the feature branch, open/attach a draft PR, enable routing and dispatch an existing lightweight workflow on that branch. Observe the actual self-hosted job, VM creation and deletion, primary-IP removal and GitHub runner removal. Run CI on the feature branch as appropriate. Expected: completed successful workload and zero owned residual resources. Mark this step incomplete if any required credential/capacity is unavailable.
- [x] **Step 7:** Request fresh whole-branch review using Superpowers requesting-code-review; fix important findings with failing regression tests followed by the full relevant suites. Update this plan with exact execution evidence. Expected: no unresolved important findings. Leave main merge for the owner.

## Execution evidence

- Tasks 1–3 are committed as `578c62b`, `1a5ff0a`, and `a6f2886`; their tests were observed failing before implementation and passing afterward.
- Node 24 verification: 27 Python lifecycle/bootstrap/transport tests, 40 workflow contracts, five tooling tests, 74 infra mock tests and 113 Linux deployment tests passed. Monitoring verification passed two static/runtime tests, seven Docker integration tests and nineteen Linux tests. Infra typechecking and root lint/format passed. No lockfile or generated Graft wiring changed.
- Target preflight on 2026-10-06: Kuma container `630720dfd988` retained its 2026-10-04 start time; seven fresh UP checks, Caddy/Docker active, 3111 MiB available and 30 GiB free. Scoped GitHub/provider read-only preflight passed. Worker capacity was available in `fsn1`; the operator configuration selects it.
- The mandatory fresh branch review completed before service installation to catch lifecycle faults before provisioning billable workers. The reviewed controller is now installed and running idle in drain mode; live job qualification remains pending capacity.

- Fresh whole-branch review found four Important issues plus a credential-rotation lock conflict, regraded Important. The single fix pass installs/verifies GitHub CLI, exercises the real gate API in Audit/smoke, decouples conclusive cloud cleanup from GitHub, persists observed startup before treating off as completion, verifies source/credential directory ancestry, and makes access preflight lock-free. All fixes were reproduced RED→GREEN: 36 Python tests, 41 YAML contracts and 116 Linux deployment tests pass; root lint/format passes. No unresolved Important findings or deferred minors remain.
- Capacity changed before activation: the live provider inventory reports CX23/CX33 unavailable in every EU location. Bounded, explicit CPX32/CPX22 selection was added after two failing regressions; all 38 Python tests and root lint/format pass. CX defaults and all concurrency/lifetime limits remain unchanged. The owner chose to wait for cheaper CX capacity; the installed configuration remains CX33/CX23 in `fsn1`.
- Live installation on 2026-10-06: private inputs transferred through pinned SSH/stdin; root-private staging removed. The installed runtime/unit hashes match committed source. Controller UID 996 has only its own group, all process capabilities are zero, no-new-privileges is active, and the 256 MiB/20% CPU/32-task limits are applied. Config/token files are controller-owned 0400, state is 0700. Access preflight also passed while the active service held the reconciliation lock.
- Monitoring before installation at 14:17:46Z and after at 14:20:44Z retained container `630720dfd988` and start `2026-10-04T14:58:32Z`. Caddy/Docker remained active; all seven checks were UP with the newest samples at most 32 seconds old after installation. Original server, Primary IP and firewall IDs are unchanged. No worker VMs, extra IPs, firewalls or GitHub registrations exist.
- `LPST_RUNNERS_ENABLED` remains unset and `/var/lib/lpst-runners/drain` is present. The controller is active and healthy with zero reservations. Hourly heartbeat `wait-for-cheap-hetzner-cx-runners` checks EU CX capacity quietly, resumes the authorized live qualification only at the reviewed CX rates, and leaves main merging for the owner. The scoped GitHub token expires 2026-11-05.
- Feature branch pushed and [draft PR #57](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/pull/57) created/attached. GitHub reports it mergeable against the updated main branch. Live Audit/CI and worker/IP/JIT cleanup remain unqualified; Task 4 Step 6 stays incomplete while waiting for the owner's selected CX capacity.

## Execution decisions

- Review before live installation catches faults before workers become billable; the cost is activation delay.
- Complete cloud inventory permits conclusive owned shutdown/expiry cleanup before GitHub reads; the cost is terminating a worker once shutdown or its advertised lifetime is conclusive.
- Actual capacity, boot, firewall, job and VM/IP/registration removal remain mandatory live gates; treating fixtures as live evidence could cause broken activation or residual charges.
- Guaranteed deletion during controller-host or Hetzner API downtime is impossible here; resources remain billable until recovery.
- A separate CI-only Hetzner project is deferred in favor of the owner-authorized `lpst` context and strict ownership/cap checks; compromise of that project-wide credential could affect production resources.
