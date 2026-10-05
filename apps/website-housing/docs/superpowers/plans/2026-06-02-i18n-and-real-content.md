# Le Clos du Petit Saint Thomas — i18n + Real Content Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Convert the "Bellevoire" hotel-clone into the bilingual (FR default + EN) Le Clos du Petit Saint Thomas gîte site, with real content and assets, preserving the existing pixel-matched UI/UX.

**Architecture:** Add `next-intl` with locale routing (`/` = fr, `/en` = en, `localePrefix: 'as-needed'`). Move `app/*` under `app/[locale]/*`. Short UI chrome → `messages/{fr,en}.json` (via `useTranslations`); rich structured content → typed `content/{fr,en}.ts` selected by `getContent(locale)`. Real copy/assets are sourced from the live site + the original code on the `main` branch (read-only worktree at `/tmp/lcst-main`). FR is canonical; EN is its translation.

**Tech Stack:** Next.js 16 (App Router), React 19, next-intl, TypeScript, Tailwind v4, framer-motion, Lenis.

**Source of truth for content:** `docs/superpowers/specs/2026-06-02-i18n-and-real-content-design.md` (verbatim French copy per section) and its companion `docs/superpowers/specs/2026-06-02-content-inventory.md` (full extraction). Real assets: `/tmp/lcst-main/public/{logos,icons,fonts,photos}`.

**Conventions:**

- Run all commands from repo root `/Users/maximebourmaud/LePetitSaintThomas/website-housing`.
- After each task: `npm run typecheck` must pass; commit with the message shown.
- Housing slugs (locale-agnostic): `la-villa-arty`, `l-atelier-d-artistes`, `le-clos-du-petit-saint-thomas`.
- Locales: `fr` (default), `en`.

---

## Phase 0 — Tooling & guardrails

### Task 0.1: Install next-intl

**Files:** Modify `package.json`, `package-lock.json`

- [ ] **Step 1: Install**

Run: `npm install next-intl` Expected: `next-intl` added to dependencies; lockfile updated.

- [ ] **Step 2: Verify**

Run: `node -e "require('next-intl/package.json') && console.log('ok')"` Expected: `ok`

- [ ] **Step 3: Commit**

```bash
git add package.json package-lock.json
git commit -m "chore(i18n): add next-intl dependency"
```

### Task 0.2: Message-parity test harness

A guardrail test that fails if `fr.json` and `en.json` have different key sets, or if `content/fr.ts` and `content/en.ts` diverge in shape. This is the TDD anchor for the whole migration.

**Files:**

- Create: `scripts/i18n-parity.mjs`
- Modify: `package.json` (add `"test:i18n": "node scripts/i18n-parity.mjs"`)

- [ ] **Step 1: Write the parity checker**

```js
// scripts/i18n-parity.mjs
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const fail = (m) => {
  console.error('❌ ' + m);
  process.exitCode = 1;
};

function keysOf(obj, prefix = '') {
  const out = [];
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v))
      out.push(...keysOf(v, key));
    else out.push(key);
  }
  return out.sort();
}

const fr = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'messages/fr.json'), 'utf8')
);
const en = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'messages/en.json'), 'utf8')
);
const fk = keysOf(fr),
  ek = keysOf(en);
const missingEn = fk.filter((k) => !ek.includes(k));
const missingFr = ek.filter((k) => !fk.includes(k));
if (missingEn.length)
  fail(`Keys in fr.json missing from en.json: ${missingEn.join(', ')}`);
if (missingFr.length)
  fail(`Keys in en.json missing from fr.json: ${missingFr.join(', ')}`);
if (!process.exitCode)
  console.log(`✅ message keys in parity (${fk.length} keys)`);
```

- [ ] **Step 2: Create placeholder message files so the test can run**

```bash
mkdir -p messages
echo '{}' > messages/fr.json
echo '{}' > messages/en.json
```

- [ ] **Step 3: Add script + run**

Add to `package.json` scripts: `"test:i18n": "node scripts/i18n-parity.mjs"`. Run: `npm run test:i18n` Expected: `✅ message keys in parity (0 keys)`

- [ ] **Step 4: Commit**

```bash
git add scripts/i18n-parity.mjs package.json messages/fr.json messages/en.json
git commit -m "test(i18n): add message-key parity guardrail"
```

---

## Phase 1 — i18n infrastructure

### Task 1.1: Routing config

**Files:** Create `src/i18n/routing.ts`

- [ ] **Step 1: Write routing**

```ts
// src/i18n/routing.ts
import { defineRouting } from 'next-intl/routing';

export const routing = defineRouting({
  locales: ['fr', 'en'],
  defaultLocale: 'fr',
  localePrefix: 'as-needed', // fr at "/", en at "/en"
});

export type Locale = (typeof routing.locales)[number];
```

- [ ] **Step 2: Typecheck**

Run: `npm run typecheck` Expected: PASS (no usages yet).

- [ ] **Step 3: Commit**

```bash
git add src/i18n/routing.ts
git commit -m "feat(i18n): add routing config (fr default, en)"
```

### Task 1.2: Navigation wrappers

**Files:** Create `src/i18n/navigation.ts`

- [ ] **Step 1: Write navigation**

```ts
// src/i18n/navigation.ts
import { createNavigation } from 'next-intl/navigation';

import { routing } from './routing';

export const { Link, redirect, usePathname, useRouter, getPathname } =
  createNavigation(routing);
```

- [ ] **Step 2: Commit**

```bash
git add src/i18n/navigation.ts
git commit -m "feat(i18n): add locale-aware navigation wrappers"
```

### Task 1.3: Request config (message loader)

**Files:** Create `src/i18n/request.ts`

- [ ] **Step 1: Write request config**

```ts
import { hasLocale } from 'next-intl';
// src/i18n/request.ts
import { getRequestConfig } from 'next-intl/server';

import { routing } from './routing';

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale = hasLocale(routing.locales, requested)
    ? requested
    : routing.defaultLocale;

  return {
    locale,
    messages: (await import(`../../messages/${locale}.json`)).default,
  };
});
```

- [ ] **Step 2: Commit**

```bash
git add src/i18n/request.ts
git commit -m "feat(i18n): add request config / message loader"
```

### Task 1.4: Middleware

**Files:** Create `src/middleware.ts`

- [ ] **Step 1: Write middleware**

```ts
// src/middleware.ts
import createMiddleware from 'next-intl/middleware';

import { routing } from './i18n/routing';

export default createMiddleware(routing);

export const config = {
  // Match all paths except api, _next, _vercel, and files with an extension
  matcher: ['/((?!api|_next|_vercel|.*\\..*).*)'],
};
```

- [ ] **Step 2: Commit**

```bash
git add src/middleware.ts
git commit -m "feat(i18n): add locale middleware"
```

### Task 1.5: Wire the next-intl plugin

**Files:** Modify `next.config.ts`

- [ ] **Step 1: Wrap config**

```ts
// next.config.ts
import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const nextConfig: NextConfig = {
  output: 'standalone',
};

export default withNextIntl(nextConfig);
```

- [ ] **Step 2: Commit**

```bash
git add next.config.ts
git commit -m "feat(i18n): wire next-intl plugin into next.config"
```

### Task 1.6: Restructure `app/` → `app/[locale]/`

Move every route folder/file under a new `[locale]` segment. The root `layout.tsx` becomes the locale layout. Keep `globals.css`, `favicon.ico` location working.

**Files:**

- Move: `src/app/{page.tsx,about,activities,book,contact,gallery,hotels,privacy-policy,services,terms-conditions}` → `src/app/[locale]/...`
- Move + edit: `src/app/layout.tsx` → `src/app/[locale]/layout.tsx`
- Create: `src/app/[locale]/layout.tsx` (rewritten, below)
- Keep: `src/app/globals.css`, `src/app/favicon.ico` (root)

- [ ] **Step 1: Move route tree**

```bash
cd src/app
mkdir -p "[locale]"
git mv page.tsx "[locale]/page.tsx"
git mv about activities book contact gallery hotels privacy-policy services terms-conditions "[locale]/"
git mv layout.tsx "[locale]/layout.tsx"
cd ../..
```

- [ ] **Step 2: Rewrite the locale layout**

```tsx
// src/app/[locale]/layout.tsx
import type { Metadata } from 'next';
import { NextIntlClientProvider, hasLocale } from 'next-intl';
import { setRequestLocale, getTranslations } from 'next-intl/server';
import { Instrument_Serif } from 'next/font/google';
import { notFound } from 'next/navigation';

import { SmoothScrollProvider } from '@/components/smooth-scroll-provider';
import { routing } from '@/i18n/routing';

import '../globals.css';

const instrumentSerif = Instrument_Serif({
  variable: '--font-instrument-serif',
  subsets: ['latin'],
  weight: ['400'],
  style: ['normal', 'italic'],
  display: 'swap',
});

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'meta' });
  return {
    title: t('title'),
    description: t('description'),
    alternates: {
      languages: { fr: '/', en: '/en' },
    },
  };
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);

  return (
    <html lang={locale} className={`${instrumentSerif.variable} antialiased`}>
      <body className="bg-cream text-ink font-sans">
        <NextIntlClientProvider>
          <SmoothScrollProvider>{children}</SmoothScrollProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
```

- [ ] **Step 3: Add `meta` messages so layout compiles**

Add to `messages/fr.json`:

```json
{
  "meta": {
    "title": "Le Clos du Petit Saint Thomas",
    "description": "Deux gîtes de charme 4★ dans deux bâtisses du XVIIᵉ siècle à La Garnache, en Vendée."
  }
}
```

Add to `messages/en.json`:

```json
{
  "meta": {
    "title": "Le Clos du Petit Saint Thomas",
    "description": "Two 4★ character gîtes in 17th-century buildings in La Garnache, Vendée, France."
  }
}
```

- [ ] **Step 4: Enable static rendering for child routes**

For each page under `src/app/[locale]/` that is a Server Component, add `params: Promise<{ locale: string }>` and call `setRequestLocale(locale)` at the top. (Client-component pages get locale via the provider.) This is applied per-page in Phase 3/4; for now just ensure the tree builds.

- [ ] **Step 5: Build**

Run: `npm run build` Expected: builds; routes now emitted under `/[locale]`. (Some pages still render English Bellevoire copy — that's fine; content comes later.)

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "feat(i18n): move app routes under [locale] + locale layout"
```

### Task 1.7: Language switcher component

**Files:**

- Create: `src/components/locale-switcher.tsx`
- Modify: `src/components/nav.tsx` (render it; swap `next/link` → `@/i18n/navigation`)

- [ ] **Step 1: Write the switcher**

```tsx
// src/components/locale-switcher.tsx
'use client';

import { useLocale } from 'next-intl';

import { usePathname, useRouter } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';

export function LocaleSwitcher({ className = '' }: { className?: string }) {
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();

  return (
    <div className={`flex items-center gap-[8px] ${className}`}>
      {routing.locales.map((loc) => (
        <button
          key={loc}
          type="button"
          aria-label={loc === 'fr' ? 'Français' : 'English'}
          aria-current={loc === locale}
          onClick={() => router.replace(pathname, { locale: loc })}
          className={`font-sans text-[12px] font-semibold tracking-[-0.01em] uppercase transition-opacity ${
            loc === locale ? 'opacity-100' : 'opacity-50 hover:opacity-100'
          }`}
        >
          {loc}
        </button>
      ))}
    </div>
  );
}
```

- [ ] **Step 2: Render switcher in Nav**

In `src/components/nav.tsx`: change `import Link from "next/link"` → `import { Link } from "@/i18n/navigation"`. Place `<LocaleSwitcher />` in the top nav bar next to the hamburger (e.g. inside the `<nav>`, before the menu button), and also inside the open menu's "Stay Connected" block. Inherit `text-cream` so it respects `mix-blend-difference`.

- [ ] **Step 3: Build + manual check**

Run: `npm run build && npm run dev` then visit `/` and `/en`; clicking `fr`/`en` swaps locale and preserves path. Expected: switcher works; no console errors.

- [ ] **Step 4: Commit**

```bash
git add src/components/locale-switcher.tsx src/components/nav.tsx
git commit -m "feat(i18n): add locale switcher in nav"
```

---

## Phase 2 — Content model refactor

### Task 2.1: Rename `Hotel` → `Housing` types

**Files:** Modify `src/types/content.ts` and all consumers.

- [ ] **Step 1: Update types**

In `src/types/content.ts`: rename `Hotel` → `Housing`. Keep all fields. Leave `Service`, `Activity`, `GalleryImage`, `FooterLink` as-is (we'll reuse `Activity` for Alentours items and `Service` for both services & on-site experiences).

- [ ] **Step 2: Update `content.ts` + consumers**

Replace `Hotel`→`Housing`, `HotelDetail`→`HousingDetail`, `hotels`→`housings`, `hotelDetails`→`housingDetails` across: `src/lib/content.ts` and the 13 consumers (`grep -rl "@/lib/content" src`). (This is mechanical; the next task moves the data into per-locale files, so keep edits minimal — just the renames to keep typecheck green.)

- [ ] **Step 3: Typecheck**

Run: `npm run typecheck` Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "refactor(content): rename Hotel→Housing across codebase"
```

### Task 2.2: Per-locale content modules + `getContent`

Split `src/lib/content.ts` into a shared shape plus `fr`/`en` data, selected by locale. Image paths live in the data (shared values, repeated per locale — language-independent).

**Files:**

- Create: `src/content/types.ts` (the `SiteContent` shape — move/extend `HousingDetail` etc.)
- Create: `src/content/fr.ts` (export `const fr: SiteContent`)
- Create: `src/content/en.ts` (export `const en: SiteContent`)
- Create: `src/content/index.ts` (`getContent(locale)`)
- Modify: consumers import from `@/content` instead of `@/lib/content`
- Delete (later): `src/lib/content.ts` once all consumers migrated

- [ ] **Step 1: Define the shape**

```ts
// src/content/types.ts
import type {
  Housing,
  Service,
  Activity,
  GalleryImage,
  FooterLink,
} from '@/types/content';

export type HousingDetail = Housing & {
  tagline: string;
  intro: string;
  storyHeading: string;
  storyBody: string;
  designToneSubtitle: string;
  rooms: { count: string; name: string; description: string }[];
  roomFeaturesTitle: string;
  roomFeatures: string[];
  amenitiesSubtitle: string;
  amenities: { title: string; description: string }[];
  locationHeading: string;
  locationBody: string;
  galleryHeading: string;
  galleryBlurb: string;
  galleryImages: GalleryImage[];
};

export type SiteContent = {
  housings: Housing[];
  housingDetails: Record<string, HousingDetail>;
  services: Service[];
  extraServices: Service[];
  onsiteExperiences: Service[]; // NEW — sauna, patio, art, privatisation teaser
  activities: Activity[]; // repurposed → Alentours items
  activityDetails: (Activity & { tagline: string; description: string })[];
  galleryImages: GalleryImage[];
  fullGallery: GalleryImage[];
  galleryByHousing: {
    slug: string;
    anchor: string;
    label: string;
    images: GalleryImage[];
  }[];
  faqs: { q: string; a: string }[];
  contact: {
    address: string;
    email: string;
    emailHref: string;
    phone: string;
    phoneHref: string;
  };
  sitemapLinks: FooterLink[];
  socialLinks: FooterLink[];
};
```

- [ ] **Step 2: Create `fr.ts` and `en.ts` by porting current data**

Seed `src/content/fr.ts` and `src/content/en.ts` with the CURRENT (Bellevoire) data shaped to `SiteContent` (both identical for now — real copy lands in Phase 3/4). This keeps the site building while decoupling the data source. Add the new `onsiteExperiences: []` and rename `galleryByHotel`→`galleryByHousing`.

- [ ] **Step 3: Selector**

```ts
// src/content/index.ts
import type { Locale } from '@/i18n/routing';

import { en } from './en';
import { fr } from './fr';
import type { SiteContent } from './types';

const BY_LOCALE: Record<Locale, SiteContent> = { fr, en };

export function getContent(locale: Locale): SiteContent {
  return BY_LOCALE[locale] ?? fr;
}

export type { SiteContent, HousingDetail } from './types';
```

- [ ] **Step 4: Migrate consumers to locale-aware content**

Server components: read `const { locale } = await params` then `const c = getContent(locale as Locale)`. Client components that need content: pass content down as props from a server parent, OR read static UI bits from `useTranslations`. For `Nav`/`Footer` (client), pass the needed arrays (sitemapLinks, housings, contact) as props from the layout or a server wrapper. Update each consumer's imports/usages.

- [ ] **Step 5: Typecheck + build**

Run: `npm run typecheck && npm run build` Expected: PASS; site renders identical Bellevoire content under `/` and `/en`.

- [ ] **Step 6: Remove old module**

Delete `src/lib/content.ts`. Run `grep -rn "@/lib/content" src` → expect no results.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "refactor(content): split into per-locale modules with getContent(locale)"
```

### Task 2.3: Externalize UI chrome strings

Create the full message catalog and replace the ~60 hardcoded strings (inventory in spec §5) with `useTranslations`/`getTranslations`.

**Files:**

- Modify: `messages/fr.json`, `messages/en.json` (add namespaces: `nav`, `footer`, `home`, `housing`, `services`, `alentours`, `gallery`, `contact`, `book`, `privatisation`, `faq`, `legal`, `common`)
- Modify: all components/pages in spec §5

- [ ] **Step 1: Author message namespaces**

Populate `messages/fr.json` and `messages/en.json` with one key per string in spec §5 (FR real labels; EN translations). Example for `nav`/`common`:

```json
{
  "nav": {
    "housings": "Hébergements",
    "menu": "Menu",
    "stayConnected": "Restons en contact"
  },
  "common": {
    "book": "Réserver",
    "learnMore": "En savoir plus",
    "viewGallery": "Voir la galerie",
    "viewAllServices": "Tous les services",
    "viewAllActivities": "Voir les alentours",
    "send": "Envoyer",
    "moreAboutUs": "À propos"
  }
}
```

- [ ] **Step 2: Replace strings in client components**

In each client component, add `const t = useTranslations("<namespace>")` and replace literals with `t("key")`. For two-part headings use two keys (`line1`/`line2`).

- [ ] **Step 3: Replace strings in server components/pages**

Use `const t = await getTranslations("<namespace>")`.

- [ ] **Step 4: Parity + build**

Run: `npm run test:i18n && npm run build` Expected: parity ✅; build PASS; FR build shows French chrome.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat(i18n): externalize UI chrome strings to message catalogs"
```

---

## Phase 3 — Real French content + rebrand

> Source: spec §6–§11 (verbatim FR) and `/tmp/lcst-main` assets. Replace EN Bellevoire data in `src/content/fr.ts`; mirror placeholder EN in `en.ts` (translated in Phase 4). Flag any invented filler with `// TODO(content): verify with owner`.

### Task 3.1: Bring over real assets from `main`

**Files:** copy into `public/`

- [ ] **Step 1: Copy logo, icons, fonts, photos**

```bash
cp -R /tmp/lcst-main/public/logos public/logos
cp -R /tmp/lcst-main/public/icons public/icons
cp /tmp/lcst-main/public/fonts/SortsMillGoudy-*.ttf /tmp/lcst-main/public/fonts/goudy-*.ttf /tmp/lcst-main/public/fonts/tanMeringue.ttf public/fonts/ 2>/dev/null || true
cp -R /tmp/lcst-main/public/photos/home public/photos/home
cp -R /tmp/lcst-main/public/photos/housing public/photos/housing
cp -R /tmp/lcst-main/public/photos/contact public/photos/contact
cp -R /tmp/lcst-main/public/photos/privatisation public/photos/privatisation
cp -R /tmp/lcst-main/public/photos/service public/photos/service
# full-size gallery jpgs already partially present; sync any missing:
cp -n /tmp/lcst-main/public/photos/gallery/*.jpg public/photos/gallery/ 2>/dev/null || true
```

- [ ] **Step 2: Verify counts**

Run: `ls public/logos public/icons; find public/photos -type d` Expected: logo svg + 11 icons present; photo folders home/housing/gallery/contact/privatisation/service exist.

- [ ] **Step 3: Commit**

```bash
git add public/logos public/icons public/fonts public/photos
git commit -m "assets: import real logo, icons, fonts, photos from main"
```

### Task 3.2: Rebrand the wordmark (logo) + site name

**Files:** Modify `src/components/nav.tsx`, `src/components/footer.tsx`, `src/components/hero-section.tsx`, any `aria-label="Bellevoire…"`.

- [ ] **Step 1: Nav logo**

Replace the `<span>Bellovoire</span>` text wordmark with the real logo image (`/logos/logo-white.svg`) sized to the existing wordmark box (h-[26px]→h-[40px]). Keep `mix-blend-difference` behavior; if the white logo disappears on cream in the open menu, swap to a dark variant there.

- [ ] **Step 2: Footer + Hero wordmark**

Update Footer brand text and `HeroSection` giant wordmark to "Le Clos du Petit Saint Thomas" (or logo). Update all `aria-label`s referencing Bellevoire. Update footer copyright → `© 2026 Le Clos du Petit Saint Thomas`.

- [ ] **Step 3: Grep for residue**

Run: `grep -rniE "bellevoire|bellovoire" src public/seo` Expected: no results (or only in spec/docs).

- [ ] **Step 4: Build + commit**

```bash
npm run build
git add -A
git commit -m "feat(brand): replace Bellevoire wordmark with real Le Clos logo"
```

### Task 3.3: Home page FR content

**Files:** Modify `src/content/fr.ts` (hero, about, banners via `messages`), `src/app/[locale]/page.tsx` (banner props → `t()`), home section components.

- [ ] **Step 1:** Replace hero/about text per spec §6 (Magali & David, tagline). Map hero/about images to `public/photos/home/*`.
- [ ] **Step 2:** Replace the two `BannerSection` `bigWords`/`spacedHeading` with French (spec §6) via messages; map banner images to real Vendée/property photos.
- [ ] **Step 3:** Build, verify home renders real FR content + images. Commit `feat(content): real French home page`.

### Task 3.4: Housings FR content (the 3 detail pages)

**Files:** Modify `src/content/fr.ts` (`housings`, `housingDetails`), `src/app/[locale]/hotels/[slug]/` → rename to `hebergements/[slug]`, update `heroImageOverrides` etc. to real slugs/photos.

- [ ] **Step 1: Rename route**

```bash
git mv "src/app/[locale]/hotels" "src/app/[locale]/hebergements"
```

Update internal links/hrefs (`/hotels/` → `/hebergements/`) and `housings[].href`.

- [ ] **Step 2: Real housing data**

Replace `housings` (3 entries → la-villa-arty, l-atelier-d-artistes, le-clos-du-petit-saint-thomas) and `housingDetails` with spec §7 content: capacities, chambres, SdB, rooms[] = real spaces, amenities[] = real équipements, roomFeatures[] = included-on-arrival list, location/story = gîte history + La Garnache. Map all images to `public/photos/housing/*` per housing.

- [ ] **Step 3: Image overrides**

Update `heroImageOverrides`, `staggeredGalleryOverrides`, `roomsImageOverrides`, `designToneOverrides` in the detail page to the new slugs and real photos.

- [ ] **Step 4:** Build; visit each `/hebergements/[slug]`; verify content + images + no broken paths. Commit `feat(content): real French housing pages`.

### Task 3.5: Services + On-site experiences FR

**Files:** Modify `src/content/fr.ts` (`services`, `extraServices`, `onsiteExperiences`), `src/app/[locale]/services/page.tsx`, `ServicesSection`.

- [ ] **Step 1:** Replace services with spec §8 (inclus + payants avec prix). Map amenity icons (`public/icons/*`) where the design shows icons.
- [ ] **Step 2:** Populate `onsiteExperiences` (sauna, patio XVIIᵉ 80 m², art, privatisation teaser) and surface as the home "On-site experiences" section.
- [ ] **Step 3:** Build; commit `feat(content): real French services + on-site experiences`.

### Task 3.6: Alentours FR (was Activities)

**Files:** rename `src/app/[locale]/activities` → `alentours`; modify `src/content/fr.ts` (`activities`, `activityDetails`), `ActivitiesSection`→ relabel, page.

- [ ] **Step 1:** `git mv "src/app/[locale]/activities" "src/app/[locale]/alentours"`; update links/hrefs.
- [ ] **Step 2:** Replace activity items with spec §9 (plages + distances, Puy du Fou, Marais Breton, vélo, villes). Use real/representative imagery (Vendée). Flag any non-property stock images with `// TODO(content)`.
- [ ] **Step 3:** Build; commit `feat(content): real French Alentours page`.

### Task 3.7: Contact + Privatisation FR

**Files:** Modify `src/content/fr.ts` (`contact`), `src/app/[locale]/contact/page.tsx`; create `src/app/[locale]/privatisation/page.tsx`; add `privatisation` to `sitemapLinks`.

- [ ] **Step 1:** Real contact (spec §10): address, phone, email, caution, accès. Translate form labels via messages. WhatsApp optional.
- [ ] **Step 2:** New `privatisation` page reusing existing inner-page layout components (InnerPageHero + sections) with spec §10 content; link from nav/footer. Map `public/photos/privatisation/*`.
- [ ] **Step 3:** Build; commit `feat(content): real French contact + privatisation`.

### Task 3.8: Gallery + FAQ FR

**Files:** Modify `src/content/fr.ts` (`galleryImages`, `fullGallery`, `galleryByHousing`, `faqs`), `GallerySection`, `FAQSection`, `src/app/[locale]/gallery/page.tsx`.

- [ ] **Step 1:** Rebuild galleries from real `public/photos/gallery/*` (+ per-housing groupings → `galleryByHousing` with the 3 real housings). Real alt text.
- [ ] **Step 2:** Rewrite the 10 FAQs as real gîte Q&As (spec §11).
- [ ] **Step 3:** Build; commit `feat(content): real French gallery + FAQ`.

### Task 3.9: Legal pages FR

**Files:** rename/replace `privacy-policy` + `terms-conditions` → `mentions-legales` + `cgv` (or keep slugs but replace content); modify `LegalPage` usage.

- [ ] **Step 1:** Confirm legal source (from `/tmp/lcst-main/src/pages/{cgv,contrat}` — may be PDF). Implement French mentions légales + CGV/CGL appropriate to a gîte; if only PDF exists, embed/link it. Update footer legal links.
- [ ] **Step 2:** Build; commit `feat(content): French legal pages`.

---

## Phase 4 — English translation

### Task 4.1: Translate `content/en.ts`

**Files:** Modify `src/content/en.ts`

- [ ] **Step 1:** Translate every field populated in `fr.ts` (Phase 3) into natural English, keeping the same shape and the same image paths. Preserve proper nouns (La Garnache, Vendée, Puy du Fou, housing names) untranslated. Keep prices/units.
- [ ] **Step 2:** Typecheck; commit `feat(i18n): English content translation`.

### Task 4.2: Translate `messages/en.json`

**Files:** Modify `messages/en.json`

- [ ] **Step 1:** Translate every key added in Phase 2/3 to English.
- [ ] **Step 2:** Run `npm run test:i18n` → parity ✅.
- [ ] **Step 3:** Build; visit `/en` across all pages; verify English everywhere, no FR leakage. Commit `feat(i18n): English UI messages`.

---

## Phase 5 — SEO, sitemap, polish

### Task 5.1: Per-page metadata + hreflang

**Files:** add/extend `generateMetadata` in each `[locale]` page; verify root layout alternates.

- [ ] **Step 1:** Each page exports `generateMetadata` with localized title/description (from `messages.meta.*` or content). Ensure `hreflang` alternates (fr, en, x-default).
- [ ] **Step 2:** Build; commit `feat(seo): per-locale metadata + hreflang`.

### Task 5.2: Sitemap + robots

**Files:** Create `src/app/sitemap.ts`, `src/app/robots.ts`

- [ ] **Step 1:** Generate locale-aware sitemap entries for all routes × locales; robots allows all. Use the production domain.
- [ ] **Step 2:** Build; commit `feat(seo): sitemap + robots`.

---

## Phase 6 — Verification

### Task 6.1: Full check + manual walk

- [ ] **Step 1:** `npm run check` (lint + typecheck + build) — must be GREEN.
- [ ] **Step 2:** `npm run test:i18n` — parity ✅.
- [ ] **Step 3:** `grep -rniE "bellevoire|bellovoire" src` — no results.
- [ ] **Step 4:** `npm run dev`; manually verify: `/` (FR), `/en`, each `/hebergements/[slug]` (fr+en), `/services`, `/alentours`, `/gallery`, `/contact`, `/privatisation`, legal pages, language switcher preserves path, `<html lang>` correct, no broken images/logo, no FR strings on `/en` and no EN strings on `/`.
- [ ] **Step 5:** Final commit / open PR per finishing-a-development-branch.

---

## Self-review notes

- **Spec coverage:** §4 i18n → P1; §4 content model → P2; §5 strings → Task 2.3; §6 home → 3.3; §7 housings → 3.4; §8 services/on-site → 3.5; §9 alentours → 3.6; §10 contact/privatisation → 3.7; §11 FAQ/legal/SEO → 3.8/3.9/P5; §3 assets → 3.1/3.2; EN → P4; verification §15 → P6. ✅
- **Out of scope** (OpenPro, favicon/OG, brand-font pass, extra locales) intentionally excluded.
- **Type consistency:** `Housing`/`HousingDetail`, `getContent(locale)`, `housings`/`housingDetails`, `galleryByHousing`, `onsiteExperiences` used consistently across tasks.
- **Known judgement calls flagged for executor:** client components (`Nav`/`Footer`) receiving content via props vs context (Task 2.2 Step 4); legal source may be PDF (3.9); some Alentours imagery may be representative stock (flag with `TODO(content)`).

---

## Execution addendum — deviations log

### After Phase 1 (i18n infra)

- **Stale `.next/dev` types:** a prior `next dev` left `.next/dev/types/validator.ts` referencing pre-move paths; `tsconfig` includes that dir, so `tsc` fails until `rm -rf .next/dev`. `next build` regenerates `.next/types` (prod) but not the dev copy. Workaround: clear `.next/dev` before `typecheck`. Not committed (`.next` is gitignored).
- Switcher placed in the top nav bar (wraps the hamburger in a flex row, color flips to `text-ink` when the cream menu is open). No in-menu duplicate — keeps menu-open state logic untouched.

### After Phase 2 (content model)

- **Client components read `getContent(useLocale() as Locale)` directly** instead of prop-drilling (Task 2.2 Step 4's two options → chose the simpler one). `getContent` is a pure function over static fr/en data, so it's client-safe; avoids threading content through `Nav`/`Footer`. Both locale bundles ship to the client (text-only, negligible).
- **`content/en.ts` re-exports `fr`** as an interim (`export { fr as en }`) so the site builds bilingually; Phase 4 replaces it with a real English `SiteContent`.
- **`hotels/[slug]/generateStaticParams` uses `getContent("en")`** to enumerate slugs — safe while en=fr; revisit in Phase 4 if EN slugs ever diverge (they won't; slugs are locale-agnostic).
- **Phase 2.3 split:** the message _catalogs_ (`messages/{fr,en}.json`, 54 stable chrome keys) are created now, but **per-component string wiring is folded into Phase 3**. Rationale: Phase 3 already edits every section/page for real content, so wiring `t()` calls there means **one edit per component** instead of two. Page-specific headings/taglines are externalized **with their real French values in Phase 3**, not as throwaway English in 2.3.
- Static `export const metadata` (Bellevoire) still present on `contact`/`gallery`/`services` pages — left for Phase 3/5 localization (converted to `generateMetadata`).
- Type move: `HousingDetail`/`ActivityDetail`/`SiteContent` now live in `src/content/types.ts`; `src/lib/utils.ts` (the `cn` helper) stays put.

### After Phase 3 (real FR content + rebrand)

- **Per-namespace message files.** Instead of one `messages/{fr,en}.json`, page/section copy lives in `messages/<locale>/<ns>.json` merged in `request.ts` (`NAMESPACES` list). This let ~18 wiring agents each own one file with zero conflicts. Parity test (`scripts/i18n-parity.mjs`) was upgraded to compare the base + every namespace pair.
- **Wiring fanned out via a Workflow** (one agent per component/page): each replaced hardcoded English with `t()`, wrote `fr/<ns>.json` + `en/<ns>.json` (FR + EN together), and did its structural fixes (logo, hrefs, image overrides). Agents also caught and re-themed extra Bellevoire/Paris strings I hadn't mapped. Two legal namespaces (`legalPagePrivacy`, `legalPageTerms`) had to be registered in `request.ts` after the fact.
- **Hero + home `page.tsx` + on-site section done by hand** (most layout-delicate). Giant fit-text "Bellevoire" wordmark → the real `logo-white.svg` (width-capped + scrim for legibility). On-site experiences reuse a generalized `ServicesSection({source,ns,ctaHref,ctaLabelKey})` rather than a new component.
- **Locale-safe Link sweep:** all 11 remaining `next/link` imports → `@/i18n/navigation` (the section components were losing locale on navigation). `notFound` stays on `next/navigation`.
- **Asset import:** logo (white + derived ink), 11 amenity icons, Goudy/tanMeringue fonts, and page photos from `main`; the 4 oversized originals (`patio.png` 35 MB, etc.) optimized with `sips` _before_ `git add` so git never saw them.
- **`/privatisation` page created** (was a live-site nav item, linked from nav/sitemap/on-site CTA).
- **Deferred/known:** the about-page "spotlight" abstract logo SVGs remain as decorative shapes (no real press logos exist — flagged); booking still a placeholder (OpenPro is a separate follow-up); the brand-font/`#D0C4B8` pass remains optional.

### After Phase 3.5 — humaniseur-fr (user request)

- Installed the `humaniseur-fr` skill (`~/.claude/skills/`) and ran it over all generated French (`content/fr.ts` + `messages/fr/*`). Removed the clear AI tells (« Plongez dans l'univers… escapade inoubliable », negative parallelism in Reserve, « prestations d'exception », false ranges « de X à Y, de A à B », em-dash incidental clauses, « au cœur de », Oxford comma) and aligned the EN where meaning shifted. **The owners' verbatim copy and legal facts were left untouched** (already human).

### After Phase 5+6 (SEO + verification)

- SEO: `src/app/sitemap.ts` (per-URL hreflang alternates across both locales) + `src/app/robots.ts` + `metadataBase`. Removed the layout's blanket `alternates.languages` (it pointed every page at home).
- **Verification evidence:** `npm run check` → 0 errors (2 acceptable warnings: pre-existing `.cmp` tooling + intentional `<img>` logo). `npm run test:i18n` → parity across base + namespaces. Production smoke test (14 routes incl. sitemap/robots) → all HTTP 200, zero `IntlError`/`MISSING_MESSAGE`, `<html lang>` correct per locale, real content present, no English-in-FR or FR-in-EN leakage. No user-facing "Bellevoire" residue (only internal provenance comments remain).
