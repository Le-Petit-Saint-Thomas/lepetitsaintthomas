# Moderate and low dependency findings implementation plan

> **For agentic workers:** Use `superpowers:executing-plans` to implement this plan, followed by a fresh whole-change review. Track the steps with checkboxes.

**Goal:** Clear the current moderate and low findings in both production and development dependencies while preserving all four applications.

**Architecture:** Refresh vulnerable lockfile resolutions within supported parent ranges. Use scoped overrides to hold safe child versions without refreshing unrelated dependencies, and refresh the existing security overrides. Keep the application frameworks, backend compiler, database providers and editor compatibility pins.

**Tech stack:** pnpm 11.8.0, Nx 23, Node 24 validation, Express 4, Next 16.3.8, Vitest and Docker.

**Spec:** The user's request to fix medium and low package findings following PR #25, and the compatibility constraints in [AGENTS.md](../../../AGENTS.md).

## Global constraints

- Preserve the guarded `braces@3.0.3` patch and its single advisory exception.
- Keep the existing high/critical production CI threshold; add no advisory exceptions.
- Preserve Prisma 5.10.2, Pulumi providers, TypeScript/Node type baselines, database pins, ESLint configurations and Tiptap/ProseMirror pins.
- Keep every application dependency on its current major version. Upgrade `tsx` within 4.x to adopt its supported esbuild 0.28 dependency rather than forcing a different esbuild minor underneath it.
- Validate in this isolated worktree; production deployment and infrastructure changes are outside this request.

## Review focus

- Express JSON parsing, session/auth routes and public request validation must retain their HTTP behavior.
- Moment must preserve Paris service hours at CET/CEST boundaries and Sunday lunch-only restrictions.
- PostCSS updates must preserve Tailwind output and all three production website builds.
- Nx must still parse the lockfile, infer targets and identify every affected project after the patch update.
- Filtered Docker installs must resolve the same security fixes and the existing braces patch; the admin's real-schema editor tests must remain green.

## Investigation evidence

- Base: `27d9ace`, the merged PR #25 result. Clean frozen install with Node 24.19.0 succeeds; backend baseline: 14 suites / 264 tests pass.
- Fresh production audit: 9 moderate, 1 low, plus the existing locally mitigated braces advisory. Full audit: 46 moderate, 6 low, 20 high including that mitigation.
- Production findings: body-parser <1.20.6, qs <6.16.0, baseline-browser-mapping <2.11.0, Moment <2.31.0, ip-address <10.7.1 and brace-expansion <1.1.21 / <5.0.12.
- Development fixes additionally cover micromatch 4.0.8, yaml >=2.8.3, PostCSS 8.5.23, esbuild >=0.28.1, Undici >=7.29.1, Hono >=4.13.7, @hono/node-server >=1.19.15 and fast-uri 3.1.8. The same audit also identifies compatible fixes for Nx 23.0.2, Axios 1.20.0, js-yaml 3.15.2 / 4.3.2, nanoid >=3.3.18 and smol-toml >=1.7.1.
- Express 4.22.3 supports qs ~6.16.0 and body-parser ~1.20.5; body-parser 1.20.8 supports qs ~6.16.0. Next pins baseline-browser-mapping exactly; lint-staged 13 pins micromatch/yaml exactly; Nx pins Axios/smol-toml exactly.
- A deep pnpm update also refreshed unrelated SDK/UI children. Regenerating the original lockfile with scoped security overrides retains their tested resolutions.

### Task 1: Clear production moderate/low findings

**Files:** `apps/backend/package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`.

**Interfaces:** Consumes the current manifest/lockfile and audit report; produces patched production resolutions without application source changes.

- [x] Run `pnpm audit --prod --json` before edits. Expected: the ten lower-severity advisories above reproduce.
- [x] Refresh Express to 4.22.3, body-parser to 1.20.8, qs to 6.16.0 and Moment to 2.31.0 through their supported ranges. Update existing brace-expansion/ip-address pins and override Next's pinned baseline mapping with 2.11.27.
- [x] Run a frozen install, production audit and backend test/build/lint. Expected: zero moderate/low findings; 264 backend tests pass; compilation and lint succeed.
- [x] Commit the verified production dependency changes.

### Task 2: Clear development findings and verify the complete workspace

**Files:** `package.json`, `infra/package.json`, `apps/website-{admin,restaurant}/package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `README.md`, `AGENTS.md`.

**Interfaces:** Consumes Task 1's frozen lockfile; produces patched development resolutions and final whole-workspace verification.

- [x] Run `pnpm audit --json` before edits. Expected: 46 moderate / 6 low, with development high findings recorded separately.
- [x] Pin Nx to 23.0.2, `tsx` to 4.23.15 and direct PostCSS to 8.5.23. Scope overrides to affected parents where possible; use PostCSS 8.5.23 consistently. Refresh other vulnerable children within their existing major versions, including the compatible development high fixes.
- [x] Run full and production audits after a frozen install. Expected: zero unmitigated findings; the existing braces regression gate passes.
- [x] Run `pnpm nx run-many -t build,test,lint --parallel=3 --skipNxCache --outputStyle=stream` and `pnpm --filter @lpst/infra test:workflows`. Expected: all configured targets pass, including backend, editor, date, infra mocks and real Docker deployment/monitoring tests.
- [x] Build the four app Docker images with frozen filtered installs and smoke-test production HTTP/locale/CSS behavior locally. Expected: successful images and existing route behavior.
- [x] Update dependency documentation, obtain a fresh Superpowers review and address material findings.
- [x] Commit the final changes and open a separate draft PR.

## Completion evidence

- Task 1: frozen install succeeds; production audit has zero unignored advisories and zero moderate/low findings. Backend build/test/lint passes all 264 tests. The package-set diff contains only the seven targeted version replacements; baseline-browser-mapping reuses the already-installed patched version.
- Task 2 dependency verification: frozen install, full audit at `--audit-level=low` and `audit:prod` pass; both audit scopes report zero moderate/low and only the ignored, locally patched braces high. The existing 20 brace guard tests and 21 workflow contracts pass. Housing's shadcn 4.13.0 and backend's lint-staged 13.3.0 still execute.
- Every app/library build, test and lint target passes on the final dependencies: backend 264 tests, admin 2 real-schema list cases, restaurant 4 timezone cases plus both websites' translation parity checks. The first combined run encountered one Kuma protocol timeout in killed-client reconciliation (6/7 monitoring integrations passed). Both regression cases passed in isolation without changes; the complete uncached `infra:test` rerun passed 47 mocks, 79 deployment, 2 workflow-runtime, all 7 monitoring integrations and 19 Linux monitoring tests.
- Fresh whole-change Superpowers review: no critical, important or minor findings. The reviewer independently verified 11 Paris winter/DST/Sunday service-hour cases against the built backend. Nx reports all eight graph projects affected by the workspace changes; seven have build/test/lint targets.
- All four production Linux/amd64 images build with their existing frozen filtered installs. Inside the images, the backend's Node 20.6.0 runtime passes all 14 suites / 264 tests and the admin's production dependency closure passes both real-schema editor cases. All three websites serve HTTP 200 and generated Tailwind CSS; marketing sites retain French/English routes and canonical French redirects, and the restaurant's admin redirect preserves the query string.
- Verified dependency commits: `21e3e5d` (production) and `2b230df` (development). Separate [draft PR #27](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/pull/27) contains the complete change.
