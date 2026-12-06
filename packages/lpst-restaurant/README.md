# Le Petit Saint Thomas — Website

Bilingual (FR/EN) Next.js 16 site for **Le Petit Saint Thomas**, a MICHELIN Guide-selected / Maître Restaurateur gastronomic restaurant and wine bar in La Garnache, Vendée. Canonical domain: [lepetitsaintthomas.com](https://lepetitsaintthomas.com). Sister site of the gîte, `packages/lpst-housing`; its former `/admin` backoffice now lives in `packages/lpst-admin` (admin.lepetitsaintthomas.com).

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
- FR/EN message-key parity is checked by `bun run test:i18n` (see "Tests").

## Tests

`bun run test` runs Vitest in the Node environment. Tests live beside the helpers and i18n configuration they exercise; `bun run test:watch` watches them during development.

- `bun run test:i18n` — `src/i18n/messages-parity.test.ts` checks FR/EN keys in the base catalogs and every namespace.
- `bun run test:arrival-date` — `src/lib/arrival-date.test.mjs` covers the helper that turns the picked civil day + time slot into the ISO instant the booking API receives. `vitest.config.mts` starts workers with `TZ=America/New_York`: the slot is a **Europe/Paris** wall-clock time and must resolve identically whatever the visitor's device timezone is. The cases also exercise London and Kiritimati devices and both daylight-saving transitions.
- `bun run test:runtime` — `src/lib/serialize-json-ld.test.mjs` verifies that JSON-LD data cannot close its script element.

## SEO

JSON-LD structured data (`src/lib/structured-data.ts`), `src/app/sitemap.ts` (entries stamped with `lastModified`), `src/app/robots.ts`. Site-wide constants live in `src/config/{site,seo}.ts`. The committed `Caddyfile` serves the canonical apex host with security headers and 301s `www` to apex.

## Development

Requires Node 26 and the Bun version in the root `.bun-version`; dependencies install from the repository root with `bun install`.

```bash
bun install       # from the repo root
bun run dev           # from this directory — http://localhost:3000
bun run test          # all colocated Vitest suites
bun run test:watch    # watch the suites
bun run test:i18n     # FR/EN message-key parity
bun run build         # Production build
bun run analyze       # Build with the bundle analyzer
```

Environment is committed: `.env.development` / `.env.production` set `NEXT_PUBLIC_API_URL` (backend base URL — the build fails if unset, see `packages/lpst-api-hooks/src/config/api.ts`) and `NEXT_PUBLIC_MEASUREMENT_ID` (GA4). Booking features need the backend running locally (`bun nx run lpst-server:start:dev`).

## Deployment

Checks and releases run from the root workflow, `.github/workflows/ci.yml`: a merge to `main` that affects this site builds its image (`packages/lpst-infra/docker/web.Dockerfile`), deploys it and checks its public address. See the root README.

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
