# Le Clos du Petit Saint Thomas — Website

Bilingual (FR/EN) Astro 7 site for **Le Clos du Petit Saint Thomas**, a 4★ _meublé de tourisme_ (gîte) in La Garnache, Vendée. It comprises two adjoining houses — **La Villa Arty** and **L'Atelier d'Artistes** — rentable separately or together as the full _Clos_. Part of the [lepetitsaintthomas.com](https://lepetitsaintthomas.com) family.

## Stack

- **Framework:** Astro 7 (islands-first SSR on Cloudflare Workers) + React 19 interactive islands + Effect v4 server layer (`lpst-web-server`)
- **i18n:** custom FR/EN routing & typed catalogs (`src/i18n/`) — French (default) at `/`, English at `/en`
- **Styling:** Tailwind CSS v4 with custom breakpoints (`md: 810px`, `lg: 1200px`)
- **UI primitives:** shared form primitives from `lpst-ui` (`packages/lpst-ui`)
- **Animations:** framer-motion (interactive islands) + CSS animations for static Astro sections
- **Smooth scroll:** Lenis initialized in `src/layouts/BaseLayout.astro`
- **Fonts:** self-hosted Inter (10 woff2 subsets) + Instrument Serif via Astro Google font provider
- **Booking:** OpenPro / Alliance-Réseaux reservation widget embedded on `/book`

## Routes

Localized — French at the root, English under `/en` (e.g. `/en/services`).

- `/` — Home (hero, about, accommodations, services, activities, gallery, reserve)
- `/about` — The story of Le Clos (history, press spotlight)
- `/services` — Included & optional services (horizontal scroll-driven cards) + FAQ
- `/activities` — Curated local activities (beaches, Puy du Fou, Marais Breton…)
- `/gallery` — Photo gallery
- `/book` — Booking (OpenPro widget)
- `/contact` — Contact form + FAQ
- `/hebergements/[slug]` — Accommodation detail pages: `la-villa-arty`, `l-atelier-d-artistes`, `le-clos-du-petit-saint-thomas` (both houses together)
- `/contrat` — Rental contract
- `/privacy-policy`, `/terms-conditions` — Legal pages
- Unmatched locale paths funnel into a localized `not-found`.

## Content & i18n

- **UI strings:** `messages/{fr,en}/*.json`, split per namespace (one file per page/section).
- **Page content data** (accommodations, services, copy): per-locale TypeScript modules in `src/content/{fr,en}.ts`, accessed via `getContent(locale)`.
- `bun run test:i18n` (`src/i18n/messages-parity.test.ts`) checks FR/EN message-key parity.

## Tests

`bun run test` runs all colocated Bun test suites; `bun run test:watch` watches them. Translation parity lives beside the i18n configuration. Gallery layout and SEO/AEO regression tests live in `src/lib/` (shared JSON-LD escaping lives in `lpst-web-server/seo`); OpenPro polling, effect replay and cleanup tests live beside the booking components in `src/components/booking/`. `bun run test:runtime` runs those runtime checks without the translation suite.

## SEO

JSON-LD structured data, per-page `hreflang`/canonical tags, `src/pages/sitemap.xml.ts`, `src/pages/robots.txt.ts`, and `public/llms.txt`. Canonical site domain: `https://leclosdupetitsaintthomas.com`.

## Development

Requires Node 26 and the Bun version in the root `.bun-version`; dependencies install from the repository root with `bun install`.

```bash
bun install           # from the repo root
bun run dev           # from this directory — http://localhost:4322
bun run typecheck     # astro sync && bun check
bun run test          # all colocated test suites
bun run test:watch    # watch the suites
bun run test:i18n     # FR/EN message-key parity
bun run build         # Production build
```

The contact form posts through `/api/contact` (Effect v4 API route backed by `API_URL`, default `http://localhost:4000` in dev; see `.env.example`).

## Deployment

Checks and releases run from the root workflow, `.github/workflows/ci.yml`: a merge to `main` that affects this site deploys `packages/lpst-infra/src/housing.stack.ts` to Cloudflare Workers via Alchemy and checks its public address. See the root README.

Runtime bindings (`API_URL`, `SITE_URL`, `PUBLIC_GA_ID`, `PUBLIC_TURNSTILE_SITE_KEY`) are configured in `packages/lpst-infra/src/workers.stack.ts` (default API `https://api.lepetitsaintthomas.com`).

## Project structure

```
src/
  pages/             # Astro routes (FR at /, EN at /en, /api/* Effect v4 endpoints)
  views/             # Shared Astro page views (pure HTML + hydrated interactive islands)
  components/        # Astro static components (`astro/`) + interactive React islands
    booking/         # OpenPro / Alliance-Réseaux widget + colocated polling tests
  content/           # per-locale content data (fr.ts, en.ts) + getContent()
  i18n/              # FR/EN catalogs, locale helpers + message parity test
  lib/               # SEO, structured data, utilities + colocated tests
  server/            # Effect v4 runtime config, redirects, and API handlers
  types/             # TypeScript interfaces
messages/{fr,en}/    # per-namespace UI strings (JSON)
public/
  fonts/inter/       # self-hosted Inter woff2 subsets
  photos/            # site photography (housing, gallery, services, activities)
  images/            # press logos (about spotlight)
  logos/ docs/ seo/  # wordmarks, press PDF, favicons/OG
```
