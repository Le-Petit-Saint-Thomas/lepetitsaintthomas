# Project agent memory

This file is the project's committed home for project-intrinsic agent knowledge: build, test, release, architecture, and sharp-edge notes that should travel with the code.

- Add durable project-specific notes here as they are discovered through real work.

## Sharp edges

- **`pdfjs-dist` must stay a direct dependency.** `src/components/pdfViewer/pdfViewer.tsx` imports `pdfjs-dist/build/pdf.worker.min.mjs` directly; under the monorepo's pnpm workspace that deep import only resolves because `pdfjs-dist` is declared in this app's `package.json` (pinned to the exact version `react-pdf` depends on). Don't remove it when pruning deps. (Pre-monorepo this worked via npm's flat hoisting and the advice here was "install with `npm ci`" — obsolete; install from the repo root with `pnpm install`.)
- **The `/admin` tree renders outside next-intl's provider.** Admin pages use hardcoded French strings (see `admin/menus`, `admin/announcement`, `admin/availability`), not `useTranslations`. The `messages/<locale>/*.json` catalogs are for the public `[locale]/(site)` pages only.
