# Bellevoire — Design Tokens

## Colors

| Token | Value | Usage |
|---|---|---|
| `--cream` | `rgb(237, 233, 228)` / `#EDE9E4` | Body background, hero text on dark, cream text on dark banner |
| `--cream-2` | `rgb(225, 216, 204)` / `#E1D8CC` | Slightly darker cream variant (alt section bg, card surface?) |
| `--cream-3` | `rgb(189, 180, 175)` / `#BDB4AF` | Greige (muted text, dividers) |
| `--ink` | `rgb(23, 15, 11)` / `#170F0B` | Dark brown/near-black (text on cream, dark banner bg) |
| `--ink-pure` | `rgb(0, 0, 0)` | Pure black (some body text) |

## Typography

### Fonts
- **Display / serif:** `"Instrument Serif"` — Google Font. Used for ALL headlines (h1 through h5), the "BELLEVOIRE" wordmark, navlogo, hotel names, service names.
- **Sans:** `Inter` — Google Font. Used for body copy, links, small text, numbers.

### Font sizes observed (px)

| Size | Use |
|---|---|
| 12px | Subtitle "Where Dreams…", small labels (CONTACT, HOTELS) |
| 16px | Body copy (Inter), nav logo (Instrument Serif at 16px is the small wordmark) |
| 20px | Some body copy variants |
| 22px | Reserved/secondary headings? |
| 24px | H4 hotel names (Instrument Serif, lh 24px) |
| 32px | H3 service names (Instrument Serif, letter-spacing: -1.28px, lh 32px) |
| 40px | H2 main section headlines (Instrument Serif, lh 36px) |
| 60px | Larger H2 variants (banner overlays) |
| 80px | "More than stay" / "Planned for You" big banner words |
| 120px | Largest variants (potentially "BELLEVOIRE" hero before SVG scale) |
| ~clamp() | Giant "BELLEVOIRE" hero — ~276px tall, uses framer-fit-text, replicate with `clamp()` |

### Headline styles
- **H2 (Welcome / Paris Awaits / Personalized / Where Every Day is / Reserve Your Stay):**
  - `font-family: "Instrument Serif", serif`
  - `font-size: 40px`
  - `font-weight: 400`
  - `line-height: 36px`
  - `color: rgb(23, 15, 11)`
  - `letter-spacing: normal`

- **H3 (service names):**
  - Instrument Serif, 32px, lh 32px, `letter-spacing: -1.28px` (tight tracking)

- **H4 (hotel names, banner subtext):**
  - Instrument Serif, 24px, lh 24px

- **Subtitle on dark hero:** Instrument Serif, 12px, color cream

## Spacing (observed)

- Nav padding: `30px 50px` (vertical/horizontal)
- Hero padding (container): `0 50px`
- Hero text gap: `30px` between subtitle and giant wordmark
- Section heights: 810 (hero), 1131 (about), 2461 (hotels), 1667 (services), 900 (banner), 1438 (activities), 900 (banner), 844 (gallery)
- Section horizontal padding: ~50px outer (matches nav)

## Border radius

- Mostly `0px` (sharp corners, editorial style).
- Images may have small radius (~4-8px) — verify per-component.

## Shadows

- Mostly none. The site has a flat, editorial print-magazine look.

## Breakpoints

- Framer's standard breakpoints are typically:
  - Desktop: ≥1200px
  - Tablet: 810–1199px
  - Mobile: <810px
- We'll use Tailwind's `md:` (768px) and `lg:` (1024px) as practical equivalents.

## Page widths

- Max content width appears to be ~1200–1280px (centered with horizontal padding).
- Sections themselves go full-bleed at 1440px width with 50px padding.

## Asset URL pattern

All images are served from `framerusercontent.com/images/<HASH>.{jpeg|jpg|png|webp|svg}`, with optional `?scale-down-to=<size>` query.

Strategy: download all unique images to `public/images/` with renamed files matching alt text where useful.
