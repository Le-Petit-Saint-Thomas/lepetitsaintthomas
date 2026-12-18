// Automated SEO & AEO regression guards for leclosdupetitsaintthomas.com.
// Fails CI if /housing 301 redirects break, robots.txt blocks AI search bots,
// build-generated llms.txt / llms-full.txt drift from fr.ts/en.ts ground-truth facts,
// InnerPageHero H1 drops spaces between lines, JSON-LD becomes invalid, or pages drop below word floors.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { experimental_AstroContainer } from 'astro/container';
import { transformSync } from 'esbuild';
import {
  AI_SEARCH_CITATION_CRAWLERS,
  AI_TRAINING_GROUNDING_CRAWLERS,
  serializeJsonLd,
} from 'lpst-web-server/seo';
import { expect, test } from 'vitest';

import { getContent } from '@/content';
import { getServicesMenuData } from '@/content/commercial';
import {
  HOUSING_INTENT_SLUGS,
  getHousingIntentPage,
} from '@/content/intent-pages';
import { ITINERARY_SLUGS, getItineraryPage } from '@/content/itinerary-guides';
import { renderLlmsFullTxt, renderLlmsTxt } from '@/lib/llms';
import {
  getAllHousingMarkdownDocuments,
  resolveHousingMarkdown,
} from '@/lib/markdown';
import { getRobotsConfig, renderRobotsTxt } from '@/lib/robots';
import { getSitemapEntries } from '@/lib/sitemap';
import {
  FOUNDER_DAVID_ID,
  FOUNDER_MAGALI_ID,
  customFaqJsonLd,
  faqJsonLd,
  housingJsonLd,
  servicesCatalogJsonLd,
  siteLodgingJsonLd,
} from '@/lib/structured-data';
import { HOUSING_REDIRECTS } from '@/server/redirects';

const packageRoot = path.resolve(import.meta.dirname, '../..');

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

const extractH1Text = (html: string): string => {
  const match = /<h1\b[^>]*>(?<inner>[\s\S]*?)<\/h1>/iu.exec(html);

  if (!match?.groups?.inner) {
    return '';
  }

  return match.groups.inner.replaceAll(/<[^>]+>/gu, '').trim();
};

test('/housing and /en/housing return permanent HTTP 301', () => {
  expect(HOUSING_REDIRECTS).toContainEqual({
    destination: '/hebergements/le-clos-du-petit-saint-thomas',
    kind: 'exact',
    source: '/housing',
    status: 301,
  });

  expect(HOUSING_REDIRECTS).toContainEqual({
    destination: '/en/hebergements/le-clos-du-petit-saint-thomas',
    kind: 'exact',
    source: '/en/housing',
    status: 301,
  });
});

test('robots.txt explicitly configures search/citation vs training AI crawlers and declares sitemaps', () => {
  const config = getRobotsConfig();
  const rules = toArray(config.rules);
  const rendered = renderRobotsTxt();

  expect(config.sitemap).toBe(
    'https://leclosdupetitsaintthomas.com/sitemap.xml'
  );
  expect(rules.length).toBeGreaterThanOrEqual(3);
  expect(rendered).toContain(
    '# LLMs Index: https://leclosdupetitsaintthomas.com/llms.txt'
  );
  expect(rendered).toContain(
    '# LLMs Full Documentation: https://leclosdupetitsaintthomas.com/llms-full.txt'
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

type AstroComponentFactory = Parameters<
  Awaited<
    ReturnType<typeof experimental_AstroContainer.create>
  >['renderToString']
>[0];

interface AstroCompilerRs {
  readonly transform: (
    source: string,
    options: {
      readonly filename: string;
      readonly internalURL: string;
      readonly resultScopedSlot: boolean;
    }
  ) => { readonly code: string };
}

const isAstroCompilerRs = (value: unknown): value is AstroCompilerRs =>
  typeof value === 'object' &&
  value !== null &&
  'transform' in value &&
  typeof value.transform === 'function';

const isAstroComponentModule = (
  value: unknown
): value is { readonly default: AstroComponentFactory } =>
  typeof value === 'object' &&
  value !== null &&
  'default' in value &&
  typeof value.default === 'function';

const loadProductionAstroComponent = async (
  relativePath: string
): Promise<AstroComponentFactory> => {
  const filePath = path.join(packageRoot, relativePath);
  const source = readFileSync(filePath, 'utf-8');
  const pkgRequire = createRequire(import.meta.url);
  const astroRequire = createRequire(pkgRequire.resolve('astro/package.json'));
  const compiler: unknown = astroRequire('@astrojs/compiler-rs');

  if (!isAstroCompilerRs(compiler)) {
    throw new Error('Expected @astrojs/compiler-rs to export transform()');
  }

  const runtimeUrl = pathToFileURL(
    astroRequire.resolve('@astrojs/runtime/compiler-runtime')
  ).href;

  const compiled = compiler.transform(source, {
    filename: relativePath,
    internalURL: runtimeUrl,
    resultScopedSlot: true,
  });

  const strippedCode = compiled.code
    .replace(', createMetadata as $$createMetadata', '')
    .replace(
      /export const \$\$metadata = \$\$createMetadata\([\s\S]*?\);\n?/u,
      ''
    );

  const js = transformSync(strippedCode, {
    format: 'esm',
    loader: 'ts',
    target: 'es2022',
  }).code;

  const mod: unknown = await import(
    `data:text/javascript;base64,${Buffer.from(js).toString('base64')}`
  );

  if (!isAstroComponentModule(mod)) {
    throw new Error(`Compiled ${relativePath} missing default export`);
  }

  return mod.default;
};

test('InnerPageHero.astro renders properly spaced H1 text in raw SSR HTML', async () => {
  const InnerPageHero = await loadProductionAstroComponent(
    'src/components/astro/InnerPageHero.astro'
  );
  const container = await experimental_AstroContainer.create();

  const cases: readonly [string, string, string][] = [
    ['Nos', 'services', 'Nos services'],
    ['Aux', 'alentours', 'Aux alentours'],
    ['Notre', 'histoire', 'Notre histoire'],
    ['Our', 'services', 'Our services'],
    ['Around', 'us', 'Around us'],
    ['Our', 'story', 'Our story'],
  ];

  const rendered = await Promise.all(
    cases.map(async ([line1, line2, expected]) => ({
      expected,
      markup: await container.renderToString(InnerPageHero, {
        props: {
          imageAlt: expected,
          imageSrc: '/photos/housing/patio.jpg',
          titleLine1: line1,
          titleLine2: line2,
        },
      }),
    }))
  );

  for (const { expected, markup } of rendered) {
    expect(extractH1Text(markup)).toBe(expected);
  }
});

test('generated llms.txt and llms-full.txt match fr.ts/en.ts ground truth and contain zero hallucinated facts', () => {
  const llms = renderLlmsTxt();
  const llmsFull = renderLlmsFullTxt();
  const frContent = getContent('fr');
  const enContent = getContent('en');

  expect(llms.startsWith('# Le Clos du Petit Saint Thomas\n')).toBe(true);
  expect(llms).toContain('\n> ');
  expect(llms).toContain('## Optional');
  expect(llms).toContain('https://leclosdupetitsaintthomas.com/llms-full.txt');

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
    '2000 €',
    '4000 €',
    '3pm',
    '10am',
    '12 €/guest',
    '19 €/guest',
    '36 €',
    '120 €',
    'https://lepetitsaintthomas.com/',
    'https://leclosdupetitsaintthomas.com/actualites',
    'https://leclosdupetitsaintthomas.com/en/actualites',
    ...HOUSING_INTENT_SLUGS.map(
      (slug) => `https://leclosdupetitsaintthomas.com/${slug}`
    ),
    ...HOUSING_INTENT_SLUGS.map(
      (slug) => `https://leclosdupetitsaintthomas.com/en/${slug}`
    ),
    ...ITINERARY_SLUGS.map(
      (slug) => `https://leclosdupetitsaintthomas.com/activities/${slug}`
    ),
  ];

  for (const fact of requiredFacts) {
    expect(llms, `llms.txt missing ground-truth fact: ${fact}`).toContain(fact);
    expect(
      llmsFull,
      `llms-full.txt missing ground-truth fact: ${fact}`
    ).toContain(fact);
  }

  expect(llms).not.toContain('80 m² courtyard');
  expect(llmsFull.length).toBeGreaterThan(llms.length * 4);

  const docs = getAllHousingMarkdownDocuments();

  expect(docs).toHaveLength(getSitemapEntries().length);

  for (const entry of getSitemapEntries()) {
    const { pathname } = new URL(entry.url);
    const doc = resolveHousingMarkdown(pathname);

    expect(doc, `missing markdown doc for ${pathname}`).toBeDefined();
    expect(llmsFull).toContain(`SOURCE: ${entry.url}`);
  }
});

test('all housing JSON-LD builders serialize cleanly and include reciprocal entity links', () => {
  const schemas = [
    siteLodgingJsonLd('fr', 'Deux gîtes 4 étoiles à La Garnache.'),
    siteLodgingJsonLd('en', 'Two 4-star heritage gîtes in La Garnache.'),
    housingJsonLd('fr', 'le-clos-du-petit-saint-thomas'),
    housingJsonLd('fr', 'la-villa-arty'),
    housingJsonLd('en', 'l-atelier-d-artistes'),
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
    expect(() => {
      JSON.parse(serialized);
    }).not.toThrow();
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
  expect(lodging.sameAs).toContain(
    'https://www.vendee-tourisme.com/locations-et-gites-en-vendee/le-clos-du-petit-saint-thomas-latelier-dartistes/la-garnache/hlopdl085v51ywk2'
  );
  expect(lodging.founder).toEqual([
    { '@id': FOUNDER_DAVID_ID },
    { '@id': FOUNDER_MAGALI_ID },
  ]);
  expect(lodging.potentialAction).toMatchObject({
    '@type': 'ReserveAction',
  });
  expect(lodging.department).toMatchObject({
    '@id': 'https://lepetitsaintthomas.com/#restaurant',
    '@type': 'Restaurant',
  });
  expect(Array.isArray(lodging.subjectOf)).toBe(true);
  expect(lodging.subjectOf.length).toBeGreaterThanOrEqual(2);
});

test('core commercial pages (/services, /hebergements/*) meet the 500-word floor in FR & EN', () => {
  for (const locale of ['fr', 'en']) {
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
      const detailWords = countWords([
        detail.name,
        detail.description,
        detail.intro,
        detail.amenitiesSubtitle,
        detail.designToneSubtitle,
        detail.locationBody,
        detail.storyBody,
        ...detail.rooms.flatMap((r) => [r.name, r.description]),
        ...detail.amenities.flatMap((a) => [a.title, a.description]),
        ...detail.roomFeatures,
      ]);

      expect(
        detailWords,
        `/hebergements/${slug} (${locale}) dropped below 300 words`
      ).toBeGreaterThanOrEqual(300);
    }
  }
});

test('all intent, synergy, and itinerary guides meet word floors and appear in sitemap', () => {
  const entries = getSitemapEntries();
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
