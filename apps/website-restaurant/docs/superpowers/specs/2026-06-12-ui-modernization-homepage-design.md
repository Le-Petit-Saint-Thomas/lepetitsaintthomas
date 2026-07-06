# UI Modernization — Round 1 (Homepage)

**Date:** 2026-06-12
**Branch:** `feat/ui-modernization-homepage`
**Goal:** Modernize the restaurant site's UI to match the visual language of the sibling
housing site (`/Users/maximebourmaud/LePetitSaintThomas/website-housing`), while keeping
**content, typography, and colors unchanged**. This round establishes the new stack and
proves it on the **homepage only**. Foundation for a later unified Shadcn design system.

## Decisions locked (from user)

- **Strategy:** Full migration now — App Router + Shadcn + Tailwind 4 tokens.
- **Motion:** Full suite — Framer Motion (fade-up, blur-word headings, Ken Burns hero,
  parallax) + Lenis smooth scroll + scroll-aware nav.
- **Rollout:** Homepage first as proof, then roll patterns to other pages in later rounds.

## Invariants (must NOT change)

- **Colors:** primary terracotta `#cf6429`, neutral cream `#f4efe9`. No new palette.
- **Typography:** Sorts Mill Goudy (display serif, italic 400) + Barlow (body, 100–900),
  self-hosted WOFF2 already in `/public/fonts`. No font swaps.
- **Content/copy:** all homepage text, headings, CTAs, links, alt text preserved verbatim.
- **No i18n:** site stays French-only. Housing's `next-intl` is NOT ported.

## Architecture

### Coexistence (App Router + Pages Router in one build)
- New homepage: `src/app/page.tsx` + `src/app/layout.tsx`.
- All 16 other routes remain in `src/pages/` (Ant Design), untouched this round.
- This contains risk: the new stack is proven on one page; nothing else changes behaviour.

### Tailwind 3 → 4 (global, unavoidable)
- Tailwind 3 and 4 cannot share one PostCSS pipeline, so the whole project moves to v4.
- Port `tailwind.config.js` theme into `src/app/globals.css` `@theme inline` with restaurant
  tokens (terracotta/cream, Goudy/Barlow, editorial radii, fade-up/marquee keyframes, Lenis
  base rules) — same skeleton as housing `globals.css`, restaurant values.
- `src/styles/*.scss` retained for legacy pages.
- **Regression gate:** screenshot every legacy page before/after (Chrome DevTools MCP);
  any breakage gets a targeted SCSS fix, not a redesign.

### New foundation
- Shadcn: `components.json`, `cn()` util, Button primitive. Lucide icons.
- Framer Motion + Lenis installed.
- Ported, restaurant-branded: `AnimatedFadeUp`, `MotionH2`/`BlurWords`, `ParallaxImage`,
  `KenBurnsImage`, `SmoothScrollProvider` (Lenis), scroll-aware `Nav`, `Section`, `Footer`.

### Homepage composition (same content, modern shell)
| Current (Ant) | Modernized |
|---|---|
| Hero `<Image>` + 2 dashed buttons | Full-bleed Ken Burns hero, Goudy tagline, terracotta CTAs, fade-in |
| Terracotta logo band (desktop-only) | Kept, responsive + reveal-on-scroll |
| 3 image cards (desktop-only) | Responsive grid w/ hover/parallax, now visible on mobile |
| 3 alternating image+text rows | `Section` blocks: parallax image + Goudy heading + fade-up copy + terracotta CTA |
| `LPSTRestaurantReservationForm` (Ant) | Reused as-is (client component); Shadcn form rebuild deferred |

## Out of scope (later rounds)
- Redesign of the other 16 pages.
- Shadcn rebuild of forms/modals/PDF viewer/admin.
- Removal of Ant Design.

## Risks
1. **Tailwind 4 + SCSS + Ant Design coexistence** — central risk; mitigated by regression
   screenshots + targeted fixes.
2. **Ant Design v5 in App Router** — homepage only consumes the existing client-side form;
   if SSR style flashes appear, add `@ant-design/nextjs-registry`.
3. **Lenis + sticky/Ant layout interplay** — Lenis scoped to the App Router homepage.

## Verification
- `next build` passes.
- Homepage renders with Ken Burns hero, fade-up sections, parallax, smooth scroll.
- Legacy pages visually unchanged (before/after screenshots).
- Colors and fonts byte-identical to current brand.
