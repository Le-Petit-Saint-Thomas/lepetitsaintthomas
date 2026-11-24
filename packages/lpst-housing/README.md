# Le Clos du Petit Saint Thomas — Website

Bilingual (FR/EN) Next.js 16 site for **Le Clos du Petit Saint Thomas**, a 4★ _meublé de tourisme_ (gîte) in La Garnache, Vendée. It comprises two adjoining houses — **La Villa Arty** and **L'Atelier d'Artistes** — rentable separately or together as the full _Clos_. Part of the [lepetitsaintthomas.com](https://lepetitsaintthomas.com) family.

## Stack

- **Framework:** Next.js 16.2 (App Router, React 19, TypeScript strict) — fully static (SSG)
- **i18n:** next-intl 4 — French (default) at `/`, English at `/en` (`localePrefix: as-needed`)
- **Styling:** Tailwind CSS v4 with custom breakpoints (`md: 810px`, `lg: 1200px`)
- **UI primitives:** shadcn/ui + Base UI (`@base-ui/react`)
- **Animations:** framer-motion (entrance, scroll-driven, hover, accordion)
- **Smooth scroll:** Lenis via `SmoothScrollProvider`
- **Fonts:** self-hosted Inter (10 woff2 subsets) + Instrument Serif via `next/font/google`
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

`bun run test` runs all colocated Vitest suites in the Node environment; `bun run test:watch` watches them. Translation parity lives beside the i18n configuration. JSON-LD serialization and gallery layout tests live in `src/lib/`; OpenPro polling, effect replay and cleanup tests live beside the booking components in `src/components/booking/`. `bun run test:runtime` runs those runtime checks without the translation suite.

## SEO

JSON-LD structured data, per-page `hreflang`/canonical tags, `src/app/sitemap.ts`, `src/app/robots.ts`, and `public/llms.txt`. Canonical site domain: `https://leclosdupetitsaintthomas.com`.

## Development

Requires Node 26 and the Bun version in the root `.bun-version`; dependencies install from the repository root with `bun install`.

```bash
bun install       # from the repo root
bun run dev           # from this directory — http://localhost:3000
bun run typecheck     # tsc --noEmit
bun run test          # all colocated Vitest suites
bun run test:watch    # watch the suites
bun run test:i18n     # FR/EN message-key parity
bun run build         # Production build
```

The contact form posts to `NEXT_PUBLIC_API_URL` (default `http://localhost:4000` in dev; see `.env.example`). This is a `NEXT_PUBLIC_*` value inlined at build time.

## Deployment

Checks and releases run from the root workflow, `.github/workflows/ci.yml`: a merge to `main` that affects this site builds its image (`packages/lpst-infra/docker/web.Dockerfile`), deploys it and checks its public address. See the root README.

`NEXT_PUBLIC_API_URL` is baked into the production image at build time (default `https://api.lepetitsaintthomas.com`).

## Project structure

```
src/
  app/[locale]/      # localized App Router pages (FR at /, EN at /en)
  components/        # Nav, Footer, page sections, motion helpers
    booking/         # OpenPro / Alliance-Réseaux widget + colocated polling tests
    motion/          # framer-motion wrappers (AnimatedFadeUp, MotionH2, …)
    ui/              # shadcn primitives
  content/           # per-locale content data (fr.ts, en.ts) + getContent()
  hooks/             # custom React hooks
  i18n/              # next-intl routing, request config + message parity test
  lib/               # SEO, structured data, utilities + colocated tests
  types/             # TypeScript interfaces
messages/{fr,en}/    # per-namespace UI strings (JSON)
public/
  fonts/inter/       # self-hosted Inter woff2 subsets
  photos/            # site photography (housing, gallery, services, activities)
  images/            # press logos (about spotlight)
  logos/ docs/ seo/  # wordmarks, press PDF, favicons/OG
vitest.config.mts    # Node test environment
```
