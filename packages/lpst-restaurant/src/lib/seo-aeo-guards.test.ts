// Automated SEO & AEO regression guards for lepetitsaintthomas.com.
// Fails CI if /housing 301 redirects break, robots.txt blocks AI search bots,
// llms.txt drifts from ground-truth hours/prices/capacities, JSON-LD becomes
// invalid, or core commercial & intent pages drop below their word floors.
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { expect, test } from 'vitest';

import robots from '@/app/robots';
import sitemap from '@/app/sitemap';
import {
  RESTAURANT_INTENT_SLUGS,
  getRestaurantIntentPage,
} from '@/content/intent-pages';
import { getRestaurantMenuData, getTakeawayMenuData } from '@/content/menus';
import type { MenuCourseSection } from '@/content/menus';
import { serializeJsonLd } from '@/lib/serialize-json-ld';
import {
  faqPageSchema,
  menuSchema,
  restaurantSchema,
  takeawayMenuSchema,
  websiteSchema,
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

const flattenSections = (sections: readonly MenuCourseSection[]): string[] =>
  sections.flatMap((section) => [
    section.name,
    section.description ?? '',
    section.note ?? '',
    section.priceLabel ?? '',
    ...section.items.flatMap((item) => [
      item.name,
      item.description ?? '',
      item.priceLabel ?? '',
    ]),
  ]);

test('/housing and /en/housing return permanent HTTP 301 while /admin redirects stay intact', async () => {
  const { default: nextConfig } = await import(
    path.join(packageRoot, 'next.config.mjs')
  );

  const redirects = await nextConfig.redirects();

  expect(redirects).toContainEqual({
    destination: 'https://leclosdupetitsaintthomas.com/',
    source: '/housing',
    statusCode: 301,
  });

  expect(redirects).toContainEqual({
    destination: 'https://leclosdupetitsaintthomas.com/en',
    source: '/en/housing',
    statusCode: 301,
  });

  expect(redirects).toContainEqual({
    destination: 'https://admin.lepetitsaintthomas.com/',
    permanent: true,
    source: '/admin',
  });

  expect(redirects).toContainEqual({
    destination: 'https://admin.lepetitsaintthomas.com/:path*',
    permanent: true,
    source: '/admin/:path*',
  });
});

test('robots.txt allows every major AI search/user crawler and declares sitemap', () => {
  const config = robots();
  const rules = toArray(config.rules);

  expect(config.sitemap).toBe('https://lepetitsaintthomas.com/sitemap.xml');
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

test('public/llms.txt matches ground-truth hours, prices, sister facts, and guide URLs', () => {
  const llms = readFileSync(path.join(packageRoot, 'public/llms.txt'), 'utf-8');

  const requiredFacts = [
    'David Bourmaud',
    'Magali Bourmaud',
    '25 rue de Lattre de Tassigny, 85710 La Garnache',
    '12:15–13:45',
    '19:30–21:00',
    '25,00 €',
    '35,00 €',
    '50,00 €',
    '60,00 €',
    '63,00 €',
    '17,00 €',
    '107 €',
    '147 €',
    '167 €',
    'Sur Mesure',
    '150 m²',
    '7 guests',
    '12 guests',
    '19 guests',
    'https://leclosdupetitsaintthomas.com/',
    'https://lepetitsaintthomas.com/actualites',
    ...RESTAURANT_INTENT_SLUGS.map(
      (slug) => `https://lepetitsaintthomas.com/${slug}`
    ),
  ];

  for (const fact of requiredFacts) {
    expect(llms, `llms.txt missing ground-truth fact: ${fact}`).toContain(fact);
  }

  expect(llms).not.toContain('80 m²');
});

test('all structured data builders serialize cleanly and include reciprocal entity links', () => {
  const schemas = [
    restaurantSchema('fr'),
    restaurantSchema('en'),
    websiteSchema('fr'),
    websiteSchema('en'),
    menuSchema('fr'),
    menuSchema('en'),
    takeawayMenuSchema('fr'),
    takeawayMenuSchema('en'),
    faqPageSchema([{ a: 'Réponse test.', q: 'Question test ?' }]),
  ];

  for (const schema of schemas) {
    const serialized = serializeJsonLd(schema);

    expect(serialized).not.toContain('</script>');
    expect(() => JSON.parse(serialized)).not.toThrow();
  }

  const restaurant = JSON.parse(serializeJsonLd(restaurantSchema('fr')));

  expect(restaurant['@type']).toBe('Restaurant');
  expect(restaurant.award).toContain('MICHELIN Guide Selected');
  expect(restaurant.award).not.toContain('Michelin Bib Gourmand');
  expect(restaurant.sameAs).toContain(
    'https://guide.michelin.com/fr/fr/pays-de-la-loire/la-garnache/restaurant/le-petit-st-thomas'
  );
  expect(restaurant.sameAs).toContain(
    'https://fr.gaultmillau.com/en/restaurants/le-petit-saint-thomas-restaurant'
  );
  expect(restaurant.sameAs).toContain(
    'https://www.mariages.net/traiteur-mariage/le-petit-saint-thomas--e255239'
  );
  expect(restaurant.department).toMatchObject({
    '@id': 'https://leclosdupetitsaintthomas.com/#lodging',
    '@type': 'LodgingBusiness',
  });
});

test('server-rendered /menu and /takeaway catalogs meet the 500-word floor in FR and EN', () => {
  for (const locale of ['fr', 'en']) {
    const menu = getRestaurantMenuData(locale);

    const menuWords = countWords([
      menu.introEyebrow,
      menu.introHeading,
      menu.introBody,
      menu.setMenusEyebrow,
      menu.setMenusHeading,
      ...flattenSections(menu.setMenus),
      menu.aLaCarteEyebrow,
      menu.aLaCarteHeading,
      ...flattenSections(menu.aLaCarteSections),
      menu.producersEyebrow,
      menu.producersHeading,
      menu.producersIntro,
      ...menu.producers.flatMap((p) => [p.name, p.location, p.specialty]),
      menu.allergensHeading,
      menu.allergensBody,
      menu.dietaryNote,
      menu.paymentsHeading,
      ...menu.paymentsItems,
      menu.pricePolicyNote,
    ]);

    expect(
      menuWords,
      `/menu (${locale}) content dropped below 500 words`
    ).toBeGreaterThanOrEqual(500);

    const takeaway = getTakeawayMenuData(locale);

    const takeawayWords = countWords([
      takeaway.introEyebrow,
      takeaway.introHeading,
      takeaway.introBody,
      takeaway.howToOrderEyebrow,
      takeaway.howToOrderHeading,
      ...takeaway.howToOrderSteps.flatMap((s) => [s.title, s.body]),
      takeaway.regularEyebrow,
      takeaway.regularHeading,
      ...flattenSections(takeaway.regularSections),
      takeaway.festiveHeading,
      takeaway.festiveNote,
      ...flattenSections(takeaway.festiveSections),
      takeaway.dietaryNote,
    ]);

    expect(
      takeawayWords,
      `/takeaway (${locale}) content dropped below 500 words`
    ).toBeGreaterThanOrEqual(500);
  }
});

test('all intent & synergy pages meet word floors, have spaced H1 titles, and appear in sitemap', () => {
  const entries = sitemap();
  const urls = new Set(entries.map((entry) => entry.url));

  expect(
    urls.has('https://lepetitsaintthomas.com/actualites'),
    'sitemap missing https://lepetitsaintthomas.com/actualites'
  ).toBe(true);

  for (const slug of RESTAURANT_INTENT_SLUGS) {
    const canonicalUrl = `https://lepetitsaintthomas.com/${slug}`;

    expect(urls.has(canonicalUrl), `sitemap missing ${canonicalUrl}`).toBe(
      true
    );

    for (const locale of ['fr', 'en']) {
      const page = getRestaurantIntentPage(locale, slug);

      expect(page.title.trim().length).toBeGreaterThan(10);
      expect(page.title).toContain(' ');

      const words = countWords([
        page.eyebrow,
        page.title,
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
        page.ctaHeading,
        page.ctaBody,
      ]);

      expect(
        words,
        `/${slug} (${locale}) dropped below 700 words`
      ).toBeGreaterThanOrEqual(700);
    }
  }
});
