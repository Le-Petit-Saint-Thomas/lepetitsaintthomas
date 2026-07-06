# OpenPro booking widget — re-integration on `/book` (2026-06-03)

## Goal
Integrate the Alliance-Réseaux / OpenPro availability+booking widget on the Booking page
(`src/app/[locale]/book/page.tsx`), and **refine all of its vendor CSS to match the current
Bellevoire palette and typography** (cream/ink + Instrument Serif / Inter).

## Context recovered from git history
The widget was integrated then deferred during the redesign. Reusable facts:

- Provider: **Alliance-Réseaux / Open-System ("OpenPro")**, global `window.AllianceReseaux`.
- Loader script: `https://gadget.open-system.fr/widgets-libs/rel/noyau-1.0.min.js` (afterInteractive).
- Init contract: `AllianceReseaux.Widget.Instance('Produit', { idPanier:'MQUxMTE', idIntegration:316, langue, ui })`
  then `widget.PreApp('panier.target','_blank')` then `widget.Initialise()`.
- Mount container: `#widget-produit-<ui>` inside `.lcst-booking-panel`.
- Three products (one per housing):
  | Housing | slug | ui |
  |---|---|---|
  | Le Clos du Petit Saint Thomas | `le-clos-du-petit-saint-thomas` | `OSMB-131925-1` |
  | La Villa Arty | `la-villa-arty` | `OSMB-131925-2` |
  | L'Atelier d'Artistes | `l-atelier-d-artistes` | `OSMB-131925-3` |
- A full `_openpro.scss` override existed (olive `#414530`, Barlow). It is the **selector/specificity
  reference**, but had contradictions (hid price + native reserve button while styling a never-rendered
  custom button). Do NOT port verbatim.

## Design tokens to match (from `src/app/globals.css`)
- Palette: cream `#ede9e4` (bg), cream-2 `#e1d8cc`, cream-3 `#bdb4af` (border), cream-4 `#7a6f6a` (muted),
  ink `#170f0b` (text/primary). Primary button = ink bg + cream text. Sharp `0px` radii.
- Type: `--font-serif` = Instrument Serif (display/price), `--font-sans` = Inter (body/labels).
  Section labels: uppercase, 0.18em, 12px, weight 500.

## Plan (phases)
1. **Build (App Router)** — migrate from the Pages-Router originals:
   - `src/components/booking/openpro-embed.tsx` (client; locale-aware `langue`).
   - `src/components/booking/BookingWidget.tsx` (client; accessible 3-housing tab switcher,
     `next/script` noyau loader, renders only the active embed).
   - `src/app/openpro.css` (plain CSS, re-skinned to ink/cream + Inter/Instrument Serif),
     `@import`ed from `globals.css` so it goes through the Tailwind v4 / lightningcss pipeline.
   - i18n: add `booking.*` keys to `messages/{fr,en}/bookPage.json` (parity-checked).
   - Wire into `book/page.tsx`: replace the fake `<BookForm />` (right column) with `<BookingWidget />`.
2. **Verify (browser)** — run dev server + Chrome DevTools MCP, load `/book` and `/en/book`,
   snapshot the live widget DOM, screenshot, and iterate the CSS until palette + typography match.
   Test month navigation and date selection (OpenPro re-renders DOM on those — per memory).
3. **Review (workflow)** — adversarial multi-lens review: palette fidelity, App-Router correctness /
   hydration safety, a11y of the tabs, i18n parity, override completeness vs live DOM. Then fix.
4. **Wrap** — `npm run check`, update memory + this plan with addenda.

## Addenda (deviations captured per phase)
- _Phase 1 (build):_ Built `openpro-embed.tsx`, `BookingWidget.tsx` (self-contained accessible
  tab switcher — no radix dep, since none is installed), `src/app/openpro.css` (`@import`ed from
  globals.css). Did **not** port the recovered SCSS verbatim — fixed its contradictions (it hid the
  price + native reserve button while styling a never-rendered custom button). Now the native
  `.BtnReserver` is restyled as the ink CTA and the price renders. `BookForm` swapped out of the page
  (its file + the `form`/`housingDetail`-only keys it used may now be dead — flag for cleanup).
- _Phase 2 (verify):_ **Root-cause found via DevTools:** with `langue='en'` the vendor `_en` data
  feeds (`osproduit-textes-en.js`, `…/index_en.aspx`) are `ERR_BLOCKED_BY_ORB` → empty calendar.
  French feeds work. **Decision: pin `langue` to `'fr'`** (removed `useLocale`/`locale` from the
  widget). Verified on desktop + mobile: tabs switch (only active widget mounts → 1 API init), month
  nav re-fetches and keeps styling, date pick reveals the duration/capacity/price form, price renders
  in Instrument Serif, RÉSERVER is the ink CTA. Only console noise is the documented vendor
  `ERR_CONNECTION_REFUSED` (OpenPro loads its CSS from `http://localhost:80`; non-fatal). No React/
  hydration errors.
- _Phase 3 (review):_ 4-lens adversarial workflow (cleanup/css/react/robust) → 29 findings. Applied
  the real ones: (1) **unbounded polling** → max-attempts cap (~12s) in `openpro-embed.tsx`;
  (2) **no loading/error UI** → loading note + contact fallback (phone/email) on timeout or
  `<Script onError>`; added `booking.loading/errorTitle/errorBody` i18n; (3) **globally-leaking popup
  selectors** → scoped to vendor `Os*/osw-` roots only; (4) `Widget.Instance` readiness guard +
  `data-initialized` marker. **Rejected:** using `--lcst-*` in the popup block (those vars don't
  resolve outside `.lcst-booking-panel` — global `--color-*/--font-*` is correct); moving `<Script>`
  to layout (would load vendor on every page); deleting `BookForm.tsx` / its keys (pre-existing file
  I didn't author — flagged, not removed; its `form` keys are still used by /contact). **Gotcha hit:**
  a CSS *comment* containing `--color-*/` — the `*/` closed the comment early → Turbopack
  `CssSyntaxError: Missing opening (`; the error also **stuck in the `.next` cache** (a fresh dev
  server still failed) until `rm -rf .next`. Re-verified happy path + error fallback in-browser;
  `npm run check` green (lint/typecheck/i18n-parity 201 keys/build).
- _Phase 4 (supplements modal):_ Styled the OpenPro "Suppléments" pop-in that opens on
  `.BtnReserver` click (panel `.OsPanierPopIn.os-overlay` + `.os-overlay-mask` backdrop) to the
  cream/ink + Instrument Serif/Inter system: serif title + prices, muted uppercase operators/units,
  widget-style quantity selects, round info chip, ink "Continuer" CTA, ink "×" close. Flattened the
  float-table rows to flex `row-reverse` (so "unit × jours × qty = total" reads L→R); kept mandatory
  qty selects hidden; scoped the `.Clear` removal to `td.Operation` only (blanket-hiding broke the
  vendor clearfixes and collapsed the button over the totals). Verified desktop+mobile, qty-recalc,
  and close. `npm run check` green.
  - _Review + polish:_ a focused 2-lens workflow flagged the modal quantity `<select>` using `#fff`
    (off-palette) and a low-contrast info chip. Fixed: selects → cream `var(--color-cream)` + ink/0.2
    border + hover (36px/64px/13px, matching the booking widget); info chip → 0.14 bg / 0.62 text.
    Re-verified: select recalc still works and the cream styling survives the vendor re-render.
- _Phase 5 (mobile / iOS Safari fix):_ On the iPhone 17 Pro simulator the calendar showed an opaque
  **white band behind the month-nav header + weekday row** (cream everywhere else). Root cause was NOT
  WebKit-specific styling — it's a **cross-origin async stylesheet + specificity race**: besides the
  refused `localhost:80` vendor CSS, the widget also loads `…/rel/themes/mbp-v2/api.min.css` (+
  `api-panier.min.css`) from the gadget CDN; the browser applies it but JS can't read its rules
  (CORS). That theme paints `.PlanningEntete` / the table sections white at high specificity, and it
  lands async — so before it loads our override won, after it loaded the vendor won (it flickered
  across reloads, and Chrome DevTools had inspected before it applied → looked "WebKit-only").
  **Fix (`openpro.css`):** re-assert `background: transparent !important` at the full vendor-chain
  specificity for the header (`… .OsPlanningDatePicker .PlanningEntete`) and the calendar table
  sections (`… .ui-datepicker-calendar thead/tbody/tr`; the `th` cells were already transparent so
  only the rows behind them showed). Verified in the simulator via a temp WebKit diagnostic
  (`getComputedStyle` walk rendered into a fixed overlay, re-run on an interval to catch the settled
  DOM): header + rows now `rgba(0,0,0,0)`, **0 visible-white** elements. Also verified the form state
  (auto-clicked a date): both selects = CREAM `rgb(237,233,228)`, price transparent, reserve button
  ink — all correct. Swept home/activities/services/about/housing-detail on mobile too — clean.
  **Lesson:** the override does NOT "style everything" — match OpenPro's chain specificity when
  overriding backgrounds, or the async CDN theme wins.
- _Open for owner:_ remove now-dead `src/components/BookForm.tsx` if not wanted elsewhere.
