# Bellevoire Clone — Build Log

Built top-to-bottom inline (not via parallel worktree agents) since I had full context for every section. Each component has a corresponding spec captured below.

## Components built

| Component | File | Notes |
|---|---|---|
| Nav | `src/components/Nav.tsx` | Fixed top, mix-blend-difference for cream-on-any-bg. Logo (StarMarkIcon + "Bellovoire") on left, hamburger menu icon on right. Static — does not transform on scroll. |
| Hero | `src/components/HeroSection.tsx` | `position: sticky; top: 0` so subsequent sections scroll over it. Background image (Mont-Saint-Michel) + serif italic 2-line subtitle "Where Dreams Meet the / Beauty of France" + giant `BELLEVOIRE` wordmark using `clamp()` font-size (replaces Framer's SVG fit-text). |
| About | `src/components/AboutSection.tsx` | Centered editorial layout: 3-line headline (last line italic) + narrow centered description + underlined "More about us" link + full-bleed image below. |
| Hotels | `src/components/HotelsSection.tsx` | Heading split: "Paris Awaits at" left + "Your Bellevoire Retreat" italic right. 3 hotel cards in 40/60 grid: left col stacks name (one word per line) + description + LEARN MORE link + thumb image; right col is the big showcase image. |
| Services | `src/components/ServicesSection.tsx` | 4-row grid, each row is `[number 60px][title 1fr][description 1fr][image 400px]` with top borders. Big serif titles (~68px clamp). Footer with spaced italic line + "View all services" link. |
| Banner (×2) | `src/components/BannerSection.tsx` | Reusable. Full-bleed image (with dark overlay) + centered stack of 3 big words (middle word italic) + spaced italic subtitle + optional CTA. Used for "More than stay" (seaside) and "Planned for You" (yacht with BOOK NOW). |
| Activities | `src/components/ActivitiesSection.tsx` | **Client component.** Scroll-driven cycling: 7 activity rows on left + sticky image on right. IntersectionObserver watches each row; the matching activity image fades in as the user scrolls to that row. |
| Gallery | `src/components/GallerySection.tsx` | Centered headline + description + VIEW GALLERY link, then a CSS-keyframe horizontal marquee of 5 unique images duplicated for seamless looping (`animate-marquee` 40s linear infinite). |
| Reserve | `src/components/ReserveSection.tsx` | Full-bleed image with dark overlay + bottom-left big "Reserve / Your Stay" headline (italic line 2) + description + BOOK NOW link. |
| Footer | `src/components/Footer.tsx` | Dark `bg-ink`, big "Bellevoire" wordmark + tagline on left, 4 columns (Contact, Hotels, Sitemap, Socials) on right, copyright + Terms / Privacy bottom row. |

## Shared

- `src/components/SmoothScrollProvider.tsx` — Lenis client-side init (lerp 0.08, duration 1.4) wrapping `<body>` children.
- `src/components/LinkWithArrow.tsx` — Uppercase tracked text with thin underline. (Despite the name, no arrow icon — name kept stable for refactor history.)
- `src/components/icons.tsx` — Hand-drawn SVG icons: StarMark (logo), Menu, ArrowRight, ArrowLeft, ArrowDiagonal, Plus, Twitter, Instagram, Linkedin.
- `src/lib/content.ts` — All page copy + asset references factored out as typed data.
- `src/types/content.ts` — Hotel, Service, Activity, GalleryImage, FooterLink interfaces.

## Design tokens (set in `src/app/globals.css`)

- `--color-cream: #ede9e4` (body bg)
- `--color-cream-2: #e1d8cc`
- `--color-cream-3: #bdb4af`
- `--color-ink: #170f0b` (primary text + dark sections)
- Fonts: `Instrument Serif` (display) + `Inter` (body), via `next/font/google`.
- Radii zeroed out (editorial sharp corners).
- Custom utilities: `.text-bellevoire-hero`, `.text-banner-stack`, `.text-spaced`, `.text-label`, `.animate-marquee`, `.animate-fade-up`.

## Behaviors implemented

- **Lenis smooth scroll** site-wide (`SmoothScrollProvider`).
- **Sticky hero** — header pins to top while later sections scroll over it.
- **Scroll-driven activity cycling** in the Activities section via IntersectionObserver (rootMargin `-40% 0px -40% 0px`).
- **Infinite marquee** in Gallery (CSS keyframe, doubled image array for seamless loop).
- **Mix-blend-difference nav** — text reads correctly over both light and dark backgrounds.

## Behaviors deferred (acceptable for v1)

- Per-character animation reveals (the original animates each letter of the subtitle and spaced headings into view). Static rendering looks correct; animation can be added later with Framer Motion or CSS stagger.
- Decorative SVG curves in About section background (subtle line art on the original) — not extracted; clone has plain cream background.
- Hover micro-interactions on cards beyond the existing `hover:opacity-70` on links.

## Build

`npm run build` passes clean (TypeScript + Next.js production build, 4 static pages).
