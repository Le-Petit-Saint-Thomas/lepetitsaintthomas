# Coolify through Pulumi Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Install and verify Coolify alongside the four production LPST apps on the existing Hetzner server, using Pulumi to orchestrate reproducible deployments.

**Architecture:** Add one optional Coolify component to the existing local-state Pulumi project. It runs a reviewed, idempotent SSH deployment for a separate pinned Compose stack; host Caddy remains under the existing privileged configuration installer. Bootstrap stays private until owner setup, encrypted recovery and live acceptance pass.

**Tech Stack:** Node 24, pnpm 11.8.0, Pulumi 3.267.0, `@pulumi/command` 1.2.1, TypeScript 5.9.3, Coolify v4.3.23, Docker Compose 5.6.0, Caddy, age and private EU R2.

**Spec:** [Approved alongside design and proposed Pulumi orchestration](../specs/2026-10-04-coolify-on-lpst-design.md).

**Status:** Superseded on 2026-10-04 by the user's selection of Uptime Kuma on a dedicated Pulumi-managed CX23. The earlier Native approval is historical. Task 1 artifacts were prepared, but no live Coolify installation occurred; do not continue this plan. See [the Kuma design](../specs/2026-10-04-kuma-hetzner-monitoring-design.md).

## Global Constraints

- Existing protected CPX22 server `168428319`, IPv4 `188.245.18.89`, `nbg1`; no purchase or resize.
- Stable `v4.3.23`, release commit `e2e2d4010bcd590084b66d6f748f3eec8e2bbee9`; record all four image digests before rollout.
- Separate Compose project `coolify`, network `coolify`, data under `/data/coolify`; reject name or network collisions.
- Combined Coolify memory budget at most 1.5 GiB; acceptance requires at least 1 GiB available RAM, no new OOM event or sustained swap use.
- Ports 8000, 6001 and 6002 bind only to `127.0.0.1`; Coolify PostgreSQL and Redis remain internal.
- Never run the automatic installer, change Docker daemon configuration, reinstall/restart Docker, or run LPST Compose `down`.
- Keep localhost proxy `NONE`, `settings.force_disabled=true`, sentinel/forced cleanup/unused-volume deletion/unused-network deletion/automatic updates disabled. Existing apps remain under GitHub Actions; builds remain on GitHub runners.
- Existing LPST container IDs/start timestamps, image refs, PostgreSQL, routes and hourly backup schedule must remain unchanged.
- Public URL `https://coolify.lepetitsaintthomas.com`; owner chooses email; first owner is configured through an SSH tunnel before public registration is disabled and routing published.
- Existing local passphrase-encrypted Pulumi backend; recover its state, never initialize another stack. Leave `PULUMI_STACK` unset and provider credentials off GitHub/Hetzner.
- DNS/DNSSEC remain at OVH. Daily encrypted Coolify archives use `coolify/` in the existing private EU R2 backup bucket and its 30-day retention; recovery identity stays off the host.
- Rollback stops only Coolify and removes only its added routing/DNS; retain its volumes and recovery files.

## Review Focus

1. First boot, scheduled cleanup and delayed queued jobs: the real pinned release must leave host Docker/Caddy and all LPST containers untouched (Task 2).
2. Reapply after partial bootstrap, missing environment or manual drift: preserve existing secrets/data and fail safely rather than silently creating a second installation (Tasks 2/4).
3. A stale or mismatched SSH host key, connection rotation or unrelated cloud replacement: fail closed; no live mutation during mocks/preview (Task 4).
4. Failed dump/encryption/upload and incompatible recovery material: publish no partial backup or success marker and do not touch either live database (Task 3).
5. Early merge/configuration update before owner/recovery acceptance, or a later normal config push: keep registration private initially and preserve accepted routing later (Task 5).

## Files and responsibilities

- `deploy/hetzner/coolify/`: pinned upstream Compose/environment template, digest/hash lock, local override, bootstrap policy, deployment/check/backup commands and daily units. This directory owns only Coolify.
- `infra/src/coolify-config.ts`, `infra/src/coolify-artifacts.ts`, `infra/src/coolify.ts`: validated opt-in inputs, deterministic public deployment payload and Pulumi registration respectively.
- `infra/tests/coolify.test.ts`, existing Pulumi mock fixture: disabled/enabled graphs, secrets/protection/deployment-input tests; no real SSH/provider calls.
- `deploy/hetzner/tests/coolify*.test.mjs`: Linux filesystem/lock/failure behavior. `deploy/hetzner/coolify/tests/` and `test-release.sh` run actual pinned-release bootstrap/isolated recovery on the operator or CI Docker host.
- Existing Caddyfile/config installer/config workflow and their tests: publish the one accepted route through the existing contract, with an explicit Coolify readiness gate.
- `docs/operations/coolify.md`, README, stack example and AGENTS.md: operator commands, recovery/upgrade ownership and durable project notes.

## Task 1: Reproducible Compose payload

**Files:** Create `deploy/hetzner/coolify/upstream/{compose.yaml,compose.prod.yaml,env.example}`, `release-lock.json`, `compose.override.yaml`, `infra/src/coolify-artifacts.ts`, `deploy/hetzner/tests/coolify-compose.test.mjs`. Modify `infra/package.json`, `pnpm-lock.yaml` and deployment test/cache inputs to include the new directory.

**Interfaces:** Produce `readCoolifyArtifacts(): { release: string; payloadSha256: string; files: Record<string, string> }`. `release-lock.json` records release/commit, upstream SHA-256 hashes and exact image digest refs under `coolify`, `postgres`, `redis`, `soketi`. Payloads contain no generated credentials.

- [x] **Step 1: Write the failing Compose contract tests.** Render the real three-file Compose configuration with fixture credentials. Assert exactly four services, release v4.3.23, digest-only image refs, no host Docker socket, external `coolify` network and private published ports. Assert memory limits `{coolify: 768 MiB, postgres: 384 MiB, redis: 128 MiB, soketi: 256 MiB}` total 1,536 MiB. Reject an upstream hash mismatch or missing digest.
- [x] **Step 2: Run the tests and record the expected missing-artifact failure.** Use `pnpm exec vitest run --config deploy/hetzner/vitest.config.mts deploy/hetzner/coolify/compose.test.mjs` with real Docker Compose available; tests invoke `config`, never production `up`.
- [x] **Step 3: Add the verified pinned sources, lock and override.** Resolve the release's actual images using the registry on the operator machine. Replace upstream ports with Compose `!override`; preserve the numeric `APP_PORT=8000` used by upstream `expose`. Bound JSON logs to three 10 MB files per container. `readCoolifyArtifacts` validates hashes/refs and computes a deterministic content hash.
- [x] **Step 4: Verify the contracts and typecheck.** Run the focused test and `pnpm nx run-many -t build,lint --projects=infra --skipNxCache`; expected PASS and no provider access.
- [x] **Step 5: Commit the reproducible payload and its tests.** Message: `feat(infra): pin isolated Coolify runtime artifacts`.

## Task 2: Idempotent private bootstrap and host checks

**Files:** Create `deploy/hetzner/coolify/{deploy.sh,check.sh,bootstrap-policy.php,test-release.sh}`, `deploy/hetzner/coolify/tests/bootstrap.test.mjs`, `deploy/hetzner/tests/{coolify-runtime-fixture.mjs,coolify-deployment.test.mjs}`. Add an uncached `infra:test:coolify` script/target and a conditional affected-infra step in `.github/workflows/ci.yml` for the bounded real-release fixture; keep existing offline Linux tests in their current container.

**Interfaces:** `deploy.sh <payload-directory> <reconcile-generation>` applies only the Coolify project as root. `check.sh [--ready]` performs bounded read-only checks and returns nonzero with sanitized diagnostics on failure. `bootstrap-policy.php configure|assert` runs through the pinned Laravel application inside Coolify; it configures/asserts localhost ownership, disabled background management and queue reconciliation. Test path overrides use `LPST_COOLIFY_ROOT`; production sudo never preserves them.

- [ ] **Step 1: Write failing Linux behavior tests.** Assert invalid/symlinked payloads, name/subnet/port collisions and a missing environment on a nonempty installation fail before mutation. Repeat success must preserve `.env`, SSH keys, volumes and unrelated container IDs. Inject pull/start/health failures and a held LPST lock; assert no Docker service restart, global prune, LPST `up/down` or privileged-entrypoint replacement, and no secret in diagnostics. First-install failure stops only new Coolify services and retains data.
- [ ] **Step 2: Run focused tests and record the failure.** Run the Linux fixture tests in the existing test container; expected failure is the absent deployment/policy implementation.
- [ ] **Step 3: Implement the deployment transaction.** Hold `/opt/lpst/deploy.lock` on FD 9; take a fresh LPST backup as `deploy` with that inherited FD using `setpriv` and `backup-db.sh --lock-held`, avoiding a second lock. Generate Coolify credentials/key only on a proven fresh installation, set upstream-compatible ownership/modes, and keep its host SSH key unauthorized. Validate/pull/start only the `coolify` project and record baseline LPST/Docker/Caddy identities. Preserve existing credentials on reapply; do not auto-roll back a migrated Coolify database to an older image.
- [ ] **Step 4: Implement `bootstrap-policy.php` and prove it with the real pinned image in isolation.** Set localhost proxy type `NONE`; `settings.force_disabled=true`, `force_docker_cleanup=false`, `delete_unused_volumes=false`, `delete_unused_networks=false`, `is_sentinel_enabled=false`; set instance automatic updates false. Clear/reconcile bootstrap jobs only on a proven first installation with zero deployed resources. Wait for old bootstrap jobs to finish before authorizing the dedicated key. Invoke the pinned proxy/cleanup/sentinel job paths against a recording SSH target and assert no mutation, including an unavailable disk-usage result. Also prove normal host validation and a read-only host terminal work without enabling deployment management; if they cannot, stop for an explicit acceptance/design correction before any live install.
- [ ] **Step 5: Verify and commit.** Run `pnpm nx run infra:test:deploy` for the Linux fixtures and `pnpm nx run infra:test:coolify` directly on the operator/CI Docker host for real-release tests. The latter replaces every upstream production bind/volume/network/port with isolated test resources and an SSH recording server, with a ten-minute timeout and cleanup on exit. Never mount the host Docker socket into Coolify or silently skip the release proof when Docker is unavailable. Also run `bash -n`, actionlint for the CI edit and Task 1 contracts. Message: `feat(ops): bootstrap Coolify without managing LPST services`.

## Task 3: Encrypted control-plane backup and isolated recovery

**Files:** Create `deploy/hetzner/coolify/{backup.sh,lpst-coolify-backup.service,lpst-coolify-backup.timer}`, `deploy/hetzner/tests/coolify-backup.test.mjs`, `deploy/hetzner/coolify/tests/recovery.test.mjs`, `docs/operations/coolify.md`; extend systemd verification.

**Interfaces:** `backup.sh` has no arguments, takes the shared lock and writes `/data/coolify/state/last-backup-success` only after complete encrypted R2 upload. It reads the existing protected backup configuration literally and produces `coolify/YYYY-MM-DD/<unique>.tar.age`. The archive includes Coolify's custom-format PostgreSQL dump, `.env`/APP_KEY, SSH/configuration files and pinned deployment metadata; exclude application LPST data. The operator runbook defines off-host decrypt, isolated restore and private readiness attestation.

- [ ] **Step 1: Write failing transaction/recovery tests.** Assert dump/encryption/upload failures and handled signals leave the previous marker unchanged, upload no partial archive and expose no credentials. Hostile inherited AWS/endpoint variables cannot redirect the destination. Restore a genuine archive into isolated PostgreSQL and verify the owner's encrypted model data can be read with its restored APP_KEY; corrupt/mismatched material fails. Both live DBs and LPST's hourly marker remain unchanged.
- [ ] **Step 2: Run the focused Linux tests and record the absent-script failure.** Use the existing PostgreSQL/age-capable test image and a private temporary transaction.
- [ ] **Step 3: Implement `backup.sh`, daily units and recovery instructions.** Follow the existing bounded credentials/endpoint and atomic-marker contracts. Plaintext dump/config staging stays in a root-private tmpfs transaction, is removed on exit, and is encrypted before upload. Use a distinct marker and daily `03:30 UTC` timer with a 15-minute timeout. Install trusted units separately as root; enable the timer only after the first backup/recovery succeeds. Do not add secret files or privileged units to the config staging allowlist.
- [ ] **Step 4: Verify and commit.** Run focused Linux backup tests, `pnpm nx run infra:test:coolify` for the genuine archive/model recovery proof and `systemd-analyze verify`; expected PASS, no secret output and no changes to the existing hourly backup units. Message: `feat(ops): back up Coolify control plane to encrypted R2`.

## Task 4: Optional Pulumi deployment component

**Files:** Create `infra/src/{coolify-config.ts,coolify.ts}`, `infra/tests/coolify.test.ts`. Modify `infra/index.ts`, `infra/package.json`, `pnpm-lock.yaml`, `infra/tests/fixtures/run-stack.ts`, `infra/Pulumi.prod.yaml.example`, README and `docs/operations/coolify.md`.

**Interfaces:** `readCoolifyConfig(): CoolifyConfig | undefined`, with disabled-by-default `coolifyEnabled`; enabled configuration contains validated `coolifySshHostKey`, secret `coolifySshPrivateKey: pulumi.Output<string>` and nonnegative integer `coolifyReconcileGeneration` (default 0). `createCoolify(config: CoolifyConfig, host: { publicIpv4: pulumi.Output<string>; serverId: pulumi.Output<string> }, artifacts: ReturnType<typeof readCoolifyArtifacts>): { url: pulumi.Output<string>; release: string }` registers only the protected Coolify deployment command. It consumes Tasks 1–3's public scripts/payload; it does not own DNS or replace Caddy.

- [ ] **Step 1: Write failing mocked graph/config tests.** Disabled Coolify registers no Command/SSH resources and needs no Coolify secrets. Enabled registration uses existing host outputs, pinned host key, bounded SSH timeouts, secret connection and output properties, no destructive delete handler and unchanged existing Hetzner/R2 definitions. Reconcile generation and payload hash change triggers; nonsecret exports contain only URL/release. Invalid keys or unpaired adoption inputs fail without echoing values. Assert old provider resource IDs remain identical across enable/reapply.
- [ ] **Step 2: Run focused infrastructure tests and record failure.** `pnpm --filter @lpst/infra exec vitest run src/coolify.test.ts`; mocks must never execute remote commands or need provider credentials.
- [ ] **Step 3: Pin `@pulumi/command` 1.2.1 and implement registration.** Use `remote.Command` with identical idempotent create/update operations, `logging=none`, `addPreviousOutputInEnv=false`, encrypted stdout/stderr, `protect=true`, `retainOnDelete=true` and no delete command. Stream only the reviewed public payload/script through stdin using FD 3, with child stdin closed so Docker cannot consume the remaining script. Do not use `AcceptEnv`, an unverified SSH connection or `local.runOutput` that mutates on every preview. Generated Coolify/owner credentials stay out of Pulumi outputs and Git.
- [ ] **Step 4: Document repeat/update/reconcile semantics and verify.** `pulumi preview` checks inputs/resources; it does not inspect arbitrary Compose drift. `check.sh` is the explicit read-only health command; increment reconcile generation only for a deliberate replay. Keep `PULUMI_STACK` unset and reuse the encrypted local state; pin provider/core versions and back up state after apply. Run frozen install and `pnpm nx run-many -t build,test,lint --projects=infra --skipNxCache`.
- [ ] **Step 5: Commit.** Message: `feat(infra): deploy Coolify through protected Pulumi SSH commands`.

## Task 5: Caddy publication and readiness gate

**Files:** Modify `deploy/hetzner/Caddyfile`, `deploy/hetzner/scripts/apply-config.sh`, `.github/workflows/deploy-hetzner-config.yml`, `deploy/hetzner/tests/{assets.test.mjs,deployment.test.mjs,workflows.test.mjs}`, README and `docs/operations/coolify.md`. Add the Task 2 `check.sh --ready` trusted-install contract to AGENTS.md.

**Interfaces:** Root installs a reviewed, non-writable `check.sh` as `/usr/local/sbin/lpst-coolify-check-ready`. Its `--ready` invocation validates owner presence, closed registration, disabled management and a root-owned genuine-recovery attestation; sudo permits `deploy` only that exact invocation, without preserved environment overrides. Configuration publication calls it before accepting a Coolify route. Its privileged copy is installed separately by the operator; staging never replaces it. Attestation identifies the verified encrypted archive and current installation, without credentials or recovery keys.

- [ ] **Step 1: Write failing publication tests.** Missing helper/owner/closed-registration/recovery evidence must reject the Coolify route before installed config changes. Workflow must check readiness before calling the existing config installer, so an early merge against an old host helper still fails closed. Test owner-ready success and failed Caddy reload rollback. Real Caddy tests cover `/app/*` websocket routing to 6001, `/terminal/ws` and subpaths to 6002, dashboard to 8000, HTTPS forwarding, security/noindex headers and unchanged existing sites/PDF access. A later normal config push must retain the Coolify site.
- [ ] **Step 2: Run the focused workflow/Linux/Caddy tests and record failure.** Use the existing real Caddy fixture and loopback recording upstreams.
- [ ] **Step 3: Add the one authoritative Caddy site and readiness checks.** Use `handle`, preserving websocket paths; reuse `security_headers` and `X-Robots-Tag: noindex, nofollow`. Keep the installer's existing safe staging/file allowlist and rollback behavior. The config workflow calls the trusted readiness check only when the candidate includes Coolify; initial helper deployment is an operator step. Avoid holding the shared lock around a helper that takes the same lock itself.
- [ ] **Step 4: Verify and commit.** Run workflow contracts, the affected real Caddy/installer suite, actionlint and diff checks. Message: `feat(ops): publish Coolify only after private owner and recovery setup`.

## Task 6: Reviewed live installation, owner setup and acceptance

**Files:** Update `docs/operations/coolify.md`, `docs/operations/hetzner-migration-execution.md` and this plan's evidence/handoff table. Private credentials/evidence/state snapshots stay outside Git.

**Interfaces:** Use the existing local production stack and Tasks 1–5's reviewed candidate. Produce sanitized resource/digest/health/recovery evidence, a privately delivered owner credential file and a final branch/PR handoff. This task performs the live operations; no earlier task may install on production.

- [ ] **Step 1: Finish candidate validation and review.** Complete required task gates for the chosen execution method, frozen install, affected build/test/lint, actual pinned bootstrap/isolated recovery tests, actionlint and diff checks. A failed disabled-server/terminal proof requires an explicit design correction; do not bypass it by enabling localhost management. Keep publication unmerged until the live readiness helper is installed. Request the owner email before the dependent account step; continue independent validation while awaiting it.
- [ ] **Step 2: Snapshot and preview the existing stack.** Recover the existing encrypted local backend/passphrase/provider configuration. Capture fresh protected server/Primary IP assignment, current LPST IDs/start timestamps/image refs, Docker/Caddy hashes, host memory/swap/OOM, public checks and successful backup marker. Export encrypted state recovery, enable Coolify using secret-input stdin/private files, and run the pinned `pulumi preview --diff`. Expected diff adds only Coolify command resources; any server/IP/firewall/R2 change, replacement or destruction stops the apply for correction.
- [ ] **Step 3: Run the approved Pulumi apply and private checks.** Apply the reviewed candidate from the existing local stack, with the LPST backup/lock transaction. Validate the four Coolify containers, private ports, memory budget and all unchanged LPST/Docker/Caddy identities. Confirm disabled jobs cannot mutate the host before granting only Coolify's new SSH key access; run validation without installation. Failure stops only the new Coolify stack and retains its data.
- [ ] **Step 4: Create the owner privately and verify recovery.** Reach the loopback dashboard through an SSH tunnel, create the owner with the chosen email, close public registration and offer MFA. Hand credentials over in a private local file. Install reviewed daily backup units/trusted readiness helper separately. Create an encrypted Coolify archive, download it and perform real off-server decrypt/isolated restore plus encrypted-model read; delete the isolated fixture, write the root-owned readiness attestation and enable only the new daily timer. Re-encrypt the updated Pulumi state/configuration for off-server recovery.
- [ ] **Step 5: Publish and accept.** Create only the Coolify A record at OVH and verify authoritative DNS/DNSSEC. Apply the reviewed full Caddy candidate through the existing installer/readiness gate. Verify HTTPS owner login, registration closed, realtime and a read-only host terminal command, inaccessible public ports 8000/6001/6002 and healthy timers. During a ten-minute observation, every minute assert at least 1 GiB available RAM, no new OOM and no sustained swap use. Re-run the 50 established public/direct-target/API/PDF checks and compare all LPST IDs/start timestamps. On failure remove only Coolify routing/DNS and stop its project; retain volumes/backups.
- [ ] **Step 6: Record and hand off.** Commit sanitized evidence, publish/attach the implementation PR, obtain merge review and verify exact-head CI before any main merge. Confirm a normal shared-config deployment retains routing after the authorized merge. Mark live installation accepted only after every check above passes; record unresolved items explicitly.

## Handoff

The user has approved the alongside design. This plan adds Pulumi orchestration without changing the accepted application/deployment boundary. Review this plan before implementation and choose **Native** (one implementer here, one independent final review) or **Subagent-driven** (fresh implementer/reviewer gates per task). Native is recommended: the six tasks share the same host transaction, private bootstrap and live operator evidence, while the bounded real-release fixtures provide the essential safety checks.

## References

- [Pulumi Command provider and replacement semantics](https://www.pulumi.com/registry/packages/command/)
- [Remote Command SSH host key, triggers, stdin and logging](https://www.pulumi.com/registry/packages/command/api-docs/remote/command/)
- [Pulumi resource protection](https://www.pulumi.com/docs/iac/operations/stack-management/protecting-against-undesired-changes/)
- [Pinned Coolify seeder](https://github.com/coollabsio/coolify/blob/v4.3.23/database/seeders/ProductionSeeder.php)
- [Pinned scheduled cleanup and disabled-server behavior](https://github.com/coollabsio/coolify/blob/v4.3.23/app/Jobs/DockerCleanupJob.php)
