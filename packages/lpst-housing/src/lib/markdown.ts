import {
  formatMarkdownFrontmatter,
  formatMarkdownTable,
  joinMarkdownBlocks,
  toMarkdownUrl,
} from 'lpst-web-server/markdown';
import type { MarkdownDocument } from 'lpst-web-server/markdown';

import { getContent } from '@/content';
import { getServicesMenuData } from '@/content/commercial';
import {
  HOUSING_SPOTLIGHT_REFERENCES,
  getActivitiesItinerariesMeta,
  getActualitesMeta,
} from '@/content/editorial';
import {
  HOUSING_INTENT_SLUGS,
  getHousingIntentPage,
} from '@/content/intent-pages';
import type {
  HousingIntentPageData,
  HousingIntentSlug,
} from '@/content/intent-pages';
import {
  ITINERARY_SLUGS,
  getItineraryPage,
  getItineraryTeasers,
} from '@/content/itinerary-guides';
import type { ItinerarySlug } from '@/content/itinerary-guides';
import { getMessages, splitAnchorTag } from '@/i18n/catalog';
import { routing } from '@/i18n/routing';
import type { Locale } from '@/i18n/routing';
import { SITE_BASE, SITE_NAME } from '@/lib/seo';
import { getHousingSitemapPaths } from '@/lib/sitemap';
import {
  GEO,
  HOUSING_FACTS,
  SISTER_RESTAURANT_URL,
  localeUrl,
} from '@/lib/structured-data';

const INTENT_SLUG_SET = new Set<string>(HOUSING_INTENT_SLUGS);
const ITINERARY_SLUG_SET = new Set<string>(ITINERARY_SLUGS);

const isIntentSlug = (value: string): value is HousingIntentSlug =>
  INTENT_SLUG_SET.has(value);

const isItinerarySlug = (value: string): value is ItinerarySlug =>
  ITINERARY_SLUG_SET.has(value);

interface NormalizedRoutePath {
  readonly locale: Locale;
  readonly routePath: string;
}

const normalizeRoutePath = (pathname: string): NormalizedRoutePath => {
  const collapsed = pathname.replaceAll(/\/{2,}/gu, '/');
  const trimmed =
    collapsed.length > 1 && collapsed.endsWith('/')
      ? collapsed.slice(0, -1)
      : collapsed;

  if (trimmed === '/en') {
    return { locale: 'en', routePath: '/' };
  }

  if (trimmed.startsWith('/en/')) {
    return { locale: 'en', routePath: trimmed.slice('/en'.length) };
  }

  return { locale: 'fr', routePath: trimmed === '' ? '/' : trimmed };
};

const formatContactFooter = (locale: Locale): string => {
  const c = getContent(locale);
  const heading =
    locale === 'en' ? '## Contact & Location' : '## Contact & accès';

  return [
    heading,
    '',
    `- **${locale === 'en' ? 'Address' : 'Adresse'}**: ${c.contact.address} (${String(GEO.latitude)}, ${String(GEO.longitude)})`,
    `- **${locale === 'en' ? 'Phone' : 'Téléphone'}**: ${c.contact.phone}`,
    `- **${locale === 'en' ? 'Email' : 'E-mail'}**: ${c.contact.email.toLowerCase()}`,
    `- **${locale === 'en' ? 'Check-in / Check-out' : 'Arrivée / Départ'}**: 15:00 / 10:00`,
    `- **${locale === 'en' ? 'Sister MICHELIN Guide restaurant' : 'Restaurant partenaire Guide Michelin'}**: [Le Petit Saint Thomas](${SISTER_RESTAURANT_URL})`,
  ].join('\n');
};

const formatFaqsBlock = (
  heading: string,
  faqs: readonly { readonly a: string; readonly q: string }[]
): string =>
  [`## ${heading}`, '', ...faqs.map((faq) => `### ${faq.q}\n\n${faq.a}`)].join(
    '\n\n'
  );

const buildDoc = ({
  body,
  description,
  locale,
  routePath,
  title,
}: {
  readonly body: string;
  readonly description: string;
  readonly locale: Locale;
  readonly routePath: string;
  readonly title: string;
}): MarkdownDocument => {
  const canonicalUrl = localeUrl(locale, routePath === '/' ? '' : routePath);
  const alternateLocale: Locale = locale === 'en' ? 'fr' : 'en';
  const alternateUrl = localeUrl(
    alternateLocale,
    routePath === '/' ? '' : routePath
  );
  const markdownUrl = toMarkdownUrl(canonicalUrl);

  const frontmatter = formatMarkdownFrontmatter([
    ['title', title],
    ['description', description],
    ['canonical', canonicalUrl],
    ['markdown', markdownUrl],
    ['language', locale],
    ['alternate_language', alternateLocale],
    ['alternate_url', alternateUrl],
    ['site', SITE_NAME],
    ['llms_index', `${SITE_BASE}/llms.txt`],
  ]);

  return {
    canonicalUrl,
    markdown: joinMarkdownBlocks([frontmatter, body]),
    markdownUrl,
    title,
  };
};

const renderHomeMarkdown = (locale: Locale): MarkdownDocument => {
  const c = getContent(locale);
  const m = getMessages(locale);
  const isEn = locale === 'en';

  const housingsBlock = c.housings
    .map(
      (h) => `### [${h.name}](${localeUrl(locale, h.href)})\n\n${h.description}`
    )
    .join('\n\n');

  const servicesBlock = c.services
    .map((s) => `- **${s.number} · ${s.title}**: ${s.description}`)
    .join('\n');

  const activitiesList = c.activities.map((a) => `- ${a.title}`).join('\n');

  const body = joinMarkdownBlocks([
    `# ${SITE_NAME}`,
    `> ${m.homePage.metaDescription}`,
    `## ${m.aboutSection.line1} ${m.aboutSection.line2} — ${m.aboutSection.line3}\n\n${m.aboutSection.body}`,
    `## ${m.hotelsSection.line1} ${m.hotelsSection.line2}\n\n${housingsBlock}`,
    `## ${m.servicesSection.line1} ${m.servicesSection.line2}\n\n${m.servicesSection.intro}\n\n${servicesBlock}\n\n- [${m.common.viewAllServices}](${localeUrl(locale, '/services')})`,
    `## ${m.activitiesSection.line1} ${m.activitiesSection.line2}\n\n${m.activitiesSection.paragraph}\n\n${activitiesList}\n\n- [${m.common.viewAllActivities}](${localeUrl(locale, '/activities')})`,
    [
      `## ${isEn ? 'Explore & Book' : 'Explorer & réserver'}`,
      '',
      `- [${m.bookPage.metaTitle}](${localeUrl(locale, '/book')})`,
      `- [${m.servicesPage.metaTitle}](${localeUrl(locale, '/services')})`,
      `- [${m.activitiesPage.metaTitle}](${localeUrl(locale, '/activities')})`,
      `- [${m.aboutPage.metaTitle}](${localeUrl(locale, '/about')})`,
      `- [${m.galleryPage.metaTitle}](${localeUrl(locale, '/gallery')})`,
      `- [${m.contactPage.metaTitle}](${localeUrl(locale, '/contact')})`,
      `- [${m.footer.news}](${localeUrl(locale, '/actualites')})`,
    ].join('\n'),
    formatContactFooter(locale),
  ]);

  return buildDoc({
    body,
    description: m.homePage.metaDescription,
    locale,
    routePath: '/',
    title: m.homePage.metaTitle,
  });
};

const renderHousingDetailMarkdown = (
  locale: Locale,
  slug: string
): MarkdownDocument | undefined => {
  const c = getContent(locale);

  if (!Object.hasOwn(c.housingDetails, slug)) {
    return undefined;
  }

  const hotel = c.housingDetails[slug];

  if (!hotel) {
    return undefined;
  }

  const m = getMessages(locale);
  const facts = HOUSING_FACTS.get(slug);
  const isEn = locale === 'en';

  let title = `${hotel.name} — ${SITE_NAME}`;

  if (hotel.name.includes(SITE_NAME)) {
    title = `${hotel.name} — ${hotel.tagline}`;
  } else if (isEn && facts) {
    title = `${hotel.name} (${String(facts.occupancy)} Guests) — ${SITE_NAME}`;
  }

  const specsBlock = facts
    ? [
        `## ${isEn ? 'Key Specifications' : 'Caractéristiques clés'}`,
        '',
        formatMarkdownTable(
          isEn ? ['Specification', 'Details'] : ['Caractéristique', 'Détails'],
          [
            [
              isEn ? 'Maximum capacity' : 'Capacité maximale',
              isEn
                ? `Up to ${String(facts.occupancy)} guests (${String(facts.bedrooms)} bedrooms, ${String(facts.bathrooms)} bathrooms, 4★)`
                : `Jusqu’à ${String(facts.occupancy)} personnes (${String(facts.bedrooms)} chambres, ${String(facts.bathrooms)} salles de bain, 4★)`,
            ],
          ]
        ),
      ].join('\n')
    : undefined;

  const roomsBlock = [
    `## ${m.housingDetail.spaces}`,
    '',
    hotel.intro,
    '',
    ...hotel.rooms.map(
      (room) => `- **${room.count} ${room.name}**: ${room.description}`
    ),
  ].join('\n');

  const featuresBlock = [
    `### ${hotel.roomFeaturesTitle}`,
    '',
    ...hotel.roomFeatures.map((feat) => `- ${feat}`),
  ].join('\n');

  const amenitiesBlock = [
    `### ${m.housingDetail.amenities}`,
    '',
    hotel.amenitiesSubtitle,
    '',
    ...hotel.amenities.map((a) => `- **${a.title}**: ${a.description}`),
  ].join('\n');

  const body = joinMarkdownBlocks([
    `# ${hotel.name}`,
    `> ${hotel.tagline} — ${hotel.description}`,
    specsBlock,
    roomsBlock,
    featuresBlock,
    amenitiesBlock,
    `## ${m.housingDetail.design} ${m.housingDetail.and} ${m.housingDetail.tone}\n\n${hotel.designToneSubtitle}`,
    `## ${hotel.locationHeading}\n\n${hotel.locationBody}`,
    `## ${hotel.storyHeading}\n\n${hotel.storyBody}`,
    formatContactFooter(locale),
  ]);

  return buildDoc({
    body,
    description: hotel.description,
    locale,
    routePath: `/hebergements/${slug}`,
    title,
  });
};

const renderServicesMarkdown = (locale: Locale): MarkdownDocument => {
  const c = getContent(locale);
  const m = getMessages(locale);
  const catalog = getServicesMenuData(locale);

  const overviewList = c.allServices
    .map((s) => `- **${s.number} · ${s.title}**: ${s.description}`)
    .join('\n');

  const categoryBlocks = catalog.categories.map((category) => {
    const groupBlocks = category.groups.map((group) => {
      const lines = [`#### ${group.title}`];

      if (group.subtitle) {
        lines.push('', `_${group.subtitle}_`);
      }

      lines.push('');

      for (const item of group.items) {
        const line = item.detail
          ? `- **${item.name}** — **${item.priceLabel}**: ${item.detail}`
          : `- **${item.name}** — **${item.priceLabel}**`;

        lines.push(line);
      }

      return lines.join('\n');
    });

    return [
      `### ${category.number} · ${category.title} (${category.provider})`,
      '',
      category.intro,
      '',
      ...groupBlocks,
      '',
      `_${category.contactNote}_`,
    ].join('\n');
  });

  const body = joinMarkdownBlocks([
    `# ${m.servicesPage.line1} ${m.servicesPage.line2} — ${SITE_NAME}`,
    `> ${m.servicesPage.tagline}`,
    `## ${m.servicesPage.sectionLine1} ${m.servicesPage.sectionLine2}\n\n${m.servicesPage.sectionTagline}\n\n${overviewList}`,
    `## ${catalog.heading}\n\n${catalog.intro}`,
    ...categoryBlocks,
    formatFaqsBlock(m.faq.heading, c.faqs),
    formatContactFooter(locale),
  ]);

  return buildDoc({
    body,
    description: m.servicesPage.metaDescription,
    locale,
    routePath: '/services',
    title: m.servicesPage.metaTitle,
  });
};

const formatBookingCapacity = (slug: string, isEn: boolean): string => {
  const facts = HOUSING_FACTS.get(slug);

  if (!facts) {
    return '';
  }

  return isEn
    ? ` — up to ${String(facts.occupancy)} guests (${String(facts.bedrooms)} br / ${String(facts.bathrooms)} ba)`
    : ` — jusqu’à ${String(facts.occupancy)} pers. (${String(facts.bedrooms)} ch. / ${String(facts.bathrooms)} SdB)`;
};

const renderBookMarkdown = (locale: Locale): MarkdownDocument => {
  const c = getContent(locale);
  const m = getMessages(locale);
  const isEn = locale === 'en';

  const accommodationsList = [
    `## ${isEn ? 'Accommodations' : 'Nos hébergements'}`,
    '',
    ...c.housings.map(
      (housing) =>
        `- [${housing.name}](${localeUrl(locale, `/hebergements/${housing.slug}`)})${formatBookingCapacity(housing.slug, isEn)}: ${housing.description}`
    ),
  ].join('\n');

  const body = joinMarkdownBlocks([
    `# ${m.bookPage.heading} — ${SITE_NAME}`,
    `> ${m.bookPage.intro}`,
    accommodationsList,
    `## ${m.bookPage.servicesHeading}\n\n${m.bookPage.servicesBody}\n\n- [${m.common.viewAllServices}](${localeUrl(locale, '/services')})`,
    `## ${m.bookPage.activitiesHeading}\n\n${m.bookPage.activitiesBody}\n\n- [${m.common.viewAllActivities}](${localeUrl(locale, '/activities')})`,
    formatFaqsBlock(m.faq.heading, c.faqs),
    formatContactFooter(locale),
  ]);

  return buildDoc({
    body,
    description: m.bookPage.metaDescription,
    locale,
    routePath: '/book',
    title: m.bookPage.metaTitle,
  });
};

const renderActivitiesMarkdown = (locale: Locale): MarkdownDocument => {
  const c = getContent(locale);
  const m = getMessages(locale);
  const itineraries = getItineraryTeasers(locale);
  const itinerariesMeta = getActivitiesItinerariesMeta(locale);

  const activitiesBlocks = c.allActivityDetails
    .map((a) => `### ${a.title}\n\n**${a.tagline}**\n\n${a.description}`)
    .join('\n\n');

  const itineraryLinks = itineraries
    .map(
      (guide) =>
        `- [${guide.title}](${localeUrl(locale, `/activities/${guide.slug}`)}) (${guide.distance}): ${guide.summary}`
    )
    .join('\n');

  const body = joinMarkdownBlocks([
    `# ${m.activitiesPage.line1} ${m.activitiesPage.line2} — ${SITE_NAME}`,
    `> ${m.activitiesPage.tagline}`,
    `## ${m.activitiesPage.heroLine1} ${m.activitiesPage.heroLine2}\n\n${m.activitiesPage.heroDescription}`,
    `## ${m.activitiesPage.sectionLine1} ${m.activitiesPage.sectionLine2}\n\n${activitiesBlocks}`,
    `## ${itinerariesMeta.heading}\n\n${itinerariesMeta.intro}\n\n${itineraryLinks}`,
    formatContactFooter(locale),
  ]);

  return buildDoc({
    body,
    description: m.activitiesPage.metaDescription,
    locale,
    routePath: '/activities',
    title: m.activitiesPage.metaTitle,
  });
};

const renderAboutMarkdown = (locale: Locale): MarkdownDocument => {
  const m = getMessages(locale);
  const a = m.aboutPage;
  const sisterUrl =
    locale === 'en'
      ? 'https://lepetitsaintthomas.com/en'
      : SISTER_RESTAURANT_URL;
  const historyP1Parts = splitAnchorTag(a.historyP1);
  const historyP1Text = historyP1Parts
    ? `${historyP1Parts.before}[${historyP1Parts.linkText}](${sisterUrl})${historyP1Parts.after}`
    : a.historyP1;

  const pressBlock = [
    `## ${a.spotlight}`,
    '',
    ...HOUSING_SPOTLIGHT_REFERENCES.map(
      (ref) => `- [${ref.name}](${ref.url}) (${ref.publisher})`
    ),
  ].join('\n');

  const body = joinMarkdownBlocks([
    `# ${a.line1} ${a.line2} — ${SITE_NAME}`,
    `> ${a.eyebrow} — ${a.tagline}`,
    `## ${a.ownersHeading}\n\n${a.bodyP1}\n\n${a.bodyP2}\n\n${a.bodyP3}`,
    pressBlock,
    `## ${a.historyHeading}\n\n${historyP1Text}\n\n${a.historyP2}\n\n${a.historyP3}`,
    formatContactFooter(locale),
  ]);

  return buildDoc({
    body,
    description: a.metaDescription,
    locale,
    routePath: '/about',
    title: a.metaTitle,
  });
};

const renderGalleryMarkdown = (locale: Locale): MarkdownDocument => {
  const c = getContent(locale);
  const m = getMessages(locale);

  const groups = c.galleryByHousing.map((group) => {
    const items = group.images.map((img) => `- ${img.alt} (\`${img.src}\`)`);

    return [`## ${group.axis} — ${group.label}`, '', ...items].join('\n');
  });

  const body = joinMarkdownBlocks([
    `# ${m.galleryPage.line1} ${m.galleryPage.line2} — ${SITE_NAME}`,
    `> ${m.galleryPage.tagline}`,
    ...groups,
    formatContactFooter(locale),
  ]);

  return buildDoc({
    body,
    description: m.galleryPage.metaDescription,
    locale,
    routePath: '/gallery',
    title: m.galleryPage.metaTitle,
  });
};

const renderContactMarkdown = (locale: Locale): MarkdownDocument => {
  const c = getContent(locale);
  const m = getMessages(locale);

  const body = joinMarkdownBlocks([
    `# ${m.contactPage.heading} — ${SITE_NAME}`,
    `> ${m.contactPage.tagline}`,
    m.contactPage.blurb,
    formatContactFooter(locale),
    formatFaqsBlock(m.faq.heading, c.faqs),
  ]);

  return buildDoc({
    body,
    description: m.contactPage.metaDescription,
    locale,
    routePath: '/contact',
    title: m.contactPage.metaTitle,
  });
};

const renderActualitesMarkdown = (locale: Locale): MarkdownDocument => {
  const isEn = locale === 'en';
  const { description, heading, heroTagline, seoTitle } =
    getActualitesMeta(locale);
  const houseGuides = HOUSING_INTENT_SLUGS.map((slug) =>
    getHousingIntentPage(locale, slug)
  );
  const itineraries = getItineraryTeasers(locale);

  const guideBlocks = houseGuides
    .map(
      (guide) =>
        `### [${guide.heroLine1} ${guide.heroLine2}](${localeUrl(locale, guide.path)})\n\n${guide.directAnswer}\n\n- Markdown: ${toMarkdownUrl(localeUrl(locale, guide.path))}`
    )
    .join('\n\n');

  const itineraryBlocks = itineraries
    .map(
      (guide) =>
        `- [${guide.title}](${localeUrl(locale, `/activities/${guide.slug}`)}) (${guide.distance}): ${guide.summary}`
    )
    .join('\n');

  const sisterActualitesUrl = isEn
    ? 'https://lepetitsaintthomas.com/en/actualites'
    : 'https://lepetitsaintthomas.com/actualites';

  const body = joinMarkdownBlocks([
    `# ${heading} — ${SITE_NAME}`,
    `> ${description}`,
    heroTagline,
    `## ${isEn ? 'House Guides' : 'Guides de séjour'}`,
    guideBlocks,
    `## ${isEn ? 'Vendée Weekend Itineraries' : 'Itinéraires week-end en Vendée'}\n\n${itineraryBlocks}`,
    `## ${isEn ? 'Sister Restaurant News' : 'Actualités du Petit Saint Thomas'}\n\n- [${isEn ? 'Le Petit Saint Thomas news' : 'Actualités du Petit Saint Thomas'}](${sisterActualitesUrl})`,
    formatContactFooter(locale),
  ]);

  return buildDoc({
    body,
    description,
    locale,
    routePath: '/actualites',
    title: seoTitle,
  });
};

const renderGuidePageMarkdown = (
  locale: Locale,
  page: HousingIntentPageData
): MarkdownDocument => {
  const tableMd = formatMarkdownTable(page.table.headers, page.table.rows);

  const sectionBlocks = page.sections.map((section) => {
    const parts: string[] = [`## ${section.heading}`, ...section.paragraphs];

    if (section.bullets && section.bullets.length > 0) {
      parts.push(section.bullets.map((bullet) => `- ${bullet}`).join('\n'));
    }

    return parts.join('\n\n');
  });

  const relatedBlock = [
    `## ${locale === 'en' ? 'Related Pages' : 'Pages associées'}`,
    '',
    ...page.relatedLinks.map(
      (rel) =>
        `- [${rel.title}](${localeUrl(locale, rel.href)}): ${rel.description}`
    ),
  ].join('\n');

  const body = joinMarkdownBlocks([
    `# ${page.heroLine1} ${page.heroLine2}`,
    `> ${page.eyebrow} — ${page.heroTagline}`,
    `## ${page.directAnswerLabel}\n\n${page.directAnswer}`,
    `## ${page.table.caption}\n\n${tableMd}`,
    ...sectionBlocks,
    `## ${page.sisterCallout.heading}\n\n${page.sisterCallout.body}\n\n- [${page.sisterCallout.ctaLabel}](${page.sisterCallout.href})`,
    formatFaqsBlock(page.faqHeading, page.faqs),
    relatedBlock,
    formatContactFooter(locale),
  ]);

  return buildDoc({
    body,
    description: page.metaDescription,
    locale,
    routePath: page.path,
    title: page.metaTitle,
  });
};

const renderLegalMarkdown = (
  locale: Locale,
  namespace: 'legalPageContrat' | 'legalPagePrivacy' | 'legalPageTerms',
  routePath: '/contrat' | '/privacy-policy' | '/terms-conditions'
): MarkdownDocument => {
  const m = getMessages(locale);
  const legal = m[namespace];
  const sectionBlocks = legal.sections.map((section) => {
    const blocks = section.blocks.map((block) => {
      if (
        block.kind === 'ul' &&
        'items' in block &&
        block.items !== undefined
      ) {
        return block.items.map((item) => `- ${item}`).join('\n');
      }

      if (
        block.kind === 'link' &&
        'href' in block &&
        block.href !== undefined &&
        'linkText' in block &&
        block.linkText !== undefined
      ) {
        const href = block.href.startsWith('http')
          ? block.href
          : localeUrl(locale, block.href);

        return 'text' in block && block.text
          ? `${block.text} [${block.linkText}](${href})`
          : `[${block.linkText}](${href})`;
      }

      return 'text' in block && block.text !== undefined ? block.text : '';
    });

    return [`## ${section.title}`, ...blocks].join('\n\n');
  });

  const body = joinMarkdownBlocks([
    `# ${legal.title} — ${SITE_NAME}`,
    `> ${m.legal.lastUpdate} ${legal.lastUpdateDate}`,
    legal.intro,
    ...sectionBlocks,
  ]);

  return buildDoc({
    body,
    description: legal.metaDescription,
    locale,
    routePath,
    title: legal.metaTitle,
  });
};

const housingMarkdownCache = new Map<string, MarkdownDocument>();

const renderHousingMarkdownRoute = (
  locale: Locale,
  routePath: string
): MarkdownDocument | undefined => {
  switch (routePath) {
    case '/': {
      return renderHomeMarkdown(locale);
    }

    case '/services': {
      return renderServicesMarkdown(locale);
    }

    case '/book': {
      return renderBookMarkdown(locale);
    }

    case '/activities': {
      return renderActivitiesMarkdown(locale);
    }

    case '/about': {
      return renderAboutMarkdown(locale);
    }

    case '/gallery': {
      return renderGalleryMarkdown(locale);
    }

    case '/contact': {
      return renderContactMarkdown(locale);
    }

    case '/actualites': {
      return renderActualitesMarkdown(locale);
    }

    case '/contrat': {
      return renderLegalMarkdown(locale, 'legalPageContrat', '/contrat');
    }

    case '/privacy-policy': {
      return renderLegalMarkdown(locale, 'legalPagePrivacy', '/privacy-policy');
    }

    case '/terms-conditions': {
      return renderLegalMarkdown(locale, 'legalPageTerms', '/terms-conditions');
    }

    default: {
      if (routePath.startsWith('/hebergements/')) {
        const slug = routePath.slice('/hebergements/'.length);

        return renderHousingDetailMarkdown(locale, slug);
      }

      if (routePath.startsWith('/activities/')) {
        const slug = routePath.slice('/activities/'.length);

        if (isItinerarySlug(slug)) {
          return renderGuidePageMarkdown(
            locale,
            getItineraryPage(locale, slug)
          );
        }

        return undefined;
      }

      const slug = routePath.startsWith('/') ? routePath.slice(1) : routePath;

      if (isIntentSlug(slug)) {
        return renderGuidePageMarkdown(
          locale,
          getHousingIntentPage(locale, slug)
        );
      }

      return undefined;
    }
  }
};

/**
 * Resolves any canonical indexable pathname on leclosdupetitsaintthomas.com
 * (FR or EN) to its clean, single-source Markdown document. Memoizes only
 * canonical route hits (bounded finite set; unknown 404 paths are never cached)
 * so HTML `Link` header resolution and `.md` requests stay O(1) on Workers CPU.
 */
export const resolveHousingMarkdown = (
  pathname: string
): MarkdownDocument | undefined => {
  const { locale, routePath } = normalizeRoutePath(pathname);
  const cacheKey = `${locale}:${routePath}`;
  const cached = housingMarkdownCache.get(cacheKey);

  if (cached !== undefined) {
    return cached;
  }

  const rendered = renderHousingMarkdownRoute(locale, routePath);

  if (rendered !== undefined) {
    housingMarkdownCache.set(cacheKey, rendered);
  }

  return rendered;
};

const localizedRoutePathname = (locale: Locale, routePath: string): string => {
  if (locale === routing.defaultLocale) {
    return routePath === '' ? '/' : routePath;
  }

  if (routePath === '') {
    return `/${locale}`;
  }

  return `/${locale}${routePath}`;
};

/** Returns all canonical FR & EN Markdown documents in deterministic sitemap order. */
export const getAllHousingMarkdownDocuments = (): readonly MarkdownDocument[] =>
  getHousingSitemapPaths().flatMap((routePath) =>
    routing.locales.flatMap((locale) => {
      const doc = resolveHousingMarkdown(
        localizedRoutePathname(locale, routePath)
      );

      return doc ? [doc] : [];
    })
  );
