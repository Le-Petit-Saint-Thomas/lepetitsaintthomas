# AWS to Hetzner and Cloudflare R2 Migration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:executing-plans` to implement this plan task by task. The user chose execution in new chats; complete only the requested task, run its checks, update its checkboxes and handoff, commit and push its branch, create or update its PR, record the PR link, then stop. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move four applications and PostgreSQL from AWS London to one Hetzner CPX22, replace application S3 with Cloudflare R2, and retain automatic deployment with infrastructure managed in TypeScript.

**Architecture:** Pulumi provisions Hetzner and Cloudflare resources; cloud-init bootstraps the host. One Compose project runs five containers behind host Caddy, while GitHub Actions builds images and deploys individual services. Prepare the replacement alongside EC2, rehearse recovery, then switch one database writer and public DNS.

**Tech Stack:** Pulumi TypeScript, hcloud, Cloudflare, Nx 23, pnpm 11.8.0, Node 24 for infrastructure tooling, Docker Compose v2, Caddy, PostgreSQL 15, AWS SDK v3, age, GitHub Actions.

**Spec:** [Migration design](../specs/2026-10-02-aws-to-hetzner-r2-migration-design.md). Read this and the relevant root/app `AGENTS.md` before each task.

## Global Constraints

- One `cpx22` server in `nbg1`, `ubuntu-24.04`, `linux/amd64`; no CPX32 substitution or second production server by default.
- Stable public URLs, CORS origins, OAuth callback, admin redirects and session key; preserve all database tables and menu object keys.
- Pulumi project `lepetitsaintthomas`, stack `prod`, Nx package `infra`; cloud credentials are absent from offline build/test/lint.
- Initial pins: Pulumi CLI/core 3.267.0, hcloud 1.42.0, Cloudflare 6.21.0, TypeScript 5.9.3, tsx 4.21.0. Preserve existing backend TS 4.8, app runtime baselines and pnpm overrides.
- R2 Standard buckets `lpst-menus` and `lpst-db-backups`, EU jurisdiction, S3 region `auto`, EU endpoint. Both remain private; Hetzner serves menu PDFs at the assets hostname through a read-only backend route.
- Task 9 user decision: use local encrypted Pulumi state with the passphrase secrets provider, FileVault and encrypted off-server recovery snapshots. Provider tokens/passphrases stay in private operator storage; GitHub receives only deploy SSH secrets. Keep repository `PULUMI_STACK` unset and run IaC locally.
- DNS/DNSSEC stay at OVH; Pulumi owns no DNS and rejects retired DNS settings. Keep `DEPLOY_TARGET=ec2` until Task 10. All deployment/configuration writes share a server lock. No Compose `down`, `down -v` or database volume removal in deployment.
- Tasks 1–8 are repository preparation. Task 9 provisions/rehearses while retaining EC2 application records and existing DNS delegation; it may add the unused asset hostname after the read-only route is ready. Task 10 changes live traffic and the database writer. Task 11 retires reviewed resources. Requesting one task is not an instruction to execute later operational tasks.
- No secret values, database dumps, customer records, sessions or SMTP transcripts in Git, chat or execution logs. Existing audit advisory work remains separate.

## Review Focus

1. New workspace importer breaks frozen installs inside app images — Task 1 validates all four Docker build dependency stages.
2. Prepare-phase IaC or host setup redirects production/replaces the database server — Task 2 pins resource/DNS protection and Task 9 inspects the actual preview.
3. Concurrent deployment overwrites another service's image/configuration, or a failed rollout stays active — Task 5 tests interleaving, rollback and lock behavior.
4. Legacy/new menu URLs yield the wrong deletion key or invalid public links — Task 3 tests both origins, encoding, malformed inputs and rejection of foreign URLs.
5. Cached DNS clients write to the old database, or rollback loses new bookings — Tasks 8/10 rehearse and enforce a single writer, including reverse data/file transfer after new writes.

---

## How to execute in new chats

Use a task branch containing these documents and all completed prerequisite commits. If a prerequisite PR is still open, start from its branch tip; after it is merged, start from updated `main`. A fresh worktree from unrelated `main` will not contain unfinished work from an earlier task. After each requested task passes its required checks, update the checklist and handoff, commit the task, push its branch, and create or update its PR against `main`. Record the implementation commit, check results and PR URL in the handoff; commit and push that record as well. Stop before the next task. This publishing instruction does not authorize merging a PR or executing later tasks.

Suggested prompt:

> Use Superpowers. Execute Task N from `docs/superpowers/plans/2026-10-02-aws-to-hetzner-r2-migration.md`. Read its linked design and relevant AGENTS.md first. Verify completed prerequisites, implement and validate only Task N, update the plan's checkboxes and execution log, commit and push the task branch, create or update its PR, record and publish the PR link in the handoff, and stop before Task N+1. Preserve the stated production activation gates.

During a repository task, missing cloud credentials are not a reason to stop offline implementation. During an operational task, collect required credentials securely and finish all independent checks while waiting for genuine missing inputs. Re-discover live identifiers instead of relying on the original chat or `/tmp` files.

For behavior changes in Tasks 2–8, run the new focused tests before implementation and record their expected failure, then run the task's full validation after implementation. Infrastructure tests use Pulumi mocks; shell/Compose tests run in disposable Linux fixtures. Task 1's workspace setup is validated by resolved Nx targets and the four frozen Docker installs.

## File ownership map

| Area | Files and responsibility |
| --- | --- |
| Infrastructure | `infra/package.json`, `Pulumi.yaml`, `tsconfig.json`, `index.ts`; `src/config.ts`, `src/hetzner.ts`, `src/cloudflare.ts`, `src/bootstrap.ts`; `cloud-init.yaml`; `tests/` |
| Shared runtime | `deploy/hetzner/compose.yaml`, `Caddyfile`, `image-refs.env.example`, `env/{backend,postgres,restaurant,admin,housing,backup}.env.example` |
| Host operations | `deploy/hetzner/scripts/{deploy-service,apply-config,check-service,backup-db,restore-db}.sh`; `systemd/lpst-db-backup.{service,timer}` |
| Backend compatibility | Existing storage adapter, new object-key helper, existing menu routes/mail builder, `.env.example`, focused Vitest tests |
| Pipelines | Existing four `deploy-*.yml`; new `infra.yml`, `deploy-hetzner-config.yml`, `production-health.yml` |
| Migration operations | `deploy/hetzner/scripts/{verify-database.sql,rewrite-menu-urls.sql}`; `docs/operations/hetzner-migration.md`; sanitized execution log |

Future file paths below are deliberate deliverables, not claims that those files already exist. Keep units focused; do not introduce a general deployment framework.

### Task 1: Add the Pulumi workspace without breaking existing builds

**Depends on:** none. **Deliverable:** infrastructure tooling participates in offline CI and all existing app images still install from the single lockfile.

**Files:** Create `infra/package.json`, `infra/Pulumi.yaml`, `infra/tsconfig.json`, `infra/index.ts`, `infra/package.test.ts`. Modify `pnpm-workspace.yaml`, `pnpm-lock.yaml`, all four `apps/*/Dockerfile`, `.dockerignore` if needed, and README infrastructure commands.

**Interfaces:** Package name `@lpst/infra`, `nx.name: infra`; scripts `build`/`lint` typecheck, `test` runs `vitest run`, `preview`/`apply` invoke Pulumi. Preview/apply targets have `cache: false` and no dependency from build/test/lint. `Pulumi.yaml` declares project/runtime without creating a cloud stack.

- [x] **1. Verify baseline and pin tooling.** Inspect resolved Nx projects with `pnpm nx show projects --json` and `pnpm nx show project backend --json`; use the root Node 24/pnpm baseline. Record the starting commit and existing expected audit exception.
- [x] **2. Add the workspace and scripts.** Include `infra` as a workspace package, install the pinned SDKs/tooling, generate the root lockfile and provide a credential-free initial typecheck/test. Include `infra/package.json` in each app Dockerfile's copied workspace manifests before installation; avoid copying infrastructure secrets/state into images.
- [x] **3. Check the boundary.** `workspace.test.ts` asserts preview/apply are uncached, root validation does not depend on them, and the package is included by the workspace. This is an integration contract; do not add trivial tests of static prose.

  In test `infrastructure validation never schedules cloud mutations`, obtain `project` from `pnpm nx show project infra --json` and assert:

  ```ts
  assert.equal(project.targets.preview.cache, false);
  assert.equal(project.targets.apply.cache, false);
  for (const target of ['build', 'test', 'lint']) {
    assert.doesNotMatch(
      JSON.stringify(project.targets[target].dependsOn ?? []),
      /preview|apply/
    );
  }
  ```

- [x] **4. Validate frozen installs.** Run `pnpm install --frozen-lockfile`, `pnpm nx run-many -t build,test,lint --projects=infra`. Build backend `--target builder`, restaurant/admin `--target BUILD_IMAGE`, housing `--target dependencies` from repo root. Expected: all frozen installs succeed; no cloud login, stack creation or deployment occurs.
- [x] **5. Commit and hand off.** Include only this task's files and updated checklist. Suggested commit: `build: add Pulumi infrastructure workspace`. Follow the publishing procedure above and record the PR in the ledger.

### Task 2: Define protected Hetzner and Cloudflare resources

Historical completed scope: the DNS/custom-domain interfaces in this task and its handoff describe what Task 2 implemented. The approved Task 9 revision supersedes those parts with OVH DNS and private R2 behind Hetzner; do not use the old adoption settings with the current program.

**Depends on:** Task 1. **Deliverable:** mocked infrastructure tests establish the complete prepare/cutover resource behavior; no real apply.

**Files:** Create `infra/src/{config,hetzner,cloudflare,bootstrap}.ts`, `infra/cloud-init.yaml`, `infra/index.test.ts`, `infra/Pulumi.prod.yaml.example`. Modify `infra/index.ts`.

**Interfaces:** `readInfrastructureConfig(): InfrastructureConfig` validates supplied stack configuration. `createHetzner(config: InfrastructureConfig): { publicIpv4: pulumi.Output<string>; serverId: pulumi.Output<string> }`; `createCloudflare(config: InfrastructureConfig, publicIpv4: pulumi.Output<string>): StorageOutputs`; `renderBootstrap(sshPublicKeys: string[]): string`. `StorageOutputs` contains `menusBucketName`, `backupsBucketName`, `r2Endpoint`, `menusPublicBaseUrl`, each a `pulumi.Output<string>`. Export those plus `publicIpv4`, `sshUsername` (`deploy`), `serverId`. `InfrastructureConfig` has exact server defaults, account/active-zone IDs, SSH public keys, optional parallel `sshKeyImportIds` for registered fingerprints, optional import IDs for an already purchased server/Primary IP, existing web record import IDs/types/TTLs/source values, `dnsPhase: 'prepare' | 'cutover'` and initial-adoption flag `importExistingWebRecords` (true initially, false after adoption and during cutover/rollback).

- [x] **1. Add failing resource tests with Pulumi mocks.** Assert CPX22/nbg1/Ubuntu, backups and protection; retained Primary IP; no private key/secret in bootstrap; EU R2 buckets; only menus have public access; prepare retains source IPs and cutover uses managed IP. Include malformed/partial config rejection and imports for pre-existing managed records.

  Have the mock capture registered resource inputs. Test `provisions the agreed server and retained IPv4` includes:

  ```ts
  assert.equal(serverInputs.serverType, 'cpx22');
  assert.equal(serverInputs.location, 'nbg1');
  assert.equal(serverInputs.image, 'ubuntu-24.04');
  assert.equal(serverInputs.backups, true);
  assert.equal(serverInputs.deleteProtection, true);
  assert.equal(serverInputs.rebuildProtection, true);
  assert.equal(primaryIpInputs.autoDelete, false);
  ```

- [x] **2. Implement resource ownership.** Use `hcloud.PrimaryIp`, `SshKey`, `Firewall`, `Server`; allocate compatible datacenter/IP assignment. Use Cloudflare bucket/CORS/custom-domain/lifecycle resources and `cloudflare.R2ManagedDomain` with `enabled: false` for both buckets. Treat existing zones as supplied IDs; import existing web records before managing them. Preserve unrelated mail records and prepare-phase record types/targets; website records use DNS-only mode. Configure custom domain TLS >=1.2 and EU jurisdiction consistently.
- [x] **3. Implement bootstrap.** Install Docker/Compose v2, Caddy, age and AWS CLI v2; configure key-only `deploy` access, 2 GiB swap, persistent directories and log settings. Keep rendered cloud-init below the provider's 32 KiB limit. Application secrets/configuration deployments are separate. Ensure GitHub runners can SSH through the firewall.
- [x] **4. Validate offline.** Run `pnpm nx run infra:build`, `infra:test`, `infra:lint`. Inspect rendered user data, DNS phase tests and resource protections. Expected: no provider network calls or created resources. Record that a real authenticated preview is deferred to Task 9.
- [x] **5. Commit and hand off.** Suggested commit: `feat(infra): define protected Hetzner and R2 resources`. Document stack input names and output types for Tasks 7–10.

### Task 3: Make backend object storage compatible with R2

**Depends on:** none of the live resources; use Task 2's agreed storage contract. **Deliverable:** code can run unchanged against existing AWS configuration or explicitly configured R2.

**Files:** Modify `apps/backend/src/infrastructure/storage/s3.ts`, `src/presentation/http/routes/menu.ts`, `.env.example`. Create `src/infrastructure/storage/objectKey.ts`, `tests/infrastructure/storage.test.ts`, `tests/infrastructure/objectKey.test.ts`; add a focused menu-route test if route wiring is not covered by those tests.

**Interfaces:** Preserve `buildStorageService(): IStorageService`. Add `getObjectKeyFromUrl(url: string, options: { publicBaseUrl?: string; legacyS3Bucket?: string }): string | undefined`. New `STORAGE_*` names and AWS fallback are exactly those in the spec; migration tooling consumes the same public URL/key contract.

- [x] **1. Write failing behavior tests.** Assert legacy AWS/role fallback, complete R2 client configuration (`region: auto`, EU endpoint, explicit credentials, path-style true), partial R2 config rejection, upload content type and encoded public URL, delete key, and signed URL expiry/API endpoint. For key extraction cover S3 and asset URLs, nested paths/spaces, trailing slash, malformed percent escapes, foreign origin and empty key.

  ```ts
  it('extracts one decoded key only from approved storage origins', () => {
    const options = {
      publicBaseUrl: 'https://assets.lepetitsaintthomas.com',
      legacyS3Bucket: 'lpst-menus',
    };
    expect(
      getObjectKeyFromUrl(
        'https://assets.lepetitsaintthomas.com/menus/menu%20%C3%A9t%C3%A9.pdf',
        options
      )
    ).toBe('menus/menu été.pdf');
    expect(
      getObjectKeyFromUrl(
        'https://lpst-menus.s3.eu-west-2.amazonaws.com/menus/menu.pdf',
        options
      )
    ).toBe('menus/menu.pdf');
    expect(
      getObjectKeyFromUrl('https://other.example/menus/menu.pdf', options)
    ).toBeUndefined();
    expect(
      getObjectKeyFromUrl('https://assets.lepetitsaintthomas.com/%ZZ', options)
    ).toBeUndefined();
  });
  ```

- [x] **2. Implement the adapter and key helper.** Encode path segments once and decode keys once. Keep existing service interfaces and AWS behavior when `STORAGE_*` is absent. Use the helper in both replacement-upload and deletion routes; never send a key derived from an unrelated URL to storage.
- [x] **3. Test route behavior.** Replacement/deletion of a menu with an R2 URL calls `deleteFile` with the exact object key; a foreign URL is not deleted. Keep authenticated-route behavior and PDF upload limits intact.
- [x] **4. Validate.** Run `pnpm nx run backend:test`, `backend:build`, `backend:lint`. Expected: existing mail/booking suite plus storage tests pass without real S3/R2. A future Task 9 performs one actual upload/read/delete using a dedicated test object.
- [x] **5. Commit and hand off.** Suggested commit: `feat(storage): support R2 while retaining S3 compatibility`. No production environment values change in this task.

### Task 4: Require STARTTLS for production SMTP on port 587

**Depends on:** none. **Deliverable:** Hetzner-compatible mail transport without weakening TLS or breaking the plaintext test catcher.

**Files:** Modify `apps/backend/src/infrastructure/mail/index.ts`, `.env.example`, `tests/infrastructure/mail.test.ts`, `tests/helpers/smtp.ts` if needed.

**Interfaces:** Preserve `buildMailSender(): IMail`. Add `MAIL_REQUIRE_TLS`; when absent it retains the existing `requireTLS=secure` behavior. Hetzner configuration is `MAIL_PORT=587`, `MAIL_SECURE=false`, `MAIL_REQUIRE_TLS=true`.

- [x] **1. Write failing transport tests.** Assert default implicit TLS is unchanged, explicit STARTTLS uses `secure: false`/`requireTLS: true`, and a plaintext server cannot receive mail when TLS is required. Assert the existing SMTP catcher still receives mail with both secure/require-TLS disabled.

  ```ts
  it('rejects delivery when a plaintext catcher cannot provide required STARTTLS', async () => {
    // Reuse the running TestSmtpServer/configureMailEnv setup; isolate env changes.
    process.env.MAIL_REQUIRE_TLS = 'true';
    await expect(
      buildMailSender().send({
        to: 'dest@example.com',
        subject: 'TLS test',
        html: '<p>test</p>',
      })
    ).rejects.toThrow();
    expect(server.messages).toHaveLength(0);
  });
  ```

- [x] **2. Implement explicit TLS configuration.** Treat the string `false` consistently with current mail configuration. Ensure test helpers clear/set the added environment variable so suites cannot contaminate one another.
- [x] **3. Validate runtime and typing.** Run `pnpm nx run backend:test`, `backend:build`, `backend:lint`. Expected: real in-process SMTP tests pass and downgrade rejection captures zero messages. Preserve the existing nodemailer/runtime versus typings constraint.
- [x] **4. Document and commit.** Suggested commit: `fix(mail): support required STARTTLS on port 587`. Real Gmail delivery belongs to Task 9; do not send customer email from unit tests.

### Task 5: Build the shared runtime and serialize service deployment

**Depends on:** Tasks 1–2. **Deliverable:** validated Compose/Caddy files and a deployment command that can update one service, preserve the others and roll back a failed image.

**Files:** Create `deploy/hetzner/compose.yaml`, `Caddyfile`, `image-refs.env.example`, five application/database env examples, scripts `deploy-service.sh`, `apply-config.sh`, `check-service.sh`, and `deploy/hetzner/scripts/deploy-service.test.mjs`. Add an offline script/target to `infra/package.json` for deployment contract checks.

**Interfaces:** `deploy-service.sh <service> <repository@sha256:digest>` accepts `backend|restaurant|admin|housing`, uses `LPST_ROOT` (default `/opt/lpst`) and the shared lock. `check-service.sh <service>` polls its spec-defined loopback URL for <=120 seconds. `apply-config.sh <unique-staging-directory>` validates and installs shared configuration under that same lock; installed privileged entrypoint is `sudo /usr/local/sbin/lpst-apply-config <unique-staging-directory>`. Image state keys: `BACKEND_IMAGE`, `RESTAURANT_IMAGE`, `ADMIN_IMAGE`, `HOUSING_IMAGE`; Compose uses project `lpst`. Shell scripts run with Bash on the Linux host; test doubles isolate Docker/Caddy/curl calls.

- [x] **1. Write failing deployment tests.** Assert service/image validation, two concurrent deployments preserving both image refs, no `down`/volume removal, no PostgreSQL recreation during a website rollout, rollback on unhealthy service and failure exit even if rollback succeeds. Assert Caddy validation failure preserves existing config. Use a disposable Linux test directory and command fakes; no access to real host paths.

  For test `failed housing rollout preserves other refs and restores the previous image`, seed known digests and make fake curl reject the candidate. Capture exit code, resulting refs and Docker argument arrays:

  ```js
  assert.notEqual(exitCode, 0);
  assert.equal(refs.HOUSING_IMAGE, previousHousingDigest);
  assert.equal(refs.BACKEND_IMAGE, previousBackendDigest);
  assert.ok(dockerCalls.every((argv) => !argv.includes('down')));
  assert.ok(
    dockerCalls
      .filter((argv) => argv.includes('up'))
      .every((argv) => argv.includes('--no-deps') && argv.at(-1) === 'housing')
  );
  ```

- [x] **2. Implement runtime files.** Use spec ports, users, limits, health dependencies, persistent DB path and Docker log rotation. Mount backend env read-only at `/repo/apps/backend/.env.production` as well as using `env_file`, and document the exact public URLs from the spec. Preserve Caddy redirects/headers and proxy forwarding for secure sessions. No application secrets in examples; use Compose required-image interpolation so missing image refs fail visibly.
- [x] **3. Implement scripts.** `flock` covers reading/writing image state, compose update, health and rollback. Stage each invocation uniquely; update refs atomically. Config updates retain prior files, validate Compose/Caddy, avoid unnecessary DB/service recreation, and preserve data. Validate staging paths/content before privileged installation; install the root-owned config helper/sudoers entry during Task 9 bootstrap. One app deploy never installs its old per-app Caddyfile. Bootstrap installation must support PostgreSQL-only startup until data is restored.
- [x] **4. Validate.** Run `pnpm exec vitest run --config deploy/hetzner/vitest.config.mts deploy/hetzner/scripts/deploy-service.test.mjs` in a Linux container/runner with `flock`, plus `bash -n` on scripts. Validate populated fake env/image inputs using `docker compose -f deploy/hetzner/compose.yaml --env-file <fixture> config` and `caddy validate --adapter caddyfile --config deploy/hetzner/Caddyfile`. Full production images are built by Task 7/9, not on CPX22.
- [x] **5. Commit and hand off.** Suggested commit: `feat(deploy): add shared Hetzner runtime and atomic service rollout`. Record stable on-host file paths and config-install command.

### Task 6: Add encrypted backups and prove restoration

**Depends on:** Task 5. **Deliverable:** reliable logical backup/restore commands and hourly scheduling, with a required pre-backend-deploy backup.

**Files:** Create `deploy/hetzner/scripts/backup-db.sh`, `restore-db.sh`, `systemd/lpst-db-backup.service`, `systemd/lpst-db-backup.timer`, `env/backup.env.example`, `tests/backup.test.mjs`. Modify `deploy-service.sh` and deployment tests for the backup hook.

**Interfaces:** `backup-db.sh` streams whole-database custom-format dump -> age -> private R2, and atomically writes `/opt/lpst/state/last-backup-success` only after upload succeeds. `restore-db.sh <encrypted-archive-path> <isolated-database-name>` refuses the configured live database and streams decryption into `pg_restore --exit-on-error`. `AGE_BACKUP_RECIPIENT` is public; the private identity is supplied only for restoration. Backup S3 credentials use their own protected environment file and EU endpoint.

- [x] **1. Write failing failure-path tests.** Dump, encryption and upload failures each propagate nonzero and do not advance the success marker. Refuse restoring into the live database. Assert a backend deploy aborts if its fresh backup fails; website deploys do not take a DB dump.

  Test `upload failure does not report a successful backup` uses a pre-existing marker and a failing upload fake:

  ```js
  assert.notEqual(exitCode, 0);
  assert.equal(markerAfter, markerBefore);
  assert.equal(plaintextArchivesLeftOnDisk.length, 0);
  ```

- [x] **2. Implement backup/restore and timer.** Use `set -euo pipefail`, restrictive temp permissions, UTC unique keys and no plaintext archives in persistent directories. Serialize backup with deployment/configuration through `/opt/lpst/deploy.lock`; a backend rollout's backup runs within its already-held lock, avoiding nested-lock deadlock. Run hourly with catch-up scheduling; preserve errors for systemd/GitHub health checks without dumping credentials or customer data. Use spec's 30-day R2 lifecycle.
- [x] **3. Demonstrate local recovery.** In disposable PostgreSQL 15 databases, create a representative row plus a `session` table, dump/encrypt/decrypt/restore, compare schemas and row counts. Use a temporary generated age identity and fake/local upload transport; delete fixture data afterward. Prove interrupted pipelines never publish a success marker.
- [x] **4. Validate and commit.** Run backup/deploy tests, shell syntax checks and `systemd-analyze verify` in Linux. Suggested commit: `feat(ops): add encrypted PostgreSQL backup and restore`. Target R2 upload plus genuine recovery are repeated in Task 9.

### Task 7: Wire infrastructure and application CI/CD with a staged target switch

**Depends on:** Tasks 1–6. **Deliverable:** reviewable workflows can deploy either the retained EC2 target or the rehearsed Hetzner host, with automatic target still EC2.

**Files:** Modify `.github/workflows/deploy-{backend,website-restaurant,website-admin,website-housing}.yml`, `ci.yml` only if needed for added offline checks; create `infra.yml`, `deploy-hetzner-config.yml`, `production-health.yml`, `.github/workflows/deployment.test.mjs`; update README CI/secrets documentation.

**Interfaces:** Repo variable `DEPLOY_TARGET=ec2|hetzner` (absent means EC2); manual app input `target=current|hetzner` defaults `current`. Preserve per-app GitHub environments. Hetzner repo/environment secret names: `HETZNER_HOST`, `HETZNER_USERNAME`, `HETZNER_PRIVATE_KEY`, `HETZNER_KNOWN_HOSTS`; retain repo-level `DOCKER_USERNAME`/`DOCKER_PASSWORD`. New `infrastructure` environment contains `PULUMI_ACCESS_TOKEN`, `HCLOUD_TOKEN`, `CLOUDFLARE_API_TOKEN`; repo variable `PULUMI_STACK` contains `<owner>/lepetitsaintthomas/prod`. Set `HETZNER_HOST` from verified stack output during setup; verify its SSH fingerprint out of band. Configuration/health jobs must receive the same verified Hetzner connection secrets.

- [x] **1. Write workflow contract checks.** Assert unfiltered same-commit CI gate, correct app/shared-lib path filters, no deployment on PRs, mutually exclusive EC2/Hetzner paths, manual rehearsal option, digest deployment, health checks and non-cancelling shared config/infra concurrency. Assert privileged jobs never run untrusted fork code with production secrets.

  Test `manual rehearsal does not change the automatic target` parses workflow YAML into `workflow` and pins:

  ```js
  assert.equal(workflow.on.workflow_dispatch.inputs.target.default, 'current');
  assert.deepEqual(workflow.on.workflow_dispatch.inputs.target.options, [
    'current',
    'hetzner',
  ]);
  assert.deepEqual(workflow.on.push.branches, ['main']);
  assert.equal(workflow.concurrency['cancel-in-progress'], false);
  ```

- [x] **2. Update application workflows.** Build amd64 images, publish `sha-<commit>` and the existing tag, pass build-push output digest to the shared deploy script. Use trusted known-hosts SSH. During prepare, a manually selected Hetzner deploy checks target loopback health over SSH; checking the public production URL alone would incorrectly test EC2. After cutover retain runner-side HTTPS verification.
- [x] **3. Add infrastructure/config workflows.** Pin Pulumi CLI, use root frozen install and `work-dir: infra`, preview trusted infra PRs and apply main infra changes behind same-commit CI. Add explicit dispatch for operations. Keep prepare DNS default. Shared config workflow invokes the root-owned config helper after Task 9's initial bootstrap; do not make ordinary app pushes run Pulumi or restart all containers.
- [x] **4. Add external health checks.** `production-health.yml` runs every six hours and on dispatch only when `DEPLOY_TARGET=hetzner`; checks four public URLs and reads target disk/memory/backup status over SSH. Fail on missing backup/age >90 minutes, filesystem usage >=85% or unavailable services; report memory/swap/OOM events. Use GitHub's run/failure reporting; do not create a separate paid monitoring account or send custom messages to other people. Record check latency and action-minute use in the cost review. Invoke the same checks manually during rehearsal, when the scheduled workflow is still disabled by its EC2 target gate.
- [x] **5. Validate and commit.** Run workflow tests and actionlint on all changed workflows; run affected CI and build all four full Docker images. Verify adding infra did not change backend/toolchain overrides. Suggested commit: `ci: add staged Hetzner and Pulumi deployments`. Repo variable remains EC2; secrets/real runs are Task 9.

### Task 8: Write and test migration tooling and the operator runbook

**Depends on:** Tasks 2–7. **Deliverable:** a reproducible rehearsal/cutover/rollback procedure using the exact code and interfaces above.

**Files:** Create `deploy/hetzner/scripts/verify-database.sql`, `rewrite-menu-urls.sql`, `deploy/hetzner/scripts/rewrite-menu-urls.test.mjs`, `rehearsal.test.mjs`, `docs/operations/hetzner-migration.md`, `docs/operations/hetzner-migration-execution.md`. Update README with runbook entry and infra test inputs with the executable runbook dependency.

**Interfaces:** URL rewrite SQL accepts psql variables `old_base` and `new_base`, both full approved URL prefixes with trailing `/`; quoted psql variables prevent injection. Run inside one transaction and change only matching `Menu.pdfUrl` values. Verification reports actual counts for every public table, migration history/session coverage and outstanding legacy menu URL count, not customer contents. Run through `docker compose exec -T postgres psql` over SSH; no DB host port is introduced.

- [x] **1. Write failing migration tests.** A disposable DB covers legacy menus, already migrated URLs, null URLs and unrelated origins; rewrite is exact and a second run changes zero rows. Dump/restore retains a session row and `_prisma_migrations`. Include a controlled simulated old/new writer exercise: final snapshot includes all pre-freeze rows and post-switch rows survive the reverse restore used for rollback.

  Test `menu rewrite is scoped and idempotent` seeds IDs `legacy`, `already`, `foreign`, `empty`; run the SQL twice and query URLs into a map:

  ```js
  assert.equal(
    urls.legacy,
    'https://assets.lepetitsaintthomas.com/menus/test.pdf'
  );
  assert.equal(
    urls.already,
    'https://assets.lepetitsaintthomas.com/menus/already.pdf'
  );
  assert.equal(urls.foreign, 'https://other.example/test.pdf');
  assert.equal(urls.empty, null);
  assert.equal(secondRunChangedRows, 0);
  ```

- [x] **2. Implement SQL and concrete runbook commands.** Cover AWS discovery/profile/region, sanitized inventory, secure env-file capture, DNS exports/imports and DNSSEC, stack setup/preview, initial root-owned config-helper installation using operator root access (verified SSH key or Hetzner console), source `pg_dump -Fc`, file copy preserving metadata, restore before backend startup, dry-run prefix/count inspection, isolated restore and functional checks. Distinguish the isolated-only `restore-db.sh` recovery test from operator `pg_restore` commands for the stopped migration target. Use distinct AWS and R2 credentials/explicit endpoints; a mistaken default profile must not redirect an upload.
- [x] **3. Specify activation and recovery.** Detail old backend shutdown/write maintenance before final dump, target stopped during restore, final S3 delta, target verification, DNS/deploy-variable switch, certificate issuance, one-writer activation and cached DNS handling. Separate rollback before new writes from rollback after new writes; the latter includes current DB and R2-to-S3 delta plus URL reversal. Include all canonical/alias records and removal of stale application AAAA records.
- [x] **4. Define acceptance evidence.** Four sites/TLS/redirects, existing OAuth callback and secure cookies, permitted CORS origins, PDF GET/Range and upload/replace/delete, bookings/contact/newsletter/gift-card read/write, STARTTLS delivery to an authorized test recipient, DB/session/migration counts, hourly backup and real restoration. Functional tests use disposable records/authorized mail recipients, not live customer notifications. Record memory/disk/OOM and measured restore time.
- [x] **5. Validate and commit.** Run migration tests in Linux with disposable Postgres. Review every runbook command's source/target and reversibility; never run production commands for this repository task. Suggested commit: `docs(ops): add tested migration and rollback runbook`.

### Task 9: Provision in prepare phase and rehearse the migration

**Depends on:** Tasks 1–8, reviewed/merged candidate commit. **Deliverable:** paid target infrastructure and all five containers work while public application traffic stays on EC2; backup recovery is demonstrated.

**Files:** Update actual encrypted/non-secret `infra/Pulumi.prod.yaml` as appropriate and the sanitized execution log. No raw credentials or dumps are committed.

**Interfaces:** Consumes Task 2 outputs, Task 7 workflows/secrets and Task 8 runbook. Produces verified server IP/fingerprint, resource IDs, current source image/DB/DNS/object inventory, chosen image digests, restore evidence and all cutover prerequisites.

- [x] **1. Repeat preflight.** Use AWS profile `lepetitsaintthomas`, region `eu-west-2`; verify identity without printing credentials, current source instances/data/object counts, source Caddy/env names and reachable services. Diagnose existing admin 502. Export DNS zones/mail records and record all registrar/DNSSEC changes. Confirm CPX22 availability and actual IPv4/backup price; do not create another size/location silently.
- [x] **2. Configure accounts and DNS.** Use the approved local encrypted Pulumi backend, dedicated Hetzner context and R2 Admin Read & Write provider token scoped to LPST, with separate bucket-scoped runtime credentials. The approved Task 9 revision keeps authoritative DNS/DNSSEC at OVH and serves private R2 PDFs through Hetzner. Export/reconcile the existing zones and preserve EC2 web targets, mail/verification records and retired-domain DNS. Do not create Cloudflare zones or change NS/DS. Register protected imports for existing Hetzner resources and supply `sshKeyImportIds` for fingerprints already registered there. Historical Cloudflare DNS-adoption instructions are superseded.
- [x] **3. Preview and provision.** Inspect local `pulumi preview --diff` for only intended protected imports/resources, no DNS resources and no replacement/deletion of protected resources. Apply that concrete reviewed plan and verify a following unchanged preview. Encrypt updated state/configuration recovery material. Verify bootstrap completion, console SSH fingerprint/key-only access, swap, firewall, backups and persistent paths. Configure GitHub secrets securely; repo deploy target remains EC2 and `PULUMI_STACK` stays unset.
- [x] **4. Transfer/rehearse.** Securely capture and adapt runtime environment files: unchanged session/OAuth values, target PostgreSQL service, R2 storage config and SMTP 587/STARTTLS. Create separate menu/backup bucket credentials and off-server age recovery key. As the operator, install the initial root-owned helper, shared configuration/scripts and all four pinned image references; verify passwordless helper invocation, image pull access (authenticate securely if private), and start PostgreSQL only. Copy S3 files with verified count/size/content metadata; restore a complete initial source dump, rewrite target menu URLs, then deploy app digests using manual Hetzner workflow selection. Prevent rehearsal writes/mail from reaching real customers.
- [x] **5. Prove target and recovery.** Test loopback apps and database reads; use an isolated/non-production route for browser rehearsal where needed. Do not claim production hostname TLS is validated while DNS points at EC2. Perform real R2 test-object upload/read/delete and encrypted backup download/decrypt/restore; validate permissions/private bucket access, install timer, verify backup marker and invoke health scripts manually while `DEPLOY_TARGET=ec2`. Restore clean candidate data after tests.
- [x] **6. Record readiness and stop.** Capture successful workflow links, image digests, row/object counts, memory/disk headroom and recovery duration. Mark unresolved checks explicitly. Commit sanitized state/log changes if applicable. Do not switch production DNS/`DEPLOY_TARGET` or terminate AWS in this task.

### Task 10: Cut over production with a single database writer

**Depends on:** successful Task 9, current candidate images, an agreed maintenance window and completed runbook prerequisites. **Deliverable:** live sites and automatic deployments use Hetzner with source recovery still available.

**Files:** Update the sanitized execution log, four deploy workflows' activation descriptions for the automatic-deploy proof, root `AGENTS.md` after successful activation, and the reviewed runbook if real execution reveals a needed correction. OVH web-record changes are a separate reviewed operator action; the local Pulumi stack has no DNS phase.

**Interfaces:** Consumes the final source snapshot/file delta. Produces live target ownership, a timestamp for first target write, validated DNS/TLS and CI/CD evidence. Only this task changes `DEPLOY_TARGET` to `hetzner`.

- [x] **1. Freeze deployments and writes.** Pause/hold deployment jobs for the maintenance window and wait for active jobs/host locks to finish. Put source API writes into maintenance and stop the old backend/background writers. Keep target backend stopped; avoid rehearsal changes entering the final DB. Verify both are non-writing before capture.
- [x] **2. Capture final data.** Take final full custom-format dump and S3 delta after freeze, verify transfer checksums/counts and retain the source recovery copy encrypted. Restore the target database before starting backend migrations; transactionally rewrite approved menu URL prefixes and compare actual counts/session/schema coverage.
- [x] **3. Activate the target.** Start the tested target digest and verify local readiness plus database queries. Review and apply only the planned OVH web-record changes against source exports; update the retired-domain records at their provider and eliminate stale app AAAA targets. Preserve NS/DS and mail/verification records. Set `DEPLOY_TARGET=hetzner`, release held workflows to the verified host and maintain the old API in maintenance/proxy mode through propagation. Pulumi's local stack has no DNS cutover phase.
- [x] **4. Validate live behavior.** Verify public A/NS answers, trusted HTTPS/Caddy certificates, four canonical sites and all redirects, OAuth/session cookies/CORS, PDFs, authorized mail delivery and business flows from Task 8. Merge a reviewed main-branch update to the four deployment workflows' activation descriptions so their existing path filters exercise a real push and same-commit CI gate. Verify one actual automatic deployment per app targets its digest on Hetzner while the other containers/database remain running. Check backup/health workflow results.
- [x] **5. Resolve failures using the correct rollback branch.** Before first target write use the frozen source; after target writes first freeze Hetzner and carry back its current DB/new files/URL mapping before reactivating AWS. Never run two independent writers. Record the writer switch/rollback timestamps and evidence.
- [x] **6. Record success and retain recovery.** Record observation start, live resource/image state and restore/monitoring evidence. Keep AWS and S3 available for at least seven healthy days; do not destroy them here. Update root `AGENTS.md` with the now-implemented shared-host deploy/state/storage sharp edges, replacing obsolete separate-host deployment notes.

### Task 11: Retire verified AWS resources and confirm savings

**Depends on:** verified automatic deployments, restore test and explicit execution against a concrete resource list. The original seven-day observation requirement was superseded for EC2 by the user's 2026-10-04 early-retirement request; no seven-day observation is claimed. **Deliverable:** selected obsolete infrastructure no longer incurs charges, with recoverable data retained off AWS.

**Files:** Execution log and final runbook/README source-to-target inventory; remove obsolete EC2-only workflow paths/secrets references after recovery use ends.

**Interfaces:** Consumes the retirement inventory and current Hetzner backups. Produces actual deleted/retained resource IDs and billing evidence, including exceptions that still cost money.

- [x] **1. Re-inventory and scope deletion.** Identify four London production instances, attached/detached EBS, snapshots, public IPv4 charges, logs/alarms, source menu bucket and obsolete credentials. Check the Irish test instance and CDK/Polybot ownership separately; no blind stack/bucket destruction. Review the concrete list with the task's authorized scope before destructive commands.
- [x] **2. Prove independent recovery.** Verify off-server encrypted DB/config recovery materials and R2 object copies again. Confirm no DNS records/CI jobs still target AWS and no rollback depends solely on an AWS-only artifact.
- [x] **3. Retire scoped resources.** Terminate approved instances, verify attached volumes' DeleteOnTermination behavior, explicitly handle orphaned volumes/temporary snapshots/charged logs and old S3 only when eligible. Irish test resources can be retired when their ownership/scope is established; unrelated test/CDK bootstrap/ECR leftovers are recorded until explicitly included. Remove EC2 deployment secrets only after those paths are retired.
- [ ] **4. Verify cost and operation.** Recheck enabled-region resource inventory and Cost Explorer after reporting latency; terminated compute does not imply zero EBS/log/storage charges. Record Hetzner CPX22 + IPv4 + backups, R2 and CI usage, and any remaining AWS charges. Dispatch health checks and confirm current backup recovery.
- [x] **5. Commit final documentation.** Suggested commit: `chore(ops): retire AWS deployment and document Hetzner operations`. Mark migration complete only when live functional/CD/restore checks pass and reviewed obsolete charges cease; list retained exceptions explicitly.

**2026-10-04 scope/result:** EC2 retirement is complete at the user's explicit request. All 17 enabled regions have zero live EC2 instances, EBS volumes and Elastic IPs. The latest current R2 archive restored into an isolated database; production remained healthy. S3/CDK deletion was not authorized. Step 4 remains open for billing settlement; repository workflow cleanup is prepared for review. The [execution log](../../operations/hetzner-migration-execution.md#task-11-ec2-retirement--2026-10-04) records actual resource IDs, UTC timestamps and retained recovery.

## Execution handoff ledger

Keep detailed sanitized evidence in `docs/operations/hetzner-migration-execution.md` once Task 8 creates it. Until then, use this table; task completion requires checkboxes and a concrete commit/check result, not an unsupported status claim.

| Task | State | Commit / evidence | Next prerequisite or blocker |
| --- | --- | --- | --- |
| 1 — Workspace | Complete | `0ebbb6c` — `build: add Pulumi infrastructure workspace` (base `e4b7eda`); [PR #13](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/pull/13). Frozen install, infra build/test/lint, full root tests and four amd64 Docker stages passed; evidence below. | Task 2 may start only when separately requested, from this branch tip or updated `main` after the PR merges. |
| 2 — Infrastructure | Complete | `2c69399` — protected Hetzner/R2 resources; `2d480c5` — DNS rollback/SSH adoption fixes; [PR #14](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/pull/14). Infra build/test/lint, 36 infra tests, root tests, frozen install and Ubuntu cloud-init schema passed; both review findings reproduced and fixed. | Task 3 may start only when separately requested, from this branch tip or updated `main` after merge. No real preview/apply. |
| 3 — Storage | Complete | `53e437e` — AWS/R2 adapter, safe object keys and route tests; `f420a53` — isolated Graft monorepo tooling; [PR #15](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/pull/15). Backend 79 tests, full build/test/lint matrix, frozen install, six MCP tools and four amd64 Docker checks passed; evidence below. | Task 4 requires a separate request. Live R2 upload/read/delete remains Task 9. |
| 4 — SMTP | Complete | `c69abbb` — explicit required STARTTLS, isolated SMTP fixtures and environment documentation; [PR #16](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/pull/16). Backend build/test/lint (87 tests), root tests and frozen install passed; evidence below. | Task 5 requires a separate request; real Gmail delivery remains Task 9. |
| 5 — Runtime/deployment | Complete | `aa7d5fd` — shared runtime/atomic rollouts; `b6ede98` — protected config validation/rollback; [PR #17](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/pull/17). 18 deployment tests, full root tests, infra build/lint, frozen install, Bash syntax and real Compose v2/Caddy checks passed; review findings reproduced and fixed. | Task 6 requires a separate request; live helper installation and application rehearsal remain Task 9. |
| 6 — Backup/recovery | Complete | `9476d45` — encrypted backup and verified isolated recovery; [PR #18](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/pull/18), merged at `d7ae943`. 35 runtime tests, 36 infra tests and root tests passed; evidence below. | Task 7 was separately requested; genuine R2/timer/recovery rehearsal remains Task 9. |
| 7 — CI/CD | Complete | `741f395` — staged pipelines/verified SSH/monitoring; `ed746d3` — database-backed health probe; [PR #19](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/pull/19). 32 new checks, 67 Linux checks total, 36 infra tests, full root tests, affected checks, actionlint and four full amd64 images passed; evidence below. | Task 8 was separately requested; setup, real operations and activation remain Tasks 9/10. |
| 8 — Migration tooling/runbook | Complete | `d3f4acc` — tested SQL/recovery/runbook; `c1e5de1` — rehearsal maintenance ordering/real Caddy regression. 9 PostgreSQL + 1 Caddy tests, 77 Linux checks, 36 infra tests and full root tests passed; evidence below. [PR #20](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/pull/20). | Task 9 requires a separate request and the reviewed/merged candidate; no real operations executed. |
| 9 — Provision/rehearse | Complete | [PR #21](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/pull/21) merged at `8368178`; final acceptance `788b695` carried into this branch as `70c13f2`. Shared configuration, all four manual Hetzner deployments, browser/SMTP/assets and encrypted recovery passed. See the [accepted execution log](../../operations/hetzner-migration-execution.md#final-main-workflow-acceptance--2026-10-03). | The user deferred Audit remediation and unrelated exposed-token revocations after this handoff; real production TLS/OAuth and final frozen data belong to Task 10. |
| 10 — Cutover | Complete | [PR #22](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/pull/22) merged as `aa5e0e4`; same-commit CI and all four actual automatic Hetzner deployments passed. Sole target writer, public/staff/business/PDF checks, exact cleanup, encrypted recovery and final health/capacity accepted; see the [execution log](../../operations/hetzner-migration-execution.md#task-10-single-writer-cutover--live-2026-10-04). | The user's explicit Task 11 request superseded seven-day EC2 retention. Encrypted off-server recovery material and S3 remain retained; secondary legacy registrar/nameserver transfer pending. |
| 11 — Retirement | EC2 retired; billing settlement pending | Four London instances / 98 GiB EBS, dedicated key/security group and 12 per-app EC2 secrets deleted at explicit user request. Fresh isolated R2 recovery and 50 post-retirement public checks passed; see the execution log. | Merge the reviewed workflow cleanup; check billing after reporting latency. S3/CDK remain separate scope. |

### Task 1 evidence — 2026-10-02

- Started from `e4b7edad40032b7c3dabd04d9dbb4ef5ba2e0259` on `codex/hetzner-migration-plan` in the existing isolated worktree. Used Node 24.14.1 and pnpm 11.8.0; the initial frozen install and root tests passed. Resolved Nx projects/backend targets matched the existing six-project baseline and retained the `prisma:generate` dependencies.
- `pnpm --filter @lpst/infra exec vitest run package.test.ts` initially failed both assertions for the absent workspace. After implementation, `pnpm nx run-many -t build,test,lint --projects=infra --skipNxCache` passed build/lint typechecks and 2/2 integration tests. They resolve real workspace membership, uncached preview/apply and all three root task graphs without executing cloud targets.
- `pnpm install --frozen-lockfile` passed. `CI=true NX_DAEMON=false pnpm test --skipNxCache` passed all four test targets: backend 4 suites / 11 tests, restaurant 4 timezone checks plus 304-key i18n parity, housing 222-key parity, infra 2 integration tests. The host's `NO_COLOR` was unset to avoid its conflict with Nx's `FORCE_COLOR`.
- All four repo-root `docker build --platform linux/amd64` checks exited 0: backend `--target builder`; restaurant/admin `--target BUILD_IMAGE` with `NEXT_PUBLIC_API_URL=https://api.lepetitsaintthomas.com`; housing `--target dependencies`. Both website build stages also passed their production frozen installs. Offline containers inspected each resulting image and found only `infra/package.json` under `/repo/infra`, with no infra source, stack configuration or state.
- All existing direct dependency versions/specifiers and pnpm overrides are unchanged; the backend lockfile importer is identical and its own compiler remains TypeScript 4.9.5 from the existing `^4.8.4` range. pnpm rebinds Next/next-intl's optional `@opentelemetry/api` peer and Commitlint's transitive cosmiconfig/ts-node TypeScript peer from 5.4.2 to 5.9.3. The existing JavaScript Commitlint configuration accepted the task's commit message. `allowBuilds` adds esbuild for tsx and explicitly disables protobufjs's warning-only postinstall; the release-age exclusion is limited to the exact design-pinned Pulumi SDK.
- The expected audit exception remains GHSA-f88m-g3jw-g9cj (`sharp <0.35.0`) per `AGENTS.md`; no audit remediation was attempted. Fresh read-only Superpowers review found zero Critical/Important/Minor defects. `git diff --cached --check` passed. The Pulumi project parsed with the exact CLI version requirement and no stack file; authenticated CLI/provider execution remains Task 9 verification.
- Published on `codex/hetzner-migration-plan` as [PR #13](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/pull/13) against `main`. A fresh `pnpm test --skipNxCache` passed all four targets before publication. The handoff instructions now require committing, pushing and creating a PR after each separately requested task; the PR link is included in this committed handoff.

At the Task 1 handoff, Tasks 2–11 were unstarted; no cloud login, stack creation, provisioning, production configuration, DNS change or deployment occurred.

### Task 2 evidence — 2026-10-02

- Started from merged Task 1 on `main` (`3d927dc54c76cbd7103f7f982c00d34e7c470baa`), using the existing isolated worktree. Implementation commit `2c69399` and review-fix commit `2d480c5` are on `codex/hetzner-migration-task-2`. Node 24.14.1/pnpm 11.8.0 baseline frozen install and root tests passed.
- The real Pulumi entrypoint runs in fresh mocked runtimes, with provider invocations rejected. All 28 new resource/config/bootstrap assertions initially failed against the empty program for missing resources and accepted invalid input. After implementation and review fixes, infra build/lint and all 36 tests passed, including Task 1's two workspace contracts.
- Tests verify server/IP protection and assignment, backups, creation-only SSH/bootstrap inputs, runner-reachable firewall, imports of a purchased server/IP pair, EU Standard buckets, disabled `r2.dev`, menus-only public domain/TLS/CORS, and 30-day backup expiration. Prepare imports and preserves source A/CNAME/AAAA types, contents and TTLs; cutover uses the retained IPv4 and removes stale imported AAAAs. Malformed/partial config, foreign/duplicate DNS, missing import IDs, private/malformed SSH keys and oversized bootstrap fail before provisioning.
- Fresh frozen install passed after the final template edit. After review fixes, `infra:build`/`infra:lint` and full root tests passed: 36 infra tests, backend 4 suites/11 tests, restaurant timezone/i18n checks and housing i18n parity. Lockfile changes are limited to adding the direct `yaml` dependency to the infra importer; application importers/toolchains/overrides are unchanged.
- Rendered public-key-only user data was inspected, parsed, and its Bash script syntax checked. A disposable Ubuntu 24.04 `linux/amd64` container's `cloud-init schema --config-file ... --annotate` passed with no deprecations. The initial schema pass identified deprecated `sudo: false`; the bootstrap assertion was watched failing before switching to the supported `sudo: null` (no sudo rights). Host installation/runtime verification remains Task 9; schema validation does not prove a server boot.
- Input names, defaults, import requirements and output types for Tasks 7–10 are documented in README's Infrastructure commands and `infra/Pulumi.prod.yaml.example`. Existing server imports must already satisfy the bootstrap contract; import does not execute cloud-init. Task 9 separately installs runtime secrets and the root-owned configuration helper.
- Fresh-context Superpowers review found two Important issues and no Critical/Minor findings. Both were reproduced before fixing: rollback tried to import the original ID of a deleted AAAA, and existing-server adoption tried to create an already registered SSH fingerprint. Stateful provider-boundary fixtures now pass the full prepare → cutover → prepare cycle with a fresh AAAA ID and adoption of existing SSH key IDs. Four new input rejection cases were also watched failing and passing. Final focused regressions passed 28/28; the full infra suite passed 36/36. No deferred Minor findings.
- Task 9 must use `importExistingWebRecords=true` only for initial DNS adoption, then set it false and preview unchanged DNS. Keep it false through cutover and rollback, and keep the original source inventory. Supply `sshKeyImportIds` for all already registered fingerprints; imported key names/labels are preserved. These handoff steps are also in the operator example and README.
- Ruling: use `location: nbg1` on both server and Primary IP instead of a datacenter, which hcloud 1.42.0 deprecates following Hetzner's July 2026 removal. If wrong, Task 9 must adjust placement after preview; no current cloud resources are affected.
- Ruling: add direct `yaml: 2.9.0` (already resolved in the lockfile) for structured bootstrap rendering/inspection under pnpm's strict linking. If wrong, this is one removable infra-only dependency; no app dependency resolution changed.
- Ruling: actual provider preview/provisioning/bootstrap execution remain Task 9 checks; mocks/schema establish program contracts only. If wrong, Task 9 must resolve provider or host installation incompatibility before cutover.
- Ruling: app locking/rollback, storage URL compatibility and database writer recovery remain the expressly scoped later tasks; the DNS lifecycle defect belongs to Task 2 and was fixed. If wrong, migration readiness remains incomplete until those checks pass; this task claims no live migration.
- Ruling: handoff/checklists/PR linkage are completed after implementation review and are required before finishing. If wrong, publication must wait until those records are complete.
- Fresh post-fix `pnpm nx run-many -t build,test,lint --projects=infra --skipNxCache` passed both typechecks and 36/36 tests at `2d480c5`; the Superpowers completion record covers `3d927dc..2d480c5`. Published as [PR #14](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/pull/14) against `main`; this committed handoff records the PR URL and completed checklist. GitHub CI is checked separately on the final PR head.

At the Task 2 handoff, no real cloud login, stack creation, authenticated preview/apply, production configuration/DNS/deployment or later task was performed. Task 9 owns live provisioning; Task 3 was unstarted during Task 2.

### Task 3 evidence — 2026-10-02

- Started from merged Task 2 on `main` (`3110634b1ad2f5ab95d4423f4019cef03784d17f`) in the existing isolated worktree, on `codex/hetzner-migration-task-3`. Used Node 24.14.1/pnpm 11.8.0. Implementation commits are `53e437e` (storage) and `f420a53` (the separately requested Graft setup).
- The focused storage/key/route suites initially reported 39 expected failures and 29 passing compatibility assertions. After implementation they passed 68/68; the full backend suite passed 7 suites/79 tests, including existing mail and booking behavior. Tests use real SDK clients, commands and signing with remote sends intercepted, plus local HTTP multipart requests against the authenticated menu routes; no S3/R2 request or customer email is sent.
- With every `STORAGE_*` variable absent, existing AWS defaults, explicit credentials and role credential fallback remain intact. Presence of any recognized storage variable selects complete, validated explicit configuration. Uploads preserve raw keys/content types and encode public URL segments once; signed URLs use the configured S3 API endpoint and requested expiry. Both menu deletion paths accept only configured public storage or the legacy bucket's S3 origins, decode once, and reject malformed/foreign URLs. Authentication, PDF filtering and the 10 MiB upload limit remain covered.
- `pnpm install --frozen-lockfile` and fresh `pnpm nx run-many -t build,test,lint --parallel=3 --skipNxCache --outputStyle=stream` passed all seven validation projects and their dependencies after the final tooling change: backend 79 tests, infra 36 tests, restaurant timezone/i18n checks and housing i18n parity. A final backend build/test/lint run passed at `f420a53`; changed TypeScript files passed Prettier and lint. Existing app lockfile importers and dependency/toolchain overrides are unchanged.
- All four repo-root `docker build --platform linux/amd64` checks exited 0: backend `--target builder`, restaurant/admin `--target BUILD_IMAGE`, and housing `--target dependencies`. Admin used its required `NEXT_PUBLIC_API_URL` build argument. Offline image inspections found the Graft workspace manifest but no installed Graft dependency, and no infrastructure source. This verifies the new importer does not add native developer tooling to application installs.
- Graft `0.21.1` is pinned in the separate `tools/graft` workspace. The local structural graph built and passed freshness checks (311 files, 955 nodes, 1,937 edges); map/query worked. The project-local Codex MCP command completed initialization, exposed all six tools, and returned a repository map covering every app, both libraries and infra when launched from an app directory. The handshake also passed on the host's Node 26. No model key is required for the structural graph; generated graph/cache files stay ignored. Restart Codex to load the added project MCP configuration; README documents commands and regeneration.
- Fresh-context Superpowers review of `3110634..f420a53` found no Critical, Important or Minor defects and no declined areas. Its remaining publication condition was the four Docker checks, now passed. No deferred Minor findings.
- Ruling: `STORAGE_FORCE_PATH_STYLE` is optional and defaults to `true` in explicit storage mode, matching the EU R2 contract while allowing an explicit `false`. Cost if wrong: the operator must set `true` explicitly, as already shown in `.env.example`.
- Published on `codex/hetzner-migration-task-3` as [PR #15](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/pull/15) against `main`; this handoff records the completed checklist and PR URL. GitHub CI is checked separately on the final PR head.

At the Task 3 handoff, Task 4 was unstarted. No real cloud login, authenticated preview/apply, production environment, DNS, data or deployment was changed; Task 9 owns the actual R2 test object upload/read/delete.

### Task 4 evidence — 2026-10-02

- Started from merged Tasks 1–3 on `main` (`b0551f97ee062345102b09dc7311518ff33b525a`) in the existing isolated worktree, on `codex/hetzner-migration-task-4`. Used Node 24.14.1/pnpm 11.8.0. Implementation commit `c69abbb` is `fix(mail): support required STARTTLS on port 587`. Baseline frozen install and root tests passed.
- The focused mail suite initially failed three assertions (7 passed): explicit STARTTLS was ignored, explicit `false` was ignored, and required-TLS mail was delivered to a plaintext catcher. After adding the production option alone, nine passed and the remaining fixture-isolation test failed. Resetting `MAIL_REQUIRE_TLS=false` in `configureMailEnv` made all 10 pass. The plaintext server explicitly answers STARTTLS with 502 rather than acknowledging an unsupported command.
- The configuration tests observe arguments to the real Nodemailer transport without replacing it. Runtime tests deliver only to an in-process loopback server; required STARTTLS rejects with `ETLS`/`STARTTLS` and zero captured messages. Existing UTF-8, headers, reply-to and plaintext delivery still pass. Per-test environment restoration prevents new cases from contaminating one another.
- With `MAIL_REQUIRE_TLS` absent, `requireTLS` still follows `MAIL_SECURE`; only the literal `false` disables an explicit setting. `.env.example` documents `MAIL_PORT=587`, `MAIL_SECURE=false`, `MAIL_REQUIRE_TLS=true` for Hetzner/Gmail and both flags false for a local catcher. Authentication, sender selection and the `IMail` interface are unchanged.
- Fresh `pnpm nx run-many -t build,test,lint --projects=backend --skipNxCache --outputStyle=stream` passed TypeScript/ESLint and 7 suites/87 tests; the Superpowers completion run repeated that matrix at `c69abbb` and passed. Final `pnpm test --skipNxCache` passed all four root test targets: backend 87 tests, infra 36 tests, restaurant timezone/i18n and housing i18n. Changed TypeScript files passed Prettier and `git diff --check`. No dependency, lockfile or toolchain changes; the existing Nodemailer 9/v6 typings constraint and separate audit advisory remain intact.
- Fresh-context Superpowers review of `b0551f9..c69abbb` found no Critical, Important or Minor issues. No corrections or deferred minors. The review checked the five cross-task concerns for interactions with this four-file implementation.
- Ruling: successful Gmail delivery from Hetzner remains Task 9, as the plan requires. Cost if wrong: SMTP connectivity or successful-upgrade issues must be resolved there before cutover.
- Ruling: unchanged operational behavior in Tasks 1–3 and 5–10 was reviewed for interaction with this change instead of revalidating separately scoped tasks. Cost if wrong: a missed integration issue must be resolved by later runtime/rehearsal checks before cutover.
- Graft's review-time auto-refresh regenerated its marked `AGENTS.md` block and created `opencode.json`. Restored the committed navigation instructions, removed the generated file and recorded this confirmed tool side effect outside the generated block in root `AGENTS.md`. No Graft implementation changed.
- Published on `codex/hetzner-migration-task-4` as [PR #16](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/pull/16) against `main`; this committed handoff records the completed checklist and PR URL. GitHub CI is checked separately on the final PR head.

At the Task 4 handoff, Task 5 was unstarted. No production environment, customer email, cloud resource, DNS, data or deployment was changed; Task 9 owns the real Gmail delivery check.

### Task 5 evidence — 2026-10-02

- Started from merged Tasks 1–4 (`b9ae327`) in the existing isolated worktree on `codex/hetzner-migration-task-5`. Used bundled Node 24.19.0/pnpm 11.8.0 locally and Node 24.14.1 in disposable Linux tests. Implementation `aa7d5fd` adds the shared runtime/rollouts; review fixes are `b6ede98`. Baseline and final frozen installs passed without lockfile, dependency or app toolchain changes.
- The 14 initial deployment tests failed because the required scripts did not exist, then passed with real Bash/flock/filesystem transactions and Docker/Caddy/curl/systemctl fakes. They cover exact service/repository/digest validation, data-only image state, concurrent service/config operations, targeted `--no-deps` updates, pull/start/health failures, rollback failure reporting, config validation/reload recovery, unsafe staging rejection and first-install behavior.
- `compose.yaml` matches the spec's five services, loopback ports, non-root housing user, 3,328 MiB total container memory limits, PostgreSQL readiness dependency, persistent `/opt/lpst/data/postgres`, backend's read-only dotenv mount and rotated logs. Real Compose v2.33.0 `config` and rendered JSON assertions passed with disposable env inputs; omitting `BACKEND_IMAGE` failed visibly. Caddy v2.11.4 validated the shared routes/headers/redirects with container networking disabled.
- Deployments parse `/opt/lpst/image-refs.env` as four exact repository digests, hold `/opt/lpst/deploy.lock` through state/start/health/recovery, pull before committing state and atomically replace refs. Handled failures restore previous refs and attempt only the affected image while returning failure; unrelated services/data/images remain intact. Health checks stay on loopback, never follow public redirects and are bounded to 120 seconds.
- Configuration payloads use unique `/opt/lpst/staging/config.*` directories containing Compose/Caddy and the three scripts; only a fresh stack accepts initial image refs. Root-private snapshots live under `/var/lib/lpst/config-history`. The separately installed entrypoint is `sudo /usr/local/sbin/lpst-apply-config <unique-staging-directory>`; Task 9 installs its trusted root-owned copy/sudoers policy. Installation validates and replaces files/reloads changed Caddy, starts no containers, and permits the operator to start PostgreSQL alone before restore. Secret env files are transferred separately. Full path/command contracts are in `deploy/hetzner/README.md`.
- Fresh-context Superpowers review independently passed the original 14 tests and identified two Important installer defects: failed rollback copies could rename partial files, and root Caddy validation could provision external log writers before snapshots. Both were reproduced. Four new regressions failed on partial file replacement, real Caddy external logging/import acceptance and root validation UID; all 18 passed after fixes. Copies/install/rename now propagate failure explicitly. Caddy adaptation/validation use its service UID and the exact private snapshot over stdin; external imports/environment substitutions, file/network log writers and explicit storage are rejected before provisioning. Tests include the real Caddy binary and a protected-file sentinel. No Critical issues or deferred minors.
- After fixes, fresh infra build/lint and `pnpm test --skipNxCache` passed all four root targets, including backend 87 tests, infra 36 tests and deployment 18 tests. Per-script `bash -n` and `git diff --check` passed. The completion command repeated all 18 Linux deployment tests at `b6ede98`; no real cloud/SSH/database operation was performed.
- Ruling: config installation does not reconcile running containers, preserving PostgreSQL-only startup and preventing unrelated recreation. Cost if wrong: Compose changes requiring recreation need explicit service rollouts.
- Ruling: Caddy configuration uses the inline `security_headers` snippet, console logging and default TLS storage; restricted external features require an explicit installer policy update. Cost if wrong: advanced Caddy configuration waits for that policy change.
- Ruling: backend backup and schema/data recovery remain Task 6/the runbook, as scoped. Cost if wrong: operational backend rollout must wait for recovery verification.
- Ruling: live sudoers/bootstrap, registry access, public TLS/OAuth and real application compatibility remain Task 9 checks. Cost if wrong: rehearsal resolves incompatibilities before cutover.
- Ruling: production-load memory sufficiency remains rehearsal evidence within CPX22. Cost if wrong: adjust limits or resolve capacity before cutover.
- Ruling: untrappable SIGKILL/power-loss recovery requires retained files/images and the later operator runbook. Cost if wrong: interrupted deployment requires manual recovery.
- The review's publication/checklist item is completed in this committed handoff, rather than deferred. Published as [PR #17](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/pull/17) against `main`; GitHub CI is checked separately on the final PR head. Graft's generated wiring was restored without changing the committed navigation instructions.

Task 5 is complete and published. Task 6 remains unstarted; no production environment, resource, DNS, database writer or deployment target was changed. Backend backup gating must be added in Task 6 before live rollout, and Task 9 owns host installation/runtime rehearsal.

### Task 6 evidence — 2026-10-02

- Started from merged Tasks 1–5 (`d698b8f`) in the existing isolated worktree, on `codex/hetzner-migration-task-6`. Implementation `9476d45` is `feat(ops): add encrypted PostgreSQL backup and restore`. Final frozen install used bundled Node 24.19.0 and the project's pnpm 11.8.0; dependency, lockfile, toolchain and production runtime pins are unchanged.
- The initial 34 backup/deployment checks failed against the missing commands. New tests exercise dump/encryption/upload errors, credential/config rejection, private atomic markers, unique UTC keys, interruptions, shared-lock serialization and inherited-lock refusal. Backend startup is blocked by a failed fresh backup even with an existing marker; all three website rollouts work without backup credentials and never dump PostgreSQL. A later regression exposed a directory marker being reported as successful; it was watched failing, fixed to refuse non-regular destinations, and passed. Final suite: 35/35.
- Backups stream the complete custom-format database dump into age without a plaintext archive. Only completed ciphertext is uploaded to the private EU `lpst-db-backups` bucket with explicit bucket credentials; the marker advances atomically only after upload. The existing IaC lifecycle retains encrypted backups for 30 days. Restore uses a separately supplied private identity, refuses the live/maintenance/unsafe or existing database, streams into `pg_restore --exit-on-error --single-transaction`, and cleans up only its newly created target on failure.
- The real recovery fixture starts disposable PostgreSQL 15 on a private Unix socket, generates a temporary age identity and uses a local upload double. It verifies a representative booking, session JSON, `_prisma_migrations`, a second schema/view, actual row counts, column/object coverage and identity-sequence continuation. Corruption rejects recovery and removes the new isolated target; the source stays unchanged. Local backup plus isolated recovery took approximately 0.2 seconds in the fixture, which is not a production RTO. The server, fixture data and private identity are removed afterward.
- Fresh infra build/test/lint passed (36 infrastructure tests plus 35 Linux runtime tests), as did all four root test targets (backend 87 tests, infra/runtime, restaurant timezone/i18n and housing i18n). All Bash scripts passed syntax checks; systemd units passed `systemd-analyze verify` against a disposable Linux root, and the UTC hourly expression parsed correctly. These checks also run through the existing `infra:test:deploy`/CI inputs. The completion script repeated all 35 tests at `9476d45`.
- Fresh-context Superpowers review of `d698b8f..9476d45` found no Critical, Important or Minor issues and independently passed systemd verification and all 35 tests. No deferred minors. The reviewer’s operational/unchanged-area exclusions are resolved by the rulings below; checklist and publication are completed as part of this handoff.
- Ruling: complete encrypted ciphertext is staged before upload, so an upstream failure cannot publish a truncated archive. Cost if wrong: reserve temporary disk space equal to one encrypted dump.
- Ruling: backup/restore commands are added to the existing configuration transaction; trusted root-owned systemd units are installed separately by the Task 9 operator, not from arbitrary staged privileged payloads. Cost if wrong: unit updates need operator installation.
- Ruling: actual R2 permissions/upload/download, host timer execution and production recovery performance remain Task 9. Cost if wrong: rehearsal must resolve operational incompatibilities before cutover.
- Ruling: external missing/stale-marker alerting remains Task 7. Cost if wrong: target activation waits for alerting integration.
- Ruling: DNS, one-writer cutover and post-write recovery remain Tasks 8/10; this task changes no live writer. Cost if wrong: cutover waits for those recovery checks.
- Ruling: unchanged application dependencies/storage and IaC protection rely on completed Tasks 1–3, with live integration checks in Task 9. Cost if wrong: missed interactions require rehearsal fixes.
- Graft indexing/querying again regenerated only the marked navigation block and `opencode.json`; restored the committed instructions and removed the generated wiring before publication. README records the marker, env/identity, timer installation and on-host command contracts.

Task 6 implementation and review are complete. Task 7 remains unstarted; no cloud resource, production configuration, R2 upload, database writer, DNS or deployment target was changed. Task 9 owns installation, genuine R2 recovery and target rehearsal. Published on `codex/hetzner-migration-task-6` as [PR #18](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/pull/18) against `main`; this committed handoff records the completed checklist, implementation/review evidence and PR URL. GitHub CI is checked separately on the final PR head.

### Task 7 evidence — 2026-10-02

- Started from merged Tasks 1–6 (`d7ae943`) in the existing isolated worktree, on `codex/hetzner-migration-task-7`. Implementation `741f395` is `ci: add staged Hetzner and Pulumi deployments`; review fix `ed746d3` is `fix(ops): verify application database availability in health checks`.
- Application workflows preserve per-app environments, app/shared-library filters (including housing docs exclusions), the unfiltered same-commit CI gate and manual recovery. Automatic target defaults to EC2; a main-only `current|hetzner` dispatch can rehearse the target without changing it. Build/push publishes amd64 `latest` and `sha-<commit>` images. Hetzner receives the exact build output digest over strict verified SSH and runs the installed locked service script; target loopback health precedes completion. Public runner HTTPS verification remains enabled for production deployments and is withheld as target evidence when prepare DNS still reaches EC2.
- Infrastructure previews exclude forks/Dependabot and use the protected `infrastructure` environment; main apply waits for same-commit CI, with explicit main dispatch. Pulumi CLI 3.267.0, Node 24/root frozen install and `work-dir: infra` remain fixed. The workflow restores the last deployed encrypted stack configuration and never creates a missing stack. Setting `PULUMI_STACK` only after initial operator prepare/adoption updates activates this automation.
- Shared config has a distinct non-cancelling concurrency group and main-only dispatch. Automatic config writes wait for `DEPLOY_TARGET=hetzner`. Unique staging includes exactly the allowed Compose/Caddy/runtime scripts and invokes the already installed root-owned helper; no private env files, initial refs, timer units or privileged executable replacements are deployed. The host lock still coordinates config, backup and individual service transactions. GitHub's single pending-run behavior and explicit recovery dispatch are documented.
- Health runs every six hours after activation and supports a manual prepare rehearsal. It checks four public HTTPS endpoints after cutover, all four target loopback services, a bounded anonymous database-backed application read, backup-marker validity/age <=90 minutes and filesystem usage <85%. Bodies are discarded; database redirects/errors/timeouts fail. Memory/swap and host OOM count since boot are reported. Summaries record elapsed seconds/approximate rounded runner minutes; actual billing and observed notification latency remain live evidence. Public TLS remains pending during prepare. No paid monitor or custom messages were added.
- New tests were run before implementation: 30 checks, 29 expected failures (the existing unfiltered CI contract already passed). Target resolution covers both phases/manual choices plus invalid input; CI polling covers success/failure/cancellation/missing runs. YAML contracts enforce filters, trusted preview gates, exclusive deploy paths/digest inputs and activation. SSH setup is exercised with real disposable OpenSSH keys and offline `ssh -G`; host tests exercise marker/disk/service failures and diagnostics. The first green run exposed only the test's omitted existing housing documentation exclusions, which were restored without changing production filters.
- Fresh-context Superpowers review independently passed focused checks and actionlint, found no Critical/Minor issues and one Important issue: HTTP liveness plus a recent backup could hide a current DB failure. Verified the existing public blocked-dates route reaches Prisma `findMany` and propagates exceptions, then watched two new monitor tests fail before adding the bounded one-day read. HTTP 500, redirect and transport timeout all fail while healthy liveness/fresh backup remain; successful reads discard bodies. Final host checks 11/11, focused new checks 32/32, full Linux suite 67/67. No deferred minors; the regression/full-suite run closes the single fix pass.
- Final frozen install used bundled Node 24.19.0/pnpm 11.8.0. Affected build/test/lint passed, as did fresh infra build/lint (36 infrastructure tests) and full root tests (backend 87 tests, Linux runtime/recovery/workflow/health, restaurant timezone/i18n and housing i18n). Actionlint 1.7.12 passed every workflow; Bash syntax and git diff checks passed. One Docker Hub TLS timeout during a fixture build was resolved on retry; there are no unresolved check failures. App dependencies, backend toolchain, lockfile, overrides and app Dockerfiles are unchanged.
- All four **full final images** built from the repository root with `--platform linux/amd64` and the production public API build argument. Inspected local image IDs: backend `3eae49e6eb3c`, restaurant `9e7d4cb91974`, admin `b0efbd0d0e5e`, housing `fa838c933e02`; every final image reports `linux/amd64`. These are local image IDs, not registry release digests. No image was pushed to Docker Hub or run against production.
- Remote read-only variable inspection confirmed `DEPLOY_TARGET` and `PULUMI_STACK` absent. No GitHub variable/secret, cloud resource, runtime configuration, database writer or DNS target was changed. CI explicitly runs offline workflow contracts for edits outside Nx roots; Linux runtime cache inputs now include `.github/**` and its fixture installs OpenSSH. Graft regenerated its marked block/opencode wiring again; restored the committed navigation block and removed only generated wiring before publication.
- Ruling: use small shared runner SSH and read-only host scripts alongside the planned workflows, so transport and diagnostics are executable/testable. Cost if wrong: two focused scripts to maintain.
- Ruling: enable `PULUMI_STACK` only after the operator's successful initial prepare/adoption updates, then refresh deployed encrypted config in CI. Cost if wrong: Task 9 must persist final phase/adoption settings before enabling automation.
- Ruling: automatic shared config waits for Hetzner activation, with main dispatch during prepare. Cost if wrong: prepare config updates require manual dispatch.
- Ruling: the reviewer relies on the executor's four full amd64 builds; image/runtime compatibility is still checked in Task 9. Cost if wrong: rehearsal blocks activation on image/runtime incompatibility.
- Ruling: resource protection/adoption/provider previews stay with Task 2 definitions and Task 9 live verification; no resource code changed here. Cost if wrong: Task 9 must resolve provider/import behavior before cutover.
- Ruling: unchanged rollout/rollback and installer internals rely on Task 5 and rerun Linux tests; Task 7 consumes their installed interfaces. Cost if wrong: rehearsal must resolve runtime/permission integration failures.
- Ruling: unchanged legacy/R2 URL/key behavior relies on Task 3 tests and Task 9 menu integration. Cost if wrong: menu acceptance must catch missed interactions before activation.
- Ruling: writer switching/reverse transfers/recovery after new writes remain Tasks 8/10. Cost if wrong: cutover must wait for those explicit safety/recovery gates.
- Ruling: genuine credentials/fingerprints/cloud permissions/TLS and billed Actions measurements remain Task 9/live evidence. Cost if wrong: rehearsal blocks activation until they are established.
- Ruling: retain existing EC2 deployment mechanics for coexistence. Cost if wrong: legacy rollout weaknesses persist until cutover.

Task 7 implementation, validation and review fixes are complete. Task 8 remains unstarted. Task 9 owns operator bootstrap, secure inputs and genuine workflow/restore/TLS rehearsals; Task 10 owns production activation. Published on `codex/hetzner-migration-task-7` as [PR #19](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/pull/19) against `main`; this committed handoff records its checklist, review/verification evidence and PR URL. GitHub CI is checked separately on the final PR head.

### Task 8 evidence — 2026-10-02

- Started from merged Tasks 1–7 (`8046479`, Task 7 PR #19) in the existing isolated worktree on `codex/hetzner-migration-task-8`. Implementation `d3f4acc` is `docs(ops): add tested migration and rollback runbook`; review fix `c1e5de1` is `fix(ops): preserve rehearsal API maintenance across configuration`. Task 8 creates repository artifacts only; Tasks 9–11 remain unstarted.
- Transactional psql SQL accepts quoted, approved, non-overlapping HTTPS prefixes with trailing slashes, changes only exact literal `Menu.pdfUrl` prefixes, preserves encoded suffixes and prints only the committed change count. Verification uses a repeatable-read read-only snapshot with actual counts for every user table/schema, mandatory session/migration coverage, applied/unfinished/rolled-back migration counts and remaining legacy URLs. Customer/session/dump contents are never reported.
- Nine real PostgreSQL 15 tests on private Unix sockets cover scoped/idempotent/null/foreign/encoded URLs, literal wildcard characters and SQL quotes, missing/unsafe/overlapping inputs, transactional failure, actual counts despite stale statistics, required schema coverage, complete custom-format recovery, retained old DB/NOLOGIN app ownership and pre-freeze/post-switch reverse recovery. NOLOGIN plus connected-writer termination rejects stale writers; fresh target rows/sessions and identity-sequence state survive reverse recovery while the stale source stays unchanged. Initial SQL RED was 8 expected failures against absent scripts; negative cases were strengthened so missing files cannot satisfy them. GREEN was 8, then 9 with the ownership/retained-DB case.
- The runbook gives labeled operator/source/target commands for private discovery/env capture, DNS export/import/DNSSEC, protected stack/SSH adoption and persisted adoption=false, trusted root helper/sudo policy, explicit separate AWS/R2 credentials/endpoints, metadata and byte checks, encrypted snapshots, stopped-target restore before startup and app-role ownership, isolated-only genuine R2 recovery, single-writer activation and cached DNS, all canonical/alias/AAAA records, and separate pre-write/post-write recovery with current target data/files and reverse URL mapping. Its sanitized execution template keeps live gates pending, including functional/TLS/OAuth/CORS/PDF/authorized STARTTLS, backup/timer/restore/capacity/monitoring evidence.
- Fresh-context Superpowers review of `8046479..d3f4acc` independently passed all 9 migration tests and diff checks. Critical 0, Important 1, Minor 0. The Important finding was a concrete race: config replaces the API maintenance route while rehearsal LOGIN was already open. Re-graded as Important and fixed in one pass: config success plus disable/drain precedes installation and public checking of a generated maintenance route, then app LOGIN/deployment. The real Caddy regression failed against the pre-fix runbook (public POST 200, one synthetic backend write), then passed (503, zero backend writes, loopback read 200). An explicit HTTP client corrects Node fetch's ignored fixture Host header. No re-review or deferred minors.
- Bundled Node 24.19.0/pnpm 11.8.0 frozen install and infra build/test/lint passed. The final full root tests passed all four projects plus Prisma generation: backend 87 tests, infra 36 tests, Linux runtime/recovery/workflow/health/migration/rehearsal 77 checks, restaurant timezone/i18n and housing i18n. Both infra test cache inputs include the executable runbook; Nx confirms editing that file alone affects infra. All 35 runbook Bash blocks parse without execution; local links and diff checks pass. No app dependencies, toolchains, lockfile, overrides, Dockerfiles or deployment workflow behavior changed.
- Ruling: use non-overlapping literal HTTPS prefixes for suffix-preserving idempotence. Cost if wrong: the operator must approve and map every actual legacy prefix.
- Ruling: stopped live restore uses verified local maintenance authentication, frozen app LOGIN, retained DB and `--role` ownership mapping; the isolated recovery helper never replaces the live DB. Cost if wrong: Task 9 must resolve socket authentication and additional role/grant mappings before readiness.
- Ruling: paired explicit rclone remotes clear ambient overrides, verify metadata/bytes and retain unreferenced old S3 objects on reverse copy. Cost if wrong: Task 9 must resolve provider metadata compatibility and later review surplus cleanup.
- Ruling: install temporary HTTP API maintenance only after config success and disable/drain, before rehearsal LOGIN; restore the reviewed HTTPS config during coordinated cutover. Cost if wrong: config revisions must repeat freeze/config/guard checks, and Task 10 must restore canonical TLS routing.
- Ruling: actual cloud credentials, SSH/socket authentication, provider permissions, DNS imports/protection need Task 9 evidence. Cost if wrong: access/provider incompatibilities block cutover until resolved.
- Ruling: real S3/R2 metadata, private access and public PDF behavior need Task 9 evidence. Cost if wrong: menu/backup compatibility blocks activation.
- Ruling: actual certificates, OAuth sessions and Gmail delivery need live Task 9/10 evidence and authorized synthetic records/recipients. Cost if wrong: failed TLS/auth/mail gates block activation or require recorded recovery.
- Ruling: production restore duration, capacity, hourly timer, notification latency and billed Actions use need measurement; fixture speed is not an RTO. Cost if wrong: operational shortcomings must be corrected before readiness.
- Ruling: unchanged Docker dependencies, storage adapter and rollout implementation rely on completed prerequisite validation plus rerun root/runtime suites. Cost if wrong: missed interactions require Task 9 rehearsal fixes.
- Ruling: provisioning, cutover and retirement remain outside Task 8 authorization. Cost if wrong: later phases still require the user's request and their acceptance gates.
- Graft regenerated only its marked AGENTS navigation block and `opencode.json`; restored that generated wiring while retaining the new concise migration notes. No cloud login, authenticated preview/apply, secret/variable/workflow-state change, production config/data/email, DNS switch or deployment occurred. Task 9 owns prepare provisioning and genuine rehearsal; Task 10 owns activation; Task 11 owns separately reviewed retirement.

Task 8 implementation, validation and the single review fix are complete. Published on `codex/hetzner-migration-task-8` as [PR #20](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/pull/20) against `main`; this committed handoff records its completed checklist, implementation/review evidence and PR URL. GitHub CI is checked separately on the final PR head. Task 9 requires a separate request and the reviewed/merged candidate; no later task or production operation was executed.

### Task 9 historical intermediate candidate handoff — before acceptance

The approved OVH DNS/private EU R2/local encrypted state revision is published as [PR #21](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/pull/21) on `codex/hetzner-migration-task-9`. Implementation `03f8659`, single review fix `8df5817`; [CI passed on that code head](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/actions/runs/37064856845). The final head's CI is checked separately after publishing this handoff.

- Fresh-context whole-branch review found no Critical issue, one Important rollback asset dependency and one Minor stale Task 10 Files/DNS-phase sentence. The Important issue was fixed with 11 asset-only startup/HTTP checks observed RED→GREEN; the complete backend suite passed 132 tests plus build/lint. The Minor stays deferred before Task 10. No second review was substituted for the regression/full-suite fix verification.
- Infra build/lint and 28 tests, 78 real Linux deployment checks, and the full amd64 backend image build passed. The standalone built image read six actual private R2 PDFs with matching hashes/HEAD/Range/cache/CORS without DB/OAuth/ session/SMTP configuration; writes remain rejected/maintenance. Actual scoped R2 CRUD and cross-bucket isolation passed; synthetic objects were removed.
- Protected target/buckets, repaired imported-network adoption, local encrypted state recovery, approved SSH pinning exception, root helper/sudo policy, disabled backup units, GitHub SSH preparation and consistent initial source snapshot evidence are recorded in the sanitized execution log. Credentials, source records and recovery archives remain private off-server.

This candidate must be merged before the main-only new-route workflow rehearsal; its publication does not claim completed Task 9 readiness. Zone reconciliation, installed runtime/data, genuine encrypted DB recovery, timer advance and successful workflow/health acceptance remain pending. Production application DNS, source writers and deploy-target/state activation variables remain unchanged. Tasks 10/11 are unexecuted; the Task 9 checklist remains open until live gates pass.

The paragraph above is the historical pre-merge handoff. Task 9 subsequently passed its operational rehearsal and main-workflow acceptance at `8368178`; the [final acceptance record](../../operations/hetzner-migration-execution.md#final-main-workflow-acceptance--2026-10-03) was published as `788b695` and is carried into Task 10 as `70c13f2`. The current checklist/table now reflects that completed rehearsal, with its security gates still applying before cutover.

### Task 10 accepted handoff — 2026-10-04

- Used the existing isolated worktree from main `8368178`, with final Task 9 acceptance carried as `70c13f2`. Scope remains Task 10; Task 11 has not started.
- The user authorized maintenance after readiness, deferred the 3 critical and 47 high dependency findings until after migration, and confirmed unrelated `reltide`/`gloups` token revocations will be handled later. AWS refresh succeeded.
- Final source freeze accepted 09:20:28 UTC, final full encrypted snapshot and six-object delta verified, target stopped restore accepted 09:25:33 UTC. Counts/schema/ownership/sessions/migrations matched; three menu URL prefixes rewritten with zero changes on repeat.
- `writer_opened_at` recorded before LOGIN/startup at **09:26:24 UTC**. Target activation accepted 09:26:47. Source backend stopped/restart disabled, app NOLOGIN and actual writer connections zero; no enabled subscriptions. All subsequent recovery must preserve current target data/files before AWS reuse.
- Seven web A records now target `188.245.18.89`; legacy CNAME and existing assets, NS/DS, mail/verification records preserved. Both-authority/recursive checks and DNSSEC passed. OVH's TXT import TTL normalization was corrected narrowly and final stored/effective TTLs reconciled against approved exports.
- All eight app/alias hostname TLS checks, redirects and 50 public/direct-target route/security/CORS/PDF checks passed again after all automatic deployments at 10:45:34 UTC. Real staff session continuity, logout, fresh user-completed Google sign-in and actual Secure / HttpOnly / SameSite=Lax cookie verified; staff views read the target API.
- Four live browser forms succeeded. Seven approved messages accepted over STARTTLS by Gmail, within the ten-message budget; newsletter label exception explicitly approved. Exactly five owned synthetic business rows removed; two distinct gift-card IDs verified without payment. No customer mail replay.
- Live menu upload/activate/replace/deactivate/delete, encoded keys and both current/legacy-origin deletion passed in an exclusive editing window. Original rows/objects preserved; exact fixtures cleaned. Canonical Caddy hash, config workflow and hourly timer restored by 09:59:56; PostgreSQL never restarted.
- `DEPLOY_TARGET=hetzner` and six resumed workflows verified. Main public/host/DB [health run 37192769342](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/actions/runs/37192769342) passed. Natural 10:00 UTC encrypted backup succeeded; its predecessor was genuinely recovered into a new isolated DB in 11.94 s. Local passphrase state stays authoritative with `PULUMI_STACK` unset.
- Preparation baseline passed Node 24.14.1/pnpm 11.8.0 frozen install, backend 132 tests, infra 28, Linux 79, website checks, 21 workflow contracts and actionlint. The four workflow edits change comments/manual input descriptions only; existing path filters and same-commit CI gates proved automatic Hetzner delivery after the reviewed, user-approved main merge.
- [PR #22](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/pull/22) merged at 10:37:04 UTC as `aa5e0e4a18335686a01bd830a9b947e37d49b9cf` after exact-head CI/review and explicit user approval. [Same-commit main CI 37195944548](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/actions/runs/37195944548) and actual push deployments for [backend 37195944547](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/actions/runs/37195944547), [restaurant 37195944543](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/actions/runs/37195944543), [admin 37195944545](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/actions/runs/37195944545) and [housing 37195944579](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/actions/runs/37195944579) all passed. EC2 steps skipped; saved and running image digests match the workflow outputs recorded in the execution log.
- Docker events verified independent app replacements with at least four of five services running throughout; PostgreSQL's container/image/start time stayed unchanged and all five containers have zero restarts. The backend's fresh encrypted pre-start R2 backup succeeded.
- [Final main health 37196436657](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/actions/runs/37196436657) passed at 10:46:23 UTC. Current 20-file runtime/config/registry and both host role archives were encrypted off server and fully decrypted for verification; accepted envs, saved automatic refs, canonical Caddy/root helper match. Age identity stays off both hosts. Required SMTP STARTTLS/auth passed without sending another message; staff session and fresh target API reads passed again at 10:54:45 UTC with temporary cache settings restored.
- Final 10:50:08 UTC source/target/provider checks accepted the sole target writer, active successful hourly timer and 10:43:01 encrypted backup, four loopbacks/DB read, disk 20%, available RAM 2,813 MiB, no swap/OOM kills, protected CPX22/retained Primary IP/daily backups and all four running AWS recovery hosts. No AWS resource/credential was retired.
- Task 10 checklist is complete. Observation starts **2026-10-04 10:55:20 UTC** (**13:55:20 Europe/Helsinki**). Keep AWS/S3 for at least seven healthy days; earliest retirement review **2026-10-11 10:55:20 UTC**, subject to healthy observation and separately authorized Task 11. Reverse recovery remains separately controlled and must preserve current target data/files.
- Legacy registrar transfer is a secondary requested operation. Its existing Hostinger A already targets Hetzner. The user completed €0 OVH zone order `260847324`; EPP regeneration/direct OVH entry and paid legal checkout remain a human handoff. Both OVH shadow authorities match live A/CNAME/TTLs as of 10:15:55 UTC; the new Hostinger nameservers are staged but unsaved pending their separate at-action approval. Preserve both zones through the old NS cache before paid transfer. No registrar or nameserver transfer is claimed complete; this secondary work does not block the existing legacy web cutover.

Review scope rulings:

- App/infrastructure/rollout logic is unchanged. Accepted Task 9 image builds, protected imports, real shared-lock rollout and final stopped restore evidence stand; the new image refs passed actual automatic deployment and final health checks before Task 10 acceptance.
- Private command reviews resolved restart-policy restoration, full archive decryption drain, type-based menu ownership concurrency and mixed-case menu guard bypass before execution. No remaining Critical/Important findings in those reviewed operations; final whole-branch review accepted exact head `2bca446` before the user-approved merge.
- Fresh source/target and provider checks preserve recovery and sole-writer guarantees. A stale-source DNS switch is never an authorized post-write recovery. Audit remediation remains deferred by explicit user decision.
- Final post-merge evidence review matched the automatic workflow, recovery, public/staff and sole-writer summaries with no Critical/Important discrepancies. Documentation diff checks passed; this acceptance record is published on the Task 10 branch without another runtime deployment or main merge.
