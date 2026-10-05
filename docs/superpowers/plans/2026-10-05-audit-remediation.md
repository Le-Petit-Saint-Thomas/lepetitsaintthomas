# Dependency audit remediation implementation plan

> **For agentic workers:** Use `superpowers:executing-plans` to implement this plan, with a fresh whole-change review at completion. Steps use checkboxes for tracking.

**Goal:** Restore the production high/critical Audit CI check while preserving all four applications.

**Architecture:** Upgrade the affected direct dependencies within their existing majors where possible and keep the backend compiler/database compatibility pins. Remove unused backend packages and classify development CLIs correctly. Mitigate the one unpublished upstream fix with a small pnpm patch and exercise the installed production dependency before allowing its specific advisory in Audit.

**Tech stack:** Nx 23, pnpm 11.8.0, Node 24 validation, Next.js 16, backend TypeScript 4.9.5 resolved from `^4.8.4`, Vitest, Docker.

**Spec:** The user's request, “Let's tackle those audit CI failures, without breaking existing apps,” and the compatibility/deployment constraints in [AGENTS.md](../../../AGENTS.md).

## Global constraints

- Keep production Audit at `--prod --audit-level=high`; no blanket advisory or registry-error suppression.
- Preserve Prisma 5.10.2, `pg-protocol: 1.10.3`, `logform: 2.6.0`, `@types/pg: 8.16.0`, and the backend compiler/Node typings baseline.
- Keep the housing React Hooks lint compatibility pin when aligning `eslint-config-next`.
- Upgrade Next and its bundle analyzer together; keep the existing ESLint configs/pin and let Next supply Sharp/PostCSS through its supported dependency ranges.
- No cloud infrastructure apply, production rollout, database migration, or customer-email smoke test.

## Review focus

- Frozen filtered installs must include patch files in every Docker dependency stage.
- Nodemailer 10 must compile and send the existing French email flows on the backend runtime baseline (Node 20.6.0).
- Next image optimization must still serve AVIF/WebP; locale routes and admin redirects must retain their behavior.
- Tiptap must retain editing, formatting, links, and HTML output after its coordinated version update. Exercise bullet and ordered list commands against its real installed schema.
- The brace guard must bound both brace and parenthesis nesting, including mixed/unclosed groups, while preserving ordinary glob patterns and literal escapes/quotes.

## Investigation evidence

- Base: `e93956fda3fb7a4503bd593706d8110ad06a99b1`, also current `main` on 2026-10-05.
- [Latest failed Audit](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/actions/runs/37228725483): fresh local audit reproduces 47 high and 3 critical advisories.
- Next 16.3.8 declares `sharp: ^0.35.4` and `postcss: 8.5.23`, covering the image/CSS findings without a Sharp override.
- [Nodemailer 10](https://github.com/nodemailer/nodemailer/releases/tag/v10.0.0) requires Node >=20 and adds built-in declarations; verify rather than widening the old compiler pins.
- [Braces GHSA-vfj7-8cjw-p6xm](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm) has no published fix (`braces@3.0.4` returns 404). [Upstream issue #70](https://github.com/micromatch/braces/issues/70) recommends a parser depth bound. Every currently locked braces resolution is 3.0.3.
- `@dotenvx/dotenvx` and `nodemailer-express-handlebars` have no backend consumers. `ts-node-dev` and housing's `shadcn` are development CLIs.

### Task 1: Restore Audit with compatible dependencies

**Files:** App/library manifests, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `package.json`, `patches/braces@3.0.3.patch`, `apps/backend/src/infrastructure/braces-security.test.ts`, `apps/website-admin/src/components/tiptapEditor/tiptap-editor.test.mjs`, all four app Dockerfiles, `.github/workflows/audit.yml`, `README.md`, `AGENTS.md`.

**Interfaces:** Consumes the existing lockfile and app behavior; produces a frozen install, a tested parser mitigation, and `pnpm audit:prod` (guard tests followed by high/critical production audit with only the locally patched brace advisory excluded).

- [x] Reproduce the existing production audit failure and inspect current CI output. Expected: 47 high, 3 critical; no app source changes.
- [x] Complete the fresh baseline `pnpm nx run-many -t build,test,lint --parallel=3 --skipNxCache --outputStyle=stream`. Expected: all configured targets pass; record pre-existing warnings.
- [x] Add brace regression tests against the real backend Awilix → fast-glob → micromatch dependency. Run them before patching. Expected: excessive nesting fails the requested SyntaxError guard assertions.
- [x] Pin Next/bundle analyzer to 16.3.8, Axios to 1.20.0, Tiptap packages to 3.30.5, Multer to 2.4.0 and Nodemailer to 10.0.14. Prune unused backend dependencies, move CLIs to dev dependencies, and refresh same-major security overrides. Run backend build/test/lint and website build/lint. Expected: existing behavior suites pass and no additional high/critical finding remains beyond braces.
- [x] Patch `braces@3.0.3` to reject parsed AST nesting above 100 groups before recursive walkers. Add patch copies before all Docker installs. Run brace regression tests. Expected: adversarial input is bounded and ordinary glob behavior remains intact.
- [x] Add `audit:prod` and make Audit CI install the backend closure and run its brace mitigation tests before ignoring only GHSA-vfj7-8cjw-p6xm. Run `pnpm audit:prod`. Expected: exit 0; unfiltered audit contains only that mitigated high and no critical.
- [x] Run a final frozen install and full uncached Nx matrix, deployment workflow contracts, four Linux image builds, backend runtime SMTP tests, and local production website/image/locale/editor smoke checks. Expected: all pass without production access.
- [x] Update current Audit documentation and durable compatibility notes, obtain a fresh Superpowers review, resolve substantive findings, and commit the verified change. Record final evidence below.

## Completion evidence

- Node 24.19.0 / pnpm 11.8.0: frozen install and the uncached seven-project `build,test,lint` matrix pass. Backend: 14 suites / 264 tests. Infra: 47 mock, 79 deployment, 2 workflow-runtime, 7 monitoring integration and 19 monitoring Linux tests; separate workflow contracts: 21 tests. Existing lint/Sass warnings match the baseline.
- `pnpm audit:prod` passes its 20 parser regression tests and the unchanged production high/critical gate. An independent audit without the exception reports only the patched braces high, no critical, 9 moderate and 1 low. Applying the same exception to the original lockfile still fails on the other 49 high/critical findings.
- All four amd64 Dockerfiles build with frozen filtered installs. The backend image's real Node 20.6.0 runtime passes 29 SMTP, booking/contact/newsletter and PDF upload tests across five suites.
- Local production builds and Linux website images serve French `/`, English `/en`, the canonical `/fr` redirect, and HTTPS forwarded headers correctly. Restaurant `/admin/announcement?error=…` retains its 308 redirect and query string. Sharp-generated images decode correctly: configured restaurant AVIF/WebP locally, WebP in both Linux website images.
- Browser smoke checks retain FR/EN navigation and the admin Tiptap editor's accented text, bold formatting, links with safe attributes, undo/redo, and exact HTML saved to an in-memory API.
- Compatibility rulings: preserve ESLint configs and backend/database toolchains; use Nodemailer 10's compiler-verified built-in types. Tiptap optional menu overrides prevent new mismatched peers. The restaurant Docker runner already omits `next.config.js`, so its existing default WebP image format is preserved; changing runtime config packaging is separate work.
- Local loopback-IP binding produced a false French rewrite loop because Next normalizes the proxy URL to `localhost`. Repeating checks with the production binding and actual Linux images passed without application changes.
- Fresh whole-change review found one ProseMirror model version split that broke list formatting. The real-schema regression reproduced both list failures before the fix, then passed after all model consumers were pinned to 1.25.12. Admin now has a Node `test` target in Nx CI. Its rebuilt amd64 image passes browser checks for text, bold/italic, heading toggling, bullet/ordered lists, links, undo/redo and saved HTML.
- Post-review frozen install and every app/library build/test/lint target pass, including both new admin tests and the 264 backend tests. The full run hit two monitoring Docker readiness/protocol timeouts while the admin image was rebuilding; the complete uncached `infra:test` rerun passed all suites, including 7 integration and 19 Linux tests. The production audit remains green after the model deduplication. Only pre-existing React observer and Graft parser peer warnings remain.
