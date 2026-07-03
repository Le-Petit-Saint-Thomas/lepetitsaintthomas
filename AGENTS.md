# Project agent memory

This file is the project's committed home for project-intrinsic agent knowledge: build, test, release, architecture, and sharp-edge notes that should travel with the code.

- Add durable project-specific notes here as they are discovered through real work.

## Sharp edges

- **Install with `npm ci`, not pnpm.** The lockfile is `package-lock.json` and CI runs `npm ci && npm run build` (`.github/workflows/deploy.yml`). `react-pdf` pulls in `pdfjs-dist` transitively, and `src/components/pdfViewer/pdfViewer.tsx` imports `pdfjs-dist/build/pdf.worker.min.mjs` directly — npm's flat hoisting makes that resolvable, but a pnpm install leaves `pdfjs-dist` unhoisted and the build fails with "Can't resolve 'pdfjs-dist/…'".
- **The `/admin` tree renders outside next-intl's provider.** Admin pages use hardcoded French strings (see `admin/menus`, `admin/announcement`, `admin/availability`), not `useTranslations`. The `messages/<locale>/*.json` catalogs are for the public `[locale]/(site)` pages only.
