# Le Petit Saint Thomas — Website

Next.js 16 (App Router) hotel website for **Bellevoire**, a collection of three Parisian retreats.

## Stack

- **Framework:** Next.js 16 (App Router, React 19, TypeScript strict)
- **Styling:** Tailwind CSS v4 with custom Framer-style breakpoints (`md: 810px`, `lg: 1200px`)
- **UI primitives:** shadcn/ui + Radix
- **Animations:** framer-motion (entrance, scroll-driven, hover, accordion)
- **Smooth scroll:** Lenis via `SmoothScrollProvider`
- **Fonts:** Self-hosted Inter (10 woff2 subsets) + Instrument Serif via `next/font/google`

## Routes

- `/` — Home (hero, about, hotels, services, banners, activities, gallery marquee, reserve)
- `/about` — Bellevoire Story (history, press, image-callouts)
- `/services` — Personalized services (horizontal scroll-driven cards)
- `/activities` — Curated activities (editorial grid)
- `/gallery` — Masonry gallery per hotel with sticky filters
- `/book` — Booking form
- `/contact` — Contact form + FAQ
- `/hotels/[slug]` — Three hotel detail pages (Montmartre, Champs-Élysées, Saint-Germain)
- `/privacy-policy`, `/terms-conditions`

## Development

```bash
npm install
npm run dev      # http://localhost:3000
npm run lint     # ESLint
npm run typecheck
npm run build    # Production build
```

## Deployment

Dockerfiles + `docker-compose.yml` are included for containerized deploys.

```bash
docker compose up --build
```

## Project structure

```
src/
  app/              # App Router pages
  components/       # React components (Nav, Footer, sections, motion helpers)
    motion/         # framer-motion wrappers (AnimatedFadeUp, MotionH2, etc.)
    ui/             # shadcn primitives
  hooks/            # Custom React hooks
  lib/              # Content data + utilities
  types/            # TypeScript interfaces
public/
  fonts/inter/      # Self-hosted Inter woff2 subsets
  images/           # Hotel + section imagery
  seo/              # Favicons + OG metadata
```
