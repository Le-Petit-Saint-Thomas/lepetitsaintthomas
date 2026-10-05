# Ultracite workspace tooling implementation plan

> **For agentic workers:** Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Replace package-local ESLint/Prettier and abandoned hooks with Ultracite, Oxlint, Oxfmt, and root Git hooks.

**Architecture:** A root Oxlint config extends core, React, Next, and anti-slop; backend tests also receive scoped Vitest rules. A root Oxfmt config and pinned root dependencies serve package scripts, CI, and Husky/lint-staged. Keep existing typechecks and Prisma formatting.

**Tech stack:** pnpm 11, Nx 23, Ultracite 7, Oxlint, Oxfmt, Husky, lint-staged.

**Spec:** User request in this chat; [Ultracite documentation](https://www.ultracite.ai/docs), [Git hooks](https://www.ultracite.ai/docs/git-hooks).

## Global constraints

- Enable core, react, next, and anti-slop.
- Remove unused app-local Husky, commitlint, ESLint, and Prettier tooling.
- Preserve production behavior, compatibility/security pins still in use, generated-file exclusions, Handlebars templates, and deployment contracts.
- Use the existing worktree and leave changes reviewable locally.
- The user explicitly selected full enforcement: refactor legacy code until every enabled rule passes; do not introduce a warning baseline.

## Review focus

- Hooks must fix only staged files and preserve partially staged changes through lint-staged.
- Root prepare must succeed for production/CI and filtered Docker installs without Git or dev dependencies.
- Shared config changes must invalidate Nx lint caches.
- Next and Vitest rules must apply to their intended source files without linting generated output.
- The initial migration must expose remaining lint debt honestly instead of silently disabling the requested presets.

### Task 1: Shared tooling and package migration

**Files:** Root package.json, oxlint.config.ts, oxfmt.config.ts, nx.json, pnpm-workspace.yaml, all app/library/infra package.json files; remove old linter configs.

**Interfaces:** Produces pinned root binaries and shared configs consumed by package scripts and hooks.

- [x] Inspect installed presets and preserve meaningful package-specific behavior.
- [x] Install pinned Ultracite/Oxlint/Oxfmt/Husky/lint-staged at root and remove unused package-local dependencies/configs/overrides.
- [x] Wire package lint/fix/format scripts and Nx shared config inputs; keep backend and infra typechecks and backend Prisma formatting.
- [x] Run doctor and scoped checks to validate configuration discovery and all requested presets.

### Task 2: Hooks, CI, and documentation

**Files:** .husky/pre-commit, .lintstagedrc.json, scripts/prepare-husky.mjs, app Dockerfiles, .github/workflows/ci.yml, README.md, relevant app READMEs and AGENTS.md.

**Interfaces:** Consumes Task 1 binaries/configs; produces root hook installation and full-workspace CI checks.

- [x] Add Husky/lint-staged with the locked local Ultracite binary and supported source/config/document extensions.
- [x] Make prepare skip Git-less/production/CI installs; copy the installer before filtered Docker installs.
- [x] Enforce full-workspace checks in CI and document commands and removed migration-era tooling.
- [x] Verify prepare and staged-file behavior in a disposable Git repository; run deployment workflow contracts.

### Task 3: Initial cleanup and verification

**Files:** Files requiring formatter or safe lint fixes; explicit, documented compatibility exceptions where warranted.

**Interfaces:** Produces a usable initial lint/format state with verification evidence.

- [x] Format maintained source/configs; inspect safe autofixes and refactor remaining legacy findings until full enforcement passes, retaining production behavior.
- [x] Run full checks, affected typechecks/tests/builds, frozen installation, and dependency audits.
- [x] Review the diff and report remaining limitations with actual command results.

## Verification evidence

- `pnpm check`, `pnpm lint`, and `pnpm exec ultracite doctor` pass with all requested presets enabled. Narrow compatibility and external API exceptions are documented next to their exact file scopes in `oxlint.config.ts`.
- `pnpm test:tooling` passes all five integration tests: install guards, partially staged fixes, rejected commits, package config discovery, and actual Nx affected selection for both root configs.
- All seven Nx projects build. Backend coverage tests pass 15 suites / 266 tests; website and editor tests pass, including JSON-LD escaping, gallery order, booking-widget polling and effect replay, and async cleanup regressions.
- Infrastructure mocks and the real Docker deployment and monitoring suites pass; workflow contracts and `actionlint` pass.
- Admin browser checks cover adding/editing/removing links, cancellation, saved and cached announcement drafts, and the persisted coming-soon property issuing only its auth request.
- Frozen installs pass in the checkout and in isolated Git-less filtered builder/production layouts. Full and production audits report no unignored findings; the existing tested `braces` patch and exact advisory exception remain.
- Independent final review found no remaining actionable issues after the booking-widget initialization race was corrected and its actual-component regression passed.

## Existing routing limitation

Local production smoke tests found self-redirects on the French unprefixed routes: restaurant `/` and `/booking`, and housing `/` and `/gallery`, return 307 with `Location` equal to the requested path. Isolated, untouched `7b5a073` production builds reproduce the same responses using the exact same Next 16.3.8, next-intl 4.13.1, and React 19.2.4 dependencies. Housing's standalone server also matches. The tested English routes return 200 in both revisions, and restaurant's admin redirect retains its exact 308 destination and query string. This predates the lint migration and needs a separate routing fix; production was not changed during this task.
