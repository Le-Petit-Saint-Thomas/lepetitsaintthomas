# Le Petit Saint Thomas — Website

Bilingual (FR/EN) Astro 7 site for **Le Petit Saint Thomas**, a MICHELIN Guide-selected / Maître Restaurateur gastronomic restaurant and wine bar in La Garnache, Vendée. Canonical domain: [lepetitsaintthomas.com](https://lepetitsaintthomas.com). Sister site of the gîte, `packages/lpst-housing`; its former `/admin` backoffice now lives in `packages/lpst-admin` (admin.lepetitsaintthomas.com).

## Stack

- **Framework:** Astro 7 (islands-first SSR on Cloudflare Workers) + React 19 interactive islands + Effect v4 server layer (`lpst-web-server`)
- **i18n:** custom FR/EN routing & typed catalogs (`src/i18n/`) — French (default) at `/`, English at `/en`
- **Styling:** Tailwind CSS v4; shared brand UI primitives from `lpst-ui` (`packages/lpst-ui`)
- **Animations:** framer-motion (interactive islands); smooth scroll via Lenis
- **Data:** Effect v4 `/api/*` Worker endpoints (`src/pages/api/`) backed by `lpst-server`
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

The `/admin` backoffice moved to `packages/lpst-admin` (admin.lepetitsaintthomas.com). This app's Astro middleware (`src/server/redirects.ts`) permanently redirects `/admin` and `/admin/*` there, query strings preserved.

## Content & i18n

- **UI strings:** `messages/{fr,en}/*.json`, one file per page namespace.
- FR/EN message-key parity is checked by `bun run test:i18n` (see "Tests").

## Tests

`bun run test` runs the colocated Bun test suites; `bun run test:watch` watches them during development.

- `bun run test:i18n` — `src/i18n/messages-parity.test.ts` checks FR/EN keys in the base catalogs and every namespace.
- `bun run test:arrival-date` — `src/lib/arrival-date.test.mjs` covers the helper that turns the picked civil day + time slot into the ISO instant the booking API receives. The test script runs with `TZ=America/New_York`: the slot is a **Europe/Paris** wall-clock time and must resolve identically whatever the visitor's device timezone is. The cases also exercise London and Kiritimati devices and both daylight-saving transitions.

## SEO

JSON-LD structured data (`src/lib/structured-data.ts`), `src/pages/sitemap.xml.ts` (entries stamped with `lastModified`), `src/pages/robots.txt.ts`. Site-wide constants live in `src/config/{site,seo}.ts`. The committed `Caddyfile` redirects `www` to the canonical apex host served by Cloudflare Workers.

## Development

Requires Node 26 and the Bun version in the root `.bun-version`; dependencies install from the repository root with `bun install`.

```bash
bun install           # from the repo root
bun run dev           # from this directory — http://localhost:4321
bun run test          # all colocated test suites
bun run test:watch    # watch the suites
bun run test:i18n     # FR/EN message-key parity
bun run build         # Production Cloudflare Worker build
```

Environment defaults live in `.env.development` / `.env.production` (`PUBLIC_API_URL`, `PUBLIC_MEASUREMENT_ID`, `PUBLIC_TURNSTILE_SITE_KEY`) and are overridden at runtime via Cloudflare Worker bindings in `packages/lpst-infra/src/workers.stack.ts`. Booking features need the backend running locally (`bun nx run lpst-server:start:dev`).

## Deployment

Checks and releases run from the root workflow, `.github/workflows/ci.yml`: a merge to `main` that affects this site deploys `packages/lpst-infra/src/restaurant.stack.ts` to Cloudflare Workers via Alchemy and checks its public address. See the root README.

## Project structure

```
src/
  pages/                # Astro routes (FR at /, EN at /en, /api/* Effect v4 endpoints)
  views/                # Shared Astro page views (pure HTML + hydrated interactive islands)
  components/           # Astro static sections (`astro/`) + interactive React islands
  config/               # site.ts, seo.ts
  i18n/                 # FR/EN catalogs, locale helpers + message parity test
  lib/                  # structured data, web vitals, utilities + colocated tests
  server/               # Effect v4 runtime config, redirects, and API handlers
messages/{fr,en}/       # per-namespace UI strings (JSON)
```
