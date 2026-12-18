# Project agent memory

This file is the project's committed home for project-intrinsic agent knowledge: build, test, release, architecture, and sharp-edge notes that should travel with the code.

- Add durable project-specific notes here as they are discovered through real work.

## Sharp edges

- **Tests run on `bun test --isolate --randomize` and live beside source (keeping `vitest` imports).** `bun run test` runs the full suite; `bun run test:arrival-date` selects `src/lib/arrival-date.test.mjs`. Every test script sets `TZ=America/New_York`; retain that non-Paris default when changing test configuration so booking timezone regressions stay meaningful. Translation parity lives in `src/i18n/messages-parity.test.ts`.
- **`pdfjs-dist` must stay a direct dependency and use the `legacy/` build.** `src/components/pdf-viewer/pdf-viewer.tsx` imports `pdfjs-dist/legacy/build/pdf.worker.min.mjs` directly and `astro.config.shared.ts` aliases `pdfjs-dist` and `pdfjs-dist/web/pdf_viewer.mjs` to `pdfjs-dist/legacy/...` (and syncs `cmaps/` + `standard_fonts/` into `public/`). The non-legacy `pdfjs-dist` v6 build relies on unpolyfilled ES2026 APIs (`Math.sumPrecise`, `Map.prototype.getOrInsertComputed`) that break embedded font rendering or crash PDF loading on Chrome/Edge < 147, Safari/iOS < 26.2, and Firefox < 144. Keep `pdfjs-dist` pinned to the exact version `react-pdf` depends on.
- **The `/admin` backoffice moved to `packages/lpst-admin`** (admin.lepetitsaintthomas.com); `src/server/redirects.ts` permanently redirects `/admin` and `/admin/*` there (query strings preserved). Shared UI primitives live in `packages/lpst-ui`; Tailwind scans them through the `@source` line in `src/styles/globals.css` — keep it if classes from shared components ever go missing.
