# Pulumi-managed Kuma Monitoring Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deploy Uptime Kuma on the authorized new Hetzner CX23, provide a live LPST health dashboard and Telegram DOWN/recovery alerts, and keep infrastructure ownership in the existing local Pulumi stack.

**Architecture:** An optional monitoring component adds a protected server, retained IPv4, SSH key and firewall to `infra`. After bootstrap and verified SSH trust, Pulumi reconciles a pinned, private Kuma installation and its managed checks; a separate unprivileged production timer supplies host-health heartbeats. Ownership and genuine encrypted recovery are verified before publishing the dashboard through Caddy and OVH DNS.

**Tech Stack:** Node 24, TypeScript 5.9.3, pnpm/Nx, Pulumi CLI/core 3.267.0, hcloud 1.42.0, Command 1.2.1, Ubuntu 24.04, Docker/Compose, Caddy, SQLite/age, Uptime Kuma 2.5.5, Socket.IO client 4.8.3, systemd and Telegram Bot API.

**Spec:** [Approved monitoring design](../specs/2026-10-04-kuma-hetzner-monitoring-design.md).

**Status:** Approved for implementation by the user on 2026-10-04. Execution method: **Native**, preserved from the user's earlier selection. Server purchase is already authorized.

## Global Constraints

- Use Hetzner context `lpst` explicitly; the workstation's active `atper` context is unrelated.
- New server `lpst-kuma`: `cx23`, `cost_optimized`, `nbg1`, x86, 2 vCPUs, 4 GiB RAM, 40 GiB disk, `ubuntu-24.04`; no substitute type/location without user direction.
- New retained Primary IP `lpst-kuma-ipv4`: `autoDelete: false`, delete protection; protect every new infrastructure resource and enable server delete/rebuild protection and daily backups.
- Preserve existing production names/imports, `ignoreChanges` and the imported server's `publicNets` guard; authenticated previews must contain zero production server/IP or existing R2 changes.
- Keep the existing local passphrase-encrypted production backend authoritative; leave repository `PULUMI_STACK` unset and the global Pulumi login unchanged.
- Pin Kuma commit `c98982ac60eccb74cdab1d04c30e18057895ce87` and amd64 image `louislam/uptime-kuma@sha256:22f93b4ee7d963be1222cbe198e024cf3eb8898b397bd0339e2ff4988797329e`.
- Dedicated Compose project/root `lpst-monitoring` / `/opt/lpst-monitoring`; persistent local SQLite, bounded logs, `127.0.0.1:3001`, no Docker socket; firewall allows TCP 22/80/443 only.
- Dashboard `https://monitoring.lepetitsaintthomas.com`; OVH owns DNS/DNSSEC. Create only the new A record, after protected bootstrap.
- Initial owner `maxime`; generated password, SSH private keys, Telegram token/chat ID and push endpoint stay in private files/encrypted inputs, never user-data, Git, chat or public outputs.
- Public checks: 60-second intervals, two retries at 60 seconds, bounded timeouts; frontend 2xx/normal redirects, API HTTP 200; no response-body retention.
- Production heartbeat: approximately once per minute, 180-second push window, zero extra retries; existing `check-host.sh` enforces disk below 85% and backup age at most 90 minutes.
- Preserve production containers/DB identity, deploy lock, privileged entrypoints, existing backup timer and six-hour GitHub health workflow. No automatic application restarts.
- Daily provider backups plus consistent SQLite/configuration snapshots encrypted to the off-server age identity; restore only into an isolated instance. Never downgrade a migrated database automatically.
- Initial alerts use Telegram. Missing operator credentials must not block independent work, but successful DOWN/recovery delivery is required for complete acceptance.
- Retain completed EC2 retirement and its evidence; archive interrupted Coolify tests privately before removing unused artifacts. Update existing draft PR 23 after implementation; main merge requires later authorization.

## Review Focus

1. Invalid monitoring inputs or enabling the component against adopted state must fail before provider registration or preserve every existing resource/input/ID (Task 1).
2. Interrupted updates, live SQLite WAL and damaged recovery material must preserve the live installation and produce either a usable isolated recovery or a clear failure (Task 2).
3. Existing ownership/MFA, ambiguous managed names and interrupted configuration must never reset the owner, duplicate notifications/checks or overwrite unrelated checks (Task 3).
4. Stale backups, lost pulses, slow health checks and failing proxy requests must report DOWN without leaking the push secret or disturbing production (Task 4).
5. Wrong SSH host keys, changed artifact bytes, preview execution and premature publication must fail closed; secret inputs and command failures must remain private (Task 5).

---

## File boundaries

| Files | Responsibility |
| --- | --- |
| `infra/src/monitoring-config.ts`, `monitoring-bootstrap.ts`, `monitoring.ts`; `infra/monitoring-cloud-init.yaml` | Validate opt-in inputs, render secret-free bootstrap, create only the dedicated cloud resources. |
| `deploy/monitoring/release-lock.json`, `compose.yaml`, `Caddyfile.template`, `scripts/deploy.sh`, `backup.sh`, `check.sh` | Pinned runtime, private/public routing, persistent deployment and consistent encrypted snapshots. |
| `deploy/monitoring/monitors.json`, `scripts/configure.mjs` | Native Kuma ownership/login, monitor and notification reconciliation; private push endpoint output. |
| `deploy/monitoring/production/push-host-health.sh`, `install.sh`, `lpst-monitoring-health.service`, `lpst-monitoring-health.timer` | Separate production heartbeat and narrowly scoped installation. |
| `infra/src/monitoring-artifacts.ts`, `monitoring-runtime.ts`; `deploy/monitoring/scripts/reconcile.sh` | Deterministic public payload, secret stdin transport, trusted Pulumi remote reconciliation. |
| `infra/tests/monitoring.test.ts`, `monitoring-runtime.test.ts`; `deploy/monitoring/tests/*` | Offline graph, real Linux behavior, pinned Kuma protocol/persistence/recovery tests. |
| `deploy/monitoring/README.md`, `docs/operations/kuma-monitoring.md`, `README.md`, `AGENTS.md` | File/secret contract, operator lifecycle and sanitized live evidence. |

## Task 1: Optional protected monitoring infrastructure

**Files:** Create the config/bootstrap/resource modules and cloud-init above, `infra/tests/monitoring.test.ts` and shared `infra/tests/fixtures/stack.ts`. Modify `infra/index.ts`, `infra/tests/fixtures/run-stack.ts`, `infra/tests/infrastructure.test.ts`, `infra/Pulumi.prod.yaml.example`. Remove only the unused Coolify files introduced by commit `9d8c9cc` and its Dockerfile additions; preserve historical superseded documents.

**Interfaces:**

- Produce `readMonitoringConfig(): MonitoringConfig | undefined`, `renderMonitoringBootstrap(sshPublicKey: string): string`, and `createMonitoringInfrastructure(config: MonitoringConfig): MonitoringHost`.
- `MonitoringHost = { publicIpv4: pulumi.Output<string>; serverId: pulumi.Output<string> }`.
- Public `monitoring` config contains `enabled`, `sshPublicKey`, `runtimeEnabled`, `sshHostKey`, `productionSshHostKey`, `published`, `reconcileGeneration`, `ageRecipient`. Fixed server/name/location/image/hostname values come from Global Constraints.
- `MonitoringConfig` carries those validated fixed values plus optional `runtime: MonitoringRuntimeConfig`. Runtime inputs require both verified host keys, the age recipient and secret outputs from `monitoringSshPrivateKey`, `monitoringAdminPassword`, `productionMonitoringSshPrivateKey`. Telegram secret keys `monitoringTelegramBotToken` and `monitoringTelegramChatId` are optional together; one without the other is invalid.
- `MonitoringRuntimeConfig` contains `sshHostKey`, `productionSshHostKey`, `published: boolean`, `reconcileGeneration: string`, `ageRecipient: string`, the three named secret outputs, and optional `telegram: { botToken: pulumi.Output<string>; chatId: pulumi.Output<string> }`.
- Test helper `runStack(config: Record<string, unknown>, fixture?: ProviderFixture): StackResult` runs the real entrypoint in the existing fresh-process mocks; capture secret metadata and resource options without exposing fixture secrets as public outputs.

- [x] **Step 1: Preserve the interrupted work.** Copy the two untracked Coolify tests into a mode-0700 private task archive with file hashes, then remove those originals and the known unused committed artifacts. Verify the retirement diff remains intact and the existing infrastructure/runtime tests return to their prior baseline.
- [x] **Step 2: Write failing graph/bootstrap tests.** Pin the assertions below, plus invalid public key/host-key, wrong fixed server settings, half-supplied Telegram credentials and missing runtime secrets failing before any provider registration.

```ts
// Named tests: disabled graph; protected CX23; adopted production unchanged.
assert.deepEqual(disabled.resources, baseline.resources);
assert.deepEqual(disabled.outputs, baseline.outputs);
assert.deepEqual(existingResources(enabled), baseline.resources);
assert.equal(resource(enabled, 'lpst-kuma-server').inputs.serverType, 'cx23');
assert.equal(resource(enabled, 'lpst-kuma-server').inputs.location, 'nbg1');
assert.equal(resource(enabled, 'lpst-kuma-ipv4').inputs.autoDelete, false);
assert.equal(resource(enabled, 'lpst-kuma-server').inputs.backups, true);
assert.deepEqual(options(enabled, 'lpst-server').ignoreChanges, [
  'sshKeys',
  'userData',
  'publicNets',
]);
assert.equal(commands(provisionOnly).length, 0);
assert.doesNotMatch(
  monitoringUserData,
  /PRIVATE KEY|BOT_TOKEN_SENTINEL|PASSWORD_SENTINEL/
);
```

- [x] **Step 3: Run the focused tests and record RED.** `pnpm --filter @lpst/infra exec tsx --test tests/monitoring.test.ts`; expected failure is the absent monitoring module/resource graph.
- [x] **Step 4: Implement the interfaces.** Read/validate both infrastructure and monitoring config before registration. Create named resources `lpst-kuma-ssh`, `lpst-kuma-ipv4`, `lpst-kuma-firewall`, `lpst-kuma-server`, using location-based APIs and the retained IP ID. Bootstrap installs Docker/Compose, Caddy, SQLite CLI and age, key-only SSH, persistent directories and no application/DB stack. Export one optional public `monitoring` object with server ID/IP/URL; undefined means no new output when disabled. No remote commands in this task.
- [x] **Step 5: Verify GREEN and commit.** Run focused tests, the existing infrastructure tests, `pnpm nx run-many -t build,lint --projects=infra --skipNxCache`, and `git diff --check`; expected PASS and no real provider activity. Commit `feat(infra): add protected optional Kuma server`.

## Task 2: Pinned private runtime and consistent recovery

**Files:** Create `deploy/monitoring/release-lock.json`, `compose.yaml`, `Caddyfile.template`, `scripts/deploy.sh`, `backup.sh`, `check.sh`, `tests/runtime.test.mjs`, `tests/runtime-fixture.mjs`, `tests/recovery.test.mjs`, `tests/test-monitoring.sh`, `README.md`. Modify `infra/package.json`, `pnpm-lock.yaml` and CI only where needed to run the new test target with Docker.

**Interfaces:**

- `deploy.sh <payload-directory> <payload-sha256> <private|published>` runs as root under the monitoring lock, verifies reviewed bytes and reconciles only project `lpst-monitoring`.
- `check.sh [--ready]` returns zero for bounded runtime health; `--ready` additionally requires initialized ownership and genuine recovery attestation.
- `backup.sh <destination-directory> <age-recipient>` returns one completed `.tar.age` pathname on success, with sanitized stderr/nonzero exit on failure. Include a consistent SQLite snapshot, auxiliary data, runtime/managed configuration and release metadata; never the age private identity.
- `runtime-fixture.mjs` produces isolated instances through `startKumaFixture(): Promise<KumaFixture>` and `stopKumaFixture(fixture): Promise<void>`. `KumaFixture` exposes `url`, `root`, `containerId` and an isolated internal Docker network. The same fixture supports the configuration tests in Task 3 and genuine recovery in Task 6.
- `test-monitoring.sh` invokes real Linux script/Caddy tests and host-side Docker Kuma fixtures; it must fail explicitly if Docker is unavailable. `infra:test:monitoring` and `infra:test` include this suite; Nx inputs include `deploy/monitoring/**/*` and the monitoring runbook.

- [x] **Step 1: Write failing runtime/recovery tests.** Assert exactly one digest-pinned Kuma service, loopback-only 3001, persistent data, no Docker socket and log limits of three 10 MB files. Exercise private routing before ownership, repeated deployment preserving DB/owner/container identity where unchanged, unsafe/symlinked payload rejection, digest mismatch before mutation, failed pull/start/health retaining data, held lock and interrupted backup. A real WAL-writing database snapshot must decrypt, pass SQLite integrity checking and start the pinned image in isolation; truncated archives must fail without touching the live fixture.

```js
// Named tests: private persistent runtime; WAL snapshot recovery; failed update.
assert.equal(compose.services.kuma.ports[0], '127.0.0.1:3001:3001');
assert.deepEqual(compose.services.kuma.logging.options, {
  'max-size': '10m',
  'max-file': '3',
});
assert.equal(await privateRouteStatus(), 503);
assert.deepEqual(await recoveredMonitorIds(), await sourceMonitorIds());
assert.equal(await sourceDatabaseHashAfterCorruptRestore(), sourceDatabaseHash);
```

- [x] **Step 2: Run the focused suite and record RED.** `bash deploy/monitoring/tests/test-monitoring.sh`; expect missing runtime scripts/release lock, not a silent Docker skip. Fixture port assignments are random loopback ports on an internal network; never use production paths or host Docker mounts inside Kuma.
- [x] **Step 3: Implement the runtime interfaces.** Validate before mutation, stage atomically and preserve `/opt/lpst-monitoring/data`; deploy with bounded waits and per-project commands. Capture a fresh consistent encrypted snapshot before changes to an initialized database. Caddy returns a closed maintenance response initially and supports dashboard WebSockets when published. Publication requires Task 3 ownership plus a root-owned recovery attestation; failed reload retains the previous route. No automatic image downgrade or destructive cleanup on failure.
- [x] **Step 4: Implement snapshot completion and recovery fixtures.** Use SQLite's backup API/CLI for the live WAL database, encrypt to the supplied public age recipient, atomically publish only a complete archive and remove partial plaintext on failures/signals. Restore into a different isolated directory/volume and internal network with outbound traffic blocked. Check owner login and exact managed definitions after Task 3 is available; these assertions become required final-suite checks.
- [x] **Step 5: Verify GREEN and commit.** Run the new Docker/Linux suite, real `docker compose config`, `caddy validate`, `bash -n` for scripts and the affected existing deployment tests. Expected PASS with recovered fixture data matching the source. Commit `feat(ops): deploy and recover pinned private Kuma runtime`.

## Task 3: Owner, managed checks and Telegram reconciliation

**Files:** Create `deploy/monitoring/monitors.json`, `scripts/configure.mjs`, `tests/configuration.test.mjs`. Modify `infra/package.json`, `pnpm-lock.yaml`, monitoring Compose/README and recovery tests for the native configuration client.

**Interfaces:**

- `configure.mjs --url <loopback-or-tunnel-url> --definitions <file> --manifest <private-file>` reads one credentials JSON object on stdin: `{ username: 'maxime', password, productionIpv4, telegram?: { botToken, chatId }, totp?: string }`.
- Export `reconcileKuma(options: ReconcileOptions): Promise<ReconcileResult>` for the fixture tests; CLI emits only JSON with `{ pushUrl, monitorIds, notificationId, ownerReady }` to a private destination. `pushUrl` is always treated as secret by its caller. `monitorIds` is a stable key-to-ID map; `notificationId` is absent until Telegram is configured.
- `ReconcileOptions = { url: string; definitions: readonly Record<string, unknown>[]; manifestFile: string; credentials: KumaCredentials }`; `KumaCredentials` is the stdin object above. `ReconcileResult = { pushUrl: string; monitorIds: Record<string, number>; notificationId?: number; ownerReady: boolean }`.
- Committed monitor keys are `restaurant`, `admin`, `housing`, `api`, `database`, `ssh`, `host-health`; reserve display names beginning `[LPST]`. Manifest stores managed IDs, never credentials. Known IDs are reconciled; exact reserved names support recovery after an interrupted first add. Ambiguous matches fail rather than touching another monitor.
- Pin direct `socket.io-client` to **4.8.3**. Production client runs using the pinned Kuma image's native Node/protocol dependencies; no additional floating runtime image or host Node installation.

- [x] **Step 1: Write failing real-release protocol tests.** First setup creates `maxime`; a second run logs in and keeps its owner hash and all seven monitor IDs. Existing unmanaged checks survive, renamed known managed checks reconcile by ID, interrupted adds recover without duplication, and ambiguous names fail. Wrong password/MFA-required login never retries setup; a supplied current TOTP follows the server's authentication flow. Notification updates retain one Telegram ID; missing Telegram allows first-install checks and preserves an existing integration/association on reapply. Assert no password/token/push URL in diagnostics and no false alert-acceptance claim.

```js
// Named tests: stable managed identities; respect existing owner; exact host push.
assert.deepEqual(second.monitorIds, first.monitorIds);
assert.equal(second.notificationId, first.notificationId);
assert.equal(await ownerHash(), initialOwnerHash);
assert.equal(await unmanagedMonitorPresent(), true);
assert.equal(monitors['host-health'].interval, 180);
assert.equal(monitors['host-health'].maxretries, 0);
```

- [x] **Step 2: Pin exact check assertions and run RED.** In `configuration.test.mjs`, assert the three frontend URLs and two API URLs from the spec, API status `200`, frontend accepted statuses `200-299`/`300-399`, interval/retry interval `60`, `maxretries: 2`, HTTP timeout `10`, body retention disabled, TCP production IPv4/port `22`, push interval `180`/zero retries, and notification association on every managed check. Run `pnpm nx run infra:test:monitoring --skipNxCache`; expected missing native configuration client.
- [x] **Step 3: Implement the client and definitions.** Use the pinned server's `setup`, `login`, monitor-list/add/edit and notification Socket.IO events with bounded acknowledgements. Treat first setup as permissible only on a proven empty installation; atomically persist IDs after additions. Serialize complete release-compatible monitor payloads, retain owner-created checks and redact upstream error details. Read Telegram credentials from stdin/private inputs; saving credentials must not implicitly send a test message.
- [x] **Step 4: Prove alerts and persistence in fixtures.** Use an isolated recording HTTP service/local notification receiver to observe a failed check becoming DOWN and the next success becoming UP. Exercise the 180-second lost-heartbeat contract and an explicit DOWN push without changing real services. Decrypt/restore a real configured snapshot, then verify owner login and monitor/notification identities with fixture egress blocked.
- [x] **Step 5: Verify GREEN and commit.** Run the real pinned-image monitoring suite plus infra build/lint; expected PASS and no external Telegram calls from tests. Commit `feat(monitoring): reconcile Kuma checks and Telegram integration`.

## Task 4: Private production host-health heartbeat

**Files:** Create `deploy/monitoring/production/push-host-health.sh`, `install.sh`, `lpst-monitoring-health.service`, `lpst-monitoring-health.timer`, `tests/host-health.test.mjs`, `tests/proxy-secrecy.test.mjs`. Modify only the monitoring Caddy template/tests and monitoring README; existing production scripts/units/installers remain intact.

**Interfaces:**

- Production script invokes `/opt/lpst/scripts/check-host.sh`, sends a generic UP/DOWN result and returns a sanitized failure if delivery fails. Test-only path overrides are supported only in unprivileged fixtures.
- `production/install.sh <staged-directory> <private-push-input-file> <inactive|active>` installs just `/usr/local/lib/lpst-monitoring/push-host-health.sh`, the two new units and `/etc/lpst-monitoring/health.env` under the shared `/opt/lpst/deploy.lock`. Root owns script/units and mode-0600 input; service runs as `deploy` and systemd reads its private EnvironmentFile. First private installation leaves the new timer inactive; active mode verifies delivery before starting it.
- Timer runs approximately every 60 seconds; total service timeout is 75 seconds, bounded HTTP delivery timeout 10 seconds. A health failure still attempts a DOWN push; missing delivery is caught by the 180-second push monitor. A public push URL never appears in argv, unit text or raw stdout/stderr.

- [x] **Step 1: Write failing failure/secrecy tests.** A fresh backup and healthy fixture yield UP. A marker older than `5400` seconds, disk at `85%`, app/DB read failure, future backup marker and a timed-out checker yield DOWN or loss of pulse. Installation rejects unsafe staging, locks concurrent deployment, preserves hashes of all existing privileged helpers/backup units and never invokes production Compose. Scan argv/journal-like output, both Caddy access/error logs and helper failures for a sentinel push token; force an upstream proxy error as well as successful requests.

```js
// Named tests: stale backup pages; failed proxy hides push path; scoped install.
assert.equal((await pulseWithBackupAge(5401)).status, 'down');
assert.equal((await pulseWithDiskPercent(85)).status, 'down');
assert.doesNotMatch(capturedArgvAndLogs, /PUSH_TOKEN_SENTINEL/);
assert.deepEqual(
  await existingPrivilegedFileHashes(),
  originalPrivilegedFileHashes
);
```

- [x] **Step 2: Run the focused Linux/Caddy tests and record RED.** `bash deploy/monitoring/tests/test-monitoring.sh`; expect absent heartbeat/installer behavior. Existing `check-host.sh` participates with synthetic HTTP/marker/filesystem fixtures, so its real thresholds are exercised.
- [x] **Step 3: Implement the heartbeat/install interfaces.** Do not log the full health output or push request. Use private curl configuration/stdin and generic messages, validate the fixed HTTPS dashboard origin, bound the checker and avoid overlapping runs. Install only reviewed new files, with child stdin detached from streamed SSH input. In inactive mode stage the first installation without requiring DNS/public routing; in active mode start the new timer after a manual pulse passes. Never replace the existing config installer or backup timer.
- [x] **Step 4: Implement and verify proxy redaction.** Suppress/redact secret push paths in both access and upstream-error logging, including query strings. Keep dashboard/WebSocket routing and generic failures usable. Validate real systemd units and real Caddy behavior; assert no sentinel secret appears anywhere in captured output.
- [x] **Step 5: Verify GREEN and commit.** Run the monitoring suite and existing production deployment/workflow contracts, `systemd-analyze verify` in Linux, `bash -n`, infra build/lint and diff checks. Commit `feat(ops): push private production health into Kuma`.

## Task 5: Trusted Pulumi runtime orchestration

**Files:** Create `infra/src/monitoring-artifacts.ts`, `monitoring-runtime.ts`, `infra/tests/monitoring-runtime.test.ts`, `deploy/monitoring/scripts/reconcile.sh`, `docs/operations/kuma-monitoring.md`. Modify config/index/package/lockfile/example, monitoring README and root README/AGENTS only for durable lifecycle commands.

**Interfaces:**

- Consume Tasks 1–4's `MonitoringConfig`, `MonitoringHost`, runtime scripts, configuration CLI and production installer.
- Produce `readMonitoringArtifacts(): { payloadSha256: string; files: Record<string, string> }` with deterministic hashes and allowlisted public files; no secrets/generated runtime state.
- Produce `createMonitoringRuntime(config: MonitoringConfig, host: MonitoringHost, productionHost: MonitoringHost): void`. It registers nothing without `config.runtime`; otherwise registers monitoring reconciliation and the production heartbeat installation with an explicit dependency on the secret push result.
- `reconcile.sh <payload-sha256> <private|published>` reads a secret JSON bundle on stdin containing reviewed public files, Kuma owner/Telegram inputs, production IPv4 and the public age recipient. It stages mode-0600 private input, executes deployment/configuration/backup and removes transient credentials on exit. Its result includes the secret Task 3 result and sanitized snapshot metadata; no result is exported publicly. SSH private/provider/recovery keys are never sent in this bundle. The production command receives only the heartbeat files, secret push endpoint and `published`-derived activation mode; its SSH key remains a provider connection input.
- Add exact dependency `@pulumi/command: 1.2.1`. Commands use pinned `hostKey`, secret private keys/stdin, `logging: 'none'`, `addPreviousOutputInEnv: false`, secret `stdout`/`stderr`, bounded SSH/operation timeouts, `protect`/`retainOnDelete`, identical explicit create/update reconciliation commands, and no delete command. Payload SHA and explicit reconcile generation drive updates without command-resource replacement ([Command 1.2.1 inputs](https://www.pulumi.com/registry/packages/command/api-docs/remote/command/)).

- [x] **Step 1: Write failing orchestration tests.** Provision-only creates no commands. Runtime creates only the two intended remote commands with distinct correct host/IP/key bindings, secret inputs/outputs and retained non-destructive behavior. A dry-run/mock registers resources without shell/network mutation; reject malformed host keys or artifact hashes before registration. Secret rotation updates private inputs; public outputs remain ID/IP/URL only. Wrong host-key integration fixture must reject before executing its recording command.

```ts
// Named tests: trusted secret transport; safe reapply; publication gate.
assert.equal(runtime.inputs.logging, 'none');
assert.equal(runtime.inputs.addPreviousOutputInEnv, false);
assert.equal(runtime.inputs.update, runtime.inputs.create);
assert.equal(runtime.inputs.delete, undefined);
assert.deepEqual(runtime.options.additionalSecretOutputs, ['stdout', 'stderr']);
assert.equal(await recordedMutationsWithWrongHostKey(), 0);
assert.equal(await publishedStatusWithoutRecoveryAttestation(), 503);
```

- [x] **Step 2: Run tests and record RED.** `pnpm --filter @lpst/infra exec tsx --test tests/monitoring-runtime.test.ts`; expected absent artifact/runtime module. Run the local SSH recording fixture with a mismatched verified key; assert zero recorded remote mutations.
- [x] **Step 3: Implement the pure artifact reader and remote resources.** Assemble only reviewed files without invoking shells during evaluation/preview. Pass credentials via encrypted stdin, never command interpolation. Stage/execute the reconciliation file safely so children cannot consume remaining SSH script input. Use Task 3's private result to install Task 4's production pulse. A failed operation keeps persistent data and routing, reports a generic failure and remains retryable.
- [x] **Step 4: Implement publication/lifecycle gates and documentation.** `published: true` requires authenticated initialized ownership and a genuine isolated-recovery attestation bound to the current installation/release. Reject before opening the route when either is missing. Document secret-file handoff, two-stage apply, encrypted checkpoint/config recovery, manual incident response, explicit pinned upgrades and fresh operator authentication after MFA is enabled. Document Telegram pending versus confirmed API/phone delivery separately.
- [x] **Step 5: Verify GREEN and commit.** Run infra build/lint/test, real monitoring fixtures, existing workflow contracts and `git diff --check`; expected all PASS, including early publication rejection and stable repeat reconciliation. If CI changes are needed run actionlint and maintain Nx cache inputs. Commit `feat(infra): reconcile Kuma through trusted Pulumi commands`.

## Task 6: Reviewed live provisioning and acceptance

**Files:** Update `docs/operations/kuma-monitoring.md` with sanitized evidence and task checkboxes; update existing draft PR 23's title/body for retirement plus monitoring. Private settings/state/keys/passwords/bot data/evidence remain outside Git.

**Interfaces:** Use the existing local `prod` stack and Tasks 1–5's reviewed candidate. Produce verified cloud IDs, private credential/recovery handoff, dashboard URL and actual alert/recovery evidence. This is the only task that allocates a server or installs live runtime/production heartbeat files.

- [x] **Step 1: Validate and obtain the Native whole-branch review.** Perform a frozen pnpm install and required affected build/lint/test/workflow checks. Use one fresh reviewer on the most capable available model per the Native execution skill, covering the entire final retirement/monitoring diff. Resolve all blocking feedback and verify fixes before live operations; do not dispatch per-task implementation agents.
- [x] **Step 2: Prepare private credentials and Telegram handoff.** Generate the dedicated SSH pair and `maxime` password in private recovery storage. Ask the operator to create/select a bot, start its private chat and provide token/chat ID in a mode-0600 local file; continue all independent work while waiting. Use only that confirmed private chat for the DOWN/recovery acceptance test included in this plan. Offer MFA during handoff after automated acceptance; preserve its future authentication requirement.
- [x] **Step 3: Capture baseline and exact authenticated preview.** Back up/encrypt authoritative local checkpoint/config, verify a fresh production encrypted-backup marker and capture its IP/container IDs/start times/PostgreSQL identity/current public health. Use Task 9's explicit local backend/passphrase/provider credential contract from this checkout. Recheck CX23/nbg1 availability and current account pricing through the `lpst` API; confirm hcloud 1.42.0 location compatibility. Enable provisioning only and preview: expected additions are the four new monitoring resources/provider bookkeeping, with zero production/R2 updates/replacements/deletions. Correct unexpected changes before apply.
- [x] **Step 4: Allocate the authorized server and verify trust.** Apply exactly the reviewed provisioning preview. Through the authenticated API verify CX23/nbg1, assigned retained IPv4, firewall, protection and backups. Wait for cloud-init completion. Obtain/compare the SSH host key through the authenticated Hetzner console, then pin it in private configuration; keyscan alone cannot authorize trust. If provider capacity/API compatibility fails, preserve completed work and report the concrete failure without buying a substitute.
- [x] **Step 5: Reconcile private runtime and verify recovery.** Set SSH/owner runtime secrets via private inputs, preview only the intended runtime commands and apply with `published: false`; defer initial Telegram activation until checks are healthy. Verify private owner login through the trusted tunnel, all managed definitions and current production health; stage the new unprivileged pulse with its timer inactive. Download a completed encrypted SQLite/config snapshot to private operator storage, decrypt and restore with the isolated fixture, verify owner login/monitor identities and record the bound recovery attestation. Re-encrypt updated checkpoint/config and retain the operator copies before publication.
- [x] **Step 6: Publish and observe all seven checks.** Add only the monitoring A record at OVH, preserving DNSSEC; enable publication after the readiness gate passes. After TLS is ready, the production command verifies a manual pulse and starts its timer. Verify public TLS, authenticated owner access, closed setup, WebSocket use and inaccessible public port 3001/Docker/DB. Require every managed check UP and compare production IDs/start times/DB identity with baseline. Observe for at least ten minutes with continued fresh host-health pulses and healthy public checks.
- [x] **Step 7: Prove the configured Telegram channel.** With the operator's confirmed private credentials/chat, enable the optional Telegram secrets and reconcile notification association only after all checks are UP. Add one owned temporary monitor/service on the Kuma server. Demonstrate DOWN after retries and recovery on the next success, record Telegram API acceptance and request separate phone-delivery confirmation. Remove only the temporary service/monitor. Without credentials, finish independent validation and clearly leave alert activation pending; never claim full acceptance.
- [x] **Step 8: Prove reapply stability and hand off.** Repeat preview/apply and assert no duplicates, owner reset, unexpected resource changes or production restarts. Recheck fresh encrypted snapshots/checkpoint recovery after configuration changes. Record final IDs/IP/URL/digest/cost and health/alert/recovery evidence, update/push the existing PR and verify CI for its exact commit before requesting main merge. Provide the private credentials/recovery location and manual recovery commands, offer MFA and identify any genuinely unfinished activation step.

## Plan review and execution handoff

The approved design and purchase authorization are recorded. Review this implementation plan before work starts; **Native** remains selected. After review, implement the tasks here, with one independent whole-branch reviewer and the live preview/recovery/alert checks above. No renewed purchase approval or execution-method choice is required.
