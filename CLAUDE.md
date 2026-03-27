# CLAUDE.md

## Commands

```bash
npm run dev      # Start dev server (localhost:3000)
npm run build    # Production build
npm start        # Start production server
npm run lint     # Run ESLint (eslint src/)
npm run format   # Format with Prettier
```

## What This Is

Website for "Le Clos du Petit Saint Thomas," a luxury accommodation and event venue in La Garnache, France. Built with Next.js 16 (Pages Router), React 19, TypeScript 5.9, Tailwind CSS 4, and Ant Design 6. Content is in French.

## Architecture

**Pages Router** (`src/pages/`): Home, housing, gallery, privatisation, service, contact, cgv, contrat. No App Router.

**Layout**: `_app.tsx` imports `LCSTLayout` directly (SSR enabled). Layout wraps all pages with Header, Content, Footer, and Modal.

**Components** (`src/components/`): All prefixed `LCST` (e.g. `LCSTCard`, `LCSTImage`, `LCSTGallery`). These are thin wrappers around Ant Design components with brand styling. Props types follow `ComponentNameProps` pattern.

**Styling**: Tailwind CSS 4 (primary: `#D0C4B8`, secondary: `#414530`) + SCSS (`src/styles/`) + Ant Design ConfigProvider theming. Tailwind theme is defined in `src/styles/tailwind.css` (CSS-first config, no JS config file). SCSS files use `@reference "./tailwind.css"` to access Tailwind utilities via `@apply`. Tailwind preflight is disabled (only theme + utilities imported) to coexist with Ant Design.

**API**: Backend at `NEXT_PUBLIC_SERVER_API_URL` env var (`https://api.lepetitsaintthomas.com` in prod). Uses axios + SWR for data fetching.

## Deployment

Docker (Node 22 Alpine) → Docker Hub (`lepetitsaintthomas/web-housing`) → AWS EC2 with Caddy reverse proxy. GitHub Actions handles build, push, and deploy on push to main.

## Things to Know

- **Node 22 / npm** — pinned via Volta (`node: 22.16.0`, `npm: 10.9.2`).
- **No test suite** — CI only runs `build` and `lint` (`unit.yml`), plus `npm audit` (`audit.yml`).
- **SSR disabled for PDF pages** — `react-pdf` requires client-only rendering; cgv, contrat, and service/all use `dynamic()` with `ssr: false`.
- **Tailwind 4 + SCSS** — Tailwind is imported as a separate CSS file (`tailwind.css`), not through SCSS. SCSS files use `@reference` to access Tailwind utilities. Don't use `#{!important}` with `@apply` — use plain CSS `!important` instead.
- **`@next/next/no-img-element` disabled** — project uses custom `LCSTImage` wrapper.
- **Ant Design transpilation** — `next.config.mjs` transpiles `antd` and `rc-*` packages explicitly.
- **ESLint 9 flat config** — uses `eslint.config.mjs`, not `.eslintrc`. Lint runs via `eslint src/` (not `next lint`, which was removed in Next.js 16).
- **Sass `@import` deprecation** — silenced via `silenceDeprecations: ['import']` in sassOptions. Future migration to `@use`/`@forward` is optional.
- **Prettier config**: 80 width, semicolons, single quotes, 2-space indent (`.prettierrc.js`).
- **Barrel exports** — components re-exported from `src/components/index.tsx`.
