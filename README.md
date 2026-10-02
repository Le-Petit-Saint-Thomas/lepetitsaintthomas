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

- **`ci.yml`** — on PRs and pushes to main: `nx affected -t build,test,lint` with base/head SHAs from `nrwl/nx-set-shas`, so only projects touched by the change run (a root docs-only change runs nothing; `pnpm-lock.yaml` / `pnpm-workspace.yaml` / `nx.json` / root `package.json` affect everything). This is the PR gate, and on pushes to main it is also what the deploy workflows' `wait-for-ci` job waits on.
- **`audit.yml`** — on pushes to main: `pnpm audit --audit-level=high --prod` over the workspace lockfile. Successor of the old backend/restaurant Audit workflows, which were already red at migration time; the inherited high advisories were cleared in July 2026 (see `AGENTS.md`). It is **expected to be red on exactly one known advisory** — GHSA-f88m-g3jw-g9cj (`sharp <0.35.0`), reached only through next 16.2.9's optional dependency and deliberately left open until the separate Next.js upgrade lands, so don't "fix" it with an override. Any *additional* finding is the actionable signal. It gates nothing: PR CI and the deploy workflows do not depend on it.
- **`deploy-backend.yml`, `deploy-website-restaurant.yml`, `deploy-website-admin.yml`, `deploy-website-housing.yml`** — on pushes to main, path-filtered to the app's directory plus shared workspace files (the two website workflows that consume `libs/` also watch `libs/**`), so only apps affected by the push deploy (plus `workflow_dispatch` for manual redeploys). Each run is gated on CI: a first `wait-for-ci` job polls the `ci.yml` run for the same commit and fails unless it succeeded, so a push whose affected build/test/lint is red (or whose CI run was cancelled by a follow-up push) fails the deploy visibly instead of shipping — re-run CI for that commit and then the deploy's failed jobs, or use `workflow_dispatch`, which deliberately bypasses the gate. Each workflow replicates the same pipeline: build the app image from the repo-root Docker context, push to Docker Hub (`lepetitsaintthomas/backend|web-restaurant|web-admin|web-housing`), scp compose/Caddy config to the EC2 box, then pull + `docker compose up` (and a validated Caddy reload for the websites) over SSH, and finally verify the deploy from the runner by polling the app's public URL (up to ~2 minutes) and failing the run if it never returns a healthy 2xx/3xx status — `docker compose up -d` succeeding says nothing about the container staying up (a 2026-07-08 backend crash-loop shipped invisibly before this check existed).

Deploy secrets resolve environment → repo → org. `DOCKER_USERNAME` / `DOCKER_PASSWORD` / `EC2_HOST` / `EC2_USERNAME` / `EC2_PRIVATE_KEY` exist at org level, but org-level secrets don't resolve on the current GitHub plan, so `DOCKER_*` need repo-level values and each deploy job runs in a GitHub environment named after its app (`backend`, `website-restaurant`, `website-admin`, `website-housing`) holding that app's `EC2_*` values (different hosts/keys per app). The three website boxes cannot be shared: each deploy assumes `/home/ubuntu/app`, `container_name: app`, port 3000 and `/etc/caddy/Caddyfile`.

The app Dockerfiles build from the repo root context so dependencies install through the workspace's `pnpm-lock.yaml` (e.g. `docker build -f apps/website-housing/Dockerfile --target runner .`); each app's `docker-compose.yml` already points its build context here.

## Planned Hetzner migration

The [migration design](docs/superpowers/specs/2026-10-02-aws-to-hetzner-r2-migration-design.md) and [task-by-task plan](docs/superpowers/plans/2026-10-02-aws-to-hetzner-r2-migration.md) describe moving the four apps and PostgreSQL to one Hetzner CPX22 in Nuremberg, with Cloudflare R2 and Pulumi TypeScript. Tasks 1–3 provide the offline workspace, tested resource definitions and AWS/R2 storage compatibility. Live provisioning, cutover and retirement remain subsequent tasks.
