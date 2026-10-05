# lepetitsaintthomas

Le Petit Saint Thomas — Nx + pnpm monorepo consolidating the three former org repos, imported with their full git history.

## Layout

| Path | App | Stack |
| --- | --- | --- |
| `apps/backend` | REST API (bookings, contact, gift cards, blocked dates, admin auth) | Express + Prisma (PostgreSQL), TypeScript clean architecture |
| `apps/website-restaurant` | Restaurant site — lepetitsaintthomas.com | Next.js App Router + next-intl |
| `apps/website-admin` | Admin backoffice — admin.lepetitsaintthomas.com | Next.js App Router (French only, no next-intl) |
| `apps/website-housing` | Gîte site (Le Clos du Petit Saint Thomas) | Next.js App Router + next-intl |
| `libs/api-hooks` | Backend-API SWR hooks + types + `API_URL` config (`@lpst/api-hooks`) | Raw-TS workspace lib |
| `libs/shared-ui` | Brand UI components + `cn` util (`@lpst/shared-ui`) | Raw-TS workspace lib |
| `infra` | Infrastructure tooling (`@lpst/infra`) | Pulumi TypeScript, Hetzner + Cloudflare |

Each app keeps its own `package.json`; dependencies install once at the root through the pnpm workspace (single `pnpm-lock.yaml`). The admin backoffice was extracted from website-restaurant's former `/admin` tree; the code both sites share lives in `libs/` and is consumed as raw TypeScript via `transpilePackages` (the restaurant site permanently redirects `/admin` to the admin host).

## Common commands

```sh
pnpm install                          # install everything (root)

pnpm nx run-many -t build,test,lint   # full matrix, all projects
pnpm build / pnpm test / pnpm lint    # same, via root scripts
pnpm check                           # lint + format check, whole workspace
pnpm fix                             # safe lint fixes + formatting
pnpm format / pnpm format:check       # formatting only

pnpm nx run backend:build             # one app, one target
pnpm nx run website-restaurant:dev    # dev server (restaurant, :3000)
pnpm nx run website-admin:dev         # dev server (admin backoffice, :3001)
pnpm nx run website-housing:dev       # dev server (housing)
pnpm nx run backend:start:dev         # backend dev server (needs local DB)

pnpm nx show projects                 # list projects
```

Nx infers targets from each project's `package.json` scripts and caches build/test/lint. Backend targets depend on `prisma:generate`, so the Prisma client is generated automatically. The libs' `build` target is a standalone typecheck (`tsc --noEmit`); their real compilation happens inside the consuming Next builds.

Nx project names are `backend`, `website-restaurant`, `website-admin`, `website-housing`, `api-hooks`, `shared-ui`, `infra` and `graft-tooling` (set via `nx.name`, independent of package names). The developer-only `graft-tooling` package has no build/test/lint targets.

## Linting, formatting, and Git hooks

[Ultracite](https://www.ultracite.ai/docs) is installed once at the root with Oxlint and Oxfmt. `oxlint.config.ts` extends core, React, Next, and anti-slop; backend Jest tests also receive the Jest preset. `oxfmt.config.ts` shares the formatter settings across apps, libraries, infrastructure, and deployment tools. Generated outputs and lockfiles are excluded. Handlebars email templates stay excluded because formatting can damage their HTML; `pnpm --filter ./apps/backend format` still runs Prisma's own formatter after Oxfmt.

`pnpm lint` runs each package's lint target through Nx, retaining backend and infra typechecks. `pnpm check` also checks root files, docs, scripts, and deployment tools; CI runs it on every change. `pnpm fix` applies safe fixes and formatting. Package-local `lint`, `lint:fix`, `format`, and `format:check` scripts use the same root configs. Shared configs are Nx inputs, so changes invalidate cached results; mutating targets are never cached.

A root [Husky/lint-staged pre-commit hook](https://www.ultracite.ai/docs/git-hooks) runs the locked local Ultracite on staged source, config, and documentation files. lint-staged re-stages fixes and preserves partially staged edits. `pnpm install` installs hooks automatically in a developer checkout; CI, production, and Git-less Docker installs skip hook installation. Set `HUSKY=0` to disable hooks for an installation or commit. App-local Husky/commitlint and ESLint/Prettier configs were removed during this migration.

Use Node 24 or newer for workspace development. The root VS Code settings and extension recommendation enable Oxc fixes and formatting on save.

## Code navigation with Graft

[Graft](https://github.com/trailhq/Graft) is pinned in the `tools/graft` workspace. The root command runs its local CLI; isolating it keeps native parsers out of filtered application Docker installs (pnpm includes root dependencies there). Its structural graph covers all apps, shared libraries and infrastructure using local tree-sitter parsing; no model key is needed. After a frozen install:

```sh
pnpm graft build
pnpm graft check
pnpm graft map
pnpm graft ask "menu upload and deletion" --source
```

Run these from the repository root. Queries automatically refresh changed source files. `graft/` and `.graft/` are ignored local caches, excluded from Docker contexts. Keep the graph out of Git and rebuild it in each checkout. Root `AGENTS.md` records the navigation workflow, and `.codex/config.toml` registers the pinned MCP server for this trusted project. Restart Codex after installing to load its six tools. The MCP command resolves the workspace root even when a chat starts inside an app.

To refresh the generated agent instructions, run `pnpm graft init --agents agents --no-global --no-mcp --no-hooks --no-build`. This keeps setup local to the repository. Structural commands do not use an LLM; `--deep` is optional and requires separately configured provider credentials.

## Shared Hetzner runtime

[Deployment runtime and commands](deploy/hetzner/README.md) document the shared Compose/Caddy files, locked service rollouts, configuration installer and offline checks. Live provisioning and activation remain gated by the migration plan.

## Infrastructure commands

Use Node 24 and pnpm 11.8.0 at the repository root. `infra` pins the Pulumi core SDK/CLI to 3.267.0, hcloud to 1.42.0, Cloudflare to 6.21.0, TypeScript to 5.9.3 and tsx to 4.21.0. Install the CLI separately when reaching the operational tasks; `Pulumi.yaml` enforces its [required CLI version](https://www.pulumi.com/docs/iac/concepts/projects/project-file/).

```sh
pnpm install --frozen-lockfile
pnpm nx run-many -t build,test,lint --projects=infra
```

Build typechecks without emitting files; lint also runs Ultracite; tests inspect the resolved Nx task graphs and execute the real infrastructure program against Pulumi mocks without cloud credentials. Root build/test/lint automatically include `infra` and never depend on its uncached cloud targets:

```sh
pnpm nx run infra:preview             # pulumi preview (requires CLI + configured stack)
pnpm nx run infra:apply               # pulumi up (requires CLI + configured stack)
```

The program defines protected Hetzner and private EU R2 resources. Authoritative DNS and DNSSEC remain at OVH; Pulumi owns no zones or DNS records. Stack setup, authenticated preview and provisioning belong to Task 9 of the migration plan. All app Dockerfiles copy only `infra/package.json`; `.dockerignore` excludes the rest of the infrastructure directory, including stack configuration and state.

Task 9 uses a [local filesystem backend](https://www.pulumi.com/docs/iac/operations/stack-management/using-a-diy-backend/), with the passphrase secrets provider. Set `PULUMI_BACKEND_URL` to the existing private `file://` backend and `PULUMI_CONFIG_PASSPHRASE_FILE` to its separate mode-0600 recovery file before running the commands above. No Pulumi Cloud account or access token is used. Pulumi encrypts secret values; filesystem metadata is protected by the workstation's FileVault encryption, and complete state/configuration snapshots are encrypted with age for recovery. Keep authoritative state and recovery keys off the Hetzner server and out of Git. Recover the existing backend rather than initializing another stack.

Use [`infra/Pulumi.prod.yaml.example`](infra/Pulumi.prod.yaml.example) as the operator input template. Inputs in the `lepetitsaintthomas` namespace are:

| Input | Contract |
| --- | --- |
| `serverType`, `location`, `image` | Default to `cpx22`, `nbg1`, `ubuntu-24.04`; other values are rejected. Server and retained Primary IP share the location; the deprecated Hetzner datacenter field is not used. |
| `cloudflareAccountId` | Required 32-character lowercase hex ID of the LPST R2 account. The operator's Cloudflare token needs Workers R2 Storage Write on this account; object-only S3 credentials cannot manage the buckets. No DNS permissions are needed. |
| `sshPublicKeys` | Non-empty, unique OpenSSH public keys (Ed25519, RSA or NIST ECDSA). Public keys authorize both `deploy` and operator `root` access. Provider tokens come from `HCLOUD_TOKEN`/`CLOUDFLARE_API_TOKEN`; no private key or application secret is rendered. |
| `sshKeyImportIds` | Optional array parallel to `sshPublicKeys`: numeric string ID for each fingerprint already registered in Hetzner, `null` for a new key. Defaults to all `null`. Import existing keys even when creating a new server; duplicate fingerprints cannot be created. Imported key names/labels are preserved. Match the registered public-key text exactly, including comments/trailing newline: the provider treats text changes as replacement even with the same fingerprint. |
| `serverImportId`, `primaryIpImportId` | Optional numeric IDs supplied together for an already purchased matching server and its assigned IPv4. Verify location, OS, type and bootstrap before import; importing does not execute cloud-init. |
| `serverName`, `primaryIpName` | Default to `lpst-prod`, `lpst-prod-ipv4`; supply existing physical names when importing resources. |

Retired Cloudflare DNS inputs (`restaurantZoneId`, `housingZoneId`, `webRecords`, `dnsPhase`, `importExistingWebRecords`) are rejected. Remove them when adopting the Task 9 contract; preserve the original OVH exports for cutover and rollback.

Optional `monitoring` configuration provisions a protected CX23 in Nuremberg for Uptime Kuma. Provisioning, private owner setup, verified encrypted recovery and publication are separate stages; existing production and R2 resources stay intact. See the [monitoring runbook](docs/operations/kuma-monitoring.md) for private inputs, Telegram activation, MFA, trusted SSH and lifecycle commands. `infra:test` includes the real Docker monitoring suite; `infra:test:transport` runs the additional local Pulumi/SSH recorder fixture. No cloud credentials are needed by either fixture.

Stack outputs are `publicIpv4`, `serverId`, `menusBucketName`, `backupsBucketName`, `r2Endpoint` and `menusPublicBaseUrl` (`pulumi.Output<string>`), plus `sshUsername` (`deploy`, string). The R2 endpoint is `https://<account-id>.eu.r2.cloudflarestorage.com`, with S3 region `auto`. Both Standard buckets use EU jurisdiction, have no public custom domain and disable `r2.dev` access. Backup objects expire after 30 days. Use separate bucket-scoped S3 runtime credentials for menus and backups.

OVH's `assets.lepetitsaintthomas.com` record points to Hetzner. Caddy forwards only GET/HEAD/OPTIONS under `/menus/` to the backend's `/menu/files/menus/` route, stripping cookies and authorization. That public route streams PDFs from the configured menu bucket, supports byte ranges and cache validators, and applies its own read-only CORS policy before API sessions. It exposes no backup keys or write endpoints. See `tests/presentation/menu-files.test.ts` in the backend and the real Caddy deployment test for this boundary.

Server SSH keys and cloud-init are creation-only inputs ignored on later updates so rotation/template edits cannot replace the data-bearing server. Apply key rotation to the running host explicitly. Cloud-init installs host tools, 2 GiB swap, log rotation and persistent `/opt/lpst` directories; Task 9 separately installs environment files, runtime configuration and the root-owned configuration helper. The `deploy` account has Docker access and no sudo permissions until that narrowly scoped helper is installed. Confirm `/var/lib/lpst/bootstrap-complete` and the actual host state during rehearsal; offline schema tests do not prove successful package installation on Hetzner.

Imported servers also ignore `publicNets` changes. The pinned provider's import omits this input even with an assigned IPv4; adding it can detach the protected address and leave the host off. Verify the actual server/Primary IP association before import and after every apply, and handle deliberate network changes separately. Preserve this guard rather than treating an adoption diff as harmless metadata.

## Environment

- Builds need no secrets. `apps/website-restaurant` and `apps/website-admin` read their committed `.env.development` / `.env.production`; `apps/website-housing` documents its `NEXT_PUBLIC_*` vars in `.env.example` (unset values just disable GA / point at the default API).
- `apps/backend` needs a real database only at runtime and for migrations — see its `.env.example`.

## Version pins (`pnpm-workspace.yaml` overrides)

The `overrides:` map documents compatibility and security pins:

- **Toolchain pins (hold versions down).** A few transitive dependencies are pinned to what the original per-repo npm lockfiles resolved (`pg-protocol`, `logform`, and `@types/pg`), because newer patch releases break the backend's TS 4.9 typecheck. Remove the pins when those apps' toolchains are upgraded.
- **Editor compatibility pins.** Tiptap's optional bubble/floating menus use caret ranges but require exact core/pm peers. Their scoped overrides keep the whole admin editor on the same tested release. All ProseMirror consumers also share one `prosemirror-model` version: mixed Fragment constructors break list formatting. The admin's `test` target exercises real list commands against its installed editor schema.
- **Security overrides (lift versions up).** The glob, query/IP parser, browser mapping, CSS/source-map and development CLI dependencies resolve to reviewed patched versions. Parent selectors scope Express's body parser, Moment Timezone's Moment, Next's baseline mapping, Nx's Axios/TOML and the MCP HTTP adapter. Shared child selectors retain their current major versions. Each entry in `pnpm-workspace.yaml` carries its GHSA IDs and should be removed when the parent requires patched versions itself. PostCSS 8.5.23 matches Next's supported release across all website builds; `tsx` 4.23.15 supplies its own supported esbuild 0.28 dependency.

Prefer targeted manifest/override edits followed by a reviewed lockfile regeneration. `pnpm update --depth Infinity` can also refresh unrelated SDK/UI children; compare the resolved package set before accepting an audit update. The [2026-10-05 follow-up](docs/superpowers/plans/2026-10-05-moderate-low-audit.md) clears the moderate/low findings in both production and development, including compatible development high fixes, while preserving application major versions and the compatibility pins above.

`patches/braces@3.0.3.patch` bounds parsed brace/parenthesis nesting to 100 groups for [GHSA-vfj7-8cjw-p6xm](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm), which has no published upstream fix. Every Dockerfile copies the patches before installing; pnpm hashes the patch into the lockfile. `pnpm audit:prod` first verifies the real backend Awilix → fast-glob → micromatch → braces dependency, including ordinary globs, quoted/escaped literals, excessive/mixed nesting, and the exact set of locked braces versions, then runs the production high/critical audit. Only this locally mitigated advisory is excluded in `pnpm-workspace.yaml`; all other high/critical findings and registry errors still fail. Remove the patch, exception and dedicated regression tests once a fixed upstream release replaces it. With pnpm 11, `audit --ignore` is a configuration-writing action, so do not use it as a CI check.

## Dependency updates (Renovate)

[`renovate.json`](renovate.json) uses Renovate's recommended presets to open dependency PRs and maintain a Dependency Dashboard. Install the [Mend Renovate GitHub app](https://github.com/apps/renovate/installations/new) for **Le-Petit-Saint-Thomas/lepetitsaintthomas** and keep the configuration on `main` to activate it.

Stable minor and patch updates merge automatically using squash once the PR is current with `main` and its checks pass, including `ci` and `audit`. Major updates, any update Renovate marks as breaking, and all pre-1.0 updates require manual review. Workspace overrides, toolchain/editor compatibility pins, and the protected Command/Hetzner providers also stay manual because their updates need coordinated changes. Major and non-major releases remain separate PRs; pin, digest, replacement and lockfile-maintenance updates have no automerge permission.

`platformAutomerge: false` lets Renovate check results and perform the merge itself. The current GitHub plan does not support protected branches for this private repository, so GitHub's native auto-merge cannot enforce the CI gate. Keep `ignoreTests: false` and the unfiltered PR triggers in both check workflows. Validate configuration changes with `RENOVATE_ALLOWED_ENV=PNPM_MAX_WORKERS npx --yes --package renovate -- renovate-config-validator --strict`; the allowlist matches Mend's hosted `global:safeEnv` preset.

Hosted lockfile generation uses a 1536 MiB Node heap cap and one pnpm worker to leave room within the Community runner's 3 GB memory limit. The workspace's initial full scans exhausted that limit inside `pnpm install --lockfile-only`, including a run with the heap cap alone. [`toolSettings.nodeMaxMemory` is Mend's recommended tuning point](https://docs.renovatebot.com/mend-hosted/faq/#im-hitting-a-timeout-kernel-out-of-memory-limit-with-a-pnpm-yarn-project), and [`PNPM_MAX_WORKERS` is allowed by Mend's `global:safeEnv` preset](https://docs.renovatebot.com/presets-global/#globalsafeenv). These limits are scoped to Renovate's child processes in `renovate.json`.

Stable pnpm updates take priority over other PRs so Renovate can pick up package-manager memory fixes first. [pnpm 11.11 reduced cold-cache resolution's peak memory](https://github.com/pnpm/pnpm/releases/tag/v11.11.0), which directly affects hosted lockfile generation. These PRs use the same CI/audit and merge rules; pnpm majors remain manual.

## CI / deploy

Root `.github/workflows/` replaces the per-app workflows the standalone repos had (removed in the import; recover any original with `git show bec900f^:apps/<app>/.github/workflows/<file>`).

- **`ci.yml`** — on PRs and every push to main: frozen install, full-workspace Ultracite checks, credential-free workflow contracts, then `nx affected -t build,test,lint` with base/head SHAs from `nrwl/nx-set-shas`. Workflow contracts run even when an edit is outside Nx project roots; infra runtime test cache inputs also include `.github/**`. This is the PR gate and the same-commit gate for automatic deployments. Workspace manifest/lockfile changes affect all projects.
- **`audit.yml`** — on PRs and pushes to main: install the backend closure with a frozen lockfile, then `pnpm audit:prod` over the whole workspace (production dependencies, high/critical threshold). The 2026-10-05 remediations clear the production and development findings apart from the single tested local braces mitigation documented above. The CI threshold remains high/critical; use `pnpm audit --audit-level=low` to check all severities and development dependencies manually. Renovate waits for it before automerging; the separate CI and deploy workflows do not depend on it.
- **The four `deploy-*.yml` app workflows** — retain main-only app/workspace path filters, shared-library filters for restaurant/admin, and housing's documentation exclusions. A missing, failed or cancelled same-commit CI run fails the automatic gate. Main-only manual dispatch deliberately bypasses it for recovery. Build amd64 images on the runner, publish both `latest` and `sha-<commit>` in the existing Docker Hub repositories, then deploy only to Hetzner. The four migrated EC2 instances and their disks were retired on 2026-10-04. Hetzner passes the build output's exact digest to `/opt/lpst/scripts/deploy-service.sh`, which locks, updates one service, checks its loopback health and rolls back failures. App jobs never install shared Hetzner config or invoke Pulumi.

Deploy secrets resolve environment → repo → org. Org secrets do not resolve on the current GitHub plan, so `DOCKER_USERNAME` / `DOCKER_PASSWORD` remain repository secrets. Each app environment (`backend`, `website-restaurant`, `website-admin`, `website-housing`) holds the same four `HETZNER_*` SSH secrets for the shared host. Its three obsolete `EC2_*` secrets have been removed.

### Production Hetzner workflows

Keep repository variable `DEPLOY_TARGET=hetzner` for automatic configuration and scheduled health checks. App deployments default to Hetzner if the variable is absent and reject `ec2` or any other unsupported value before building. The retained dispatch choices `target=current|hetzner` both use the production host; every deployment checks public HTTPS. AWS reverse recovery now requires provisioning replacement infrastructure from encrypted off-server recovery material and current target data; there are no retained EC2 hosts to reactivate.

| Workflow | Automatic behavior | Main-only manual behavior |
| --- | --- | --- |
| `infra.yml` | Disabled for the chosen local backend: leave repository `PULUMI_STACK` unset. Infrastructure preview/apply runs on the operator workstation. | Also disabled while `PULUMI_STACK` is unset. |
| `deploy-hetzner-config.yml` | Main shared config/script changes after same-commit CI, only when `DEPLOY_TARGET=hetzner`. | Apply reviewed configuration after the initial operator bootstrap. |
| `production-health.yml` | Every six hours at minute 17 UTC, only when `DEPLOY_TARGET=hetzner`. | Run the same host and public HTTPS checks on production. |

Infrastructure and shared configuration have separate fixed concurrency groups with `cancel-in-progress: false`; running transactions are never cancelled by a later push. GitHub's default concurrency keeps only one pending run per group; cancelled/superseded runs remain visible and can be dispatched again. The host's shared lock serializes all config, backup and individual application transactions across workflows.

The Task 9 decision is local encrypted Pulumi state. Leave repository `PULUMI_STACK` unset and keep provider tokens/passphrases in the operator's private recovery storage. `infra.yml` expects a Pulumi Cloud stack and cannot use this workstation's local state; enabling it would require a separately reviewed backend/workflow change. Run local preview/apply with the pinned CLI and back up the resulting state after each successful operation.

Create the `infrastructure` GitHub environment for configuration and health jobs only. It needs the same four Hetzner SSH secrets as the app environments below; no Pulumi Cloud or provider credentials are installed there in this mode.

Store the same verified `HETZNER_HOST`, `HETZNER_USERNAME`, `HETZNER_PRIVATE_KEY`, `HETZNER_KNOWN_HOSTS` in each app environment and in `infrastructure` for config/health (repo-level fallback is also supported). Use the verified stack IPv4 and the key-only `deploy` user. `HETZNER_KNOWN_HOSTS` must contain the host's SSH public key verified out of band by the operator; do not derive trust with a runner `ssh-keyscan`. The shared SSH setup uses strict checking, a private temporary identity, noninteractive authentication and bounded connection/keepalive timeouts; credentials are removed at job completion. Provision host registry pull access separately during Task 9 if needed; app jobs do not race to replace shared Docker login state.

Configuration CI uploads only Compose, Caddy and the five allowed runtime scripts into a unique `/opt/lpst/staging/config.*` directory, calls `sudo /usr/local/sbin/lpst-apply-config`, then removes its staging directory. The root-owned helper, sudo rule, timer units, private env files and initial image refs must already be installed by the Task 9 operator. CI does not replace privileged entrypoints, transfer secrets, start all containers or restart PostgreSQL during a config update. Follow [the runtime contract](deploy/hetzner/README.md) for that bootstrap and subsequent explicit service rollouts.

Health checks fail on any unavailable public/loopback application, failed application database read, missing/malformed/future backup marker, backup age **>90 minutes**, or runtime filesystem usage **>=85%**. Backend `/health` is liveness only; a bounded anonymous GET to loopback `/blocked-dates?from=2000-01-01&to=2000-01-01` must return 200 after a real Prisma/PostgreSQL read. Its body is discarded and redirects/timeouts fail. They report host memory/swap and the host OOM-kill count since boot from `/proc/vmstat` without privileged journal access. Failures use GitHub's existing run/failure reporting. This is a six-hour poll, not immediate paging: an outage can wait nearly six hours, and a newly stale backup can wait another poll interval (up to roughly 7.5 hours since its last success, plus runner scheduling delays). Enable the desired GitHub Actions failure notifications for the operator.

Each health summary records elapsed check seconds and approximate rounded Linux runner minutes. There are four scheduled checks/day, approximately 120 in a 30-day month; use measured job durations/billed minutes from the Task 9 rehearsal and post-cutover runs in the cost review. Measurements here include checkout/SSH/checks, not queue delays or exact billing overhead. No separate paid monitor or custom messages are introduced.

Run `pnpm --filter @lpst/infra test:workflows` for offline YAML/target/gate/SSH checks and `pnpm nx run infra:test:deploy` for the Linux runtime/backup/health suite. Validate workflow edits with `actionlint` before publication.

The app Dockerfiles build from the repo root context so dependencies install through the workspace's `pnpm-lock.yaml` (e.g. `docker build -f apps/website-housing/Dockerfile --target runner .`); each app's `docker-compose.yml` already points its build context here.

## Planned Hetzner migration

The [migration design](docs/superpowers/specs/2026-10-02-aws-to-hetzner-r2-migration-design.md) and [task-by-task plan](docs/superpowers/plans/2026-10-02-aws-to-hetzner-r2-migration.md) describe moving the four apps and PostgreSQL to one Hetzner CPX22 in Nuremberg, with Cloudflare R2 and Pulumi TypeScript. Tasks 1–8 provide offline infrastructure/storage/mail compatibility, the shared runtime, verified backup/recovery, staged workflows and [tested migration/cutover/rollback instructions](docs/operations/hetzner-migration.md). The [sanitized execution log](docs/operations/hetzner-migration-execution.md) tracks live evidence; provisioning, activation and retirement remain Tasks 9–11. Migration SQL and the real PostgreSQL writer/reverse-recovery fixture run in `pnpm nx run infra:test:deploy` and the root test suite.
