# Le Petit Saint Thomas — Website

Bilingual (FR/EN) Next.js 16 site for **Le Petit Saint Thomas**, a BIB Michelin / Maître Restaurateur gastronomic restaurant and wine bar in La Garnache, Vendée. Canonical domain: [lepetitsaintthomas.com](https://lepetitsaintthomas.com). Sister site of the gîte, `packages/lpst-housing`; its former `/admin` backoffice now lives in `packages/lpst-admin` (admin.lepetitsaintthomas.com).

## Stack

- **Framework:** Next.js 16.2 (App Router, React 19, TypeScript)
- **i18n:** next-intl 4 — French (default) at `/`, English at `/en` (`localePrefix: as-needed`)
- **Styling:** Tailwind CSS v4; shared brand UI primitives from `lpst-ui` (`packages/lpst-ui`)
- **Animations:** framer-motion; smooth scroll via Lenis
- **Data:** SWR + axios via `lpst-api-hooks` (`packages/lpst-api-hooks`) against the backend API (`packages/lpst-server`)
- **Menus:** PDF rendering via react-pdf / pdfjs-dist (see `AGENTS.md` for the `pdfjs-dist` sharp edge)
- **Analytics:** GA4 (gtag.js), consent-gated via vanilla-cookieconsent; Core Web Vitals reported with attribution (`src/lib/web-vitals.ts`)

## Routes

Localized — French at the root, English under `/en`.

- `/` — Home
- `/restaurant` — The restaurant
- `/menu` — Menus (PDF viewer, regular/takeaway toggle)
- `/takeaway` — Takeaway menu
- `/booking` — Table reservation (localized date picker; Monday/Tuesday, past and admin-blocked dates hidden). Slots follow the published service hours — lunch 12:15–13:45 and dinner 19:30–21:00, except Sunday which is lunch only, so the dinner slots render disabled for a Sunday. Slots are Europe/Paris wall-clock times (`src/lib/arrival-date.ts`), which is also how the API validates them.
- `/catering` — Catering (traiteur)
- `/offer` — Gift boxes & gift cards
- `/about` — About
- `/cgv`, `/mentions-legales` — Legal pages

### Admin

The `/admin` backoffice moved to `packages/lpst-admin` (admin.lepetitsaintthomas.com). This app's `next.config.mjs` permanently redirects `/admin` and `/admin/:path*` there, query strings preserved — the backend's OAuth callback relies on that until `ADMIN_CLIENT_URL` is set on the backend box.

## Content & i18n

- **UI strings:** `messages/{fr,en}/*.json`, one file per page namespace.
- FR/EN message-key parity is checked by `pnpm test:i18n` (see "Tests").

## Tests

`pnpm test` runs Vitest in the Node environment. Tests live beside the helpers and i18n configuration they exercise; `pnpm test:watch` watches them during development.

- `pnpm test:i18n` — `src/i18n/messages-parity.test.ts` checks FR/EN keys in the base catalogs and every namespace.
- `pnpm test:arrival-date` — `src/lib/arrival-date.test.mjs` covers the helper that turns the picked civil day + time slot into the ISO instant the booking API receives. `vitest.config.mts` starts workers with `TZ=America/New_York`: the slot is a **Europe/Paris** wall-clock time and must resolve identically whatever the visitor's device timezone is. The cases also exercise London and Kiritimati devices and both daylight-saving transitions.
- `pnpm test:runtime` — `src/lib/serialize-json-ld.test.mjs` verifies that JSON-LD data cannot close its script element.

## SEO

JSON-LD structured data (`src/lib/structured-data.ts`), `src/app/sitemap.ts` (entries stamped with `lastModified`), `src/app/robots.ts`. Site-wide constants live in `src/config/{site,seo}.ts`. The committed `Caddyfile` serves the canonical apex host with security headers and 301s `www` to apex.

## Development

Requires **Node ≥ 22.13** (`engines.node`) for the workspace's pnpm and Vitest tooling. Volta pins **Node 24.14.1** to match CI and backend workspace checks. This app lives in the monorepo's pnpm workspace: dependencies install from the repo root with `pnpm install` (never `npm install` in this directory — it bypasses the workspace's load-bearing version overrides and leaves a stray lockfile/node_modules behind).

```bash
pnpm install       # from the repo root
pnpm dev           # from this directory — http://localhost:3000
pnpm lint          # Ultracite (Oxlint + Oxfmt)
pnpm test          # all colocated Vitest suites
pnpm test:watch    # watch the suites
pnpm test:i18n     # FR/EN message-key parity
pnpm build         # Production build
pnpm analyze       # Build with the bundle analyzer
```

Environment is committed: `.env.development` / `.env.production` set `NEXT_PUBLIC_API_URL` (backend base URL — the build fails if unset, see `packages/lpst-api-hooks/src/config/api.ts`) and `NEXT_PUBLIC_MEASUREMENT_ID` (GA4). Booking features need the backend running locally (`pnpm nx run lpst-server:start:dev`).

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
  components/           # nav, footer, page sections, pdfViewer (shared ui primitives live in packages/lpst-ui)
  config/               # site.ts, seo.ts (API base URL comes from lpst-api-hooks)
  hooks/                # newsletter subscription + window hooks (shared SWR data hooks live in packages/lpst-api-hooks)
  i18n/                 # next-intl routing, request config + message parity test
  lib/                  # structured data, web vitals, utilities + colocated tests
messages/{fr,en}/       # per-namespace UI strings (JSON)
make/                   # Make.com scenario blueprint (PayPal gift-card flow)
docs/superpowers/       # historical plans/specs
vitest.config.mts       # Node test environment, including non-Paris TZ
```
