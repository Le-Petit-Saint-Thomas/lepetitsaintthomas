# Le Petit Saint Thomas

The websites, the backoffice and the API of Le Petit Saint Thomas (restaurant) and Le Clos du Petit Saint Thomas (holiday accommodation).

## Packages

Everything lives in `packages/`, one folder per package:

| Package | What it is |
| --- | --- |
| [`lpst-server`](packages/lpst-server) | The API: reservations, menus, announcements, gift cards, backoffice sign-in. Effect on Bun, Drizzle, Better Auth |
| [`lpst-restaurant`](packages/lpst-restaurant) | lepetitsaintthomas.com (Astro 7 + Effect v4 on Cloudflare Workers) |
| [`lpst-housing`](packages/lpst-housing) | leclosdupetitsaintthomas.com (Astro 7 + Effect v4 on Cloudflare Workers) |
| [`lpst-admin`](packages/lpst-admin) | admin.lepetitsaintthomas.com, the backoffice (Effect UI on Cloudflare Workers) |
| [`lpst-web-server`](packages/lpst-web-server) | Shared Effect v4 server layer for all web Workers (config, HTTP client, tagged errors, structured logging, middleware, SEO, i18n) |
| [`lpst-ui`](packages/lpst-ui) | Shared form & interactive primitives for the public Astro sites (Tailwind CSS, React Day Picker, Turnstile) |
| [`lpst-emails`](packages/lpst-emails) | Every email the server and the gift-card scenario send, as React Email templates |
| [`lpst-automation`](packages/lpst-automation) | The Make (make.com) gift-card scenario as TypeScript, checked against Make and pushed to it with Make's SDK |
| [`lpst-infra`](packages/lpst-infra) | Everything that runs it: Alchemy (`@alchemy.run/cloudflare` Workers stacks), Pulumi (Hetzner, Cloudflare), the API Docker image, the server's runtime, monitoring |

[`packages/lpst-infra/README.md`](packages/lpst-infra/README.md) says what runs where.

## Development

Bun (the version in [`.bun-version`](.bun-version)) installs, lints, typechecks, and runs the workspace; Node 26 supports Vite/Astro builds. From the repository root:

```sh
bun install
docker compose -f packages/lpst-infra/docker/compose.dev.yaml up --detach --wait   # Postgres and a mail catcher
cp packages/lpst-server/.env.example packages/lpst-server/.env.localhost           # then fill it in

bun nx run lpst-server:dev        # http://localhost:4000
bun nx run lpst-restaurant:dev    # http://localhost:4321
bun nx run lpst-admin:dev         # http://localhost:3001
bun nx run lpst-housing:dev       # http://localhost:4322
bun nx run lpst-emails:dev        # previews the emails, http://localhost:3002
```

Mail sent in development is read at <http://localhost:28025>.

## Checks

```sh
bun run check        # lint and format (Ultracite: oxlint, oxfmt)
bun run fix          # apply the safe fixes
bun run typecheck    # every package
bun run build        # the three sites
bun run test         # every package; the server's need the development services, the infrastructure's need Docker
```

One project: `bun nx run lpst-server:test`. Tests are Vitest, beside what they exercise (`*.test.ts`), or in `test/` for the server's integration tests.

## CI and releases

One workflow, [`.github/workflows/ci.yml`](.github/workflows/ci.yml):

- **Every pull request** runs lint (`effect-tsgo` + Oxlint), typecheck, build, the tests (the server's against a real Postgres and mail catcher, the infrastructure's in Linux fixtures), a build of the backend Docker image, a dependency audit, a secret scan and a lint of the workflows themselves.
- **Every merge to `main`** runs them again on the merged commit, then releases what the commit affects ([`scripts/release-plan.ts`](scripts/release-plan.ts)): the API image is built, pushed, and deployed on Hetzner by exact digest (with automatic rollback if unhealthy), and the three web apps deploy to Cloudflare Workers via Alchemy (`packages/lpst-infra/src/*.stack.ts`). Each public address is verified before a GitHub Release records what was deployed. The API is released before the sites.

Nothing is released from a commit whose checks did not all pass. Dependabot proposes dependency updates weekly ([`.github/dependabot.yml`](.github/dependabot.yml)); they merge like any other pull request.

Two more workflows act on the server itself: `deploy-hetzner-config.yml` installs the runtime's configuration (compose file, Caddy, scripts) when it changes, and `production-health.yml` checks production every six hours. `infra.yml` previews and applies Pulumi when a stack is configured for it.

## Operations

Getting onto the server, rolling back, backups and restore, gift cards and Make, monitoring, and moving DNS to Cloudflare are in [`packages/lpst-infra/README.md`](packages/lpst-infra/README.md#operations).
