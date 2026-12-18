# Le Petit Saint Thomas

The websites, the backoffice and the API of Le Petit Saint Thomas (restaurant) and Le Clos du Petit Saint Thomas (holiday accommodation) — running 100% on Cloudflare Workers, Cloudflare D1, and Cloudflare R2.

## Packages

Everything lives in `packages/`, one folder per package:

| Package | What it is |
| --- | --- |
| [`lpst-server`](packages/lpst-server) | The API (`api.lepetitsaintthomas.com` + `assets.lepetitsaintthomas.com`): reservations, menus, announcements, gift cards, backoffice sign-in. Effect v4 on Cloudflare Workers, Drizzle on Cloudflare D1, native R2 binding, Better Auth, Gmail REST API via `@distilled.cloud/gcp` |
| [`lpst-restaurant`](packages/lpst-restaurant) | lepetitsaintthomas.com (Astro 7 + Effect v4 on Cloudflare Workers) |
| [`lpst-housing`](packages/lpst-housing) | leclosdupetitsaintthomas.com (Astro 7 + Effect v4 on Cloudflare Workers) |
| [`lpst-admin`](packages/lpst-admin) | admin.lepetitsaintthomas.com, the backoffice (Effect UI on Cloudflare Workers) |
| [`lpst-web-server`](packages/lpst-web-server) | Shared Effect v4 server layer for all web Workers (config, HTTP client, tagged errors, structured logging, middleware, SEO, i18n) |
| [`lpst-ui`](packages/lpst-ui) | Shared form & interactive primitives for the public Astro sites (Tailwind CSS, React Day Picker, Turnstile) |
| [`lpst-emails`](packages/lpst-emails) | Every email the server and the gift-card scenario send, as React Email templates |
| [`lpst-automation`](packages/lpst-automation) | The Make (make.com) gift-card scenario as TypeScript, checked against Make and pushed to it with Make's SDK |
| [`lpst-infra`](packages/lpst-infra) | Everything that runs it: Alchemy (`@alchemy.run/cloudflare` Workers + D1 stacks) and Pulumi (Cloudflare R2, zones, WAF, Access, Turnstile) |

[`packages/lpst-infra/README.md`](packages/lpst-infra/README.md) says what runs where.

## Development

Bun (the version in [`.bun-version`](.bun-version)) installs, lints, typechecks, tests, and runs the entire workspace with **zero Docker services required**. From the repository root:

```sh
bun install
cp packages/lpst-server/.env.example packages/lpst-server/.env.localhost   # then fill it in

bun nx run lpst-server:dev        # http://localhost:4000 (local SQLite behind D1 adapter)
bun nx run lpst-restaurant:dev    # http://localhost:4321
bun nx run lpst-admin:dev         # http://localhost:3001
bun nx run lpst-housing:dev       # http://localhost:4322
bun nx run lpst-emails:dev        # previews the emails, http://localhost:3002
```

## Checks

```sh
bun run check        # format check + zero suppressions + strict effect-tsgo oxlint
bun run fix          # format + apply safe lint fixes
bun run typecheck    # TypeScript 7 across every package
bun run build        # the three web apps
bun run test         # every package (zero Docker required)
```

One project: `bun nx run lpst-server:test`. Tests use Vitest/Bun test, beside what they exercise (`*.test.ts`), or in `test/` for the server's integration tests.

## CI and releases

One workflow, [`.github/workflows/ci.yml`](.github/workflows/ci.yml):

- **Every pull request** runs strict lint (`effect-tsgo --tsrs-lint oxlint --deny-warnings`), format check, typecheck, build, unit/integration tests (all zero-Docker), Worker bundle verification, dependency audit, secret scan (`betterleaks`), and workflow lint (`actionlint`, `zizmor`, contract tests).
- **Every merge to `main`** runs the full suite on the merged commit, then releases affected applications one at a time via Alchemy Cloudflare Workers ([`scripts/release-plan.ts`](scripts/release-plan.ts)): `lpst-server` (API + D1 migrations) first, then `lpst-restaurant`, `lpst-admin`, and `lpst-housing`. Before each deploy, CI captures the currently serving Worker version and automatically rolls back atomically if strict HTTPS health verification fails. A GitHub Release records what was deployed.

Nothing is released from a commit whose checks did not all pass. Dependabot proposes dependency updates weekly ([`.github/dependabot.yml`](.github/dependabot.yml)); they merge like any other pull request.

Two companion workflows run independently: `production-health.yml` verifies all four production Cloudflare Workers and live D1 reads over HTTPS every six hours, and `infra.yml` previews and applies the Cloudflare Pulumi stack when configured.

## Operations

Cloudflare token scopes, GCP Service Account Domain-Wide Delegation for Gmail, Postgres-to-D1 data cutover, rollbacks, D1 Time Travel recovery, gift cards, and Turnstile are in [`packages/lpst-infra/README.md`](packages/lpst-infra/README.md#operations).
