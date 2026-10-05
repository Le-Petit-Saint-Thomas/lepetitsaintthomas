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
- `pnpm test:i18n` (`src/i18n/messages-parity.test.ts`) checks FR/EN message-key parity.

## Tests

`pnpm test` runs all colocated Vitest suites in the Node environment; `pnpm test:watch` watches them. Translation parity lives beside the i18n configuration. JSON-LD serialization and gallery layout tests live in `src/lib/`; OpenPro polling, effect replay and cleanup tests live beside the booking components in `src/components/booking/`. `pnpm test:runtime` runs those runtime checks without the translation suite.

## SEO

JSON-LD structured data, per-page `hreflang`/canonical tags, `src/app/sitemap.ts`, `src/app/robots.ts`, and `public/llms.txt`. Canonical site domain: `https://leclosdupetitsaintthomas.com`.

## Development

Requires **Node ≥ 24**. This app lives in the monorepo's pnpm workspace: dependencies install from the repo root with `pnpm install` (never `npm install` in this directory — it bypasses the workspace's load-bearing version overrides and leaves a stray lockfile/node_modules behind).

```bash
pnpm install       # from the repo root
pnpm dev           # from this directory — http://localhost:3000
pnpm lint          # Ultracite (Oxlint + Oxfmt)
pnpm typecheck     # tsc --noEmit
pnpm test          # all colocated Vitest suites
pnpm test:watch    # watch the suites
pnpm test:i18n     # FR/EN message-key parity
pnpm build         # Production build
pnpm check         # lint + typecheck + tests + build
```

The contact form posts to `NEXT_PUBLIC_API_URL` (default `http://localhost:4000` in dev; see `.env.example`). This is a `NEXT_PUBLIC_*` value inlined at build time.

## Deployment

CI and deploys run from the root `.github/workflows/`: `ci.yml` (Nx affected) plus `deploy-website-housing.yml`, path-filtered to this app and gated on a green `ci.yml` run for the same commit (manual `workflow_dispatch` bypasses the gate) — see the root README "CI / deploy". Production runs the Docker Hub image (`lepetitsaintthomas/web-housing`), pulled onto the EC2 host via `docker-compose.prod.yml` behind the Caddy reverse proxy (`Caddyfile`, installed on the box by the deploy).

`NEXT_PUBLIC_API_URL` is baked into the production image at build time (default `https://api.lepetitsaintthomas.com`).

Compose files:

- **`docker-compose.yml`** — local dev/build (`app` builds the standalone image locally; `dev` runs hot-reload via `Dockerfile.dev`). Images build from the monorepo root context so dependencies resolve through the workspace's `pnpm-lock.yaml`.
- **`docker-compose.prod.yml`** — production: pulls the Docker Hub image and serves it on the host's port 3000.

```bash
docker compose up app --build   # local production-like container
docker compose up dev           # hot-reload dev container
```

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
