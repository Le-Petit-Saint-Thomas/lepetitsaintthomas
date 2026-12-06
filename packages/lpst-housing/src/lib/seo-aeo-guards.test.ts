// Automated SEO & AEO regression guards for leclosdupetitsaintthomas.com.
// Fails CI if /housing 301 redirects break, robots.txt blocks AI search bots,
// llms.txt drifts from fr.ts/en.ts ground-truth facts, InnerPageHero H1 drops
// spaces between lines, JSON-LD becomes invalid, or pages drop below word floors.
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';

import robots from '@/app/robots';
import sitemap from '@/app/sitemap';
import { InnerPageHero } from '@/components/inner-page-hero';
import { getContent } from '@/content';
import { getBookingRatesData, getServicesMenuData } from '@/content/commercial';
import {
  HOUSING_INTENT_SLUGS,
  getHousingIntentPage,
} from '@/content/intent-pages';
import { ITINERARY_SLUGS, getItineraryPage } from '@/content/itinerary-guides';
import { serializeJsonLd } from '@/lib/serialize-json-ld';
import {
  bookingOffersJsonLd,
  customFaqJsonLd,
  faqJsonLd,
  housingJsonLd,
  servicesCatalogJsonLd,
  siteLodgingJsonLd,
} from '@/lib/structured-data';

const packageRoot = path.resolve(import.meta.dirname, '../..');

const AI_BOTS = [
  'OAI-SearchBot',
  'ChatGPT-User',
  'Claude-SearchBot',
  'Claude-User',
  'PerplexityBot',
  'Perplexity-User',
  'Bingbot',
];

const countWords = (chunks: readonly string[]): number =>
  chunks
    .join(' ')
    .trim()
    .split(/\s+/u)
    .filter((token) => token.length > 0).length;

const toArray = <T>(value: T | T[] | undefined): T[] => {
  if (value === undefined) {
    return [];
  }

  return Array.isArray(value) ? value : [value];
};

const extractH1Text = (html: string): string => {
  const match = /<h1\b[^>]*>(?<inner>[\s\S]*?)<\/h1>/iu.exec(html);

  if (!match?.groups?.inner) {
    return '';
  }

  return match.groups.inner.replaceAll(/<[^>]+>/gu, '').trim();
};

test('/housing and /en/housing return permanent HTTP 301', async () => {
  const { default: nextConfig } = await import(
    path.join(packageRoot, 'next.config.ts')
  );

  const redirects = await nextConfig.redirects?.();

  expect(redirects).toContainEqual({
    destination: '/hebergements/le-clos-du-petit-saint-thomas',
    source: '/housing',
    statusCode: 301,
  });

  expect(redirects).toContainEqual({
    destination: '/en/hebergements/le-clos-du-petit-saint-thomas',
    source: '/en/housing',
    statusCode: 301,
  });
});

test('robots.txt allows every major AI search/user crawler and declares sitemap', () => {
  const config = robots();
  const rules = toArray(config.rules);

  expect(config.sitemap).toBe(
    'https://leclosdupetitsaintthomas.com/sitemap.xml'
  );
  expect(rules.length).toBeGreaterThan(0);

  for (const bot of AI_BOTS) {
    const blocked = rules.some((rule) => {
      const agents = new Set(
        toArray(rule.userAgent).map((a) => a.toLowerCase())
      );

      const applies = agents.has('*') || agents.has(bot.toLowerCase());
      const disallows = toArray(rule.disallow);

      return applies && disallows.some((d) => d === '/' || d === '/*');
    });

    expect(blocked, `robots.txt must not block ${bot}`).toBe(false);
  }
});

test('InnerPageHero renders properly spaced H1 text in raw SSR HTML', () => {
  const cases: readonly [string, string, string][] = [
    ['Nos', 'services', 'Nos services'],
    ['Aux', 'alentours', 'Aux alentours'],
    ['Notre', 'histoire', 'Notre histoire'],
    ['Our', 'services', 'Our services'],
    ['Around', 'us', 'Around us'],
    ['Our', 'story', 'Our story'],
  ];

  for (const [line1, line2, expected] of cases) {
    const markup = renderToStaticMarkup(
      createElement(InnerPageHero, {
        imageAlt: expected,
        imageSrc: '/photos/housing/patio.jpg',
        titleLine1: line1,
        titleLine2: line2,
      })
    );

    expect(extractH1Text(markup)).toBe(expected);
  }
});

test('public/llms.txt matches fr.ts/en.ts ground truth and contains zero hallucinated facts', () => {
  const llms = readFileSync(path.join(packageRoot, 'public/llms.txt'), 'utf-8');
  const frContent = getContent('fr');
  const enContent = getContent('en');

  expect(frContent.contact.address).toContain('16 Grand Rue');
  expect(enContent.contact.address).toContain('16 Grand Rue');

  const requiredFacts = [
    '16 Grand Rue, 85710 La Garnache',
    '150 m²',
    'up to 7 guests',
    'up to 12 guests',
    'up to 19 guests',
    '6 bedrooms, 7 bathrooms',
    '30-seat dining room',
    'Finnish sauna',
    'wood-fired Nordic bath',
    '2 000 €',
    '4 000 €',
    '15:00',
    '10:00',
    '12 €/guest',
    '19 €/guest',
    '36 €',
    '120 €',
    'https://lepetitsaintthomas.com/',
    'https://leclosdupetitsaintthomas.com/actualites',
    ...HOUSING_INTENT_SLUGS.map(
      (slug) => `https://leclosdupetitsaintthomas.com/${slug}`
    ),
  ];

  for (const fact of requiredFacts) {
    expect(llms, `llms.txt missing ground-truth fact: ${fact}`).toContain(fact);
  }

  expect(llms).not.toContain('80 m² courtyard');
});

test('all housing JSON-LD builders serialize cleanly and include reciprocal entity links', () => {
  const schemas = [
    siteLodgingJsonLd('fr', 'Deux gîtes 4 étoiles à La Garnache.'),
    siteLodgingJsonLd('en', 'Two 4-star heritage gîtes in La Garnache.'),
    housingJsonLd('fr', 'le-clos-du-petit-saint-thomas'),
    housingJsonLd('fr', 'la-villa-arty'),
    housingJsonLd('en', 'l-atelier-d-artistes'),
    bookingOffersJsonLd('fr'),
    bookingOffersJsonLd('en'),
    servicesCatalogJsonLd('fr'),
    servicesCatalogJsonLd('en'),
    faqJsonLd('fr'),
    faqJsonLd('en'),
    customFaqJsonLd([{ a: 'Answer.', q: 'Question?' }]),
  ];

  for (const schema of schemas) {
    expect(schema).not.toBeNull();

    if (schema === null) {
      continue;
    }

    const serialized = serializeJsonLd(schema);

    expect(serialized).not.toContain('</script>');
    expect(() => JSON.parse(serialized)).not.toThrow();
  }

  const lodging = JSON.parse(
    serializeJsonLd(
      siteLodgingJsonLd('fr', 'Deux gîtes 4 étoiles à La Garnache.')
    )
  );

  expect(lodging['@type']).toBe('LodgingBusiness');
  expect(lodging.maximumAttendeeCapacity).toBe(19);
  expect(lodging.sameAs).toContain(
    'https://www.airbnb.fr/rooms/1233931439073531003'
  );
  expect(lodging.sameAs).toContain(
    'https://www.airbnb.fr/rooms/1229577016384958156'
  );
  expect(lodging.department).toMatchObject({
    '@id': 'https://lepetitsaintthomas.com/#restaurant',
    '@type': 'Restaurant',
  });
});

test('core commercial pages (/book, /services, /hebergements/*) meet the 500-word floor in FR & EN', () => {
  for (const locale of ['fr', 'en']) {
    const rates = getBookingRatesData(locale);

    const ratesWords = countWords([
      rates.compareEyebrow,
      rates.compareHeading,
      rates.compareIntro,
      rates.directBookingNote,
      rates.rulesEyebrow,
      rates.rulesHeading,
      ...rates.offers.flatMap((o) => [
        o.name,
        o.idealFor,
        o.outdoorSummary,
        o.rateSummary,
        o.stayFormats,
        o.wellness,
        o.depositLabel,
      ]),
      ...rates.rules.flatMap((r) => [r.title, r.body]),
    ]);

    expect(
      ratesWords,
      `/book (${locale}) commercial content dropped below 500 words`
    ).toBeGreaterThanOrEqual(500);

    const services = getServicesMenuData(locale);

    const serviceWords = countWords([
      services.eyebrow,
      services.heading,
      services.intro,
      ...services.categories.flatMap((cat) => [
        cat.title,
        cat.provider,
        cat.intro,
        cat.contactNote,
        ...cat.groups.flatMap((g) => [
          g.title,
          g.subtitle ?? '',
          ...g.items.flatMap((i) => [i.name, i.priceLabel, i.detail ?? '']),
        ]),
      ]),
    ]);

    expect(
      serviceWords,
      `/services (${locale}) menu catalog dropped below 500 words`
    ).toBeGreaterThanOrEqual(500);

    const siteContent = getContent(locale);

    for (const [slug, detail] of Object.entries(siteContent.housingDetails)) {
      const offer = rates.offers.find((o) => o.slug === slug);

      const detailWords = countWords([
        detail.name,
        detail.description,
        detail.intro,
        detail.amenitiesSubtitle,
        detail.designToneSubtitle,
        detail.locationBody,
        ...detail.amenities.flatMap((a) => [a.title, a.description]),
        ...detail.roomFeatures,
        offer?.idealFor ?? '',
        offer?.outdoorSummary ?? '',
        offer?.rateSummary ?? '',
        offer?.stayFormats ?? '',
        offer?.wellness ?? '',
        ...rates.rules.flatMap((r) => [r.title, r.body]),
        ...siteContent.faqs.flatMap((f) => [f.q, f.a]),
      ]);

      expect(
        detailWords,
        `/hebergements/${slug} (${locale}) dropped below 500 words`
      ).toBeGreaterThanOrEqual(500);
    }
  }
});

test('all intent, synergy, and itinerary guides meet word floors and appear in sitemap', () => {
  const entries = sitemap();
  const urls = new Set(entries.map((entry) => entry.url));

  expect(
    urls.has('https://leclosdupetitsaintthomas.com/actualites'),
    'sitemap missing https://leclosdupetitsaintthomas.com/actualites'
  ).toBe(true);

  for (const slug of HOUSING_INTENT_SLUGS) {
    const canonicalUrl = `https://leclosdupetitsaintthomas.com/${slug}`;

    expect(urls.has(canonicalUrl), `sitemap missing ${canonicalUrl}`).toBe(
      true
    );

    for (const locale of ['fr', 'en']) {
      const page = getHousingIntentPage(locale, slug);

      expect(page.heroLine1.trim().length).toBeGreaterThan(0);

      const words = countWords([
        page.eyebrow,
        page.heroLine1,
        page.heroLine2,
        page.heroTagline,
        page.directAnswer,
        page.table.caption,
        ...page.table.headers,
        ...page.table.rows.flat(),
        ...page.sections.flatMap((s) => [
          s.heading,
          ...s.paragraphs,
          ...(s.bullets ?? []),
        ]),
        ...page.faqs.flatMap((f) => [f.q, f.a]),
        ...page.relatedLinks.flatMap((r) => [r.title, r.description]),
        page.sisterCallout.heading,
        page.sisterCallout.body,
      ]);

      expect(
        words,
        `/${slug} (${locale}) dropped below 650 words`
      ).toBeGreaterThanOrEqual(650);
    }
  }

  for (const slug of ITINERARY_SLUGS) {
    const canonicalUrl = `https://leclosdupetitsaintthomas.com/activities/${slug}`;

    expect(urls.has(canonicalUrl), `sitemap missing ${canonicalUrl}`).toBe(
      true
    );

    for (const locale of ['fr', 'en']) {
      const guide = getItineraryPage(locale, slug);

      expect(guide.heroLine1.trim().length).toBeGreaterThan(0);

      const words = countWords([
        guide.eyebrow,
        guide.heroLine1,
        guide.heroLine2,
        guide.heroTagline,
        guide.directAnswer,
        guide.table.caption,
        ...guide.table.headers,
        ...guide.table.rows.flat(),
        ...guide.sections.flatMap((s) => [
          s.heading,
          ...s.paragraphs,
          ...(s.bullets ?? []),
        ]),
        ...guide.faqs.flatMap((f) => [f.q, f.a]),
        ...guide.relatedLinks.flatMap((r) => [r.title, r.description]),
        guide.sisterCallout.heading,
        guide.sisterCallout.body,
      ]);

      expect(
        words,
        `/activities/${slug} (${locale}) dropped below 420 body words`
      ).toBeGreaterThanOrEqual(420);
    }
  }
});
