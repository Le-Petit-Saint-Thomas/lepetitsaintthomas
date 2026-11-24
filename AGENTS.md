# Project agent memory

What almost every session in this repository needs and the code does not say by itself. The README lists the packages and commands; each package's own `AGENTS.md` holds its sharp edges. Prefer rewriting or pruning an entry over appending one, and point to the authoritative file instead of repeating it.

## Shape

- **Bun workspace, Nx, everything in `packages/lpst-*`.** Nx project names are the package names; targets are the packages' scripts (`typecheck`, `build`, `test`, `dev`). Lint and format are root-owned (`bun run check` / `bun run fix`: Ultracite over oxlint and oxfmt, configured in `oxlint.config.ts` and `oxfmt.config.ts`); there is no per-package lint target and no git hook.
- **Dependencies are exact versions, on their latest release.** Dependabot proposes updates weekly; `bun audit --prod --audit-level=high` runs in CI and passes with no overrides or patches. Add an override only for a named advisory, with its id beside it.
- **TypeScript 7 has no JavaScript compiler API**: a test that needs to transpile a file uses esbuild (see `lpst-housing`'s OpenPro test). `types` defaults to none: `tsconfig.base.json` names `node`.
- **`lpst-ui`, `lpst-api-hooks` and `lpst-email` ship TypeScript sources**, with `exports` maps pointing at `.ts(x)` files. A Next.js site that imports one lists it in `transpilePackages`, and names `lpst-ui/src` in an `@source` line of its `globals.css` (Tailwind scans the app only).
- **The history of the three sites and the API predates this repository** (they were separate repositories, imported with history): `git log --follow` walks back through the renames.

## Releases and production

- **One pipeline, `.github/workflows/ci.yml`**: a merge to `main` runs every check, then releases the applications the commit affects, the API first (`scripts/release-plan.ts`). The compose service names (`backend`, `restaurant`, `admin`, `housing`), the image repositories (`lepetitsaintthomas/backend`, `web-*`) and the GitHub environments (`backend`, `website-*`) keep their old names: the server and GitHub know them, so renaming one is a change on both sides.
- **A run on `main` is never cancelled** (it may be mid-release) and the private repository's plan has no branch protection: the `ci` job is the gate, and `plan` only runs after it succeeds.
- **The server's runtime is a contract** (`packages/lpst-infra/deploy/hetzner/README.md`): rollouts go through `/opt/lpst/scripts/deploy-service.sh <service> <image@digest>`, which takes the shared lock, backs the database up before an API rollout, and restores the previous image when the new one is not healthy. Never use `docker compose down` for a rollout; keep `/opt/lpst/image-refs.env` owned by `deploy`, mode 0600.
- **The images must fit that contract**: every image has `node` on its path (the compose file probes each service with `node`), the API listens on 4000, the restaurant and the backoffice on 80, the housing site on 3000, all as a user without privileges.
- **Production settings live on the server** (`/opt/lpst/env/*.env`; examples in `packages/lpst-infra/deploy/hetzner/env`). The restaurant's and the backoffice's `NEXT_PUBLIC_*` values are committed in their `.env.production` and inlined at build time; the housing site's are build arguments of `web.Dockerfile`.
- **Cloudflare's edge is opt-in** (`edge` in the Pulumi stack, `packages/lpst-infra/src/edge.ts`). Until an operator enables it and moves the name servers (`docs/operations/cloudflare-cutover.md`), DNS is at OVH and Caddy answers on the server's public ports. A host added to the Caddyfile is added to `HOSTS` in `edge.ts`.
- **Pulumi's protected resources and pinned providers** are described in `packages/lpst-infra/README.md`. Read it before changing `src/hetzner.ts` or upgrading `@pulumi/hcloud` or `@pulumi/command`.
- **Gift cards need Make's key**: `GIFT_CARD_API_KEY` on the server and in the Make scenario must match (`docs/operations/gift-card-make.md`).

## Testing

- **The server's tests need the development services** (`packages/lpst-infra/docker/compose.dev.yaml`: Postgres on 54329, Mailpit on 21025/28025). The infrastructure's need Docker, and run the deployment and monitoring scripts in Linux fixtures; on macOS they take several minutes.
- **The secret scan has a baseline** (`.github/betterleaks-baseline.json`): what the history held when the scan was introduced, values redacted. A new finding fails CI; never add to the baseline to make one pass without rotating the secret.
- **Workflow changes are linted locally** with `actionlint` and `zizmor .github`, and their contracts are tested by `bun nx run lpst-infra:test:workflows`.

## Graft code navigation

`bun run graft map`, then `bun run graft ask "<question>" --source` (add `--in packages/lpst-server/` to narrow). `skeleton <file>` lists a file's API and `callers <symbol>` traces dependencies. Ranked results are not exhaustive: use `graft grep` or `rg` when every occurrence matters. `bun run graft build` refreshes the graph after large changes. `graft/` and `.graft/` are local and ignored. Graft's own refresh may rewrite this section and create `opencode.json`: restore both before committing.
