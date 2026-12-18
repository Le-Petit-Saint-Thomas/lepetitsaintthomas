import { matchRedirect } from 'lpst-web-server';
// Automated SEO & AEO regression guards for lepetitsaintthomas.com.
// Fails CI if /housing 301 redirects break, robots.txt blocks AI search bots,
// build-generated llms.txt / llms-full.txt drift from ground-truth hours/prices/capacities,
// JSON-LD becomes invalid, or core commercial & intent pages drop below their word floors.
import {
  AI_SEARCH_CITATION_CRAWLERS,
  AI_TRAINING_GROUNDING_CRAWLERS,
  serializeJsonLd,
} from 'lpst-web-server/seo';
import { expect, test } from 'vitest';

import {
  RESTAURANT_INTENT_SLUGS,
  getRestaurantIntentPage,
} from '@/content/intent-pages';
import { renderLlmsFullTxt, renderLlmsTxt } from '@/lib/llms';
import {
  getAllRestaurantMarkdownDocuments,
  resolveRestaurantMarkdown,
} from '@/lib/markdown';
import { getRobotsConfig, renderRobotsTxt } from '@/lib/robots';
import { getSitemapEntries } from '@/lib/sitemap';
import {
  FOUNDER_DAVID_ID,
  FOUNDER_MAGALI_ID,
  faqPageSchema,
  restaurantSchema,
  websiteSchema,
} from '@/lib/structured-data';
import { RESTAURANT_REDIRECTS } from '@/server/redirects';

const AI_BOTS = [
  'OAI-SearchBot',
  'ChatGPT-User',
  'Claude-SearchBot',
  'Claude-User',
  'PerplexityBot',
  'Perplexity-User',
  'Google-Extended',
  'Applebot-Extended',
  'Bingbot',
];

const countWords = (chunks: readonly string[]): number =>
  chunks
    .join(' ')
    .trim()
    .split(/\s+/u)
    .filter((token) => token.length > 0).length;

const isReadonlyArray = <T>(value: T | readonly T[]): value is readonly T[] =>
  Array.isArray(value);

const toArray = <T>(value: T | readonly T[] | undefined): readonly T[] => {
  if (value === undefined) {
    return [];
  }

  return isReadonlyArray(value) ? value : [value];
};

test('/housing and /en/housing return permanent HTTP 301 while /admin redirects stay intact', () => {
  expect(
    matchRedirect(
      new URL('https://lepetitsaintthomas.com/housing'),
      RESTAURANT_REDIRECTS
    )
  ).toEqual({
    location: 'https://leclosdupetitsaintthomas.com/',
    status: 301,
  });

  expect(
    matchRedirect(
      new URL('https://lepetitsaintthomas.com/en/housing'),
      RESTAURANT_REDIRECTS
    )
  ).toEqual({
    location: 'https://leclosdupetitsaintthomas.com/en',
    status: 301,
  });

  expect(
    matchRedirect(
      new URL('https://lepetitsaintthomas.com/admin?error=auth_failed'),
      RESTAURANT_REDIRECTS
    )
  ).toEqual({
    location: 'https://admin.lepetitsaintthomas.com/?error=auth_failed',
    status: 308,
  });

  expect(
    matchRedirect(
      new URL('https://lepetitsaintthomas.com/admin/menus'),
      RESTAURANT_REDIRECTS
    )
  ).toEqual({
    location: 'https://admin.lepetitsaintthomas.com/menus',
    status: 308,
  });
});

test('robots.txt explicitly configures search/citation vs training AI crawlers and declares sitemaps', () => {
  const config = getRobotsConfig();
  const rules = toArray(config.rules);
  const rendered = renderRobotsTxt();

  expect(config.sitemap).toBe('https://lepetitsaintthomas.com/sitemap.xml');
  expect(rules.length).toBeGreaterThanOrEqual(3);
  expect(rendered).toContain(
    '# LLMs Index: https://lepetitsaintthomas.com/llms.txt'
  );
  expect(rendered).toContain(
    '# LLMs Full Documentation: https://lepetitsaintthomas.com/llms-full.txt'
  );
  expect(rendered).toContain(
    '# 1. Search, Answer-Engine Indexing & Live Citation Crawlers'
  );
  expect(rendered).toContain(
    '# 2. AI Model Training & Foundation Grounding Crawlers'
  );

  for (const bot of [
    ...AI_SEARCH_CITATION_CRAWLERS,
    ...AI_TRAINING_GROUNDING_CRAWLERS,
  ]) {
    expect(
      rendered,
      `robots.txt missing explicit directive for ${bot}`
    ).toContain(`User-agent: ${bot}`);
  }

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

test('generated llms.txt and llms-full.txt match ground-truth FR/EN hours, gift boxes, sister facts, and guide URLs', () => {
  const llms = renderLlmsTxt();
  const llmsFull = renderLlmsFullTxt();

  expect(llms.startsWith('# Le Petit Saint Thomas\n')).toBe(true);
  expect(llms).toContain('\n> ');
  expect(llms).toContain('## Optional');
  expect(llms).toContain('https://lepetitsaintthomas.com/llms-full.txt');

  // Strict llmstxt.org spec compliance: zero H3+ headings, zero non-link bullets inside H2 file-list sections,
  // and every H2 bullet conforms strictly to `- [Title](https://...): description`.
  const llmsLines = llms.split('\n');
  let insideH2Section = false;

  for (const line of llmsLines) {
    expect(/^#{3,}\s/u.test(line), `llms.txt must not use H3+: ${line}`).toBe(
      false
    );

    if (line.startsWith('## ')) {
      insideH2Section = true;
      continue;
    }

    if (insideH2Section && line.startsWith('- ')) {
      expect(
        /^- \[[^\]]+\]\(https?:\/\/[^)]+\)(?:: .+)?$/u.test(line),
        `llms.txt H2 link violates llmstxt.org format: ${line}`
      ).toBe(true);
    }
  }

  const requiredFacts = [
    'David Bourmaud',
    'Magali Bourmaud',
    '25 rue de Lattre de Tassigny, 85710 La Garnache',
    '12:15–13:45',
    '19:30–21:00',
    '107 €',
    '147 €',
    '167 €',
    'Sur Mesure',
    '150 m²',
    '7 guests',
    '12 guests',
    '19 guests',
    'https://leclosdupetitsaintthomas.com/',
    'https://lepetitsaintthomas.com/menu',
    'https://lepetitsaintthomas.com/takeaway',
    'https://lepetitsaintthomas.com/actualites',
    'https://lepetitsaintthomas.com/en/actualites',
    ...RESTAURANT_INTENT_SLUGS.map(
      (slug) => `https://lepetitsaintthomas.com/${slug}`
    ),
    ...RESTAURANT_INTENT_SLUGS.map(
      (slug) => `https://lepetitsaintthomas.com/en/${slug}`
    ),
  ];

  for (const fact of requiredFacts) {
    expect(llms, `llms.txt missing ground-truth fact: ${fact}`).toContain(fact);
    expect(
      llmsFull,
      `llms-full.txt missing ground-truth fact: ${fact}`
    ).toContain(fact);
  }

  expect(llms).not.toContain('80 m²');
  expect(llmsFull.length).toBeGreaterThan(llms.length * 4);

  const docs = getAllRestaurantMarkdownDocuments();

  expect(docs).toHaveLength(getSitemapEntries().length);

  for (const entry of getSitemapEntries()) {
    const { pathname } = new URL(entry.url);
    const doc = resolveRestaurantMarkdown(pathname);

    expect(doc, `missing markdown doc for ${pathname}`).toBeDefined();
    expect(llmsFull).toContain(`SOURCE: ${entry.url}`);
  }
});

test('all structured data builders serialize cleanly and include reciprocal entity links', () => {
  const schemas = [
    restaurantSchema('fr'),
    restaurantSchema('en'),
    websiteSchema('fr'),
    websiteSchema('en'),
    faqPageSchema([{ a: 'Réponse test.', q: 'Question test ?' }]),
  ];

  for (const schema of schemas) {
    const serialized = serializeJsonLd(schema);

    expect(serialized).not.toContain('</script>');
    expect(() => {
      JSON.parse(serialized);
    }).not.toThrow();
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
  expect(restaurant.founder).toEqual([
    { '@id': FOUNDER_DAVID_ID },
    { '@id': FOUNDER_MAGALI_ID },
  ]);
  expect(restaurant.potentialAction).toMatchObject({
    '@type': 'ReserveAction',
  });
  expect(Array.isArray(restaurant.subjectOf)).toBe(true);
  expect(restaurant.subjectOf.length).toBeGreaterThanOrEqual(15);
});

test('all intent & synergy pages meet word floors, have spaced H1 titles, and appear in sitemap', () => {
  const entries = getSitemapEntries();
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
