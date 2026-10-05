# Le Clos du Petit Saint Thomas — i18n + Real Content Migration

**Date:** 2026-06-02 **Branch:** `feature/redesign` **Status:** Design — awaiting user approval

---

## 1. Goal

Take the current polished "Bellevoire" boutique-hotel clone (English, 3 fictional Paris hotels) and turn it into the **real Le Clos du Petit Saint Thomas** site — a 4★ _meublé de tourisme_ gîte in La Garnache (Vendée), run by Magali & David Bourmaud — by:

1. Adding **i18n** (French default + English) via locale routing.
2. Replacing all **content** (text + images) with the real site's content, sourced from the live site (`leclosdupetitsaintthomas.com`) and the original code on the `main` branch.
3. Mapping the **3 hotel pages → the 3 housings**: La Villa Arty, L'Atelier d'Artistes, and Le Clos du Petit Saint Thomas (the combined property).

**Hard constraint:** Do **not** break the redesigned UI/UX — keep the layout, animations, spacing, palette, and pixel-matched typography intact. This is a _content + i18n + brand-identity_ migration, not a visual redesign.

---

## 2. Locked decisions

| # | Decision | Choice |
| --- | --- | --- |
| 1 | i18n method | **next-intl, locale-routed.** `app/` moves under `app/[locale]/`; `/` = French (default, no prefix), `/en` = English. |
| 2 | Languages / default | **French default + English** (`localePrefix: 'as-needed'`). |
| 3 | Content fidelity | **Adapt richly, grounded in reality.** Keep the template's rich sections; fill with real facts. Any invented filler flagged in §13. |
| 4 | Booking flow | **Deferred.** Keep the styled Reserve/Book placeholder → points to contact. OpenPro re-integration is a separate follow-up (§12). |
| 5 | "Activities" reframing | **Both:** an _"Alentours / The area"_ section (nearby beaches, Puy du Fou, cycling, towns) **and** an _"On-site experiences"_ section (sauna, patio XVIIᵉ, art, privatisation). |
| 6 | Wordmark | **Real logo.** Use `public/logos/logo-white.svg` (from `main`) / `.ttf` brand fonts. Replace the "Bellovoire" text wordmark in nav + footer. |

---

## 3. Asset reuse from `main` branch

The original site lives on `main` (Pages Router) and is a goldmine of authentic assets. A read-only worktree is at `/tmp/lcst-main`. We will copy across:

- **Logo:** `public/logos/logo-white.svg` (+ derive a dark variant if needed for cream backgrounds).
- **Brand fonts** (available, optional brand pass — _not_ swapped globally to protect pixel-match): `SortsMillGoudy-Regular/Italic.ttf`, `goudy-*.ttf`, `tanMeringue.ttf` (display).
- **Branded amenity icons:** `public/icons/{bed,sauna,shower,parking,people,wifi,terrasse,washing,star,michelin,maitres-restaurateurs}.png`.
- **Real photos:** `main:public/photos/{home,housing,gallery,contact,privatisation,service}/*.jpg` (full-size). The current branch already has `public/photos/gallery/` (webp thumbs). We'll bring over full-size sets and organize per housing.
- **Real French copy:** from `main:src/pages/{index,housing,service,service/all,privatisation,contact,cgv,contrat}/index.tsx`.
- **OpenPro booking** (reference for later): `main:src/components/openPro/{arty,atelier,clos}.tsx`.
- **Brand color:** `#D0C4B8` (taupe; antd `colorPrimary` / header bg on `main`) — available as an optional accent; default keeps the cream/ink palette to protect the pixel-matched layout.

> A companion reference doc, `2026-06-02-content-inventory.md`, captures the full verbatim extract (produced by the extraction workflow) and is the source of truth for exact copy during implementation.

---

## 4. i18n architecture (next-intl, locale-routed)

```
src/
  i18n/
    routing.ts        # defineRouting: locales ['fr','en'], defaultLocale 'fr', localePrefix 'as-needed'
    navigation.ts     # Link, redirect, usePathname, useRouter wrappers from createNavigation(routing)
    request.ts        # getRequestConfig — load messages/[locale].json
  middleware.ts       # createMiddleware(routing) + matcher excluding /_next, /api, static, files
  app/
    [locale]/
      layout.tsx      # <html lang={locale}>; NextIntlClientProvider; setRequestLocale; per-locale metadata + hreflang
      page.tsx
      about/page.tsx
      services/page.tsx
      hebergements/[slug]/page.tsx   # (was hotels/[slug])
      alentours/page.tsx             # (was activities)  → "the area"
      gallery/page.tsx
      contact/page.tsx
      book/page.tsx
      privatisation/page.tsx         # NEW light page (or section)
      mentions-legales/page.tsx      # (was privacy-policy / terms; see §10)
      cgv/page.tsx
  messages/
    fr.json
    en.json
```

- `next.config.ts`: add `createNextIntlPlugin('./src/i18n/request.ts')` wrapper. Keep `output: 'standalone'`.
- `package.json`: add `next-intl`.
- **Route segments are identical across locales** (only labels + content translate). Housing slugs are stable & locale-agnostic: `la-villa-arty`, `l-atelier-d-artistes`, `le-clos-du-petit-saint-thomas`.
- **Language switcher** added to `Nav` (FR / EN, reusing `main`'s flag icons), preserving the current path via `usePathname`/`useRouter` from `i18n/navigation`.
- All internal `<Link href>` and `useRouter` swapped to the `i18n/navigation` wrappers so locale prefixing is automatic.

### Content model

- **Short UI chrome** (nav, buttons, section eyebrows, footer labels, FAQ heading, form labels, aria-labels) → `messages/{fr,en}.json`, consumed via `useTranslations()` / `getTranslations()`.
- **Rich structured content** (housings, services, alentours, gallery, about, contact, FAQ items, privatisation) → typed TS, refactored from `src/lib/content.ts` into `src/content/fr.ts` + `src/content/en.ts` (identical shape) with `getContent(locale)`. **FR is canonical/real; EN is its translation.** Image paths are shared (language-independent).
- **Type rename** `Hotel → Housing`, `HotelDetail → HousingDetail` across the ~10 referencing files (mechanical clarity improvement). Field names stay generic so component shapes don't change (`rooms`, `amenities`, etc. now hold real spaces).

---

## 5. String externalization inventory (new design)

All hardcoded English strings to move into `messages/*`:

- **Nav** (`Nav.tsx`): wordmark → logo; "Hotels"→"Hébergements", "Menu", "Stay Connected"→"Restons en contact", "BOOK NOW"→"Réserver", email; aria-labels.
- **Footer** (`Footer.tsx`): "CONTACT", "HOTELS"→"HÉBERGEMENTS", "SITEMAP"→"PLAN DU SITE", "SOCIALS"→"RÉSEAUX", "Terms & Conditions"/"Privacy Policy"→ legal links, "© 2025 All rights reserved."→"© 2026 Tous droits réservés."
- **Section headings/eyebrows** (two-part line1/line2): AboutSection, HotelsSection, ServicesSection, ActivitiesSection→Alentours, GallerySection, FAQSection ("Need-to-Know Elegance"→"Bon à savoir").
- **CTA labels:** "Learn more"→"En savoir plus", "View All services/activities", "View Gallery"→"Voir la galerie", "More About us"→"À propos", "Book now"→"Réserver", "Send Message"→"Envoyer".
- **Hotel detail page** (`hebergements/[slug]/page.tsx`): "Welcome to"→"Bienvenue à", "Rooms & Suites"→"Les espaces"/"Chambres", "Amenities"→"Équipements", "Design"/"&"/"Tone", "BOOK NOW".
- **Inner-page heroes** (about/services/alentours/contact): eyebrow/titleLine1/titleLine2/tagline props.
- **BannerSection** (`page.tsx`): the two `bigWords` + `spacedHeading` strings.
- **Forms** (`BookForm.tsx`, contact): all `label`/`placeholder` props.
- **Legal** (`LegalPage.tsx`): "Last Update:"→"Dernière mise à jour :".

---

## 6. Content mapping — Home (`/`)

| Section | Real content |
| --- | --- |
| Hero | "Bienvenue au Clos du Petit Saint Thomas" + tagline "Sentez-vous comme chez vous — nous espérons vous transmettre notre amour du partage dans ce lieu unique." Hero photo from `photos/home`. |
| About | Magali & David Bourmaud, restaurateurs depuis 30 ans à La Garnache; partage, art & histoire; hébergements haut de gamme en toute autonomie. CTA → À propos. |
| Hébergements (×3) | Villa Arty · Atelier d'Artistes · Le Clos (combined). Cards link to `/hebergements/[slug]`. |
| Services | Real services (see §8). |
| Alentours | Nearby (see §9), as a home teaser → `/alentours`. |
| On-site experiences | sauna, patio XVIIᵉ 80m², art, privatisation. |
| Gallery | Real photos teaser → `/gallery`. |
| Reserve/Book | Placeholder CTA → contact. |
| FAQ | Real FAQ (see §11). |
| Banners | Replace seaside/yacht with real Vendée/property imagery + French `spacedHeading`s. |

---

## 7. Per-housing data (`/hebergements/[slug]`)

Intro shared across all: _deux bâtisses et leur patio du XVIIᵉ siècle, entièrement rénovées par des architectes locaux; classées meublé de tourisme 4★; plus de 400 m²; charme historique + confort moderne + décor artistique._

### La Villa Arty — `la-villa-arty`

- **Capacité:** jusqu'à 12 personnes · **4 chambres** doubles spacieuses · **5 salles de bain** · 2 canapés doubles convertibles.
- **Rez-de-chaussée:** salon douillet (2 canapés convertibles), salle à manger conviviale, cuisine entièrement équipée; ancienne fournil → **sauna 4 places** + salle de douche & WC.
- **Étage:** 4 chambres doubles, chacune avec sa propre salle de bain, accès par un vieil escalier en bois.
- **Équipements:** WiFi, sauna, parking gratuit, terrasse, électroménager. Entrée privative, toute l'année.

### L'Atelier d'Artistes — `l-atelier-d-artistes`

- **Capacité:** jusqu'à 6 personnes · **2 chambres** · **2 salles de bain** · 1 canapé double convertible.
- **Rez-de-chaussée:** salon douillet (1 canapé convertible), grande **verrière** donnant sur le patio, salle de douche, WC, buanderie.
- **Étage:** une suite spacieuse + une chambre double.
- **Équipements:** WiFi, parking gratuit, terrasse, électroménager. Entrée privative, toute l'année.

### Le Clos du Petit Saint Thomas (combiné) — `le-clos-du-petit-saint-thomas`

- Villa Arty **+** Atelier d'Artistes = **jusqu'à 18 couchages**, extérieur privatif (sans vis-à-vis). Idéal grandes tablées / événements.

### Le Patio (shared space, surfaced on each housing + privatisation)

- Cour intérieure de **80 m²**, entièrement sans vis-à-vis. Plancha électrique, brasero, grande table de jardin. Relie les deux bâtisses.

> The template's `rooms[]` becomes real spaces; `amenities[]` becomes real équipements (mapped to the branded icons in §3); `roomFeatures[]` becomes the included-on-arrival list (§8); `location`/`story` become the gîte's history + La Garnache setting.

---

## 8. Services (`/services`)

**Inclus:** lits faits à l'arrivée; serviettes de bain; shampooing & gel douche éco-responsables; linge de maison (draps, serviettes, torchons); vaisselle; cuisine entièrement équipée; vélos à disposition; papier toilette / tablettes lave-vaisselle / café de départ; ménage inclus pour les séjours > 10 jours.

**En supplément (partenaires):** paniers petit-déjeuner 12–19 €/pers (restaurant Le Petit Saint Thomas); repas à emporter & plancha; livraison de courses avant l'arrivée; dégustation de vins dès 30 €/pers; coaching sportif 55 €/h (groupes 2+); massage à domicile 65 €/h; chauffeur VTC sur demande. Recommandations locales via **Mapstr**.

---

## 9. Alentours (`/alentours`) — "the area"

- **Plages:** Saint-Jean-de-Monts 20 min · Saint-Gilles-Croix-de-Vie 25 min · Noirmoutier / Passage du Gois 30 min · Les Sables-d'Olonne 1 h.
- **À voir/faire:** Puy du Fou 1 h · Marais Breton Vendéen · bocage (prairies & forêts) · vélo.
- **Villes:** Challans 5 min · Nantes 45 min.
- **Commerces à pied:** supermarché, boulangerie, pharmacie, restaurants, banque, fleuriste, tabac, poste.
- **Accès:** avion 35 min (Nantes Atlantique) · train 10 min (gare TER Challans), 35–40 min (TGV La Roche-sur-Yon / Nantes) · voiture 4 h (Paris), 1 h 30 (La Rochelle).

---

## 10. Contact (`/contact`) + Privatisation (`/privatisation`)

**Contact:** Centre bourg, 85710 La Garnache · 02 51 49 05 99 · contact@leclosdupetitsaintthomas.com. Caution: **2000 € par bâtisse / 4000 € pour les deux**. Ménage offert > 10 jours. Include access/itinéraire (§9). Contact form labels translated; WhatsApp optional.

**Privatisation** (new light page, reachable from nav + privatisation teaser): "Besoin d'un lieu chaleureux et atypique pour vous réunir ?" Event types: shooting photo, tournage, séminaire d'entreprise, EVJF/EVG, week-end famille/amis, mariage en petit comité, anniversaire. Location à la demi-journée, à la journée, ou pour une/plusieurs nuitées. Services traiteur, location vaisselle/mobilier, repas à emporter, petits-déjeuners maison, dégustation de vins, cours de sport, massage. CTA → contact.

---

## 11. FAQ, Legal, SEO

- **FAQ** (`FAQSection`): rewrite the 10 Bellevoire Q&As as real gîte ones (check-in/out, capacité, sauna, animaux, privatisation, parking/caution, langues, ménage, WiFi, équipements). FR canonical + EN.
- **Legal:** `main` has `cgv` and `contrat` (likely PDF-viewer / contract). New design has `privacy-policy` + `terms-conditions` (Bellevoire boilerplate). Plan: replace with **Mentions légales** + **CGV/CGL** appropriate to a French gîte (FR + EN). Confirm exact legal text source during implementation; if only a PDF exists, link it.
- **SEO:** per-locale `<title>`/description in `[locale]/layout.tsx` + `generateMetadata`; `<html lang={locale}>`; `hreflang` alternates (fr/en + x-default); update favicon/OG later (out of scope here, noted in §12). Site name string "Bellevoire" → "Le Clos du Petit Saint Thomas" everywhere.

---

## 12. Out of scope (follow-ups)

1. **OpenPro booking widget** re-integration on `/book` (restore `arty/atelier/clos` widgets + `.lcst-booking-panel` CSS overrides). Captured in the content-inventory doc.
2. **New favicon / OG image** production.
3. **Optional brand pass:** swap Instrument Serif → Goudy/tanMeringue and introduce `#D0C4B8` accent (deliberately deferred — changes line-wrap metrics, risks the pixel-match).
4. **German/Dutch** locales (architecture supports adding them later).

---

## 13. Invented-content flags

Where the live site is thin and a rich template section needs filler, I will write plausible French copy **consistent with the real property** and **flag each instance** in the PR description / inline `TODO(content)` comments for owner review. Expected spots: per-housing "story"/ambience paragraphs, banner `spacedHeading`s, some FAQ answers, gallery blurbs, the "on-site experiences" copy. No fabricated facts (prices, capacities, distances) — those come only from real sources.

---

## 14. Phasing (implementation plan will expand this)

- **P1 — i18n infra:** add next-intl, routing/middleware/request, restructure `app/`→`app/[locale]/`, locale layout, language switcher, navigation wrappers. Build green with content still in place (temporarily bilingual-passthrough).
- **P2 — content model:** refactor `content.ts`→`content/{fr,en}.ts` + `getContent`, rename `Hotel→Housing`, create `messages/{fr,en}.json`, wire `useTranslations` across components.
- **P3 — real content FR:** housings, services, alentours, on-site, privatisation, contact, FAQ, about, home — real French copy + image remap to real photos; rebrand (logo, site name, footer).
- **P4 — English translation:** translate all FR content + messages to EN.
- **P5 — assets & polish:** copy logo/icons/full-size photos from `main`; per-housing galleries; legal pages; SEO metadata + hreflang.
- **P6 — verify:** `npm run check` green; manual walk of `/`, `/en`, all `/hebergements/[slug]`, switcher, no residual "Bellevoire"/English-in-FR, no broken images.

---

## 15. Verification

- `npm run check` (lint + typecheck + build) green.
- Manual: `/` (FR) and `/en` render; language switcher preserves path; each housing page; gallery; contact; privatisation; alentours. No leftover "Bellevoire"/"Bellovoire"; no English strings in the FR build; no broken image/logo paths; `<html lang>` correct per locale; hreflang present.

---

## 16. Reconciliation with content-inventory (post-extraction)

The extraction workflow produced `2026-06-02-content-inventory.md` (authoritative verbatim copy + asset paths). It refines this spec:

1. **No Michelin / Maîtres-Restaurateurs / star credential** exists in the real site — only "Meublés de tourisme 4 étoiles". Those icon PNGs (`michelin.png`, `maitres-restaurateurs.png`, `star.png`) are **unused legacy**; do **not** surface them. The 8 real amenity icons used are: `people, bed, shower, wifi, sauna, parking, terrasse, washing`.
2. **Per-gîte m² is genuinely missing** (only "plus de 400 m²" whole Clos + "80 m²" Patio). Do **not** invent per-unit m² badges.
3. **Three brand fonts** (for the optional later brand pass): **Tan Meringue** (display/headings), **Sorts Mill Goudy** (body serif), **Barlow** (accent/buttons). Brand color **#D0C4B8** taupe; CTA green **#42462F**.
4. **Legal pages are PDFs** (`cgv.pdf`, `contrat.pdf`). For i18n we **convert to inline HTML** (FR + EN) using the verbatim text extracted in inventory §8 (operator: **SARL Le Petit Saint Thomas**), rather than embedding untranslatable PDFs. Confirm with owner before publishing legal text.
5. **Real footer details to use:** Facebook `facebook.com/leclosdupetitsaintthomas`, Instagram `instagram.com/leclosdupetitsaintthomas`; credits — Photos **Estelle Greau**, Graphisme **Sarah Moinard**, Réalisation **Maxime Bourmaud**; transport "Nous rejoindre" block (avion/train/voiture).
6. **Hero tagline:** the real banner has no headline. The new design's hero needs one — use the real owners' quote _"Sentez-vous comme chez vous…"_ (genuine copy) rather than inventing.
7. **Expanded invented-content flags** (supersedes §13) — see inventory §13. Notably **no nightly tariffs** (OpenPro-managed), **no "Le Clos" combined landing copy**, **address/email inconsistency** (public `contact@…` + "Centre bourg" vs legal `restolesaintthomas@gmail` + "25 rue de Lattre de Tassigny"), **deposit 2000€/4000€ vs a stray 1500€ in the contract PDF**, **coaching price 55€ page vs 40€/55€ PDF**. These require **owner confirmation** — flag, don't guess.
8. **Page-specific photo folders** (`home/`, `housing/`, `contact/`, `privatisation/`, `service/`) are **not in this branch** — import from `/tmp/lcst-main` (plan Task 3.1). Several originals are huge (`patio.png` ~37 MB, `breakfast.png` ~15 MB); optimize on import.

The implementation plan's content tasks (Phase 3) draw their exact copy and image paths from the inventory, not from loose recollection.
