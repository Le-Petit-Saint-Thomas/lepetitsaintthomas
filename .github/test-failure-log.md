# Test Failure Evidence Log (Two-Week Pruning Window)

**Window:** 2026-12-04 through 2026-12-18

Every time a test fails in CI or locally and is fixed, record a row below before merging. Do **not** skip, retry, or loosen timeouts to silence a failure.

## Classifications

- **`caught-regression`** — The failure caught a real bug, broken contract, missing file/env assumption, security flaw, or state leak in production or test infrastructure. Keep and strengthen.
- **`change-detector`** — The code under test still behaved correctly, and the failure only happened because a test asserted internal implementation shape (markup structure, exact helper call counts, private method names, formatting noise, or type-checker-redundant checks).

## Decision Rule (Review on 2026-12-18)

1. Any test file whose failures during the two-week window were **exclusively `change-detector`** is deleted, and its testing pattern is added to the banned list in `AGENTS.md`.
2. **Never delete** tests covering:
   - **Authorization** (e.g., `packages/lpst-server/test/backoffice.test.ts`, `packages/lpst-server/test/edge.test.ts`)
   - **Privacy / secret leakage** (e.g., `packages/lpst-automation/make/secrets.test.ts`, Betterleaks scan)
   - **Migrations & rollbacks** (e.g., `packages/lpst-server/test/smoke.test.ts`, `packages/lpst-infra/deploy/hetzner/scripts/rewrite-menu-urls.test.mjs`, `packages/lpst-infra/deploy/hetzner/scripts/backup-db.test.mjs`)
   - **Concurrency & locking** (e.g., `packages/lpst-infra/deploy/hetzner/scripts/deploy.linux.test.mjs`, `packages/lpst-infra/deploy/monitoring/production/install.linux.test.mjs`, `packages/lpst-server/test/forms.test.ts`)

## Log

| Date | PR / Run | Test file | Classification | Root cause & fix | Disposition |
| --- | --- | --- | --- | --- | --- |
| 2026-12-04 | PR #120 (`47327220007`) | `packages/lpst-infra/deploy/hetzner/scripts/deploy-service.test.mjs` | `caught-regression` | Splitting test file dropped `existsSync` import; caught immediately by test run. Restored import. | Keep |
| 2026-12-04 | PR #120 (`47327220007`) | `packages/lpst-infra/deploy/monitoring/scripts/import-managed.integration.test.mjs` | `caught-regression` | Parallel integration tests raced to pull `louislam/uptime-kuma` on cold Docker daemon and hit 30s create timeout. Pre-pulled image once before parallel run. | Keep |
| 2026-12-04 | PR #124 (`ci/5-bun-test-and-sharding`) | `packages/lpst-server/test/forms.test.ts` | `caught-regression` | Real test-order state leak exposed by `bun test --randomize`: `startApp()` truncated DB tables only in `beforeAll`, so reservation row counts leaked between tests. Added `app.reset()` in `beforeEach`. | Keep (protected: concurrency/isolation) |
| 2026-12-04 | PR #124 (`ci/5-bun-test-and-sharding`) | `packages/lpst-infra/docker/web.Dockerfile` (`image (lpst-housing)`) | `caught-regression` | Removing `vitest` left web Docker builds without `types/` and `@types/bun` during Next.js typecheck. Added `COPY types ./types` and explicit `@types/bun` devDependencies. | Keep |
| 2026-12-04 | PR #125 (`ci/6-fold-selection-and-budgets`) | `.github/workflows/deployment.test.mjs` | `caught-regression` | Contract test enforces that `main` and `merge_group` runs never skip any CI check before production release. Updated assertions alongside folded `checks` job. | Keep |
| 2026-12-04 | Dependabot batch (`fix/ci-server-tests-and-setup-budget`) | `.github/workflows/ci.yml` (`server` job) | `caught-regression` | `bun --cwd packages/lpst-server run test` silently printed `bun run` usage and exited 0 without executing any server tests. Switched to `bun run --cwd packages/lpst-server test` and added a contract assertion in `.github/workflows/deployment.test.mjs`. | Keep |
| 2026-12-04 | PR #114 (`dependabot/bun/pulumi-c5e96b5392`) | `packages/lpst-infra/index.test.ts`, `packages/lpst-infra/src/monitoring-runtime.test.ts` | `caught-regression` | Dependabot bumped direct `@pulumi/pulumi` to `3.278.0` while `@pulumi/cloudflare`, `@pulumi/command`, and `@pulumi/hcloud` resolved nested copies of `@pulumi/pulumi@3.279.0`, breaking `instanceof pulumi.CustomResource` and Pulumi runtime singletons. Bumped `@pulumi/pulumi` to `3.279.0` and regenerated `bun.lock` to deduplicate to a single instance. | Keep |
| 2026-12-18 | `t3/522bb7c9` (pre-push shard 2/2) | `packages/lpst-restaurant/src/components/pdf-viewer/pdf-viewer.test.ts` | `caught-regression` | Parallel `bun test` workers imported `packages/lpst-restaurant/next.config.mjs` simultaneously (`pdf-viewer.test.ts` and `seo-aeo-guards.test.ts`), racing in `cpSync(..., { force: true })` and throwing `ENOENT` on `unlinkSync` of `public/cmaps/UniCNS-UTF8-H.bcmap`. Replaced in-place `cpSync` with version-stamped temp-file + atomic `renameSync`. | Keep |
