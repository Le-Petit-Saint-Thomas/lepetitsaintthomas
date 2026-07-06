# OpenPro popup redesign — re-implementation spec (2026-06-09)

## Context: why this work exists twice

The popup redesign + scroll fixes built and verified across 2026-06-06/07 were **never
committed** — the repo sits at `25a426e` (2026-06-05) with a clean tree, the reflog ends
at the 06-06 stash, and no dangling commit holds the work. `stash@{0}` is the *earlier*
piecemeal experiment the owner rejected ("fresh approach"), not the final state — do not
pop it. This spec re-implements the final, owner-approved, simulator-verified design from
the session record in one coherent pass.

Goal (owner, 2026-06-09): *"Update OpenPro widget popups to be responsive and beautiful
design, be aware that there is a scrolling inside one of those popups and I had issues in
the past."*

## The two popups

Both mount at `<body>`, outside React and outside `.lcst-booking-panel`:

- **Suppléments modal** — `.OsPanierPopIn.os-overlay:not(.OverlayPlusInfo)`; content
  `.BlocPage > .BlocContenu > .BlocProduits > .BlocProduit > (.BlocTitre, .BlocSupplement,
  .BlocPrix)` + sibling `.BlocBoutons`; close is a direct child `a.close > span`.
- **"?" info popover** — `.OsPanierPopIn.OverlayPlusInfo` with `.OverlayLibelle` +
  `.OverlayDescription`; close is `<a class="close">X</a>` (literal X, no span).
- Backdrop — `.os-overlay-mask` (vendor sizes it via inline JS styles that can lag).

## Design decisions (all previously verified on the iPhone 17 Pro simulator, real touch)

### 1. Scroll architecture — the part with the known failure history

- **Delete** `.lenis.lenis-stopped { overflow: clip }` from `globals.css`. On iOS WebKit,
  clipping the scroll root freezes inner touch-scroll of every `position:fixed` overlay
  (Blink ignores it → "Safari-only"). The page lock never needed it: `lenis.stop()`
  preventDefaults wheel/touch at the engine level (Lenis binds `{passive:false}`).
- **Lenis `prevent` predicate** (`SmoothScrollProvider.tsx`): bail **only** when the
  gesture starts inside `.BlocSupplement` or `.OverlayDescription` **and** that scroller
  actually overflows (`scrollHeight > clientHeight + 1`).
  - Overflowing → bail → native scroll; `overscroll-behavior: contain` holds the edges
    (iOS honors it only on a *genuinely scrollable* element).
  - Fitting → no bail → `lenis.stop()` preventDefaults → page frozen behind the popup.
  - Both blanket alternatives are proven broken on real WebKit: `closest('.os-overlay')`
    / `data-lenis-prevent` always bail → a *fitting* popup lets the page scroll behind it;
    `allowNestedScroll` alone fails to bail for an overflowing OpenPro scroller → "can't
    scroll the list".
- Keep `allowNestedScroll: true` as a generic fallback for non-OpenPro nested scrollers.
- **Remove** the `data-lenis-prevent` stamping in `OpenProOverlayLock` (re-creates the
  blanket bail). Keep the ref-counted lock + MutationObserver bridge + mask exclusion +
  `touch-action: none` on the mask, all unchanged.

### 2. Suppléments modal — full-screen sheet, flex regions

- **Full-screen at every viewport**: `inset: 0`, `100vw × 100dvh`, no border/shadow.
  Readable content lives in a centred column: `.BlocPage { max-width: 600px;
  margin: auto; flex: 0 1 auto; max-height: 100%; min-height: 0 }` — short lists centre,
  long lists fill and scroll. Full-screen also removes the `left:50%` mis-centering bug
  (fixed-element `%` resolves against `innerWidth`, which device emulation misreports).
- **Flex-region chain**: panel → `.BlocPage` → `.BlocContenu` → `.BlocProduits` →
  `.BlocProduit` all `display:flex; flex-direction:column; min-height:0` (every level
  needs it or the height constraint never reaches the list). `.BlocTitre` pinned header,
  `.BlocSupplement` the **only** scroller (`flex:1 1 auto; min-height:0; overflow-y:auto;
  overscroll-behavior:contain`), `.BlocPrix` + `.BlocBoutons` pinned footer. The close
  lives in non-scrolling territory → no WebKit scrollbar/close clip, totals always visible.
- **Mobile (≤767px)**: edge-to-edge sheet (`.BlocPage` max-width none, flex:1 1 auto,
  top-aligned); safe-area padding with **hard floors** because `env()` reads 0 on the
  simulator and in minimal-UI: close `top: max(calc(env(safe-area-inset-top, 0px) + 14px),
  54px)`, `.BlocPage` `padding-top: max(calc(env(…) + 22px), 62px)` (62 = 54 + 8 so the
  title clears the ×). Requires `viewportFit: "cover"` in the layout's `viewport` export.
- **Totals (P0)**: neutralise vendor inline `.BlocPrix { float:right; width:110px }` with
  `float:none; width:100%; clear:both`; hide the `.Clear` clearfix **scoped to**
  `.BlocPrixOption > .Clear, .BlocPrixTotal > .Clear` only (it's a 3rd flex item under
  space-between that strands the amount mid-row; blanket-hiding `.Clear` collapses
  `.BlocBoutons`). Relabel the two duplicate "Total :" rows via `font-size:0` +
  `::before` → "Sous-total suppléments" / "Total du séjour" (FR-only; modal is always fr).
- **Obligatoire / En option**: `.SupplementObligatoire td.Libelle::after` tag
  ("Obligatoire" — they are charged, "Inclus" would mislead); hide their per-unit math
  with `display:none` (keeps row-reverse order; never flex-wrap). Section label "En
  option" on `.SupplementObligatoire + .SupplementOptionnel` (adjacent sibling — every row
  is its own `<table>`, so `:first-of-type` matches the wrong row).
- **Brand polish**: squared `.close` (34px desktop / 40px mobile) and `.Info` (18px,
  invisible 40px tap target via `::after { inset:-11px }`) — site is 0-radius, no ambient
  shadows; ink-fill hover; `:focus-visible` ring; hairlines unified to
  `rgba(23,15,11,0.15)`; unit price de-emphasised (11px / 0.42); `td.Operation`
  fixed-width column on desktop (`clamp(200px, 38%, 260px)`) so totals don't jitter.

### 3. "?" popover — small centred card, same flex pattern

- Centre on `left:50vw; top:50dvh` + translate (not `%` — the innerWidth artifact), width
  `min(400px, 100vw - 32px)`, max-height `82dvh`.
- Flex-region: card `overflow:hidden; padding:0`; `.OverlayLibelle` pinned header holding
  the close (padding clears it); `.OverlayDescription` sole scroller (`flex:1 1 auto;
  min-height:0; overflow-y:auto`) — a long description must never scroll the close away.
- Close: `(0,3,0)` selector `.OsPanierPopIn.OverlayPlusInfo .close { top:14px; right:14px;
  width/height:32px }` beats the modal's mobile 54px floor `(0,2,0)`.

### 4. Mask

`position:fixed; inset:0` + warm ink veil `rgba(23,15,11,0.55)` + `touch-action:none`
(vendor inline sizing can lag → backdrop vanishes). Excluded from the Lenis predicate.

### 5. Dead vendor CSS guard (`[locale]/layout.tsx`)

`beforeInteractive` script patching `Node.prototype.appendChild`/`insertBefore` to skip
any `<link>` whose href is on a loopback host under `/widgets/` — the vendor's
mis-configured theme base URL (`http://localhost/widgets/...`) fails for every visitor
and its console error summons the Next dev badge, which parks exactly over the modal's
corner close. A MutationObserver is too late (fetch starts on insertion).

## Out of scope

- The booking *form* container-query refinement (lost with the same sessions) — separate
  concern, the committed `@media` column fix still works.
- The mojibake accents in the "?" description — vendor data, fix in OpenPro admin.
- `langue='fr'`, widget init contract — unchanged.

## Verification

`rm -rf .next` + build (globals.css cache trap); static harness route reading the
captured vendor DOM in `.cmp/harness-*.html` (modal, modal-long, popover, popshort) —
Chrome 1440/390 + iPhone 17 Pro simulator (real WebKit, `xcrun simctl`); live `/book`
opened once (cart backend throttles repeated opens); harness route deleted afterwards.
**Commit immediately after verification — this work was lost once already.**

## Execution addendum (2026-06-09, same session)

Implemented as specced; all verification gates passed. Deviations & notes:

- **No design deviations.** All selectors confirmed against the captured vendor DOM
  before styling (incl. `TableSupplement SupplementObligatoire/SupplementOptionnel`).
- **Verification method**: scroll routing was proven with synthetic TouchEvents in
  Chrome — a probe `touchmove` listener registered on `window` *after* Lenis binds sees
  Lenis's `defaultPrevented` decision reliably (registration order). Results: overflowing
  scroller → all bails; pinned header → all prevented; **fitting popover → all prevented,
  page stays at 0** (the historic bug). Real-touch on-device feel remains the owner's
  final check; the identical design previously passed real-touch on the simulator.
- **Sim screenshots** (iPhone 17 Pro, WebKit): sheet title + close clear of the Dynamic
  Island via the 54/62px floors (env()=0 on sim, as expected); popover close pinned
  through a full description scroll.
- **Live /book**: calendar intact, 0 dead vendor links in DOM, 0 console errors (guard
  effective → no dev badge over the close).
- **Tooling friction** (recorded in memory): `npm run build` and `next dev` must not
  share a `.next`; `pkill -f "next dev"` can miss the real listener — kill the PID from
  `lsof -i :3000`.

## Addendum 2 (2026-06-10): the origin-dependent vendor theme — real bug found on-device

The owner's "live modal broken on my phone" report exposed a spec blind spot: the
vendor's mbp-v2 theme CSS only degrades to dead localhost links on a **localhost
origin**. On any real origin (LAN IP, production) it loads from the gadget CDN, and its
all-`!important` close rule (`width:100%; transform:translate(0,-100%);
text-indent:-2000em`) leaked through every property our close rule didn't declare —
the close rendered 40px above its slot. All prior verification (Chrome, simulator,
harness) ran on localhost and was silently theme-free; production would have shipped
broken.

Fix shipped in this change set: the layout guard (now `openpro-vendor-css-guard`)
drops any `/widgets/themes/*.css` link on **every** host, and the close rule
neutralizes `transform`/`text-indent`/`opacity`/`overflow` as a second layer.
Re-verified on the LAN origin in Chrome **and** on the physical iPhone 15 Pro through
the real booking flow (close BCR == computed == 54, scroller live, zero theme sheets).

**New verification rule: always test the widget against the LAN-IP origin — localhost
masks the vendor theme entirely.**

## Addendum 3 (2026-06-10): adversarial review findings, pre-commit

A 4-dimension multi-agent review of the final diff confirmed two findings, both fixed:

- **P1** — deleting `.lenis.lenis-stopped { overflow: clip }` outright regressed the
  desktop lock: Lenis only intercepts wheel/touch, so keyboard scrolling, scrollbar
  drags, and Tab focus-scroll moved the page behind an open popup (and the drift was
  adopted on unlock). Fixed by re-adding the rule scoped to
  `@media (hover: hover) and (pointer: fine)` — desktop regains the full lock; iOS
  (coarse pointer) never matches, so the touch-freeze that motivated the deletion
  cannot return. Verified with real key presses in Chrome; owner-confirmed iOS intact.
- **P2** — stale `unlock()` comment still described the removed unconditional clip;
  rewritten.

Known minor: lightningcss dedupes the popover's `max-height: 82vh` fallback out of the
production CSS (the `82dvh` declaration is kept) — affects iOS ≤ 15.3 only.
