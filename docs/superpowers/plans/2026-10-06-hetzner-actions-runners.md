# Hetzner Actions Runners Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Run the monorepo's Actions workloads on automatically removed Hetzner workers with no GitHub-hosted minutes after activation.

**Architecture:** A restricted Python controller on lpst-kuma polls queued jobs and creates one JIT runner per VM. Separate build/control pools reserve CI capacity. Persistent ownership state and actual provider inventory drive cleanup independently of workflow success.

**Tech Stack:** Python 3.12 standard library, GitHub REST/JIT runners, Hetzner Cloud API, Ubuntu 24.04, systemd, Docker, Vitest 5/YAML workflow contracts.

**Spec:** `docs/superpowers/specs/2026-10-06-hetzner-actions-runners-design.md`

## Global Constraints

- Repository: `Le-Petit-Saint-Thomas/lepetitsaintthomas`, private; Kuma: `lpst-kuma`, protected server 168645401.
- Pools: `lpst-build` CX33/max 2/lifetime 90 minutes; `lpst-control` CX23/max 1/lifetime 45 minutes; startup/idle timeout 15 minutes.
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

- [ ] **Step 1:** Write tests for private/validated credential files, fixed repository/pools, rejected malformed lock/JIT inputs, native dependency setup, checksum verification, writable tool cache, single-job JIT startup and shutdown. Assert no supplied controller/cloud secret reaches the rendered worker.
- [ ] **Step 2:** Run `python3 -B -m unittest discover -s deploy/github-runners -p 'test_worker.py' -v`. Expected: failures identifying the missing configuration/renderer.
- [ ] **Step 3:** Implement strict configuration validation, root/dedicated-user private-file loading, pinned runner lock and cloud-init renderer. Install only reviewed dependencies; no SSH keys, private network or controller credentials.
- [ ] **Step 4:** Repeat the test command. Expected: all tests pass; extract rendered shell and run `bash -n` in the test.
- [ ] **Step 5:** Commit `feat(ci): add isolated Hetzner worker bootstrap`.

### Task 2: Restart-safe controller and bounded provider lifecycle

**Files:** Create `deploy/github-runners/api.py`, `controller.py`, `test_controller.py`, `test_api.py`.

**Interfaces:** Consumes Task 1 renderer/config. Produces `Api.request(method, path, body=None) -> dict|list`, `Api.pages(path, key) -> list`, `Controller.tick() -> None`, and a CLI `controller.py CONFIG [--once|--drain|--check]`. Tests inject API peers, a clock and a temporary state path.

- [ ] **Step 1:** Write behavior tests with synthetic provider peers: queued label matching, separate capacity, actual runner reservations, cancellation/poweroff/lifetime cleanup, protected/unowned server rejection, verified IP auto-delete, pagination, failed deletes, restart adoption, lost create responses, stale JIT and credentials absent from worker data. Assert `max(build)=2` and `max(control)=1` independently.
- [ ] **Step 2:** Run `python3 -B -m unittest discover -s deploy/github-runners -p 'test_*.py' -v`. Expected: lifecycle/API assertions fail because those components are missing.
- [ ] **Step 3:** Implement authenticated bounded HTTPS requests without automatic POST retries or secret error bodies. Persist reservations atomically before mutations; read all inventories before decisions, reconcile cleanup first, then allocate only the deficit for each pool. Bound all worker lifetimes and retry cleanup through actual ownership checks.
- [ ] **Step 4:** Repeat the test command. Expected: all pass, including an HTTP fixture exercising the real transport rather than only fake request methods.
- [ ] **Step 5:** Commit `feat(ci): reconcile ephemeral runner lifecycle on Hetzner`.

### Task 3: Restricted service installation and operator runbook

**Files:** Create `deploy/github-runners/install.sh`, `lpst-runner-controller.service`, `test_install.py`, `README.md`; modify `docs/operations/kuma-monitoring.md` with the authoritative pointer.

**Interfaces:** Consumes controller CLI. Produces `install.sh CONFIG_FILE` (root, trusted staged files, no implicit enable); installed runtime `/usr/local/lib/lpst-runners`, private configuration `/etc/lpst-runners/config.json`, private state `/var/lib/lpst-runners`.

- [ ] **Step 1:** Write tests for service isolation, modes/account groups, trusted source/configuration checks, `bash -n`, and absence of Kuma/Caddy/Docker restart commands. Include refusal of symlink and world-readable inputs.
- [ ] **Step 2:** Run the Python suite. Expected: installer/service requirements fail before implementation.
- [ ] **Step 3:** Implement bounded idempotent installation under its own lock. Preserve existing service state and keep first installation disabled until preflight succeeds. Document credential permissions/rotation, resource caps, health, draining, incident cleanup and rollback.
- [ ] **Step 4:** Run suite and `systemd-analyze verify` on the target Ubuntu host without installing the unit. Expected: all local checks pass and unit validation succeeds.
- [ ] **Step 5:** Commit `feat(ci): install restricted runner controller service`.

### Task 4: Workflow routing, end-to-end qualification and review

**Files:** Modify all `.github/workflows/*.yml` runner selectors/timeouts, `infra/package.json`, `package.json`, `README.md`, `AGENTS.md`; create `.github/workflows/runners.test.mjs` and `runner-smoke.yml`.

**Interfaces:** Consumes pool labels and controller test command. Produces `LPST_RUNNERS_ENABLED` routing switch and `pnpm test:runners`. Includes runner contracts in the existing unconditional `infra:test:workflows` gate.

- [ ] **Step 1:** Write YAML contracts asserting both modes, exact pool mapping, bounded timeouts, no controller-host routing, unchanged deploy gates, credential-free smoke and unconditional controller tests. Run the contracts through `pnpm --filter @lpst/infra test:workflows`. Expected: new routing contracts fail.
- [ ] **Step 2:** Implement selectors with hosted fallback until activation, build/control timeouts, smoke job and verification wiring. Update the health summary to distinguish self-hosted execution and the billing model. Preserve current behavior otherwise.
- [ ] **Step 3:** Run `pnpm test:runners`, `pnpm test:tooling`, `pnpm --filter @lpst/infra test:workflows`, infra typechecking/tests and `pnpm check`. Expected: all pass; verify no Graft-generated AGENTS/opencode changes or lockfile drift.
- [ ] **Step 4:** Commit `feat(ci): route Actions workloads through disposable Hetzner pools`.
- [ ] **Step 5:** Obtain the authorized scoped GitHub credential, transfer credentials through verified SSH/private stdin, preflight provider permissions/capacity and install the service. Record baseline/after monitoring identity and seven fresh UP checks. Expected: no monitoring restarts; controller healthy and idle with no worker cost.
- [ ] **Step 6:** Push only the feature branch, open/attach a draft PR, enable routing and dispatch an existing lightweight workflow on that branch. Observe the actual self-hosted job, VM creation and deletion, primary-IP removal and GitHub runner removal. Run CI on the feature branch as appropriate. Expected: completed successful workload and zero owned residual resources. Mark this step incomplete if any required credential/capacity is unavailable.
- [ ] **Step 7:** Request fresh whole-branch review using Superpowers requesting-code-review; fix important findings with failing regression tests followed by the full relevant suites. Update this plan with exact execution evidence. Expected: no unresolved important findings. Leave main merge for the owner.
