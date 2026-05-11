# V4 Bundle Audit — Clone vs local Framer bundle

**Reference:** `/Users/maximebourmaud/LePetitSaintThomas/bellevoire_bundle/bellevoire.framer.website/*.html`
**Served at:** `http://localhost:4500/bellevoire.framer.website/...`
**Clone served at:** `http://localhost:3002`
**Date captured:** 2026-05-06

The bundle is the canonical reference. The clone has all 7 pages and 10 components built; this audit lists the gaps between them, ranked by impact. Bundle desktop screenshots are in `docs/design-references/audit/bundle-*.jpeg`.

## Severity legend

- **CRITICAL** — page is wrong layout / missing entire feature
- **HIGH** — section visually wrong but page intent is correct
- **MEDIUM** — sizing / spacing / image mismatch, intent correct
- **LOW** — copy nits (missing periods, etc.)

## Cross-cutting

- **Logo glyph (FIXED 2026-05-06).** Replaced 6-point asterisk with the actual 8-petal Bellevoire glyph extracted from bundle CSS mask. `src/components/icons.tsx` `StarMarkIcon`. Nav usage updated to 40×32 (1.25:1 aspect ratio).
- **Asset substitution.** The clone's `public/images/` was populated from generative descriptions, NOT from the bundle. For pixel-perfect fidelity, swap these for the actual `framerusercontent.com/images/<hash>.<ext>` files. Mapping in `scripts/sync-bundle-assets.mjs` (see below).

## /  (Home)

| Section | Component | Severity | Issue |
|---|---|---|---|
| Hero | `HeroSection.tsx` | MEDIUM | Bundle hero image is `bimyiU5RnafEI9aZIoQlMDyoE8.jpg` (Mont-St-Michel at twilight). Clone uses `/images/hero-bg.jpg` — likely close but not the same source file. |
| About | `AboutSection.tsx` | MEDIUM | Bundle full-bleed image: `NAGUw3JCkLxPRp2nlHVgvwlqnw.jpeg`. Clone uses `/images/about-main.jpeg`. Verify visually. Also: original has decorative SVG curl/swirl behind the heading (not in clone). |
| Hotels | `HotelsSection.tsx` | MEDIUM | Layout matches (left text + 40/60 image stack). Source images need swap. Verify each hotel uses correct main + thumb. |
| Services (home) | `ServicesSection.tsx` | LOW | 4 numbered cards present (matches bundle home). Full /services page has 9 cards (clone has all 9 in `extraServices`). |
| Banner — More than stay | `BannerSection.tsx` | MEDIUM | Bundle: `HzkWON3mAk2LAcXjOwj91UdeQE.jpeg` (lake/seaside w/ chairs). Clone: `/images/banner-seaside.jpeg`. Verify match. |
| Activities cycle | `ActivitiesSection.tsx` | LOW | 7 entries match bundle home. Scroll-driven cycle works. |
| Banner — Planned for You | `BannerSection.tsx` | MEDIUM | Bundle: `UebJjv5HqeH9BbS2vvCAQMhkef0.jpg` (yacht). Clone: `/images/banner-yacht.jpg`. |
| Gallery cycle | `GallerySection.tsx` | MEDIUM | Bundle uses 5 unique images: `mgh47vznla2Yi37PKMRsseJduPY.png`, `zfh2GCofPbzUPk7J28hhrCN5VY.png`, `ILX86l8DzwamsuuoB9il7eIIun4.jpg`, `WxpSVkj47GADm53wgBTIxwmZ4.jpeg` (only 4 distinct — actually marquee cycles same set repeatedly). Clone has 5 different images; swap to bundle set. |
| Reserve CTA | `ReserveSection.tsx` | MEDIUM | Bundle: `WxpSVkj47GADm53wgBTIxwmZ4.jpeg`. Clone: `/images/reserve-interiors.jpeg`. |
| Footer | `Footer.tsx` | OK | Structure matches. |

## /about

| Section | Severity | Issue |
|---|---|---|
| Hero | HIGH | Headline "Bellevoire / Story" stacked on 2 lines. Clone may render single line. Bundle hero image: `W1XgIuB1SYsE9eOF2KHPjYxVf4.jpg` (lobby with chandeliers). |
| Welcome to Bellevoire (two-col) | CRITICAL | Bundle has portrait image of woman in blazer (`QAHcSVIw8ZgzlnD2xxzKHF8gY.jpg`) on left, body copy on right. Confirm clone has portrait — if not, this is the v3-audit "MISSING portrait" bug. |
| Our History | HIGH | Bundle overlays text on full-bleed chandelier+drapes photo (`qqQubCjFS3NUY8esZwbbqZ68wsw.jpg`) with slightly tilted white card layout. Clone is plain cream w/ left-aligned text (per v3-audit). |
| Step Into Bellevoire | MEDIUM | "Explore a visual journey…" + 3 image cluster: `B6p2PMeBl5p1PGGrEKUk8V1Kg.webp`, `swtbLWyXNIycAeRAxVOsTmk8QFA.webp`, `hTyQ2eVak1RQHAvmeLUIxoO4s.jpg`. |

## /services

| Section | Severity | Issue |
|---|---|---|
| Hero | HIGH | Bundle hero: `IKKL4XdIzKpuipr5jahxzvzOq4.png` (wood table + bowl + linen, mossy view). Clone uses lake/rocks landscape. Wrong image. |
| "Where Elegance Meets Ease" | HIGH | Two-up image gallery (`8orgR1ndcRGjpSq6gApciIVUesA.jpeg` + `vpoMa7Y5J72I4Kzbr5GlRTQZA.png`) MISSING in clone. |
| Service cards | MEDIUM | Bundle has 9 cards (Private Chef, Boarding Assistance, Personal Concierge, Chauffeur-Driven, Concierge, Spa & Wellness, Petite Café, Photography Styling, Event Hosting). Clone `allServices` has 9 — verify rendering. |
| Reserve + FAQ | HIGH | Clone services page has CTA but may not render the Need-to-Know Elegance FAQ accordion. Bundle does. |

## /activities

| Section | Severity | Issue |
|---|---|---|
| Hero | MEDIUM | Bundle: `xHrpl10rrhJXhNP2G64IiMKs138.png` (woman on balcony). Clone may use different image. |
| "Live the Parisian Way" | HIGH | Bundle has full-bleed yacht photo `LVFNgxAaeLxzsT9UnzfXOUxHzc.jpg`. v3-audit flagged this MISSING in clone. |
| Activity list | MEDIUM | Bundle has 11 (clone has 11 in `allActivityDetails`). Verify the page renders all 11 with correct images. Bundle uses `.webp` versions (`61V5LcstY05WrHKQtYttPFInaxU.webp` etc.) for the dedicated activities page, distinct from the cycle on home. |

## /gallery — CRITICAL REWRITE

| Severity | Issue |
|---|---|
| CRITICAL | Wrong layout. Bundle: cream bg + "Our gallery" left-aligned + 3 hotel filter tabs (BELLEVOIRE MONTMARTRE / CHAMPS-ÉLYSÉES / SAINT-GERMAIN) + leaf decoration on right + 3 grouped photo grids (10 photos per hotel = 30 images). Clone: full-bleed photo with overlay text — completely wrong direction. |
| CRITICAL | Filter tabs interactive — bundle uses anchor links `#bellevoire-experience`, `#champs-elysees`, `#saint-german` to scroll between sections. |
| HIGH | All 30 gallery images need to be downloaded from bundle and added to `public/images/gallery/<hotel-slug>/`. |

## /contact

| Section | Severity | Issue |
|---|---|---|
| Hero | HIGH | "Let's Connect" text size too small + low contrast against light staircase bg in clone. Bundle hero: `I6F7ghg58J2A0K2W5x4yJamQKg.jpg`. |
| Contact info + form | MEDIUM | Bundle has full contact info (email/phone/whatsapp/address) + 4-input form + Send Message button. Verify clone matches. |
| FAQ | HIGH | Need-to-Know Elegance accordion present in bundle, must verify clone has it. |

## /book — CRITICAL REWRITE

| Severity | Issue |
|---|---|
| CRITICAL | Whole page wrong. Bundle `/book.html` is a CREAM page (no hero photo) showing immediately: "Book Your Stay" big heading + body + booking FORM with First/Last name, email, phone, hotel select, date pickers, message textarea + "Add-On Services" sidebar with VIEW ALL SERVICES link + "Add-On Activities" sidebar with VIEW ALL ACTIVITIES link + leaf branch decoration on right. Clone: Mont-St-Michel hero with overlay text, no form. |
| HIGH | Need-to-Know FAQ accordion at bottom of bundle /book. |

## /hotels/[slug] — needs rewrite

| Section | Severity | Issue |
|---|---|---|
| Hero | HIGH | Bundle hero is bottom-LEFT aligned: "Welcome to" small line on top + "Bellevoire" + slug-name on 2 stacked lines. Each hotel uses its own hero image (Montmartre: `89u50nGK9tMgo5E99LK3OCXi6s.png`). Clone is centered with prominent BOOK NOW CTA in hero — wrong alignment + wrong layout. |
| Three-image staggered gallery | HIGH | Below hero, bundle has 3 staggered images: warm exterior + glass interior + outdoor cafe table. Clone may be missing this. |
| Rooms & Suites | HIGH | Bundle layout: heading + body LEFT-aligned + room types listed below + "Each room includes:" bullets + Amenities bullets. Clone may render differently. |
| Design & Tone callout | MEDIUM | Bundle has stylized "Design & Tone" with image + character-spaced subtitle. Verify clone match. |

## Shared / new component needs

- **FAQ accordion section** (`Need-to-Know Elegance`). Used on /book, /services, /contact in bundle. `faqs` data already exists in `content.ts`. Check if `FAQSection.tsx` exists (it does per `ls`) — verify it's wired into all 3 pages.

## Asset sync — bundle URL → clone path mapping

A complete mapping is in `scripts/sync-bundle-assets.mjs`. Run it with `node scripts/sync-bundle-assets.mjs` to copy from `/Users/maximebourmaud/LePetitSaintThomas/bellevoire_bundle/framerusercontent.com/images/` into `public/images/`.

## Recommended fix order

1. **Asset sync** (one shot, no component rewrites) — gets every existing component visually closer with zero code changes.
2. **/book full rewrite** — biggest layout-wrong page. Build new `BookForm.tsx` + restructure `src/app/book/page.tsx` to cream layout with form + sidebars. Wire FAQ section.
3. **/gallery full rewrite** — cream layout + filter tabs + 3 hotel grids. New `GalleryGrid.tsx`. Pull 30 hotel-slug-grouped photos.
4. **/hotels/[slug] hero + Rooms section** — fix alignment, add staggered gallery.
5. **/about** — add portrait + Our History full-bleed bg + Step Into 3-image cluster.
6. **/services** — fix hero image, add two-up gallery section, ensure all 9 services render, wire FAQ.
7. **/activities** — fix hero image, add yacht banner mid-section, ensure all 11 activities render.
8. **/contact** — fix hero text size + scrim, ensure FAQ wired.
9. **Decorative SVGs** — original has spirograph swirls and leaf branches as overlays in several sections; lower priority polish.
10. **Final visual QA** at desktop + mobile across all pages.
