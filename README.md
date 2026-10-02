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

pnpm nx run backend:build             # one app, one target
pnpm nx run website-restaurant:dev    # dev server (restaurant, :3000)
pnpm nx run website-admin:dev         # dev server (admin backoffice, :3001)
pnpm nx run website-housing:dev       # dev server (housing)
pnpm nx run backend:start:dev         # backend dev server (needs local DB)

pnpm nx show projects                 # list projects
```

Nx infers targets from each project's `package.json` scripts and caches build/test/lint. Backend targets depend on `prisma:generate`, so the Prisma client is generated automatically. The libs' `build` target is a standalone typecheck (`tsc --noEmit`); their real compilation happens inside the consuming Next builds.

Nx project names are `backend`, `website-restaurant`, `website-admin`, `website-housing`, `api-hooks`, `shared-ui`, `infra` and `graft-tooling` (set via `nx.name`, independent of package names). The developer-only `graft-tooling` package has no build/test/lint targets.

## Code navigation with Graft

[Graft](https://github.com/trailhq/Graft) is pinned in the `tools/graft` workspace.
The root command runs its local CLI; isolating it keeps native parsers out of
filtered application Docker installs (pnpm includes root dependencies there).
Its structural graph covers all apps, shared libraries and infrastructure using
local tree-sitter parsing; no model key is needed. After a frozen install:

```sh
pnpm graft build
pnpm graft check
pnpm graft map
pnpm graft ask "menu upload and deletion" --source
```

Run these from the repository root. Queries automatically refresh changed source
files. `graft/` and `.graft/` are ignored local caches, excluded from Docker contexts.
Keep the graph out of Git and rebuild it in each checkout. Root `AGENTS.md` records
the navigation workflow, and `.codex/config.toml` registers the pinned MCP server
for this trusted project. Restart Codex after installing to load its six tools.
The MCP command resolves the workspace root even when a chat starts inside an app.

To refresh the generated agent instructions, run
`pnpm graft init --agents agents --no-global --no-mcp --no-hooks --no-build`. This keeps setup local to
the repository. Structural commands do not use an LLM; `--deep` is optional and
requires separately configured provider credentials.

## Shared Hetzner runtime

[Deployment runtime and commands](deploy/hetzner/README.md) document the shared
Compose/Caddy files, locked service rollouts, configuration installer and offline
checks. Live provisioning and activation remain gated by the migration plan.

## Infrastructure commands

Use Node 24 and pnpm 11.8.0 at the repository root. `infra` pins the Pulumi core SDK/CLI to 3.267.0, hcloud to 1.42.0, Cloudflare to 6.21.0, TypeScript to 5.9.3 and tsx to 4.21.0. Install the CLI separately when reaching the operational tasks; `Pulumi.yaml` enforces its [required CLI version](https://www.pulumi.com/docs/iac/concepts/projects/project-file/).

```sh
pnpm install --frozen-lockfile
pnpm nx run-many -t build,test,lint --projects=infra
```

Build and lint typecheck without emitting files; tests inspect the resolved Nx task graphs and execute the real infrastructure program against Pulumi mocks without cloud credentials. Root build/test/lint automatically include `infra` and never depend on its uncached cloud targets:

```sh
pnpm nx run infra:preview             # pulumi preview (requires CLI + configured stack)
pnpm nx run infra:apply               # pulumi up (requires CLI + configured stack)
```

The program defines protected Hetzner and EU R2 resources, with `dnsPhase=prepare` by default. Stack setup, authenticated preview and provisioning belong to Task 9 of the migration plan. All app Dockerfiles copy only `infra/package.json`; `.dockerignore` excludes the rest of the infrastructure directory, including stack configuration and state.

Use [`infra/Pulumi.prod.yaml.example`](infra/Pulumi.prod.yaml.example) as the operator input template. Inputs in the `lepetitsaintthomas` namespace are:

| Input | Contract |
| --- | --- |
| `serverType`, `location`, `image` | Default to `cpx22`, `nbg1`, `ubuntu-24.04`; other values are rejected. Server and retained Primary IP share the location; the deprecated Hetzner datacenter field is not used. |
| `cloudflareAccountId`, `restaurantZoneId`, `housingZoneId` | Required 32-character lowercase hex IDs. The two zone IDs must differ; existing zones and unrelated mail/verification records are not owned by this program. |
| `sshPublicKeys` | Non-empty, unique OpenSSH public keys (Ed25519, RSA or NIST ECDSA). Public keys authorize both `deploy` and operator `root` access. Provider tokens come from `HCLOUD_TOKEN`/`CLOUDFLARE_API_TOKEN`; no private key or application secret is rendered. |
| `sshKeyImportIds` | Optional array parallel to `sshPublicKeys`: numeric string ID for each fingerprint already registered in Hetzner, `null` for a new key. Defaults to all `null`. Import existing keys even when creating a new server; duplicate fingerprints cannot be created. Imported key names/labels are preserved. |
| `serverImportId`, `primaryIpImportId` | Optional numeric IDs supplied together for an already purchased matching server and its assigned IPv4. Verify location, OS, type and bootstrap before import; importing does not execute cloud-init. |
| `serverName`, `primaryIpName` | Default to `lpst-prod`, `lpst-prod-ipv4`; supply existing physical names when importing resources. |
| `webRecords` | Required source inventory for the six canonical/`www` web hostnames in the example. Each entry has `name`, `type` (`A`/`CNAME`, plus optional `AAAA` alongside an `A`), `content`, `ttl` (1 or 60–86400) and bare 32-hex `importId`. Include every source web AAAA. Exactly one A or CNAME per hostname is supported; duplicates/foreign records/partial inventories are rejected. Resource imports derive `<zone-id>/<record-id>` from the hostname. |
| `dnsPhase` | `prepare` preserves source record types, contents and TTLs, using DNS-only mode. `cutover` changes the six web records to the managed IPv4 and deletes imported stale AAAAs. Only Task 10 activates cutover. Keep the source inventory unchanged across that switch. |
| `importExistingWebRecords` | Defaults to `true` for initial prepare-phase adoption. After that apply, set `false`, preview unchanged DNS, and keep it `false` for future updates, cutover and rollback. Cutover rejects `true`. This lets rollback recreate deleted AAAAs with new IDs instead of trying to import missing records. |

Stack outputs are `publicIpv4`, `serverId`, `menusBucketName`, `backupsBucketName`, `r2Endpoint` and `menusPublicBaseUrl` (`pulumi.Output<string>`), plus `sshUsername` (`deploy`, string). The R2 endpoint is `https://<account-id>.eu.r2.cloudflarestorage.com`, with S3 region `auto`; menus use `https://assets.lepetitsaintthomas.com`. Both Standard buckets use EU jurisdiction; only menus have a custom domain, and both disable `r2.dev` access. Backup objects expire after 30 days.

Server SSH keys and cloud-init are creation-only inputs ignored on later updates so rotation/template edits cannot replace the data-bearing server. Apply key rotation to the running host explicitly. Cloud-init installs host tools, 2 GiB swap, log rotation and persistent `/opt/lpst` directories; Task 9 separately installs environment files, runtime configuration and the root-owned configuration helper. The `deploy` account has Docker access and no sudo permissions until that narrowly scoped helper is installed. Confirm `/var/lib/lpst/bootstrap-complete` and the actual host state during rehearsal; offline schema tests do not prove successful package installation on Hetzner.

## Environment

- Builds need no secrets. `apps/website-restaurant` and `apps/website-admin` read their committed `.env.development` / `.env.production`; `apps/website-housing` documents its `NEXT_PUBLIC_*` vars in `.env.example` (unset values just disable GA / point at the default API).
- `apps/backend` needs a real database only at runtime and for migrations — see its `.env.example`.

## Version pins (`pnpm-workspace.yaml` overrides)

The `overrides:` map holds two separately-commented blocks that pull in opposite directions — don't confuse them.

- **Toolchain pins (hold versions down).** A few transitive dependencies are pinned to what the original per-repo npm lockfiles resolved (`pg-protocol`, `logform`, `@types/pg`, and housing's `eslint-plugin-react-hooks`), because newer patch releases break the backend's TS 4.8 typecheck or housing's lint. Remove the pins when those apps' toolchains are upgraded.
- **Security overrides (lift versions up).** `brace-expansion@1` / `brace-expansion@5` (GHSA-3jxr-9vmj-r5cp — two majors are in the tree, so each is pinned inside its own major) and `fast-uri@3` (GHSA-v2hh-gcrm-f6hx, scoped to 3.x because ajv's range is `^3.0.1`) lift transitive deps out of high advisories their parents haven't released a fix for. Each carries its GHSA id inline and should be deleted once the parent's own range only resolves patched versions.

## CI / deploy

Root `.github/workflows/` replaces the per-app workflows the standalone repos had (removed in the import; recover any original with `git show bec900f^:apps/<app>/.github/workflows/<file>`).

- **`ci.yml`** — on PRs and every push to main: frozen install, credential-free workflow contracts, then `nx affected -t build,test,lint` with base/head SHAs from `nrwl/nx-set-shas`. Workflow contracts run even when an edit is outside Nx project roots; infra runtime test cache inputs also include `.github/**`. This is the PR gate and the same-commit gate for automatic deployments. Workspace manifest/lockfile changes affect all projects.
- **`audit.yml`** — on pushes to main: `pnpm audit --audit-level=high --prod` over the workspace lockfile. Successor of the old backend/restaurant Audit workflows, which were already red at migration time; the inherited high advisories were cleared in July 2026 (see `AGENTS.md`). It is **expected to be red on exactly one known advisory** — GHSA-f88m-g3jw-g9cj (`sharp <0.35.0`), reached only through next 16.2.9's optional dependency and deliberately left open until the separate Next.js upgrade lands, so don't "fix" it with an override. Any *additional* finding is the actionable signal. It gates nothing: PR CI and the deploy workflows do not depend on it.
- **The four `deploy-*.yml` app workflows** — retain main-only app/workspace path filters, shared-library filters for restaurant/admin, and housing's documentation exclusions. A missing, failed or cancelled same-commit CI run fails the automatic gate. Main-only manual dispatch deliberately bypasses it for recovery. Build amd64 images on the runner, publish both `latest` and `sha-<commit>` in the existing Docker Hub repositories, then select exactly one deployment path. EC2 retains its current compose/Caddy/tag pipeline. Hetzner passes the build output's exact digest to `/opt/lpst/scripts/deploy-service.sh`, which locks, updates one service, checks its loopback health and rolls back failures. App jobs never install shared Hetzner config or invoke Pulumi.

Deploy secrets resolve environment → repo → org. `DOCKER_USERNAME` / `DOCKER_PASSWORD` / `EC2_HOST` / `EC2_USERNAME` / `EC2_PRIVATE_KEY` exist at org level, but org-level secrets don't resolve on the current GitHub plan, so `DOCKER_*` need repo-level values and each deploy job runs in a GitHub environment named after its app (`backend`, `website-restaurant`, `website-admin`, `website-housing`) holding that app's `EC2_*` values (different hosts/keys per app). The three website boxes cannot be shared: each deploy assumes `/home/ubuntu/app`, `container_name: app`, port 3000 and `/etc/caddy/Caddyfile`.

### Staged Hetzner workflows

Repository variable `DEPLOY_TARGET` accepts `ec2|hetzner`; absent means **EC2**. App dispatch input `target=current|hetzner` defaults to `current`. A manual `hetzner` rehearsal leaves the variable untouched and validates the target over SSH. Public production HTTPS is checked by the runner for EC2 and after Hetzner activation; it is skipped as target evidence during prepare, when DNS still reaches EC2. Invalid target values fail before a build/deployment. Set the variable only during Task 10's coordinated single-writer cutover.

| Workflow | Automatic behavior | Main-only manual behavior |
| --- | --- | --- |
| `infra.yml` | Trusted same-repository infra PR previews (forks/Dependabot excluded); main infra updates apply after same-commit CI. Both remain disabled until `PULUMI_STACK` is set in Task 9. | `operation=preview` (default) or `apply` against the existing stack. |
| `deploy-hetzner-config.yml` | Main shared config/script changes after same-commit CI, only when `DEPLOY_TARGET=hetzner`. | Rehearse configuration after the initial operator bootstrap. |
| `production-health.yml` | Every six hours at minute 17 UTC, only when `DEPLOY_TARGET=hetzner`. | Run the same target diagnostics during prepare; public HTTPS remains pending cutover. |

Infrastructure and shared configuration have separate fixed concurrency groups with `cancel-in-progress: false`; running transactions are never cancelled by a later push. GitHub's default concurrency keeps only one pending run per group; cancelled/superseded runs remain visible and can be dispatched again. The host's shared lock serializes all config, backup and individual application transactions across workflows.

Create the `infrastructure` GitHub environment in Task 9 and configure reviewers for trusted PR previews before enabling credentials. Store `PULUMI_ACCESS_TOKEN`, `HCLOUD_TOKEN`, `CLOUDFLARE_API_TOKEN` there. Repository variable `PULUMI_STACK` is `<owner>/lepetitsaintthomas/prod`. The workflow pins Pulumi CLI 3.267.0, installs from the root frozen lockfile with Node 24, operates under `infra/`, and never creates a missing stack. The operator first sets up and applies the prepare stack, completes DNS/key adoption, sets `importExistingWebRecords=false`, and persists those settings with a successful update. CI then restores the encrypted configuration from the last deployment with [`pulumi config refresh`](https://www.pulumi.com/docs/iac/cli/commands/pulumi_config_refresh/); local stack YAML is gitignored. CI respects the stored DNS phase (default `prepare`), including the explicit phase later persisted at cutover/rollback. No credentials or real workflow operations are part of repository preparation.

Store the same verified `HETZNER_HOST`, `HETZNER_USERNAME`, `HETZNER_PRIVATE_KEY`, `HETZNER_KNOWN_HOSTS` in each app environment and in `infrastructure` for config/health (repo-level fallback is also supported). Use the verified stack IPv4 and the key-only `deploy` user. `HETZNER_KNOWN_HOSTS` must contain the host's SSH public key verified out of band by the operator; do not derive trust with a runner `ssh-keyscan`. The shared SSH setup uses strict checking, a private temporary identity, noninteractive authentication and bounded connection/keepalive timeouts; credentials are removed at job completion. Provision host registry pull access separately during Task 9 if needed; app jobs do not race to replace shared Docker login state.

Configuration CI uploads only Compose, Caddy and the five allowed runtime scripts into a unique `/opt/lpst/staging/config.*` directory, calls `sudo /usr/local/sbin/lpst-apply-config`, then removes its staging directory. The root-owned helper, sudo rule, timer units, private env files and initial image refs must already be installed by the Task 9 operator. CI does not replace privileged entrypoints, transfer secrets, start all containers or restart PostgreSQL during a config update. Follow [the runtime contract](deploy/hetzner/README.md) for that bootstrap and subsequent explicit service rollouts.

Health checks fail on any unavailable public/loopback application, failed application database read, missing/malformed/future backup marker, backup age **>90 minutes**, or runtime filesystem usage **>=85%**. Backend `/health` is liveness only; a bounded anonymous GET to loopback `/blocked-dates?from=2000-01-01&to=2000-01-01` must return 200 after a real Prisma/PostgreSQL read. Its body is discarded and redirects/timeouts fail. They report host memory/swap and the host OOM-kill count since boot from `/proc/vmstat` without privileged journal access. Failures use GitHub's existing run/failure reporting. This is a six-hour poll, not immediate paging: an outage can wait nearly six hours, and a newly stale backup can wait another poll interval (up to roughly 7.5 hours since its last success, plus runner scheduling delays). Enable the desired GitHub Actions failure notifications for the operator.

Each health summary records elapsed check seconds and approximate rounded Linux runner minutes. There are four scheduled checks/day, approximately 120 in a 30-day month; use measured job durations/billed minutes from the Task 9 rehearsal and post-cutover runs in the cost review. Measurements here include checkout/SSH/checks, not queue delays or exact billing overhead. No separate paid monitor or custom messages are introduced.

Run `pnpm --filter @lpst/infra test:workflows` for offline YAML/target/gate/SSH checks and `pnpm nx run infra:test:deploy` for the Linux runtime/backup/health suite. Validate workflow edits with `actionlint` before publication.

The app Dockerfiles build from the repo root context so dependencies install through the workspace's `pnpm-lock.yaml` (e.g. `docker build -f apps/website-housing/Dockerfile --target runner .`); each app's `docker-compose.yml` already points its build context here.

## Planned Hetzner migration

The [migration design](docs/superpowers/specs/2026-10-02-aws-to-hetzner-r2-migration-design.md) and [task-by-task plan](docs/superpowers/plans/2026-10-02-aws-to-hetzner-r2-migration.md) describe moving the four apps and PostgreSQL to one Hetzner CPX22 in Nuremberg, with Cloudflare R2 and Pulumi TypeScript. Tasks 1–8 provide offline infrastructure/storage/mail compatibility, the shared runtime, verified backup/recovery, staged workflows and [tested migration/cutover/rollback instructions](docs/operations/hetzner-migration.md). The [sanitized execution log](docs/operations/hetzner-migration-execution.md) tracks live evidence; provisioning, activation and retirement remain Tasks 9–11. Migration SQL and the real PostgreSQL writer/reverse-recovery fixture run in `pnpm nx run infra:test:deploy` and the root test suite.
