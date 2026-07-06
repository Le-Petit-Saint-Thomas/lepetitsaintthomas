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

Per-app GitHub workflows were removed during the import (they only ran from the standalone repos; originals are preserved in git history). Unified CI/deploy for the monorepo is a planned follow-up.

The app Dockerfiles build from the repo root context so dependencies install through the workspace's `pnpm-lock.yaml` (e.g. `docker build -f apps/website-housing/Dockerfile --target runner .`); each app's `docker-compose.yml` already points its build context here.
