# Vitest and colocated tests implementation plan

> **For agentic workers:** Use the parallel-agent workflow for the independent backend, website, and infrastructure/monitoring migrations; integrate and review the complete workspace afterward.

**Goal:** Use Vitest for every JavaScript/TypeScript automated suite and keep test files beside the implementation they exercise.

**Architecture:** Keep Nx as the workspace task orchestrator and use explicit Vitest imports with per-package configurations. Deployment suites keep their Linux/Docker execution boundaries, fixture cleanup, and existing assertions. Shared test fixtures may remain in small support directories, but executable test files move beside source, scripts, or configuration.

**Tech stack:** pnpm 11, Nx 23, Vitest 5.0.3, Node 24 in CI, TypeScript.

**Spec:** User request in this chat: “I want to use Vitest for testing. No node:test, or Jest anywhere. Also I want test to live close to their implementation files.”

## Global constraints

- Use Vitest as the only JavaScript/TypeScript test runner; remove legacy runner imports, configuration, dependencies, and executable command references.
- Colocate `.test.ts` / `.test.mjs` files beside their implementation; shared fixtures are support code.
- Preserve existing test cases, real SMTP and HTTP verification, Pulumi mocks, Linux permissions, real PostgreSQL, and isolated Kuma recovery.
- Keep test code and test-only helpers out of backend production output.
- Preserve Paris time-zone regressions and frontend translation checks.
- Keep operational cloud targets uncached and preserve Nx affected selection.
- Do not change production behavior, deploy, publish, or commit as part of this migration.
- Only the coordinating agent changes the workspace lockfile and shared root tooling.

## Review focus

- Backend aliases, mock hoisting, and TypeScript checking must remain effective.
- Moving files must not break fixture paths or runtime configuration checks.
- Docker runners need Linux dependencies rather than host-native macOS bindings.
- Vitest cleanup hooks and timeout signatures must preserve every integration test.
- Shared configuration must invalidate relevant cached Nx test targets.

### Task 1: Shared tooling and Hetzner deployment suites

**Files:** Root `package.json`, `nx.json`, `oxlint.config.ts`, `.gitignore`, `pnpm-lock.yaml`, `scripts/`, `deploy/hetzner/`, root README/AGENTS and CI.

- [x] Add pinned Vitest and matching V8 coverage tooling, plus a current test-only TypeScript compiler.
- [x] Convert tooling checks and add shared test configuration cache inputs.
- [x] Move Hetzner suites beside the scripts/configuration/workflows they test and migrate cleanup hooks.
- [x] Update the Docker fixture image and runners so Vitest uses Linux dependencies offline.
- [x] Update the audit guard, documentation, and CI command references.
- [x] Verify tooling, workflow, Hetzner, format/lint, audits, and Nx task integration.

### Task 2: Backend migration

**Files:** `apps/backend/package.json`, Vitest/test TypeScript configuration, production `tsconfig.json`, `src/**`, README and AGENTS.

- [x] Move every suite beside its command handler, adapter, route, or middleware and relocate shared support.
- [x] Replace runner imports and mocks with Vitest equivalents; preserve all assertions.
- [x] Remove legacy runner dependencies/configuration and keep run/watch/coverage scripts.
- [x] Preserve test typechecking independently of the TS 4.9 production compiler.
- [x] Verify all backend tests, production build, and absence of emitted tests.

### Task 3: Website migrations

**Files:** `apps/website-{restaurant,admin,housing}/` test files, package scripts, configurations and README/AGENTS references.

- [x] Colocate arrival-date, async-action, editor compatibility, OpenPro, and runtime suites.
- [x] Wrap translation parity checks as Vitest tests beside routing/messages implementation.
- [x] Remove legacy runner imports and scripts and add run/watch configuration.
- [x] Preserve non-Paris timezone testing and verify all three suites and relevant typechecks.

### Task 4: Infrastructure and monitoring migrations

**Files:** `infra/`, `deploy/monitoring/`, monitoring runner and documentation.

- [x] Colocate infrastructure and monitoring suites and update support paths.
- [x] Migrate hooks, skip conditions, and long-running timeouts to Vitest.
- [x] Update infrastructure commands and monitoring Docker runner to the shared Linux Vitest runtime.
- [x] Verify offline Pulumi suites, monitoring suites, transport test prerequisites, and infrastructure typechecking.

### Task 5: Integration and independent review

- [x] Search all tracked files for obsolete runner commands, packages, and stale test paths.
- [x] Run the complete workspace test command, lint/format checks, and relevant builds.
- [x] Review the integrated diff for dropped assertions, packaging leaks, and cache-input omissions.
- [x] Record final verification and report any real prerequisite limitations.

## Verification

- Uncached `pnpm test --skip-nx-cache`: all five projects pass, with 467 cases across 55 suites, including real SMTP, PostgreSQL, Caddy and isolated Kuma recovery.
- `pnpm test:tooling`: five cases pass. The deployment workflow suite also passes independently.
- Bare `pnpm --filter @lpst/infra test:transport` with no image override: one case passes against Pulumi 3.267.0 after a successful frozen Linux image build. The migration has 473 passing cases across 57 suites including this separate target and tooling checks.
- `pnpm check`, backend/infra builds and lint, all website typechecks, frozen dependency installation and `git diff --check` pass.
- Full and production audits report no unignored findings; the existing locally patched braces advisory remains the sole scoped exception.
- Backend production output contains no tests or shared test helpers and retains all six mail templates.
- Nx affected selection includes every testable project for the root Vitest configuration, and selects infra for the Linux runtime's Dockerfile ignore rules.
- Independent reviews found no remaining issues in assertion preservation, production packaging, Docker boundaries or cache inputs.

## Dependency boundary

The legacy test runners, their configuration and direct dependencies are removed. Nx 23 still requires `@jest/diff-sequences` for its internal line-diff utility; removing that unrelated utility would require replacing or patching Nx. Every executable JavaScript/TypeScript suite uses Vitest. The later Mercurial import retains its existing colocated Vitest suite and dedicated Node 22 CI job; its Python worker tests keep their native runner.
