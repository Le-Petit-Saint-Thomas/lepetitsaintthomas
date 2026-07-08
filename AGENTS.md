# Project agent memory

This file is the project's committed home for project-intrinsic agent knowledge: build, test, release, architecture, and sharp-edge notes that should travel with the code.

- Add durable project-specific notes here as they are discovered through real work.

## Monorepo shape

- Nx 23 + pnpm workspace; the three apps under `apps/` were imported from the
  standalone org repos with full git history (`git log --follow` on any
  imported file walks back to the original repos — all three share a common
  2022 root commit; website-housing was forked from website-restaurant, which
  is why their histories interleave). Per-app `.github/workflows/` were deleted
  post-import; root `.github/workflows/` now holds unified CI (`ci.yml`,
  `audit.yml`) and per-app path-filtered deploys, each gated on a green
  `ci.yml` run for the same commit via an in-workflow `wait-for-ci` poll job
  (see README "CI / deploy"). The gate deliberately keeps the `push` +
  `paths:` triggers instead of `workflow_run`: `workflow_run` loses native
  path filtering, and with ci.yml's `cancel-in-progress: true` a rapid
  follow-up push cancels the prior commit's CI, whose app changes would then
  silently never deploy — the poll job fails loudly instead.
  `workflow_dispatch` bypasses the gate by design. Each deploy also closes
  with a post-deploy health check: after the SSH deploy step it polls the
  app's public URL from the runner (up to ~2 minutes, 5s apart) and fails the
  run on anything but a 2xx/3xx, since `docker compose up -d` returning says
  nothing about the container staying up.
  Recover any original workflow with
  `git show bec900f^:apps/<app>/.github/workflows/<file>`.
- Nx project names (`backend`, `website-restaurant`, `website-admin`,
  `website-housing`, `api-hooks`, `shared-ui`) are set via each package's
  `package.json` `nx.name` and differ from the npm package names. Targets are
  inferred from package scripts; backend's build/test/lint depend on
  `prisma:generate` (declared under its `nx` key).
- `apps/website-admin` (admin.lepetitsaintthomas.com) was extracted from
  website-restaurant's `/admin` tree; the restaurant app 308-redirects
  `/admin(/:path*)` to the admin host (query strings preserved — the
  backend's OAuth callbacks rely on that until `ADMIN_CLIENT_URL` is set on
  the backend box). Shared code lives in `libs/api-hooks` (SWR hooks + API
  types + `API_URL`) and `libs/shared-ui` (brand UI + `cn`), both raw-TS
  workspace packages: consumed via `transpilePackages` in each website's
  next.config.js, subpath `exports` maps pointing at `.ts(x)` sources, and an
  extra Tailwind `@source "../../../../libs/shared-ui/src"` line in each
  app's globals.css (Tailwind v4 doesn't scan outside the app dir by itself).
  Lib `build` = `tsc --noEmit` (typecheck only). The website Dockerfiles
  install with `pnpm install --filter "{./apps/<app>}..."` — the `{dir}...`
  form pulls in the libs' own dependencies; a plain `./apps/<app>` filter
  would leave axios/swr etc. uninstalled.

## Sharp edges

- **pnpm overrides in `pnpm-workspace.yaml` are load-bearing.** They pin
  `pg-protocol`, `logform`, `@types/pg`, and (scoped to housing's
  eslint-config-next 16.2.1) `eslint-plugin-react-hooks` to what the original
  npm lockfiles resolved. Backend is on TypeScript 4.8 + @types/node 18 —
  newer pg-protocol/logform type declarations break its `tsc`; react-hooks
  7.1.x turns `set-state-in-effect` into a housing lint error. Remove each pin
  only when upgrading that app's toolchain.
- **backend `test` runs `jest --collectCoverage`** against the real suite in
  `apps/backend/tests/` (mail flows end-to-end against an in-process SMTP
  server), configured via `apps/backend/jest.config.js`, typechecked by
  ts-jest, and eslint-ignored; the original watch-mode script lives on as
  `test:watch`. The old `prepare: husky install` was dropped — husky can't
  install hooks from a subdirectory.
- **backend rebuilds:** `postbuild` copies non-TS assets into `dist/` without
  `--no-overwrite` (the flag made every second build fail with EEXIST).
- **Deploy secrets are three-layered.** The five names (`DOCKER_USERNAME`,
  `DOCKER_PASSWORD`, `EC2_HOST`, `EC2_USERNAME`, `EC2_PRIVATE_KEY`) exist at
  org level, but each original repo carried repo-level values of the SAME
  names (updated on different dates — per-app hosts/keys). The monorepo deploy
  jobs run in per-app GitHub environments (`backend`, `website-restaurant`,
  `website-admin`, `website-housing`) whose secrets must hold those per-app
  values; org-level secrets don't resolve on the current GitHub plan, so
  `DOCKER_*` need repo-level values. The websites all deploy to
  `/home/ubuntu/app`, `container_name: app`, port 3000, and install
  `/etc/caddy/Caddyfile` — they can only coexist on DIFFERENT hosts.
- **`pnpm audit` is workspace-wide** (identical output from any app dir), so
  per-app audit scoping is impossible; `audit.yml` runs one workspace-level
  `--prod --audit-level=high` pass. Both original Audit workflows were
  already failing (high advisories) when the monorepo CI was created; the
  backlog was cleared in July 2026 (next 16.2.9 in housing, nodemailer ^9 in
  backend — nodemailer <9.0.1 has an unfixable high, GHSA-p6gq-j5cr-w38f).
- **backend runs nodemailer 9 with `@types/nodemailer` pinned at ^6.4.8** —
  the TS 4.8 toolchain predates the v9 typings, so the compiler checks mail
  code against the v6 API surface and will not surface v9-only API/option
  changes to future callers. The jest mail-flow tests in `apps/backend/tests/`
  (real SMTP round-trip against an in-process server) are what actually
  verifies runtime behaviour; bump the types together with backend TypeScript.
- **backend's `@dotenvx/dotenvx` dependency is unused** — no import, script,
  or Dockerfile references it (env loading uses `dotenv`/`dotenv-cli`). It was
  kept (bumped to ^2.1.4 to silence its transitive undici/tmp advisories) but
  is a safe candidate for removal. Same for `nodemailer-express-handlebars`
  (^6.1.0): no import/require anywhere in backend — mail templates are
  compiled with plain `handlebars` from `.hbs` files via `fs.readFileSync` —
  and it is the only package placing a peer constraint on `nodemailer`.
- **backend's old deploy scp'd `./.env.production`, which never existed in
  its git history** — the box's `/home/ubuntu/backend/.env.production` is the
  real source of truth and the monorepo workflow no longer pretends to copy
  it. The websites' `.env.production` handling differs per app: restaurant's
  and admin's are committed and scp'd; housing's lives only on the EC2 box.
