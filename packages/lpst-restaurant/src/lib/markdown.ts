import {
  formatMarkdownFrontmatter,
  formatMarkdownTable,
  joinMarkdownBlocks,
  toMarkdownUrl,
} from 'lpst-web-server/markdown';
import type { MarkdownDocument } from 'lpst-web-server/markdown';

import { localizedUrl } from '@/config/seo';
import { SITE_NAME, SITE_URL } from '@/config/site';
import { getActualitesMeta } from '@/content/editorial';
import {
  RESTAURANT_INTENT_SLUGS,
  getRestaurantIntentPage,
} from '@/content/intent-pages';
import type { RestaurantIntentSlug } from '@/content/intent-pages';
import { getMessages } from '@/i18n/catalog';
import { routing } from '@/i18n/routing';
import type { Locale } from '@/i18n/routing';
import { RESTAURANT_SITEMAP_ROUTES } from '@/lib/sitemap';
import {
  RESTAURANT_CONTACT,
  RESTAURANT_PRESS_REFERENCES,
  SISTER_LODGING_URL,
} from '@/lib/structured-data';

const INTENT_SLUG_SET = new Set<string>(RESTAURANT_INTENT_SLUGS);

const isIntentSlug = (value: string): value is RestaurantIntentSlug =>
  INTENT_SLUG_SET.has(value);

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
  const m = getMessages(locale);
  const heading =
    locale === 'en' ? '## Contact & Hours' : '## Contact & horaires';
  const sisterUrl =
    locale === 'en'
      ? 'https://leclosdupetitsaintthomas.com/en'
      : SISTER_LODGING_URL;

  return [
    heading,
    '',
    `- **${m.footer.findUs}**: ${m.footer.addressLine1}, ${m.footer.addressLine2}, Vendée, France`,
    `- **${locale === 'en' ? 'Phone' : 'Téléphone'}**: ${RESTAURANT_CONTACT.phoneDisplay}`,
    `- **${locale === 'en' ? 'General email' : 'E-mail général'}**: ${RESTAURANT_CONTACT.email}`,
    `- **${locale === 'en' ? 'Bookings & takeaway' : 'Réservations & plats à emporter'}**: ${RESTAURANT_CONTACT.bookingsEmail}`,
    `- **${m.footer.hoursWedSat}**: ${m.footer.hoursWedSatTime}`,
    `- **${m.footer.hoursSun}**: ${m.footer.hoursSunTime}`,
    `- **${locale === 'en' ? 'Sister 4★ lodging' : 'Hébergement partenaire 4★'}**: [Le Clos du Petit Saint Thomas](${sisterUrl})`,
  ].join('\n');
};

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
  const canonicalUrl = localizedUrl(locale, routePath);
  const alternateLocale: Locale = locale === 'en' ? 'fr' : 'en';
  const alternateUrl = localizedUrl(alternateLocale, routePath);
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
    ['llms_index', `${SITE_URL}/llms.txt`],
  ]);

  return {
    canonicalUrl,
    markdown: joinMarkdownBlocks([frontmatter, body]),
    markdownUrl,
    title,
  };
};

const renderHomeMarkdown = (locale: Locale): MarkdownDocument => {
  const m = getMessages(locale);
  const sisterUrl =
    locale === 'en'
      ? 'https://leclosdupetitsaintthomas.com/en'
      : SISTER_LODGING_URL;

  const body = joinMarkdownBlocks([
    `# ${SITE_NAME}`,
    `> ${m.home.hero.eyebrow} — ${m.meta.description}`,
    `## ${m.home.rows.restaurant.title}\n\n${m.home.rows.restaurant.p1}\n\n${m.home.rows.restaurant.p2}`,
    `## ${m.home.rows.catering.title}\n\n${m.home.rows.catering.p1}`,
    `## ${m.booking.restaurant.title}\n\n${m.booking.restaurant.subtitle}\n\n${m.booking.stayCrossSell.body} — [${m.booking.stayCrossSell.guideCta}](${localizedUrl(locale, '/sejour-gastronomique-vendee')}) · [${m.booking.stayCrossSell.closCta}](${sisterUrl})`,
    [
      `## ${locale === 'en' ? 'Explore' : 'Explorer'}`,
      '',
      `- [${m.home.cards.restaurant}](${localizedUrl(locale, '/restaurant')})`,
      `- [${m.nav.menu}](${localizedUrl(locale, '/menu')})`,
      `- [${m.home.cards.catering}](${localizedUrl(locale, '/catering')})`,
      `- [${m.nav.offer}](${localizedUrl(locale, '/offer')})`,
      `- [${m.takeaway.meta.title}](${localizedUrl(locale, '/takeaway')})`,
      `- [${m.nav.bookTable}](${localizedUrl(locale, '/booking')})`,
      `- [${m.nav.about}](${localizedUrl(locale, '/about')})`,
      `- [${m.footer.news}](${localizedUrl(locale, '/actualites')})`,
      `- [${m.home.cards.housing} — Le Clos du Petit Saint Thomas](${sisterUrl})`,
    ].join('\n'),
    formatContactFooter(locale),
  ]);

  return buildDoc({
    body,
    description: m.meta.description,
    locale,
    routePath: '/',
    title: m.meta.title,
  });
};

const renderRestaurantMarkdown = (locale: Locale): MarkdownDocument => {
  const m = getMessages(locale);
  const r = m.restaurant;

  const body = joinMarkdownBlocks([
    `# ${r.hero.title} — ${SITE_NAME}`,
    `> ${r.meta.description}`,
    [
      `## ${locale === 'en' ? 'Dining Spaces' : 'Nos espaces'}`,
      '',
      `- ${r.rooms.room}`,
      `- ${r.rooms.veranda}`,
      `- ${r.rooms.terrace}`,
    ].join('\n'),
    `## ${r.privatise.title}\n\n${r.privatise.paragraph}`,
    `## ${r.menu.title}\n\n${r.menu.paragraph}\n\n- [${m.common.viewMenu}](${localizedUrl(locale, '/menu')})`,
    `## ${r.gift.title}\n\n${r.gift.paragraph}\n\n- [${m.common.offerExperience}](${localizedUrl(locale, '/offer')})`,
    `## ${r.takeaway.title}\n\n${r.takeaway.paragraph}\n\n- [${r.takeaway.cta}](${localizedUrl(locale, '/takeaway')})`,
    [
      `## ${locale === 'en' ? 'Guest Reviews' : 'Avis clients'}`,
      '',
      `- "${r.reviews.review1}" — S. Guenot`,
      `- "${r.reviews.review2}" — A. Hivert`,
      `- "${r.reviews.review3}" — C. Gibier`,
    ].join('\n'),
    formatContactFooter(locale),
  ]);

  return buildDoc({
    body,
    description: r.meta.description,
    locale,
    routePath: '/restaurant',
    title: `${r.meta.title} — ${SITE_NAME}`,
  });
};

const renderMenuMarkdown = (locale: Locale): MarkdownDocument => {
  const m = getMessages(locale);

  const body = joinMarkdownBlocks([
    `# ${m.menu.section.title} — ${SITE_NAME}`,
    `> ${m.menu.meta.description}`,
    m.restaurant.menu.paragraph,
    [
      `## ${m.menu.section.selectMenu}`,
      '',
      `- **${m.menu.section.tabMenuLine1}** (${m.menu.section.tabMenuLine2}): [${m.common.viewMenu}](${localizedUrl(locale, '/menu')})`,
      `- **${m.menu.section.tabTakeawayLine1}** (${m.menu.section.tabTakeawayLine2}): [${m.restaurant.takeaway.cta}](${localizedUrl(locale, '/takeaway')})`,
    ].join('\n'),
    formatContactFooter(locale),
  ]);

  return buildDoc({
    body,
    description: m.menu.meta.description,
    locale,
    routePath: '/menu',
    title: `${m.menu.meta.title} — ${SITE_NAME}`,
  });
};

const renderCateringMarkdown = (locale: Locale): MarkdownDocument => {
  const m = getMessages(locale);
  const c = m.catering;

  const body = joinMarkdownBlocks([
    `# ${c.hero.title} — ${SITE_NAME}`,
    `> ${c.hero.eyebrow} — ${c.meta.description}`,
    `## ${c.wedding.title}\n\n${c.wedding.p1}`,
    `## ${c.private.title}\n\n${c.private.p1}`,
    `## ${c.business.title}\n\n${c.business.p1}`,
    [
      `## ${c.takeaway.title}`,
      '',
      c.takeaway.p1,
      '',
      `${c.takeaway.onlyBooking} ${c.takeaway.byPhone} ${RESTAURANT_CONTACT.phoneNational} ${c.takeaway.byMail} ${RESTAURANT_CONTACT.bookingsEmail}.`,
      '',
      `- [${c.takeaway.cta}](${localizedUrl(locale, '/takeaway')})`,
    ].join('\n'),
    [
      `## ${locale === 'en' ? 'Client Reviews' : 'Avis clients'}`,
      '',
      `- "${c.reviews.r1}" — Clothilde & Denis`,
      `- "${c.reviews.r2}" — Gwendoline Rondeau, wedding planneur agence So’Happy Events`,
      `- "${c.reviews.r3}" — Aurore & Yohann`,
    ].join('\n'),
    formatContactFooter(locale),
  ]);

  return buildDoc({
    body,
    description: c.meta.description,
    locale,
    routePath: '/catering',
    title: `${c.meta.title} — ${SITE_NAME}`,
  });
};

const renderOfferMarkdown = (locale: Locale): MarkdownDocument => {
  const m = getMessages(locale);
  const o = m.offer;
  const fixedKeys = ['saintThomas', 'maraichin', 'decouverte'] as const;

  const boxBlocks = fixedKeys.map((key) => {
    const box = o.coffrets[key];
    const items = box.items.map((item) =>
      'detail' in item && item.detail
        ? `- ${item.title} (${item.detail})`
        : `- ${item.title}`
    );

    return [`### ${box.name} — ${box.price}`, '', ...items].join('\n');
  });

  const bespokeBlock = [
    `### ${o.coffrets.surMesure.name} — ${o.coffrets.surMesure.price}`,
    '',
    o.coffrets.surMesure.description,
  ].join('\n');

  const body = joinMarkdownBlocks([
    `# ${o.header.title} — ${SITE_NAME}`,
    `> ${o.header.p1}`,
    [
      `## ${o.escapade.title}`,
      '',
      o.escapade.intro,
      '',
      `1. ${o.escapade.step1}`,
      `2. ${o.escapade.step2}`,
      `3. ${o.escapade.step3}`,
      '',
      `_${o.escapade.note}_`,
    ].join('\n'),
    `## ${locale === 'en' ? 'Gift Boxes' : 'Nos coffrets cadeaux'}`,
    ...boxBlocks,
    bespokeBlock,
    formatContactFooter(locale),
  ]);

  return buildDoc({
    body,
    description: o.meta.description,
    locale,
    routePath: '/offer',
    title: `${o.meta.title} — ${SITE_NAME}`,
  });
};

const renderTakeawayMarkdown = (locale: Locale): MarkdownDocument => {
  const m = getMessages(locale);

  const body = joinMarkdownBlocks([
    `# ${m.takeaway.header.title} — ${SITE_NAME}`,
    `> ${m.takeaway.header.intro}`,
    m.restaurant.takeaway.paragraph,
    `${m.catering.takeaway.onlyBooking} ${m.catering.takeaway.byPhone} ${RESTAURANT_CONTACT.phoneNational} ${m.catering.takeaway.byMail} ${RESTAURANT_CONTACT.bookingsEmail}.`,
    formatContactFooter(locale),
  ]);

  return buildDoc({
    body,
    description: m.takeaway.meta.description,
    locale,
    routePath: '/takeaway',
    title: `${m.takeaway.meta.title} — ${SITE_NAME}`,
  });
};

const renderBookingMarkdown = (locale: Locale): MarkdownDocument => {
  const m = getMessages(locale);
  const b = m.booking;
  const sisterBookUrl =
    locale === 'en'
      ? 'https://leclosdupetitsaintthomas.com/en/book'
      : 'https://leclosdupetitsaintthomas.com/book';

  const body = joinMarkdownBlocks([
    `# ${b.section.title} — ${SITE_NAME}`,
    `> ${b.meta.description}`,
    `## ${b.restaurant.title}\n\n${b.restaurant.subtitle}`,
    `## ${b.catering.title}\n\n${b.catering.subtitle}`,
    `${b.section.footnotePre} ${RESTAURANT_CONTACT.phoneNational} ${b.section.footnoteMid} ${RESTAURANT_CONTACT.bookingsEmail}.`,
    `## ${b.stayCrossSell.title}\n\n${b.stayCrossSell.body}\n\n- [${b.stayCrossSell.guideCta}](${localizedUrl(locale, '/sejour-gastronomique-vendee')})\n- [${b.stayCrossSell.closCta}](${sisterBookUrl})`,
    formatContactFooter(locale),
  ]);

  return buildDoc({
    body,
    description: b.meta.description,
    locale,
    routePath: '/booking',
    title: `${b.meta.title} — ${SITE_NAME}`,
  });
};

const renderAboutMarkdown = (locale: Locale): MarkdownDocument => {
  const m = getMessages(locale);
  const a = m.about;

  const pressList = RESTAURANT_PRESS_REFERENCES.map(
    (ref) => `- [${ref.name}](${ref.url}) (${ref.publisher})`
  ).join('\n');

  const body = joinMarkdownBlocks([
    `# ${a.hero.title} — ${SITE_NAME}`,
    `> ${a.metaDescription}`,
    `## ${a.founders.title}\n\n${a.founders.bio}`,
    `## ${a.commitments.title}\n\n**${a.commitments.leadLabel}** ${a.commitments.leadValue}\n\n${a.commitments.p1}\n\n${a.commitments.p2}`,
    `## ${a.press.title}\n\n${pressList}`,
    formatContactFooter(locale),
  ]);

  return buildDoc({
    body,
    description: a.metaDescription,
    locale,
    routePath: '/about',
    title: `${a.metaTitle} — ${SITE_NAME}`,
  });
};

const renderActualitesMarkdown = (locale: Locale): MarkdownDocument => {
  const isEn = locale === 'en';
  const { description, heading, seoTitle } = getActualitesMeta(locale);
  const guides = RESTAURANT_INTENT_SLUGS.map((slug) =>
    getRestaurantIntentPage(locale, slug)
  );
  const title = `${seoTitle} — ${SITE_NAME}`;

  const guideItems = guides
    .map(
      (guide) =>
        `### [${guide.title}](${localizedUrl(locale, guide.path)})\n\n${guide.directAnswer}\n\n- Markdown: ${toMarkdownUrl(localizedUrl(locale, guide.path))}`
    )
    .join('\n\n');

  const sisterActualitesUrl = isEn
    ? 'https://leclosdupetitsaintthomas.com/en/actualites'
    : 'https://leclosdupetitsaintthomas.com/actualites';

  const body = joinMarkdownBlocks([
    `# ${heading} — ${SITE_NAME}`,
    `> ${description}`,
    `## ${isEn ? 'Editorial Guides' : 'Nos guides'}`,
    guideItems,
    `## ${isEn ? 'Sister Property Guides' : 'Guides du Clos du Petit Saint Thomas'}\n\n- [${isEn ? 'Explore Le Clos guides' : 'Découvrir les guides du Clos'}](${sisterActualitesUrl})`,
    formatContactFooter(locale),
  ]);

  return buildDoc({
    body,
    description,
    locale,
    routePath: '/actualites',
    title,
  });
};

const renderIntentGuideMarkdown = (
  locale: Locale,
  slug: RestaurantIntentSlug
): MarkdownDocument => {
  const page = getRestaurantIntentPage(locale, slug);
  const tableMd = formatMarkdownTable(page.table.headers, page.table.rows);

  const sectionBlocks = page.sections.map((section) => {
    const parts: string[] = [`## ${section.heading}`, ...section.paragraphs];

    if (section.bullets && section.bullets.length > 0) {
      parts.push(section.bullets.map((bullet) => `- ${bullet}`).join('\n'));
    }

    return parts.join('\n\n');
  });

  const faqBlocks = page.faqs
    .map((faq) => `### ${faq.q}\n\n${faq.a}`)
    .join('\n\n');

  const relatedBlock = [
    `## ${locale === 'en' ? 'Related Pages' : 'Pages associées'}`,
    '',
    ...page.relatedLinks.map(
      (rel) =>
        `- [${rel.title}](${localizedUrl(locale, rel.href)}): ${rel.description}`
    ),
  ].join('\n');

  const body = joinMarkdownBlocks([
    `# ${page.title}`,
    `> ${page.eyebrow}`,
    `## ${page.directAnswerLabel}\n\n${page.directAnswer}`,
    `## ${page.table.caption}\n\n${tableMd}`,
    ...sectionBlocks,
    `## ${page.sisterCallout.heading}\n\n${page.sisterCallout.body}\n\n- [${page.sisterCallout.ctaLabel}](${page.sisterCallout.href})`,
    `## ${page.faqHeading}\n\n${faqBlocks}`,
    relatedBlock,
    `## ${page.ctaHeading}\n\n${page.ctaBody}`,
    formatContactFooter(locale),
  ]);

  return buildDoc({
    body,
    description: page.metaDescription,
    locale,
    routePath: page.path,
    title: `${page.metaTitle} — ${SITE_NAME}`,
  });
};

const renderCgvMarkdown = (locale: Locale): MarkdownDocument => {
  const m = getMessages(locale).cgv;

  const body = joinMarkdownBlocks([
    `# ${m.title} — ${SITE_NAME}`,
    `> ${m.metaDescription}`,
    `## ${m.restaurant.title}\n\n${m.restaurant.p1}\n\n**${m.restaurant.paymentLabel}** ${m.restaurant.paymentValue}`,
    `## ${m.catering.title}\n\n${m.catering.p1}`,
    `## ${m.disputes.title}\n\n${m.disputes.p1Before}[${m.disputes.linkLabel}](https://ec.europa.eu/consumers/odr/main/index.cfm?event=main.home2.show&lng=${locale === 'en' ? 'EN' : 'FR'})${m.disputes.p1After}`,
  ]);

  return buildDoc({
    body,
    description: m.metaDescription,
    locale,
    routePath: '/cgv',
    title: `${m.metaTitle} — ${SITE_NAME}`,
  });
};

const renderMentionsLegalesMarkdown = (locale: Locale): MarkdownDocument => {
  const m = getMessages(locale).legalNotice;

  const body = joinMarkdownBlocks([
    `# ${m.title} — ${SITE_NAME}`,
    `> ${m.metaDescription}`,
    `## ${m.publisher.title}\n\n${m.publisher.p1Before}${m.publisher.phone}${m.publisher.p1Mid}${m.data.controllerEmail}${m.publisher.p1After}`,
    [
      `## ${m.hosting.title}`,
      '',
      `${m.hosting.p1Line1} · ${m.hosting.p1Line2} · ${m.hosting.p1Line3} · ${m.hosting.p1Line4}`,
      '',
      `${m.hosting.p2Line1} · ${m.hosting.p2Line2} · ${m.hosting.p2Line3} · ${m.hosting.p2Line4}`,
    ].join('\n'),
    `## ${m.license.title}\n\n${m.license.p1}`,
    [
      `## ${m.data.title}`,
      '',
      `**${m.data.controllerLabel}**${m.data.controllerBefore}${m.data.controllerEmail}${m.data.controllerAfter}`,
      '',
      m.data.purpose,
      '',
      m.data.legalBasis,
      '',
      m.data.collectedIntro,
      ...m.data.collectedItems.map((item) => `- ${item}`),
      '',
      `${m.data.consentBefore}**${m.data.consentBold}**${m.data.consentMid}**${m.data.consentBoldEnd}**`,
      '',
      `${m.data.legalObligationBefore}**${m.data.legalObligationBold}**`,
      '',
      m.data.mandatory,
      '',
      m.data.access,
      '',
      m.data.rights,
      '',
      m.data.portability,
      '',
      m.data.erasureIntro,
      ...m.data.erasureItems.map((item) => `- ${item}`),
      '',
      m.data.limitation,
      '',
      m.data.retention,
      '',
      `${m.data.cnilBefore}${m.data.cnilPhone}${m.data.cnilMid}[${m.data.cnilLink}](https://www.cnil.fr)${m.data.cnilAfter}`,
    ].join('\n'),
    [
      `## ${m.credits.title}`,
      '',
      m.credits.intro,
      '',
      ...m.credits.items.map((item) => `- ${item}`),
    ].join('\n'),
  ]);

  return buildDoc({
    body,
    description: m.metaDescription,
    locale,
    routePath: '/mentions-legales',
    title: `${m.metaTitle} — ${SITE_NAME}`,
  });
};

const restaurantMarkdownCache = new Map<string, MarkdownDocument>();

const renderRestaurantMarkdownRoute = (
  locale: Locale,
  routePath: string
): MarkdownDocument | undefined => {
  switch (routePath) {
    case '/': {
      return renderHomeMarkdown(locale);
    }

    case '/restaurant': {
      return renderRestaurantMarkdown(locale);
    }

    case '/menu': {
      return renderMenuMarkdown(locale);
    }

    case '/catering': {
      return renderCateringMarkdown(locale);
    }

    case '/offer': {
      return renderOfferMarkdown(locale);
    }

    case '/takeaway': {
      return renderTakeawayMarkdown(locale);
    }

    case '/booking': {
      return renderBookingMarkdown(locale);
    }

    case '/about': {
      return renderAboutMarkdown(locale);
    }

    case '/actualites': {
      return renderActualitesMarkdown(locale);
    }

    case '/cgv': {
      return renderCgvMarkdown(locale);
    }

    case '/mentions-legales': {
      return renderMentionsLegalesMarkdown(locale);
    }

    default: {
      const slug = routePath.startsWith('/') ? routePath.slice(1) : routePath;

      if (isIntentSlug(slug)) {
        return renderIntentGuideMarkdown(locale, slug);
      }

      return undefined;
    }
  }
};

/**
 * Resolves any canonical indexable pathname on lepetitsaintthomas.com
 * (FR or EN) to its clean, single-source Markdown document. Memoizes only
 * canonical route hits (bounded finite set; unknown 404 paths are never cached)
 * so HTML `Link` header resolution and `.md` requests stay O(1) on Workers CPU.
 */
export const resolveRestaurantMarkdown = (
  pathname: string
): MarkdownDocument | undefined => {
  const { locale, routePath } = normalizeRoutePath(pathname);
  const cacheKey = `${locale}:${routePath}`;
  const cached = restaurantMarkdownCache.get(cacheKey);

  if (cached !== undefined) {
    return cached;
  }

  const rendered = renderRestaurantMarkdownRoute(locale, routePath);

  if (rendered !== undefined) {
    restaurantMarkdownCache.set(cacheKey, rendered);
  }

  return rendered;
};

const localizedRoutePathname = (locale: Locale, routePath: string): string => {
  if (locale === routing.defaultLocale) {
    return routePath;
  }

  if (routePath === '/') {
    return `/${locale}`;
  }

  return `/${locale}${routePath}`;
};

/** Returns all canonical FR & EN Markdown documents in deterministic sitemap order. */
export const getAllRestaurantMarkdownDocuments =
  (): readonly MarkdownDocument[] =>
    RESTAURANT_SITEMAP_ROUTES.flatMap(({ path: routePath }) =>
      routing.locales.flatMap((locale) => {
        const doc = resolveRestaurantMarkdown(
          localizedRoutePathname(locale, routePath)
        );

        return doc ? [doc] : [];
      })
    );
