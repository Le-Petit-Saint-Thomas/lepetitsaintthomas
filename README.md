# lepetitsaintthomas

Le Petit Saint Thomas — Nx + pnpm monorepo consolidating the three former org repos, imported with their full git history.

## Layout

| Path | App | Stack |
| --- | --- | --- |
| `apps/backend` | REST API (bookings, contact, gift cards, blocked dates, admin auth) | Express + Prisma (PostgreSQL), TypeScript clean architecture |
| `apps/website-restaurant` | Restaurant site + `/admin` backoffice — lepetitsaintthomas.com | Next.js App Router + next-intl |
| `apps/website-housing` | Gîte site (Le Clos du Petit Saint Thomas) | Next.js App Router + next-intl |

Each app keeps its own `package.json`; dependencies install once at the root through the pnpm workspace (single `pnpm-lock.yaml`).

## Common commands

```sh
pnpm install                          # install everything (root)

pnpm nx run-many -t build,test,lint   # full matrix, all apps
pnpm build / pnpm test / pnpm lint    # same, via root scripts

pnpm nx run backend:build             # one app, one target
pnpm nx run website-restaurant:dev    # dev server (restaurant)
pnpm nx run website-housing:dev       # dev server (housing)
pnpm nx run backend:start:dev         # backend dev server (needs local DB)

pnpm nx show projects                 # list projects
```

Nx infers targets from each app's `package.json` scripts and caches build/test/lint. Backend targets depend on `prisma:generate`, so the Prisma client is generated automatically.

Nx project names are `backend`, `website-restaurant`, `website-housing` (set via the `nx.name` field, independent of the package names).

## Environment

- Builds need no secrets. `apps/website-restaurant` reads its committed `.env.development` / `.env.production`; `apps/website-housing` documents its `NEXT_PUBLIC_*` vars in `.env.example` (unset values just disable GA / point at the default API).
- `apps/backend` needs a real database only at runtime and for migrations — see its `.env.example`.

## Version pins (`pnpm-workspace.yaml` overrides)

A few transitive dependencies are pinned to what the original per-repo npm lockfiles resolved (`pg-protocol`, `logform`, `@types/pg`, and housing's `eslint-plugin-react-hooks`), because newer patch releases break the backend's TS 4.8 typecheck or housing's lint. Remove the pins when those apps' toolchains are upgraded.

## CI / deploy

Root `.github/workflows/` replaces the per-app workflows the standalone repos had (removed in the import; recover any original with `git show bec900f^:apps/<app>/.github/workflows/<file>`).

- **`ci.yml`** — on PRs and pushes to main: `nx affected -t build,test,lint` with base/head SHAs from `nrwl/nx-set-shas`, so only projects touched by the change run (a root docs-only change runs nothing; `pnpm-lock.yaml` / `pnpm-workspace.yaml` / `nx.json` / root `package.json` affect everything). This is the PR gate, and on pushes to main it is also what the deploy workflows' `wait-for-ci` job waits on.
- **`audit.yml`** — on pushes to main: `pnpm audit --audit-level=high --prod` over the workspace lockfile. Successor of the old backend/restaurant Audit workflows, which were already red at migration time; the inherited high advisories were cleared in July 2026 (see `AGENTS.md`), so this is green — but it gates nothing.
- **`deploy-backend.yml`, `deploy-website-restaurant.yml`, `deploy-website-housing.yml`** — on pushes to main, path-filtered to the app's directory plus shared workspace files, so only apps affected by the push deploy (plus `workflow_dispatch` for manual redeploys). Each run is gated on CI: a first `wait-for-ci` job polls the `ci.yml` run for the same commit and fails unless it succeeded, so a push whose affected build/test/lint is red (or whose CI run was cancelled by a follow-up push) fails the deploy visibly instead of shipping — re-run CI for that commit and then the deploy's failed jobs, or use `workflow_dispatch`, which deliberately bypasses the gate. Each workflow replicates its original repo's pipeline: build the app image from the repo-root Docker context, push to Docker Hub (`lepetitsaintthomas/backend|web-restaurant|web-housing`), scp compose/Caddy config to the EC2 box, then pull + `docker compose up` (and a validated Caddy reload for the websites) over SSH.

Deploy secrets resolve environment → repo → org. `DOCKER_USERNAME` / `DOCKER_PASSWORD` / `EC2_HOST` / `EC2_USERNAME` / `EC2_PRIVATE_KEY` exist at org level, but the three original repos each carried their own repo-level values (different hosts/keys per app). Each deploy job therefore runs in a GitHub environment named after its app (`backend`, `website-restaurant`, `website-housing`); put the per-app `EC2_*` values there — an environment with no secrets falls back to the org-level ones.

The app Dockerfiles build from the repo root context so dependencies install through the workspace's `pnpm-lock.yaml` (e.g. `docker build -f apps/website-housing/Dockerfile --target runner .`); each app's `docker-compose.yml` already points its build context here.
