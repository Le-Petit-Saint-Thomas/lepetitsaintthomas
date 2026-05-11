# Bellevoire — Behavior Bible

Captured during reconnaissance sweep at 1440×900 desktop viewport.

## Smooth scroll (page-wide)

- Lenis is active: `<html class="lenis">`. Need:
  ```bash
  npm install lenis
  ```
  And initialize globally in a top-level client component / `layout.tsx`.
- Without Lenis, the page feel will be wrong (stiffer, snappier than original).

## Nav (Bellovoire wordmark)

- Position: `fixed`, `top: 0`, full width, height 100px, padding `30px 50px`, z-index 10.
- Background: transparent (no fill, no backdrop blur).
- Contains only the wordmark (centered, scaled). Likely no other links — single-page-anchor style.
- Static — does NOT change on scroll (no shrink, no bg, no shadow).

## Hero (sticky pin)

- HEADER element with `position: sticky; top: 0; z-index: 1`.
- Stays in viewport for first 810px of scroll, then unsticks as next section overscrolls.
- Children:
  - Background image (1440×810, `object-fit: cover`).
  - Subtitle "Where Dreams Meet the Beauty of France" — small caps, color `rgb(237, 233, 228)`, font Instrument Serif.
  - Giant **BELLEVOIRE** wordmark — uses Framer's `framer-fit-text` SVG technique (foreignObject with H1 scaled up). Width spans full hero (1340px), height ~276px. Color: cream `rgb(237, 233, 228)`.
- On load: characters animate in (each letter is wrapped in a span with `will-change: transform`). Likely a stagger fade-up.

## About section

- Image holder on right is `position: sticky; top: 100px` for ~567px — sits below the nav and pins while text scrolls.
- Headline: 3 lines, "Welcome to Bellevoire" / "Your Elegant Retreat" / "in the Heart of Paris" — each `H2` at 40px Instrument Serif, line-height 36px, color `rgb(23, 15, 11)`.

## Hotels section

- 3 hotel cards in vertical flow (one big card per hotel), alternating layout (image left/right).
- Each card has:
  - Small thumbnail image (370×315 cover)
  - Large showcase image (792×706 cover)
  - H4 hotel name, 24px Instrument Serif, lh 24px
  - Body description (Inter or sans, ~16px)
  - "LEARN MORE" link with arrow
- Likely fade-in / scroll-reveal on each card.

## Services section

- 4 numbered cards (01–04) listed vertically.
- Each card: number (Inter mono?), heading 32px H3 `letter-spacing: -1.28px` Instrument Serif, body copy, image 390×263 cover.
- Has a footer section with character-spaced text "Your comfort and desires shape every detail of your st..." (likely a stagger animation on the spaced characters) + "VIEW ALL SERVICES" link.

## Banners (Sections 5 + 7)

- Two horizontal banners ~900px tall.
- Banner 5 (dark): full-bleed Seaside image with overlay text "More than stay" — rendered as 3 stacked words (likely BIG type with stagger / overlap).
- Banner 7 (cream): yacht image with overlay text "Planned for You" + "BOOK NOW" link.
- Both have a character-spaced italic-style heading: "At Bellevoire, every detail..." / "Every moment curated, every experience..." — same letter-spacing/stagger pattern as Services footer.

## Activities section ("Where Every Day is Designed for You")

- 7 items: Swimming, Golf Getaways, In-Suite Spa, Cultural Tours, Cooking Masterclass, Chauffeured Trips, Yoga & Meditation.
- Each H3 + corresponding image (516×567 cover).
- **INTERACTION MODEL: scroll-driven cycling.** Likely the active item changes as the user scrolls past trigger zones. The image swaps to match the active title. Uses IntersectionObserver or sticky pinning.
- Needs deeper investigation when extracting this section.

## Gallery section

- 5 unique images, repeated 6× in DOM → 38 IMG refs → suggests an infinite-loop **marquee** carousel.
- Has Back/Next arrow SVGs (40×40) but they're not currently visible (`displayWidth: 0`).
- Auto-scrolling marquee, possibly with hover-to-pause.

## Reserve Your Stay (CTA)

- Big H2 "Reserve Your Stay" + body copy + "BOOK NOW" link/button.
- Standalone CTA section before the footer.

## Footer

- 4 columns: CONTACT, HOTELS, SITEMAP, SOCIALS.
- Big "Bellevoire" wordmark.
- © 2025 + TERMS & CONDITIONS + PRIVACY POLICY.
- Email: INFO@BELLEVOIRE.COM
- Phone: +01 1234567890
- Address: 128 Rue de Rivoli, 4th Arrondissement 75001 Paris, France

## Hover states (to investigate)

- Links (`MORE ABOUT US`, `LEARN MORE`, `VIEW ALL …`, `BOOK NOW`): likely have arrow swap, color change, or underline animation. Needs hover testing.
- Hotel cards: likely subtle scale or image zoom on hover.

## Animation libraries / patterns observed

- Per-character animations (subtitle "Where Dreams…", "Y o u r c o m f o r t…", "A t B e l l e v o i r e…", "E v e r y m o m e n t…").
- Framer-style `will-change: transform` and inline-block character spans → stagger reveal.
- We can recreate with CSS-only stagger or with Framer Motion (already used widely).

## Decisions for clone build

- **Use plain CSS animations** for character stagger and `IntersectionObserver` for trigger reveal — keeps deps light. Add `framer-motion` only if a behavior absolutely requires it.
- Use `lenis` for smooth scroll — non-negotiable for feel.
- Use Next.js `Image` for all photos to leverage automatic optimization.
- For the giant "BELLEVOIRE" hero text: don't replicate the `framer-fit-text` SVG trick — just use a fluid `clamp()` font-size on a regular element. Visual result is identical, simpler code.
- Activities scroll-cycling: use IntersectionObserver on each item's title; swap the displayed image based on which item is active.
- Gallery marquee: pure CSS infinite scroll with `@keyframes` translateX.
