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
  `website-housing`, `api-hooks`, `shared-ui`, `infra`) are set via each package's
  `package.json` `nx.name` and differ from the npm package names. Targets are
  inferred from package scripts; backend's build/test/lint depend on
  `prisma:generate` (declared under its `nx` key).
- `infra` (`@lpst/infra`) uses Node 24 and offline Pulumi mocks for
  build/test/lint; preview/apply are separate uncached operational targets.
  README's "Infrastructure commands" and `infra/Pulumi.prod.yaml.example`
  define the stack contract and protected Hetzner imports. Task 9 uses local
  passphrase-encrypted Pulumi state; leave `PULUMI_STACK` unset. DNS/DNSSEC stay
  at OVH: infra owns only Hetzner and private EU R2, and rejects retired DNS
  inputs. Assets reach R2 through Hetzner's read-only PDF route, not a public
  R2 domain. The operator runbook owns DNS cutover/rollback procedures.
  Imported servers ignore `publicNets`: hcloud 1.42.0's missing import input can
  turn adoption into IP detachment/power-off despite resource protection. Verify
  server/Primary IP assignment through the API before import and after apply;
  README documents the separate explicit network-change contract.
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
- **website-admin is a persistent-sidebar backoffice with a two-property
  seam.** `AdminShell` is an auth-aware layout (`AuthProvider` →
  `PropertyProvider` → sidebar + `<main>`; login/loading stays full-bleed).
  `src/lib/property.ts` (`PROPERTIES`, each `status: "live" | "coming_soon"`)
  + `PropertyProvider` (localStorage-persisted, defaults LPST) are the seam
  where per-property data scoping plugs in later — today every api-hook is
  still single-tenant. A `coming_soon` property (Le Clos) is short-circuited
  to `<ComingSoon>` in `AdminShell`'s `<main>` **before** `children` render,
  so its section hooks never mount and it fires zero data requests (only
  `/auth/status`); the sidebar nav greys out. When Le Clos goes live, flip its
  `status` and thread `property.id` into the api-hooks — the shell doesn't
  change. `@base-ui/react` is a **direct** dep of website-admin (for the
  switcher Menu): pnpm's strict linking means the app can't import it
  transitively through shared-ui even though shared-ui pulls the same 1.6.0.

## Sharp edges

- **Dedicated Kuma lifecycle lives in `deploy/monitoring/`.** The optional infra
  config provisions a protected CX23; runtime requires console-verified SSH host
  keys and secret stdin. `docs/operations/kuma-monitoring.md` defines private
  setup, SQLite/age snapshots, bound isolated-recovery attestation and publication.
  `infra:test` includes the real Docker suite; `infra:test:transport` separately
  requires the pinned CLI and exercises Command's actual host-key rejection.
  Linux CI exposes Docker-root archive ownership that macOS bind mounts hide;
  the recovery fixture reclaims only scratch ownership, preserving private modes.
  Node `cpSync` also preserves checkout ownership/modes; installer fixtures must
  stage root-owned inputs without group/other write permission.
  Configuration lock files persist after release. The contention regression
  waits for the client's gateway connection (after lock acquisition); file
  existence and fixed startup delays cannot establish readiness.
  The new production pulse installs under the existing deploy lock and preserves
  privileged helpers/backup units. After owner MFA is enabled, runtime updates
  require a fresh `monitoringAdminTotp`; never reset ownership to bypass it.

- **Hetzner runtime preparation lives in `deploy/hetzner/`.** Its README defines
  the `/opt/lpst` file contract, shared `deploy.lock`, digest rollout and privileged
  config installer. `infra:test` includes the Linux deployment tests (Docker on
  macOS/unprivileged Linux); `infra:test:deploy` runs them alone. Config installation
  starts no containers, and accepts initial image refs only on a fresh stack.
  The root-owned helper and backup timer units are installed separately in Task 9;
  never replace privileged entrypoints from staged configuration. Backend rollouts
  require a fresh encrypted R2 backup under the shared lock. Recovery targets a new
  isolated database only; README defines the protected env/identity and timestamp contracts.
  Migration SQL is separate operator input, outside the config installer's allowlist.
  `docs/operations/hetzner-migration.md` defines stopped-target restores and writer
  freezes: `NOLOGIN` must be paired with terminating existing connections.
  Check cluster-wide subscriptions too. Exclude only the internal logical
  replication launcher with NULL database from writer checks; terminating that
  process makes it respawn and does not establish or break a writer freeze.
  Its rehearsal API guard must be installed **after** shared config succeeds and
  its workflow is disabled/drained; config replaces Caddy and removes maintenance.
  For operator scripts streamed through SSH, `docker compose exec -T` can consume
  remaining `bash -s` input. Stage/execute the file, or read it on FD 3 with child
  stdin closed (`bash -e /dev/fd/3 3<&0 </dev/null`); verify an explicit end marker.

- **Kuma monitoring uses a separate protected CX23.** `docs/operations/kuma-monitoring.md`
  owns its private initialization, encrypted isolated recovery and publication
  gates. Reconcile the Kuma command first with an exact targeted plan, then
  save/apply a full plan for the production pulse; pair `--refresh` in preview
  and apply. Command 1.2.1 replaces trigger changes, so the implementation keeps
  legacy trigger state and drives protected updates through command bytes.
  Ubuntu 24.04 bootstrap must create `/run/sshd` before SSH validation and reload
  Caddy after packages start it; the Linux regression covers both behaviors.

- **Production CI/CD uses `DEPLOY_TARGET=hetzner`.** EC2 was retired on
  2026-10-04; app workflows default to Hetzner and reject the retired EC2 target.
  Keep the variable set for config pushes and scheduled health checks; both
  manual app choices use Hetzner and verify public HTTPS. `PULUMI_STACK` stays
  unset for the adopted local passphrase-encrypted state. Workflow contracts
  run explicitly in CI even for edits outside Nx roots; Linux runtime tests
  consume `yaml` from infra, so keep `.github/**` in their cache inputs.

- **pnpm overrides in `pnpm-workspace.yaml` are load-bearing.** They pin
  `pg-protocol`, `logform`, `@types/pg`, and (scoped to housing's
  eslint-config-next 16.2.1) `eslint-plugin-react-hooks` to what the original
  npm lockfiles resolved. Backend is on TypeScript 4.8 + @types/node 18 —
  newer pg-protocol/logform type declarations break its `tsc`; react-hooks
  7.1.x turns `set-state-in-effect` into a housing lint error. Remove each pin
  only when upgrading that app's toolchain. A second, separately-commented
  block of security overrides exists for the opposite reason: it *lifts*
  transitive deps to reviewed patched versions. The authoritative selectors
  and GHSA IDs live in `pnpm-workspace.yaml`; README's version-pin section
  explains their scope and removal. Don't treat these as toolchain pins.
  Avoid broad `pnpm update --depth Infinity` during security refreshes: it also
  moves unrelated SDK/UI children. Compare the package-set diff and retain
  the tested resolutions outside the findings being fixed.
- **Renovate's automerge policy lives in `renovate.json`.** Stable minor/patch
  PRs merge after checks pass; majors, breaking/pre-1.0 updates, workspace
  overrides, compatibility pins and protected Command/Hetzner providers stay
  manual. The private repository's GitHub plan blocks branch protection, so
  keep `platformAutomerge: false`, `ignoreTests: false` and the unfiltered
  PR triggers in `ci.yml`/`audit.yml`. Hosted pnpm lockfile regeneration hit
  the Community runner's 3 GB limit; keep its Node heap/worker limits in
  `renovate.json`. Stable pnpm updates take priority for cold-cache memory
  fixes. Local validation needs Mend's matching env allowlist;
  README documents the command, activation and runtime tuning.
- **backend `test` runs `jest --collectCoverage`** against the real suite in
  `apps/backend/tests/` (mail flows end-to-end against an in-process SMTP
  server), configured via `apps/backend/jest.config.js`, typechecked by
  ts-jest, and eslint-ignored; the original watch-mode script lives on as
  `test:watch`. The old `prepare: husky install` was dropped — husky can't
  install hooks from a subdirectory.
- **Gift-card authorization needs a coordinated Make rollout.** The live scenario
  3762815 (module 16) and `/opt/lpst/env/backend.env` must share the dedicated
  key before the enforcing backend image deploys. Follow
  `docs/operations/gift-card-make.md`; the committed restaurant blueprint is
  historical. Make currently sends the full IPN JSON string in `paymentDate`,
  covered by backend gift-card fixtures. Never replay a customer run for a smoke
  test: issuance is not idempotent.
- **Public email duplicate fingerprints track the consumed command fields.**
  When changing contact/booking/newsletter schemas, update the field lists in
  `publicEmailLimit.ts`; arbitrary extras deliberately do not affect identity.
  Quotas are process-local; the backend README defines the restart/scaling contract.
- **backend rebuilds:** `postbuild` copies non-TS assets into `dist/` without
  `--no-overwrite` (the flag made every second build fail with EEXIST).
- **The four apps now share `/opt/lpst` on Hetzner.** Per-app environments
  (`backend`, `website-restaurant`, `website-admin`, `website-housing`) and the
  main-restricted `infrastructure` environment carry the four `HETZNER_*` SSH
  secrets, including pinned known hosts. `DOCKER_*` remain repository secrets
  because org secrets do not resolve on this plan. Digest refs, loopback ports,
  shared lock and independently retained PostgreSQL are defined in
  `deploy/hetzner/README.md`; never use Compose `down` for an app rollout.
  The four old EC2 instances, 98 GiB of EBS, dedicated security group/key pair
  and twelve per-app `EC2_*` secrets were deleted on 2026-10-04 at the user's
  request, overriding the planned observation window. On 2026-10-05 the user
  authorized retiring all remaining AWS services: S3 (including every version),
  ECR, CDK/test stacks, alarms/SNS and runtime IAM/SSM were removed after all six
  source PDFs matched R2. The execution log records the 17-region scans and
  remaining AWS account defaults; resource absence does not settle the invoice.
  Reverse recovery now needs replacement infrastructure plus current target
  data/files;
  off-server encrypted source/target recovery material is recorded in the
  migration execution log. Historical app Compose/Caddy files are recovery
  references, not an active deployment path.
- **`pnpm audit` is workspace-wide**; `audit.yml` runs `pnpm audit:prod` on
  PRs and main. README's version-pin section owns the one local mitigation:
  `patches/braces@3.0.3.patch` bounds parsed AST nesting, and the guard tests
  in `apps/backend/tests/infrastructure/bracesSecurity.test.ts` must pass
  before the exact GHSA-vfj7-8cjw-p6xm exception is used. Every Dockerfile
  must copy `patches/` before its frozen install. Remove the patch/exception
  when upstream ships a fix. pnpm 11's `audit --ignore` writes configuration
  and exits without checking remaining findings; CI must use a normal audit.
  The October 2026 47-high/3-critical backlog was remediated with Next 16.3.8
  (which supplies supported Sharp/PostCSS releases), Nodemailer 10, other
  targeted upgrades, and development-only CLI classification. The follow-up
  plan `docs/superpowers/plans/2026-10-05-moderate-low-audit.md` clears moderate/
  low findings in both production and development, plus compatible development
  high fixes. The CI gate stays high/critical; inspect fresh full and production
  audits before reporting.
- **backend uses Nodemailer 10's built-in declarations**, verified with its
  existing TS 4.9.5 resolution and Node 18 typings; the obsolete v6 `@types`
  package is removed. Its Node >=20 requirement fits the production Node
  20.6.0 image. The Jest mail-flow tests in `apps/backend/tests/` exercise
  real SMTP delivery and TLS settings. Unused dotenvx/express-handlebars mail
  packages were removed; env loading and templates still use dotenv/Handlebars.
- **backend's old deploy scp'd `./.env.production`, which never existed in
  its git history** — the box's `/home/ubuntu/backend/.env.production` is the
  real source of truth and the monorepo workflow no longer pretends to copy
  it. The websites' `.env.production` handling differs per app: restaurant's
  and admin's are committed and scp'd; housing's lives only on the EC2 box.
- **website-admin's `.env.development` is committed** pointing at the real
  backend (`http://localhost:4000`). To run the authenticated UI against a
  throwaway mock (the real backend needs Google auth and doesn't CORS-allow
  the dev origin), override with a `.env.development.local` (gitignored via
  `.env*.local`) — never edit the committed `.env.development`.
- **website-admin square-button + Tiptap brand notes.** The shared-ui `Button`
  ships `rounded-lg` (`var(--radius-lg)`); admin pins `--radius-lg: 0` in its
  `globals.css @theme` so the Button matches the app's bespoke square buttons
  (charter `--radius:0`) — don't restore 2px without a brand decision. The
  Tiptap chrome is styled by `src/styles/components/_announcement.scss`
  (reconciled to brand tokens — square, cream/white fills, `--color-border`).
  `libs/shared-ui/src/switch.tsx` uses `bg-cream-3`, and admin's avatar
  fallback uses `bg-cream-2`; both `--color-cream-2/-3` are defined **only** in
  admin's `globals.css @theme` — restaurant/housing still lack them, so the
  shared switch's off-track is invisible there until they add the same tokens.
- **website-admin renders the Google avatar with `unoptimized` +
  `referrerPolicy="no-referrer"`** (`AdminSidebar.tsx`, `user.picture` from
  `lh3.googleusercontent.com`). Google hotlink-protects per-user avatars: the
  next/image server-side optimizer proxy and referred browser loads can 403,
  while a direct browser fetch with no Referer returns 200. Keep both flags on
  that one `<Image>` if you touch it. The "Voir le site" footer link was moved
  under the `PropertySwitcher` and is now driven off the selected
  `Property.siteUrl` (each property points at its own marketing site), so it
  scopes to the active property rather than being globally hardcoded. `siteUrl`
  stays optional and the link hides when it is unset — a safety fallback for a
  future property that has no public site.
- **Tiptap StarterKit v3 bundles its own `Link`.** `tiptapEditor.tsx`
  configures a separate `Link.configure({...})`, so StarterKit must be given
  `link: false` or the editor logs a duplicate-extension warning. Separately, a
  shared-ui `Button` rendered as an anchor (`render={<a>}`) needs
  `nativeButton={false}` under base-ui 1.6 or it logs an a11y console error.
  The workspace's ProseMirror model pin is also load-bearing: mixed versions
  create incompatible Fragment constructors and break list buttons at runtime.
  Admin's `scripts/editor-compatibility.test.mjs` tests the real installed schema
  and list commands; keep it green when updating the editor dependencies.

- **Restaurant service hours live in two enforcement points that must agree**
  with the advertised hours (`apps/website-restaurant/messages/{fr,en}.json` and
  `src/lib/structuredData.ts`): the slot groups in
  `apps/website-restaurant/src/components/ReservationForm.tsx` and
  `SERVICE_WINDOWS` in
  `apps/backend/src/application/booking/commandHandlers/createBooking.ts`
  (evaluated in `Europe/Paris`, enforced through the zod schema so rejections
  surface as the usual 400). Sunday is lunch service only. There is no shared
  lib between the Next app and the backend, so changing the hours means editing
  all of them. Because the backend judges the instant in Paris, a booking slot is
  a **Paris wall-clock time on every device**: the form converts the picked civil
  day + slot with `src/lib/arrivalDate.ts` (`toParisIso`, Intl-derived offset so
  CET/CEST both work) rather than the browser's zone — otherwise a non-Paris
  visitor's 12:15 arrives as some other hour and gets a bare 400. Catering is
  deliberately date-only and still submits local midnight. The helper is covered
  by `scripts/arrival-date.test.mjs`, run under a non-Paris `TZ` by
  `pnpm test` — the app has no component test framework, only these node scripts.

## Maintaining this file

Keep this file for knowledge useful to almost every future agent session in this project.
Do not repeat what the codebase already shows; point to the authoritative file or command instead.
Prefer rewriting or pruning existing entries over appending new ones.
When updating this file, preserve this bar for all agents and keep entries concise.

<!-- graft:start -->
## Graft code navigation

Use the pinned CLI with `pnpm -w graft` from any workspace directory. Start with
`pnpm -w graft map`, then `pnpm -w graft ask "<question>" --source`; use `--in
apps/backend/` (or another scope) to narrow results. `skeleton <file>` lists an API
and `callers <symbol>` traces dependencies. Confirm relevant source spans before
editing; ranked query results are not exhaustive, so use `graft grep` or `rg` when
you need every occurrence.

The structural graph covers all apps, libs and infra without a model key. Run
`pnpm -w graft build` after large changes or in a fresh checkout; queries refresh
changed files automatically. `graft/` and `.graft/` stay local and gitignored.
`.codex/config.toml` registers the project MCP server; README's "Code navigation
with Graft" documents setup. Keep Graft in `tools/graft`: filtered pnpm installs
also include root dev dependencies, so putting its native parsers at the root
breaks app Docker builds. All Dockerfiles copy the tooling manifest only.
<!-- graft:end -->

Graft 0.21.1's automatic refresh can replace the hand-maintained block above and
create `opencode.json`. Check `git diff` after queries and restore those generated
wiring changes before committing unrelated work; keep the workspace CLI paths
and Docker boundary notes intact.
