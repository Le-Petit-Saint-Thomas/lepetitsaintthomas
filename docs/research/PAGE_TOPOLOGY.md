# Bellevoire — Page Topology

Source: https://bellevoire.framer.website/
Framework: Framer (uses Lenis smooth scroll, `htmlClass: lenis`)
Total page height: 13,587px @ 1440px viewport
Body bg: `rgb(237, 233, 228)` (cream)
Page color #1 (dark): `rgb(23, 15, 11)` (very dark brown/black)

## Section order (top → bottom)

| # | Section | Framer name | Height | Bg | Notes |
|---|---|---|---|---|---|
| 0 | **Floating Nav** | `framer-yfBrl` (nav) | 100px | transparent | `position: fixed`, top:0, full width, z-index 10. Contains "Bellovoire" wordmark only. |
| 1 | **Hero** | `Section - Hero` (HEADER) | 810px | `rgb(23, 15, 11)` | `position: sticky; top: 0` — pins to viewport, content scrolls over it. Background image (1440×810) + overlay text "Where Dreams Meet the Beauty of France" + giant "BELLEVOIRE" (rendered via Framer SVG `fit-text`). |
| 2 | **About** | `Section - About` | 1131px | transparent (cream from body) | "Welcome to Bellevoire / Your Elegant Retreat / in the Heart of Paris" headline + body copy + "MORE ABOUT US" link + sticky image holder on right. Has a `shape` div (decorative). |
| 3 | **Hotels** | `Section - Hotels` | 2461px | transparent (cream) | "Paris Awaits at Your Bellevoire Retreat" + 3 hotel cards (Montmartre, Champs-Élysées, Saint-Germain). Each card has heading, description, "LEARN MORE" link + 2 images (small thumb + large showcase). |
| 4 | **Services** | `Section - Services` | 1667px | transparent (cream) | "Personalized Services" — 4 numbered cards (01-04): Private Chef, Boarding Assistance, Personal Concierge, Chauffeur-Driven. Footer text "Your comfort and desires shape every detail of your st..." + "VIEW ALL SERVICES" link. |
| 5 | **Banner — More than stay** | `Section - Banner` | 900px | `rgb(23, 15, 11)` | Dark banner. Full-bleed image (Seaside view) + text "More / than / stay" + "At Bellevoire, every detail is designed to make you feel at..." |
| 6 | **Activities** | `Section - Activities` | 1438px | transparent (cream) | "Where Every Day is Designed for You" — 7 activities cycle (Swimming, Golf Getaways, In-Suite Spa, Cultural Tours, Cooking Masterclass, Chauffeured Trips, Yoga & Meditation). Pinned/sticky-style scroll-driven list with corresponding image. "VIEW ALL ACTIVITIES" link. |
| 7 | **Banner — Planned for You** | `Section - Banner` | 900px | transparent | Full-bleed yacht image + text "Planned / for / You" + "Every moment curated, every experience unforgettable..." + BOOK NOW. |
| 8 | **Gallery** | `Section - Gallery` | 844px | transparent (cream) | "Experience Bellevoire in Pictures" + carousel/grid of 5 gallery images (cycles). VIEW GALLERY link. |
| 9 | **CTA — Reserve Your Stay** | (ssr-variant container) | ~? | transparent | "Reserve Your Stay" big heading + body + "BOOK NOW" link. |
| 10 | **Footer** | contentinfo | ~? | dark? | Bellevoire wordmark + tagline. 4 columns: CONTACT (address, email, phone), HOTELS, SITEMAP, SOCIALS. © 2025 + TERMS / PRIVACY. |

## Page-level behaviors

- **Hero is a sticky pin.** `position: sticky; top: 0` on the HEADER. The page scrolls and the hero stays in viewport for its full height (810px) while subsequent sections scroll OVER it. After 810px scroll, the hero releases.
- **About section has a sticky image** on the right (`top: 100px`, height 567px) — the text scrolls while image stays pinned for a portion of the section.
- **Lenis smooth scroll** is active (`htmlClass: lenis`). Need to install `lenis` package and initialize.
- **Two banners** (`Section - Banner`) reuse the same component pattern — one dark, one with image.
- **Activities section** — 7 items rotate. Likely scroll-driven with IntersectionObserver showing one image per active item. Needs further investigation when building.
- **Gallery** — appears 6× in the DOM (38 image refs to 5 unique gallery images), suggesting a marquee/carousel that loops.

## Responsive

- Desktop ≥1200px: 2-column or 3-column grids, full headlines.
- Mobile (~500px tested): page height shrinks to ~9865px. Headings stay at 40px (h2)/32px(h3)/24px(h4). Layouts likely stack to single column.
- Framer outputs `ssr-variant hidden-*` wrappers for breakpoint-conditional content.

## Z-index layers

- Nav container: `z-index: 10`, `position: fixed`
- Hero: `z-index: 1`, `position: sticky`
- "Get This Template" badge (Framer template upsell): `z-index: 314159`, fixed bottom — **IGNORE in clone** (not part of the site).
- "Made in Framer" link: fixed bottom-right — **IGNORE in clone**.

## Tech stack used (target)

- Next.js 16 App Router
- Tailwind CSS v4
- shadcn/ui primitives
- `next/font/google` for Instrument Serif + Inter
- `lenis` package for smooth scroll
