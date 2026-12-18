import { joinMarkdownBlocks, toMarkdownUrl } from 'lpst-web-server/markdown';

import { localizedUrl } from '@/config/seo';
import { SITE_NAME, SITE_URL } from '@/config/site';
import {
  RESTAURANT_OPENING_HOURS,
  getActualitesMeta,
} from '@/content/editorial';
import {
  RESTAURANT_INTENT_SLUGS,
  getRestaurantIntentPage,
} from '@/content/intent-pages';
import { getMessages } from '@/i18n/catalog';
import type { Locale } from '@/i18n/routing';
import { getAllRestaurantMarkdownDocuments } from '@/lib/markdown';
import {
  RESTAURANT_CONTACT,
  RESTAURANT_SAME_AS_URLS,
  SISTER_LODGING_URL,
} from '@/lib/structured-data';

const CORE_ROUTES = [
  { key: 'home', path: '/' },
  { key: 'restaurant', path: '/restaurant' },
  { key: 'menu', path: '/menu' },
  { key: 'catering', path: '/catering' },
  { key: 'offer', path: '/offer' },
  { key: 'takeaway', path: '/takeaway' },
  { key: 'booking', path: '/booking' },
  { key: 'about', path: '/about' },
  { key: 'actualites', path: '/actualites' },
] as const;

const LEGAL_PATHS = new Set(['/cgv', '/mentions-legales']);

type CoreRouteKey = (typeof CORE_ROUTES)[number]['key'];

interface CoreRouteSummary {
  readonly description: string;
  readonly title: string;
}

const describeCoreRoute = (
  locale: Locale,
  key: CoreRouteKey
): CoreRouteSummary => {
  const m = getMessages(locale);
  const actualites = getActualitesMeta(locale);

  const byKey: Readonly<Record<CoreRouteKey, CoreRouteSummary>> = {
    about: {
      description: m.about.metaDescription,
      title: m.about.metaTitle,
    },
    actualites: {
      description: actualites.description,
      title: actualites.heading,
    },
    booking: {
      description: m.booking.meta.description,
      title: m.booking.meta.title,
    },
    catering: {
      description: m.catering.meta.description,
      title: m.catering.meta.title,
    },
    home: {
      description: m.meta.description,
      title: m.meta.title,
    },
    menu: {
      description: m.menu.meta.description,
      title: m.menu.meta.title,
    },
    offer: {
      description: m.offer.meta.description,
      title: m.offer.meta.title,
    },
    restaurant: {
      description: m.restaurant.meta.description,
      title: m.restaurant.meta.title,
    },
    takeaway: {
      description: m.takeaway.meta.description,
      title: m.takeaway.meta.title,
    },
  };

  return byKey[key];
};

/**
 * Formats a strict llmstxt.org file-list item: `- [Title](url): description`,
 * placing the `.md` companion pointer inside the description after `:`.
 */
const formatRouteLinkLine = (
  title: string,
  canonicalUrl: string,
  description: string
): string =>
  `- [${title}](${canonicalUrl}): ${description} ([Markdown](${toMarkdownUrl(canonicalUrl)}))`;

const formatOpeningHoursIso = () => {
  const wedSatSlots = RESTAURANT_OPENING_HOURS.flatMap((slot) =>
    slot.dayOfWeek.includes('Wednesday') ? [`${slot.opens}–${slot.closes}`] : []
  );
  const sunSlots = RESTAURANT_OPENING_HOURS.flatMap((slot) =>
    slot.dayOfWeek.includes('Sunday') ? [`${slot.opens}–${slot.closes}`] : []
  );

  return {
    sun: sunSlots.join(' & '),
    wedSat: wedSatSlots.join(' & '),
  };
};

/**
 * Generates the strict llmstxt.org-compliant `/llms.txt` index for
 * lepetitsaintthomas.com from single-source typed FR/EN content modules.
 *
 * Structure per https://llmstxt.org/:
 * 1. H1 title
 * 2. Blockquote summary
 * 3. Pre-H2 detail paragraphs & structured lists (no headings)
 * 4. H2 file-list sections containing strictly `- [Title](url): description`
 * 5. `## Optional` secondary links section
 */
export const renderLlmsTxt = (): string => {
  const fr = getMessages('fr');
  const en = getMessages('en');
  const enStayGuide = getRestaurantIntentPage(
    'en',
    'sejour-gastronomique-vendee'
  );
  const frStayGuide = getRestaurantIntentPage(
    'fr',
    'sejour-gastronomique-vendee'
  );
  const isoHours = formatOpeningHoursIso();

  const coffretKeys = ['saintThomas', 'maraichin', 'decouverte'] as const;
  const giftBoxLines = [
    ...coffretKeys.map((key) => {
      const frBox = fr.offer.coffrets[key];
      const enBox = en.offer.coffrets[key];
      const details = enBox.items
        .map((item) =>
          'detail' in item && item.detail
            ? `${item.title} (${item.detail})`
            : item.title
        )
        .join(', ');

      return `- **${frBox.name} — ${frBox.price}**: ${details}`;
    }),
    `- **${fr.offer.coffrets.surMesure.name}** (${en.offer.coffrets.surMesure.price}): ${en.offer.coffrets.surMesure.description}`,
  ];

  const frCoreLinks = CORE_ROUTES.map(({ key, path }) => {
    const info = describeCoreRoute('fr', key);

    return formatRouteLinkLine(
      info.title,
      localizedUrl('fr', path),
      info.description
    );
  });

  const enCoreLinks = CORE_ROUTES.map(({ key, path }) => {
    const info = describeCoreRoute('en', key);

    return formatRouteLinkLine(
      info.title,
      localizedUrl('en', path),
      info.description
    );
  });

  const frGuideLinks = RESTAURANT_INTENT_SLUGS.map((slug) => {
    const page = getRestaurantIntentPage('fr', slug);

    return formatRouteLinkLine(
      page.title,
      localizedUrl('fr', page.path),
      page.metaDescription
    );
  });

  const enGuideLinks = RESTAURANT_INTENT_SLUGS.map((slug) => {
    const page = getRestaurantIntentPage('en', slug);

    return formatRouteLinkLine(
      page.title,
      localizedUrl('en', page.path),
      page.metaDescription
    );
  });

  const sisterParagraphEn =
    enStayGuide.sections[0]?.paragraphs[1] ?? en.booking.stayCrossSell.body;
  const sisterParagraphFr =
    frStayGuide.sections[0]?.paragraphs[1] ?? fr.booking.stayCrossSell.body;

  return joinMarkdownBlocks([
    `# ${SITE_NAME}`,
    `> ${fr.meta.description}\n>\n> ${en.meta.description}\n>\n> Bilingual site: French (default at \`/\`) and English (\`/en\`). Full Markdown compendium: [${SITE_URL}/llms-full.txt](${SITE_URL}/llms-full.txt). Any page URL also serves clean Markdown via \`Accept: text/markdown\` or its \`.md\` companion route.`,
    [
      '**Identity, Distinctions, Hours & Contact**',
      '',
      `- **Name**: ${SITE_NAME}`,
      `- **Owners & Chefs**: David Bourmaud & Magali Bourmaud — since 2001.`,
      `- **Distinctions**: Selected in the **MICHELIN Guide** (*Sélection Guide Michelin* — not a Michelin-starred restaurant and not a Bib Gourmand) and certified **Maître Restaurateur** (100% fresh homemade cooking).`,
      `- **Address**: ${RESTAURANT_CONTACT.streetAddress}, ${RESTAURANT_CONTACT.postalCode} ${RESTAURANT_CONTACT.locality}, ${RESTAURANT_CONTACT.region}, France (${String(RESTAURANT_CONTACT.geo.latitude)}, ${String(RESTAURANT_CONTACT.geo.longitude)})`,
      `- **Phone**: ${RESTAURANT_CONTACT.phoneDisplay} (${RESTAURANT_CONTACT.phoneNational})`,
      `- **General Email**: ${RESTAURANT_CONTACT.email}`,
      `- **Bookings & Takeaway Email**: ${RESTAURANT_CONTACT.bookingsEmail}`,
      `- **Opening Hours (FR)**: ${fr.footer.hoursWedSat} : ${fr.footer.hoursWedSatTime} · ${fr.footer.hoursSun} : ${fr.footer.hoursSunTime}`,
      `- **Opening Hours (EN)**: ${en.footer.hoursWedSat}: ${isoHours.wedSat} (${en.footer.hoursWedSatTime}) · ${en.footer.hoursSun}: ${isoHours.sun} (${en.footer.hoursSunTime})`,
      `- **Dining Spaces**: ${fr.restaurant.rooms.room} / ${en.restaurant.rooms.room}, ${fr.restaurant.rooms.veranda} / ${en.restaurant.rooms.veranda}, ${fr.restaurant.rooms.terrace} / ${en.restaurant.rooms.terrace}`,
    ].join('\n'),
    [
      '**Seasonal Cuisine & Menu PDFs**',
      '',
      `- **Seasonal Menu**: ${en.restaurant.menu.paragraph} See the current seasonal menu PDF at [Menu](${localizedUrl('fr', '/menu')}) / [The Menu (EN)](${localizedUrl('en', '/menu')}).`,
      `- **Accepted Payments**: ${en.cgv.restaurant.paymentValue}`,
    ].join('\n'),
    [
      '**Gourmet Gift Boxes / Coffrets Cadeaux (valid 1 year)**',
      '',
      ...giftBoxLines,
    ].join('\n'),
    [
      '**Catering & Takeaway**',
      '',
      `- **Wedding Catering**: ${en.catering.wedding.p1}`,
      `- **Private & Corporate Catering**: ${en.catering.private.p1} ${en.catering.business.p1}`,
      `- **Takeaway Gourmet Dishes**: ${en.restaurant.takeaway.paragraph} See the current takeaway menu PDF at [Takeaway](${localizedUrl('fr', '/takeaway')}) / [Takeaway (EN)](${localizedUrl('en', '/takeaway')}).`,
    ].join('\n'),
    [
      '**Sister Property — Le Clos du Petit Saint Thomas (4★)**',
      '',
      `- **EN**: ${sisterParagraphEn}`,
      `- **FR**: ${sisterParagraphFr}`,
    ].join('\n'),
    ['## Pages principales (Français)', '', ...frCoreLinks].join('\n'),
    ['## Main Pages (English)', '', ...enCoreLinks].join('\n'),
    ['## Guides éditoriaux (Français)', '', ...frGuideLinks].join('\n'),
    ['## Editorial Guides (English)', '', ...enGuideLinks].join('\n'),
    [
      '## Sister Property',
      '',
      `- [Le Clos du Petit Saint Thomas (4★ — FR)](${SISTER_LODGING_URL}): ${fr.booking.stayCrossSell.body}`,
      `- [Le Clos du Petit Saint Thomas (4★ — EN)](https://leclosdupetitsaintthomas.com/en): ${en.booking.stayCrossSell.body}`,
    ].join('\n'),
    [
      '## Optional',
      '',
      `- [Full Markdown Compendium (FR + EN)](${SITE_URL}/llms-full.txt): Complete single-file Markdown export of every page, gift box, and guide.`,
      `- [Sitemap XML](${SITE_URL}/sitemap.xml): Canonical FR & EN URL index with hreflang alternates.`,
      formatRouteLinkLine(
        fr.cgv.metaTitle,
        localizedUrl('fr', '/cgv'),
        fr.cgv.metaDescription
      ),
      formatRouteLinkLine(
        en.cgv.metaTitle,
        localizedUrl('en', '/cgv'),
        en.cgv.metaDescription
      ),
      formatRouteLinkLine(
        fr.legalNotice.metaTitle,
        localizedUrl('fr', '/mentions-legales'),
        fr.legalNotice.metaDescription
      ),
      formatRouteLinkLine(
        en.legalNotice.metaTitle,
        localizedUrl('en', '/mentions-legales'),
        en.legalNotice.metaDescription
      ),
      ...RESTAURANT_SAME_AS_URLS.map((url) => {
        const host = new URL(url).hostname.replace(/^www\./u, '');

        return `- [${host}](${url}): Official external listing/profile.`;
      }),
    ].join('\n'),
  ]);
};

/**
 * Generates the complete build-time `/llms-full.txt` Markdown compendium
 * embedding every canonical FR & EN page generated from the same single-source
 * content modules.
 */
export const renderLlmsFullTxt = (): string => {
  const allDocs = getAllRestaurantMarkdownDocuments();
  const primaryDocs = allDocs.filter((doc) => {
    const pathname = new URL(doc.canonicalUrl).pathname.replace(
      /^\/en(?=\/|$)/u,
      ''
    );

    return !LEGAL_PATHS.has(pathname || '/');
  });
  const legalDocs = allDocs.filter((doc) => {
    const pathname = new URL(doc.canonicalUrl).pathname.replace(
      /^\/en(?=\/|$)/u,
      ''
    );

    return LEGAL_PATHS.has(pathname || '/');
  });

  const sections = [...primaryDocs, ...legalDocs].map(
    (doc) =>
      `================================================================================\nSOURCE: ${doc.canonicalUrl}\nMARKDOWN: ${doc.markdownUrl}\n================================================================================\n\n${doc.markdown.trim()}`
  );

  return joinMarkdownBlocks([
    renderLlmsTxt(),
    '## Complete Page Compendium (FR & EN)',
    ...sections,
  ]);
};
