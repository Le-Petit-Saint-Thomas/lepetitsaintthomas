# Merge Private Hire → Services, rename The Area → Activities

**Date:** 2026-06-03
**Branch:** feature/redesign

## Goal

Reduce nav clutter on the redesign. Two changes:

1. **Merge Private Hire (`/privatisation`) into Services (`/services`)** — one page, one menu
   entry ("Services"). The site is not live yet, so the `/privatisation` route is removed
   outright (no 301 redirect needed).
2. **Rename The Area (`/alentours`) → Activities** — keep it as its own page, but rename the
   route to `/activities` and the nav label to "Activities" (EN) / "Activités" (FR), matching
   the Bellevoire reference site.

## Decisions (confirmed with owner)

- Merged page lives at **`/services`**; menu label **"Services"** (FR + EN).
- Activities route renamed to **`/activities`** (no 301 — not live).
- French menu label **"Activités"**.
- **(A)** Rename the i18n namespace `alentoursPage` → `activitiesPage` for code coherence.
- **(B)** Keep the Activities page's own hero/H1 + meta copy ("Around us" / "Aux alentours").
  Only the *navigation identity* (label + route) becomes "Activities".

## 1. Merge Private Hire into /services

- New `src/components/PrivatisationSection.tsx` — async server component reusing the
  `privatisationPage` namespace. Same layout as the old page (heading + tagline, intro + sauna
  image, 4-image grid, "On your terms"/"Going further" columns, `→ /contact` CTA), with:
  - the old `<h1>` demoted to `<h2>` via `MotionH2` (preserves the single-H1 rule — the hero is
    the page's only H1); the two sub-headings demoted `h2 → h3`.
  - page-level `Nav/Footer/main/ReserveCTA` wrappers dropped (the Services page supplies them).
  - `id="privatisation"` + `scroll-mt` so it can be deep-linked.
- `src/app/[locale]/services/page.tsx` renders `<PrivatisationSection />` as the last child of
  the content `<div>`, after `ServicesHorizontalScroller`, before `ReserveCTA`.
  Flow: Hero → "Like a hotel, at home" → services scroller → **Private hire** → Reserve → FAQ.
- Delete `src/app/[locale]/privatisation/`.
- Home page (`page.tsx`) second `ServicesSection` `ctaHref="/privatisation"` → `"/services#privatisation"`.

## 2. Rename The Area → Activities

- Move `src/app/[locale]/alentours/` → `src/app/[locale]/activities/` (git mv).
- In the moved page: `localeAlternates(…, "/alentours")` → `"/activities"`; namespace
  `alentoursPage` → `activitiesPage` (both call sites).
- Rename `messages/{en,fr}/alentoursPage.json` → `activitiesPage.json`; update `NAMESPACES` in
  `src/i18n/request.ts`.
- `ActivitiesSection.tsx` CTA and `book/page.tsx` CTA: `/alentours` → `/activities`.

## 3. Cross-cutting reference updates

- `src/content/en.ts` / `fr.ts` `sitemapLinks`: "The area"/"Alentours" → "Activities"/"Activités"
  (`/activities`); remove the "Private hire"/"Privatisation" entry.
- `src/app/sitemap.ts`: drop `/privatisation`; `/alentours` → `/activities`.
- `public/llms.txt`: fold the Private hire bullet into the Services bullet; "The area" bullet →
  "Activities" + `/activities`.

## Verification

- `npx tsc --noEmit` + `next build` clean.
- Dev server: `/services` shows the privatisation section with exactly one H1; `/activities`
  resolves in FR + EN; `/alentours` and `/privatisation` 404.

## Out of scope

- No redirects (site not live).
- No change to the Activities page's editorial hero/H1/meta copy (decision B).
- No restyling of the merged page beyond the heading-level demotion.
