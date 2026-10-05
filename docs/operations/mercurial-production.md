# Mercurial production operations

Mercurial lives in `apps/mercurial` in `Le-Petit-Saint-Thomas/lepetitsaintthomas`. Its canonical origin is **https://mercurial.lepetitsaintthomas.com**. It runs on Vercel, with the existing Neon PostgreSQL database and self-managed Better Auth. The other organization applications continue to run on Hetzner.

## Imported version and layout

The migration preserves the history of `maximebrmd/mercurial` through release commit `6938be930e6b4f0a71eaa1194adcf74809bbc02f`. The user selected the latest live Preview deployment, `dpl_262hW8sgGjhxYRx956M281PTNfk4`, on 2026-10-05. Its frozen deployed app changes are committed as `3e5bb819` in the imported history. Subsequent source-worktree edits do not enter this migration.

| Source       | Organization location  |
| ------------ | ---------------------- |
| `apps/app`   | `apps/mercurial`       |
| `packages/*` | `libs/mercurial/*`     |
| `docs/*`     | `docs/mercurial/*`     |
| `scripts/*`  | `scripts/mercurial/*`  |
| `tools/*`    | `tools/mercurial/*`    |
| `services/*` | `services/mercurial/*` |

The `@repo/auth`, `@repo/database`, `@repo/design-system` and TypeScript package names remain stable. The app is `@lpst/mercurial`; Nx identifies it as `mercurial`. Next uses the organization's patched 16.3.8 baseline; Prisma CLI matches the 7.10 client, and SheetJS uses its official patched 0.20.3 distribution. Use Node 22 for this app and the root-pinned pnpm 11.28.4. The import's formatting is preserved; its separate CI job validates behavior, types, migrations and deployment packaging.

## Production resources

- Vercel project ID: `prj_sa9ueQCkkRY8fhMXBYq0PALSb7lr` in `maximebrmds-projects`. Root directory: `apps/mercurial`. Node: `22.x`.
- Production build environment: `ENABLE_EXPERIMENTAL_COREPACK=1`, so Vercel uses the root-pinned pnpm 11.28.4 ([package manager configuration](https://vercel.com/docs/package-managers)). Imported React type definitions match the organization's 19.2.17 baseline; runtime React versions are preserved.
- Vercel build: `pnpm --filter @repo/database build && pnpm --filter @repo/database exec prisma migrate deploy && pnpm --filter @lpst/mercurial build && pnpm --filter @lpst/mercurial verify:deployment`. Install: `pnpm install --frozen-lockfile --filter @lpst/mercurial...`.
- Neon project: `restless-bread-12145487`, Frankfurt, PostgreSQL 18. Active branch: `mercurial-production` (`br-misty-wind-b100tfdf`), default, expiration **Never**. The same connection and data are retained from Preview. The old `production` branch is a retained historical baseline, not the live DB.
- Authentication: existing Better Auth Prisma tables in Neon. Neon-hosted Auth is not required; do not enable it as a substitute for this configuration.
- Original PDFs: existing private R2 bucket and keys. Gmail connections retain their existing encryption key. Auth secret and provider configuration are preserved. Migration does not reset tables or copy V1 business data.

## Environment and OAuth

All runtime secrets belong to the Vercel **Production** scope. Preview receives no database, auth, Gmail, R2 or provider credentials. Retain the existing values for `DATABASE_URL`, `BETTER_AUTH_SECRET`, Google credentials, `GMAIL_TOKEN_ENCRYPTION_KEY`, `CRON_SECRET`, R2 and provider keys, and buyer configuration. Do not print, rotate or store these in Git.

Set both `BETTER_AUTH_URL` and `BETTER_AUTH_TRUSTED_ORIGINS` to `https://mercurial.lepetitsaintthomas.com`. Keep `AUTH_ALLOWED_DOMAIN=lepetitsaintthomas.com` and the verified-email/domain policy. The Google client used by the selected deployed version is `278458779147-m6oci9mtfoub3s49e5cfveepk75671o5.apps.googleusercontent.com` in project `invoice-inventory-tracker`; its display name is `Mercurial`.

Authorized JavaScript origin:

```text
https://mercurial.lepetitsaintthomas.com
```

Authorized redirects:

```text
https://mercurial.lepetitsaintthomas.com/api/auth/callback/google
https://mercurial.lepetitsaintthomas.com/api/mailboxes/google/callback
```

`MERCURIAL_VERIFY_RUNTIME=1` enables the authenticated synthetic PDF diagnostic for qualification. Set it to `0` when qualification completes. The diagnostic must run in the actual Vercel Linux function; a local build does not prove that. The configured daily Gmail cron remains `0 3 * * *` UTC and is authenticated.

## DNS

The authoritative zone stays at OVH; do not change the zone's nameservers or website/mail records. Add only:

```text
mercurial  300  IN  CNAME  9afdc362bb02935b.vercel-dns-017.com.
```

The domain is attached to the Vercel project. Check its domain configuration for an updated recommended target before any future hosting migration.

## Deployments and checks

`.github/workflows/deploy-mercurial.yml` publishes only `main` to Vercel Production after this exact commit passes `ci.yml`. No Git integration runs Preview deployments; `apps/mercurial/vercel.json` disables automatic Git deploys. The deployment environment is `mercurial`; only its `VERCEL_TOKEN` secret is needed in GitHub. Database/auth/provider secrets stay in Vercel. Manual dispatch is restricted to `main` and is an operator override of the CI gate.

Use a [Vercel API token scoped to this project](https://vercel.com/docs/rest-api/authentication/create-an-auth-token) for `VERCEL_TOKEN`, with an explicit expiration and documented rotation date. Do not copy the interactive CLI's rotating OAuth bearer token: a local refresh invalidates the copied credential, and GitHub cannot refresh it.

From the root, with Node 22:

```sh
pnpm install --frozen-lockfile
pnpm mercurial:test:v2:database
pnpm mercurial:typecheck
# Build with command-scoped synthetic variables from ci.yml when offline.
pnpm mercurial:build
pnpm mercurial:verify:deployment
```

The database script owns a disposable local PostgreSQL container and verifies fresh migrations, all database regressions and populated legacy preservation. Always apply committed Prisma migrations; never use `db push`. Production builds apply migrations before publishing a new function.

After deployment, check `/api/auth/ok`, Google sign-in, authenticated inventory, and the actual authenticated PDF diagnostic. Unauthenticated V2 APIs must return 401. A passing build or synthetic suite does not qualify real provider accuracy, source completeness, Gmail delivery or business admission.

## Recovery

Keep the previous working Vercel deployment for rollback. Roll back the app artifact through Vercel while retaining the same Neon branch and secrets; never reset the database or restore the obsolete baseline during app rollback. Committed migrations are additive. For import recovery and V2 business rollback, follow [V2 operations](../mercurial/mercurial-v2-operations.md). Historical docs that mention Preview describe the previous qualification environment; this production runbook owns current DNS, deployment, env scopes and callbacks.

## Migration verification (2026-10-05)

The imported candidate passed 3,739 tests across 150 files on Node 22, with all conditional PostgreSQL suites enabled. Fresh migrations and populated legacy preservation passed on disposable PostgreSQL 17. Typecheck and Next production build passed. The artifact verifier passed five route traces, isolated PDF extraction/scan/text rendering and 17 unauthenticated HTTP boundaries. Evidence tools passed 12 worker tests and the scoring suite; root tooling (5 tests), deployment contracts (21 tests), workspace check and production dependency audit passed. The audit retains only the existing locally patched braces exception, verified by 20 security regression tests. Test concurrency is capped at two files because each can own database clients and bounded PDF child processes. These checks are synthetic and do not assert live model/business qualification.

The merged commit `8e042fd87165a8d6352a85bc8b852985e5c17d4a` passed CI and was published as Production deployment `dpl_5xHrYTEcGcouzG48FXfsZjwG7KJL`. Its build connected to the retained Neon database and found all eight committed migrations applied. Strict HTTPS returned 200 from `/api/auth/ok`; anonymous inventory access returned 401. Normal Google sign-in with the existing business account succeeded, and authenticated inventory access returned 200. The authenticated PDF diagnostic returned 200 on Vercel Linux Node `22.23.2`, with `pageCount: 1`, `scanRendered: true`, `textRendered: true` and `nativeLayoutVerified: true`. These live checks qualify the deployed auth/database connection and synthetic PDF runtime; they do not measure provider accuracy or real business admission. After qualification, set `MERCURIAL_VERIFY_RUNTIME=0` and redeploy before retiring the previous working deployment.
