# Le Petit Saint Thomas — Website

Bilingual (FR/EN) Next.js 16 site for **Le Petit Saint Thomas**, a BIB Michelin / Maître Restaurateur gastronomic restaurant and wine bar in La Garnache, Vendée — plus its `/admin` backoffice. Canonical domain: [lepetitsaintthomas.com](https://lepetitsaintthomas.com). Sister site of the gîte, `apps/website-housing`.

## Stack

- **Framework:** Next.js 16.2 (App Router, React 19, TypeScript)
- **i18n:** next-intl 4 — French (default) at `/`, English at `/en` (`localePrefix: as-needed`)
- **Styling:** Tailwind CSS v4 + SCSS; shadcn/ui + Base UI (`@base-ui/react`) primitives
- **Animations:** framer-motion; smooth scroll via Lenis
- **Data:** SWR + axios against the backend API (`apps/backend`)
- **Menus:** PDF rendering via react-pdf / pdfjs-dist (see `AGENTS.md` for the `pdfjs-dist` sharp edge)
- **Analytics:** GA4 (gtag.js), consent-gated via vanilla-cookieconsent; Core Web Vitals reported with attribution (`src/lib/webVitals.ts`)

## Routes

Localized — French at the root, English under `/en`.

- `/` — Home
- `/restaurant` — The restaurant
- `/menu` — Menus (PDF viewer, regular/takeaway toggle)
- `/takeaway` — Takeaway menu
- `/booking` — Table reservation (localized date picker; admin-blocked dates hidden)
- `/catering` — Catering (traiteur)
- `/offer` — Gift boxes & gift cards
- `/about` — About
- `/cgv`, `/mentions-legales` — Legal pages

### Admin (`/admin`)

Backoffice gated by Google OAuth through the backend (only `@lepetitsaintthomas.com` accounts; see `apps/backend/docs/GOOGLE_OAUTH_SETUP.md`): bookings, menus, announcement banner, and availability (blocked calendar dates). The admin tree renders outside next-intl and uses hardcoded French strings.

## Content & i18n

- **UI strings:** `messages/{fr,en}/*.json`, one file per page namespace.
- `pnpm test:i18n` (`scripts/i18n-parity.mjs`) checks FR/EN message-key parity (also wired as `pnpm test`).

## SEO

JSON-LD structured data (`src/lib/structuredData.ts`), `src/app/sitemap.ts` (entries stamped with `lastModified`), `src/app/robots.ts`. Site-wide constants live in `src/config/{site,seo}.ts`. The committed `Caddyfile` serves the canonical apex host with security headers and 301s `www` to apex.

## Development

Requires **Node ≥ 22**. This app lives in the monorepo's pnpm workspace: dependencies install from the repo root with `pnpm install` (never `npm install` in this directory — it bypasses the workspace's load-bearing version overrides and leaves a stray lockfile/node_modules behind).

```bash
pnpm install       # from the repo root
pnpm dev           # from this directory — http://localhost:3000
pnpm lint          # ESLint
pnpm test:i18n     # FR/EN message-key parity
pnpm build         # Production build
pnpm analyze       # Build with the bundle analyzer
```

Environment is committed: `.env.development` / `.env.production` set `NEXT_PUBLIC_API_URL` (backend base URL — the build fails if unset, see `src/config/api.ts`) and `NEXT_PUBLIC_MEASUREMENT_ID` (GA4). Booking and admin features need the backend running locally (`pnpm nx run backend:start:dev`).

## Deployment

CI and deploys run from the root `.github/workflows/`: `ci.yml` (Nx affected) plus `deploy-website-restaurant.yml`, path-filtered to this app and gated on a green `ci.yml` run for the same commit (manual `workflow_dispatch` bypasses the gate) — see the root README "CI / deploy". Production runs the Docker image (`lepetitsaintthomas/web-restaurant`) behind the Caddy reverse proxy (`Caddyfile`, installed on the EC2 box by the deploy).

The image builds from the monorepo root context so dependencies resolve through the workspace's `pnpm-lock.yaml` (`docker-compose.yml` already points its build context there):

```bash
docker compose up app --build   # local production-like container
```

`NEXT_PUBLIC_API_URL` is baked into the image at build time (compose arg, default `https://api.lepetitsaintthomas.com`).

## Project structure

```
src/
  app/[locale]/(site)/  # public localized pages
  app/admin/            # backoffice (Google OAuth via the backend)
  components/           # nav, footer, page sections, ui primitives, pdfViewer
  config/               # api.ts (API base URL), site.ts, seo.ts
  hooks/                # SWR data hooks (booking, menu, announcement, blocked dates, auth…)
  i18n/                 # next-intl routing + request config
  lib/                  # structured data, web vitals, utilities
  styles/               # SCSS
  types/                # TypeScript interfaces
messages/{fr,en}/       # per-namespace UI strings (JSON)
make/                   # Make.com scenario blueprint (PayPal gift-card flow)
docs/superpowers/       # historical plans/specs
scripts/
  i18n-parity.mjs       # FR/EN message-key parity check
```
