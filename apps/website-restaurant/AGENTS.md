# Project agent memory

This file is the project's committed home for project-intrinsic agent knowledge: build, test, release, architecture, and sharp-edge notes that should travel with the code.

- Add durable project-specific notes here as they are discovered through real work.

## Sharp edges

- **Image formats differ between local builds and the Docker runner.** The runner currently omits `next.config.mjs`, so `next start` uses its default WebP format even though the build config opts into AVIF/WebP. Verify actual `/_next/image` MIME types in Linux images when changing Next/Sharp. Copying the config later also requires handling the dev-only `@next/bundle-analyzer` import after the production install prunes it.
- **`pdfjs-dist` must stay a direct dependency.** `src/components/pdf-viewer/pdf-viewer.tsx` imports `pdfjs-dist/build/pdf.worker.min.mjs` directly; under the monorepo's pnpm workspace that deep import only resolves because `pdfjs-dist` is declared in this app's `package.json` (pinned to the exact version `react-pdf` depends on). Don't remove it when pruning deps. (Pre-monorepo this worked via npm's flat hoisting and the advice here was "install with `npm ci`" — obsolete; install from the repo root with `pnpm install`.)
- **The `/admin` backoffice moved to `apps/website-admin`** (admin.lepetitsaintthomas.com); this app's `next.config.mjs` permanently redirects `/admin` and `/admin/:path*` there (query strings preserved — the backend's OAuth callback relies on that until `ADMIN_CLIENT_URL` is set on the backend box). The hooks/types/UI the two sites share live in `libs/api-hooks` and `libs/shared-ui`, consumed as raw TS via `transpilePackages`; Tailwind scans the UI lib through the extra `@source` line in `src/app/globals.css` — keep it if classes from shared components ever go missing.
