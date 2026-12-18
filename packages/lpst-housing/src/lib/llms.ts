import { joinMarkdownBlocks, toMarkdownUrl } from 'lpst-web-server/markdown';

import { getContent } from '@/content';
import { getServicesMenuData } from '@/content/commercial';
import { getActualitesMeta } from '@/content/editorial';
import {
  HOUSING_INTENT_SLUGS,
  getHousingIntentPage,
} from '@/content/intent-pages';
import { ITINERARY_SLUGS, getItineraryPage } from '@/content/itinerary-guides';
import { getMessages } from '@/i18n/catalog';
import type { Locale } from '@/i18n/routing';
import { getAllHousingMarkdownDocuments } from '@/lib/markdown';
import { SITE_BASE, SITE_NAME } from '@/lib/seo';
import {
  GEO,
  HOUSING_FACTS,
  SISTER_RESTAURANT_URL,
  getEstateSameAs,
  localeUrl,
} from '@/lib/structured-data';

const LEGAL_PATHS = new Set([
  '/contrat',
  '/privacy-policy',
  '/terms-conditions',
]);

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

/** Normalizes English Euro labels into a single consistent suffix-euro format (e.g. `12 €/guest`, `40 €/session`, `120 €`). */
const formatLlmsPriceLabel = (enLabel: string): string =>
  enLabel
    .replace(
      /^(?<prefix>From )?€(?<amount>\d+(?:\.\d+)?) \/ (?<unit>[a-z]+)$/iu,
      '$<prefix>$<amount> €/$<unit>'
    )
    .replace(
      /^(?<prefix>From )?€(?<amount>\d+(?:\.\d+)?)$/iu,
      '$<prefix>$<amount> €'
    );

const buildCoreLinks = (locale: Locale): readonly string[] => {
  const c = getContent(locale);
  const m = getMessages(locale);
  const actualites = getActualitesMeta(locale);

  return [
    formatRouteLinkLine(
      m.homePage.metaTitle,
      localeUrl(locale),
      m.homePage.metaDescription
    ),
    ...Object.entries(c.housingDetails).map(([slug, detail]) =>
      formatRouteLinkLine(
        detail.name,
        localeUrl(locale, `/hebergements/${slug}`),
        detail.description
      )
    ),
    formatRouteLinkLine(
      m.servicesPage.metaTitle,
      localeUrl(locale, '/services'),
      m.servicesPage.metaDescription
    ),
    formatRouteLinkLine(
      m.bookPage.metaTitle,
      localeUrl(locale, '/book'),
      m.bookPage.metaDescription
    ),
    formatRouteLinkLine(
      m.activitiesPage.metaTitle,
      localeUrl(locale, '/activities'),
      m.activitiesPage.metaDescription
    ),
    formatRouteLinkLine(
      m.aboutPage.metaTitle,
      localeUrl(locale, '/about'),
      m.aboutPage.metaDescription
    ),
    formatRouteLinkLine(
      m.galleryPage.metaTitle,
      localeUrl(locale, '/gallery'),
      m.galleryPage.metaDescription
    ),
    formatRouteLinkLine(
      m.contactPage.metaTitle,
      localeUrl(locale, '/contact'),
      m.contactPage.metaDescription
    ),
    formatRouteLinkLine(
      actualites.heading,
      localeUrl(locale, '/actualites'),
      actualites.description
    ),
  ];
};

/**
 * Generates the strict llmstxt.org-compliant `/llms.txt` index for
 * leclosdupetitsaintthomas.com from single-source typed FR/EN content modules.
 *
 * Structure per https://llmstxt.org/:
 * 1. H1 title
 * 2. Blockquote summary
 * 3. Pre-H2 detail paragraphs & structured lists (no headings)
 * 4. H2 file-list sections containing strictly `- [Title](url): description`
 * 5. `## Optional` secondary links section
 */
export const renderLlmsTxt = (): string => {
  const frContent = getContent('fr');
  const enContent = getContent('en');
  const frMessages = getMessages('fr');
  const enMessages = getMessages('en');
  const enServices = getServicesMenuData('en');
  const enGroupGuide = getHousingIntentPage('en', 'grand-gite-groupe-vendee');

  const offerLines = enContent.housings.map((housing) => {
    const facts = HOUSING_FACTS.get(housing.slug);
    const url = localeUrl('fr', `/hebergements/${housing.slug}`);
    const capacity = facts
      ? `**up to ${String(facts.occupancy)} guests** (${String(facts.bedrooms)} bedrooms, ${String(facts.bathrooms)} bathrooms, 4★)`
      : '4★';

    return `- [${housing.name}](${url}): ${capacity} · ${housing.description}`;
  });

  const serviceHighlightLines = enServices.categories.map((enCat) => {
    const itemSummaries = enCat.groups.flatMap((group) =>
      group.items.map(
        (item) => `${item.name} (${formatLlmsPriceLabel(item.priceLabel)})`
      )
    );

    return `- **${enCat.title}** (${enCat.provider}): ${itemSummaries.join('; ')}.`;
  });

  const frGuideLinks = [
    ...HOUSING_INTENT_SLUGS.map((slug) => {
      const page = getHousingIntentPage('fr', slug);

      return formatRouteLinkLine(
        `${page.heroLine1} ${page.heroLine2}`,
        localeUrl('fr', page.path),
        page.metaDescription
      );
    }),
    ...ITINERARY_SLUGS.map((slug) => {
      const guide = getItineraryPage('fr', slug);

      return formatRouteLinkLine(
        `${guide.heroLine1} ${guide.heroLine2}`,
        localeUrl('fr', guide.path),
        guide.metaDescription
      );
    }),
  ];

  const enGuideLinks = [
    ...HOUSING_INTENT_SLUGS.map((slug) => {
      const page = getHousingIntentPage('en', slug);

      return formatRouteLinkLine(
        `${page.heroLine1} ${page.heroLine2}`,
        localeUrl('en', page.path),
        page.metaDescription
      );
    }),
    ...ITINERARY_SLUGS.map((slug) => {
      const guide = getItineraryPage('en', slug);

      return formatRouteLinkLine(
        `${guide.heroLine1} ${guide.heroLine2}`,
        localeUrl('en', guide.path),
        guide.metaDescription
      );
    }),
  ];

  return joinMarkdownBlocks([
    `# ${SITE_NAME}`,
    `> ${frMessages.homePage.metaDescription}\n>\n> ${enMessages.homePage.metaDescription}\n>\n> Bilingual site: French (default at \`/\`) and English (\`/en\`). Full Markdown compendium: [${SITE_BASE}/llms-full.txt](${SITE_BASE}/llms-full.txt). Any page URL also serves clean Markdown via \`Accept: text/markdown\` or its \`.md\` companion route.`,
    [
      '**Exact Capacities, Property Facts & Contact**',
      '',
      `- **Summary**: ${enGroupGuide.directAnswer}`,
      `- **Address**: ${frContent.contact.address} (${String(GEO.latitude)}, ${String(GEO.longitude)})`,
      `- **Phone**: ${enContent.contact.phoneHref.replace('tel:', '')} (${enContent.contact.phone})`,
      `- **Email**: ${enContent.contact.email.toLowerCase()}`,
      `- **Owners**: David & Magali Bourmaud (${enMessages.aboutPage.eyebrow}), chefs/restaurateurs of sister MICHELIN Guide-selected restaurant [Le Petit Saint Thomas](${SISTER_RESTAURANT_URL}).`,
      `- **Direct Booking (EN)**: ${enMessages.bookPage.intro} ([Book](${localeUrl('en', '/book')}))`,
      `- **Réservation directe (FR)**: ${frMessages.bookPage.intro} ([Réserver](${localeUrl('fr', '/book')}))`,
    ].join('\n'),
    ['**Accommodations (7 / 12 / 19 guests)**', '', ...offerLines].join('\n'),
    [
      '**On-Site Catering, Cellar & Wellness Services**',
      '',
      enServices.intro,
      '',
      ...serviceHighlightLines,
    ].join('\n'),
    [
      '**Practical Stay Rules & FAQ Summary**',
      '',
      ...enContent.faqs.map((item) => `- **${item.q}**: ${item.a}`),
      '',
      `- **FR Summary**: ${frContent.faqs.map((item) => `${item.q} ${item.a}`).join(' ')}`,
    ].join('\n'),
    ['## Pages principales (Français)', '', ...buildCoreLinks('fr')].join('\n'),
    ['## Main Pages (English)', '', ...buildCoreLinks('en')].join('\n'),
    ['## Guides & itinéraires (Français)', '', ...frGuideLinks].join('\n'),
    ['## Stay Guides & Itineraries (English)', '', ...enGuideLinks].join('\n'),
    [
      '## Sister Restaurant',
      '',
      `- [Le Petit Saint Thomas (FR)](${SISTER_RESTAURANT_URL}): ${frMessages.bookPage.synergyBody}`,
      `- [Le Petit Saint Thomas (EN)](https://lepetitsaintthomas.com/en): ${enMessages.bookPage.synergyBody}`,
    ].join('\n'),
    [
      '## Optional',
      '',
      `- [Full Markdown Compendium (FR + EN)](${SITE_BASE}/llms-full.txt): Complete single-file Markdown export of every accommodation, service menu, rate rule, FAQ, stay guide, and Vendée itinerary.`,
      `- [Sitemap XML](${SITE_BASE}/sitemap.xml): Canonical FR & EN URL index with hreflang alternates.`,
      formatRouteLinkLine(
        frMessages.legalPageContrat.metaTitle,
        localeUrl('fr', '/contrat'),
        frMessages.legalPageContrat.metaDescription
      ),
      formatRouteLinkLine(
        enMessages.legalPageContrat.metaTitle,
        localeUrl('en', '/contrat'),
        enMessages.legalPageContrat.metaDescription
      ),
      formatRouteLinkLine(
        frMessages.legalPageTerms.metaTitle,
        localeUrl('fr', '/terms-conditions'),
        frMessages.legalPageTerms.metaDescription
      ),
      formatRouteLinkLine(
        enMessages.legalPageTerms.metaTitle,
        localeUrl('en', '/terms-conditions'),
        enMessages.legalPageTerms.metaDescription
      ),
      formatRouteLinkLine(
        frMessages.legalPagePrivacy.metaTitle,
        localeUrl('fr', '/privacy-policy'),
        frMessages.legalPagePrivacy.metaDescription
      ),
      formatRouteLinkLine(
        enMessages.legalPagePrivacy.metaTitle,
        localeUrl('en', '/privacy-policy'),
        enMessages.legalPagePrivacy.metaDescription
      ),
      ...getEstateSameAs('fr').map((url) => {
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
  const allDocs = getAllHousingMarkdownDocuments();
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
