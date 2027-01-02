// End-to-end SEO, structured-data, CWV, link-integrity, and visible-copy
// invariance tests executed directly against the built Cloudflare Worker bundle
// for every indexable route on leclosdupetitsaintthomas.com.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { toMarkdownUrl } from 'lpst-web-server/markdown';
import { DEFAULT_HTML_CACHE_CONTROL } from 'lpst-web-server/middleware';
import {
  AI_SEARCH_CITATION_CRAWLERS,
  AI_TRAINING_GROUNDING_CRAWLERS,
} from 'lpst-web-server/seo';
import { beforeAll, describe, expect, test } from 'vitest';

import { renderLlmsFullTxt, renderLlmsTxt } from '@/lib/llms';
import copyBaseline from '@/lib/seo-copy-baseline.json';
import { getSitemapEntries } from '@/lib/sitemap';

type JsonPrimitive = string | number | boolean | null;
type JsonValue = JsonPrimitive | JsonObject | readonly JsonValue[];
interface JsonObject {
  readonly [key: string]: JsonValue | undefined;
}

interface WorkerFetcher {
  readonly fetch: (
    request: Request,
    env: {
      readonly ASSETS: {
        readonly fetch: (request: Request | URL | string) => Promise<Response>;
      };
    },
    ctx: {
      readonly passThroughOnException: () => void;
      readonly waitUntil: (promise: Promise<void>) => void;
    }
  ) => Promise<Response>;
}

interface RouteRender {
  readonly html: string;
  readonly path: string;
  readonly response: Response;
  readonly url: string;
}

interface CopyBaselineEntry {
  readonly length: number;
  readonly preEditCollapsedSha256?: string;
  readonly sha256: string;
}

interface LoadedWorkerModule {
  readonly default?: WorkerFetcher;
}

interface InternalLinkAuditResult {
  readonly internalPaths: Set<string>;
  readonly violations: string[];
}

const ORIGIN = 'https://leclosdupetitsaintthomas.com';
const PACKAGE_ROOT = path.resolve(import.meta.dirname, '../..');
const REPO_ROOT = path.resolve(PACKAGE_ROOT, '../..');
const PUBLIC_DIR = path.join(PACKAGE_ROOT, 'public');
const ENTRY_PATH = path.join(
  PACKAGE_ROOT,
  '.cloudflare/output/v1/workers/default/bundle/entry.mjs'
);
const BUILT_ASSETS_DIR = path.join(
  PACKAGE_ROOT,
  '.cloudflare/output/v1/workers/default/assets'
);
const BUILT_HEADERS_PATH = path.join(BUILT_ASSETS_DIR, '_headers');

const isJsonObject = (value: JsonValue | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isString = (value: JsonValue | undefined): value is string =>
  typeof value === 'string';

const isNumber = (value: JsonValue | undefined): value is number =>
  typeof value === 'number';

const isWorkerFetcher = (
  value: WorkerFetcher | undefined
): value is WorkerFetcher =>
  typeof value === 'object' &&
  value !== null &&
  typeof value.fetch === 'function';

const parseJsonValue = (raw: string): JsonValue => {
  const parsed: JsonValue = JSON.parse(raw);

  return parsed;
};

let cloudflareStubRegistered = false;

const noop = (): void => {
  // Intentional no-op callback for Cloudflare Worker test context.
};

const registerCloudflareStub = (): void => {
  if (cloudflareStubRegistered) {
    return;
  }

  Bun.plugin({
    name: 'lpst-housing-cloudflare-workers-stub',
    setup(builder) {
      builder.module('cloudflare:workers', () => ({
        exports: { env: {}, waitUntil: noop },
        loader: 'object',
      }));
    },
  });

  cloudflareStubRegistered = true;
};

const newestMtimeMs = (targetPath: string): number => {
  if (!existsSync(targetPath)) {
    return 0;
  }

  const stat = statSync(targetPath);

  if (!stat.isDirectory()) {
    return stat.mtimeMs;
  }

  let newest = 0;

  for (const entry of readdirSync(targetPath, { withFileTypes: true })) {
    if (
      entry.name.endsWith('.test.ts') ||
      entry.name.endsWith('.test.tsx') ||
      entry.name.endsWith('.test.mjs') ||
      entry.name === 'seo-copy-baseline.json'
    ) {
      continue;
    }

    const childMtime = newestMtimeMs(path.join(targetPath, entry.name));

    if (childMtime > newest) {
      newest = childMtime;
    }
  }

  return newest;
};

const ensureFreshBuild = (): void => {
  const inputs = [
    path.join(REPO_ROOT, 'packages/lpst-web-server/src'),
    path.join(PACKAGE_ROOT, 'src'),
    path.join(PACKAGE_ROOT, 'messages'),
    path.join(PACKAGE_ROOT, 'astro.config.ts'),
    path.join(PUBLIC_DIR, '_headers'),
  ];

  const entryMtime = existsSync(ENTRY_PATH) ? statSync(ENTRY_PATH).mtimeMs : 0;
  const maxInputMtime = Math.max(...inputs.map(newestMtimeMs));

  if (entryMtime > 0 && entryMtime >= maxInputMtime) {
    return;
  }

  const build = spawnSync(process.execPath, ['run', 'build'], {
    cwd: PACKAGE_ROOT,
    encoding: 'utf-8',
  });

  if (build.status !== 0) {
    throw new Error(
      `astro build failed for lpst-housing:\n${build.stdout}\n${build.stderr}`
    );
  }
};

const loadWorker = async (): Promise<WorkerFetcher> => {
  registerCloudflareStub();
  ensureFreshBuild();

  const mod: LoadedWorkerModule = await import(
    `${pathToFileURL(ENTRY_PATH).href}?v=${String(statSync(ENTRY_PATH).mtimeMs)}`
  );

  if (!isWorkerFetcher(mod.default)) {
    throw new Error('Built Astro Cloudflare Worker missing default.fetch');
  }

  return mod.default;
};

const fetchFromWorker = (
  worker: WorkerFetcher,
  request: Request
): Promise<Response> =>
  worker.fetch(
    request,
    {
      ASSETS: {
        fetch: (assetRequest) => {
          const rawUrl =
            assetRequest instanceof Request
              ? assetRequest.url
              : String(assetRequest);
          let pathname: string;

          try {
            pathname = decodeURIComponent(new URL(rawUrl).pathname);
          } catch {
            return Promise.resolve(new Response('Not Found', { status: 404 }));
          }

          for (const baseDir of [BUILT_ASSETS_DIR, PUBLIC_DIR]) {
            const candidate = path.join(baseDir, pathname);

            if (
              candidate.startsWith(baseDir) &&
              existsSync(candidate) &&
              statSync(candidate).isFile()
            ) {
              const headers: Record<string, string> = {};

              if (pathname.endsWith('.txt')) {
                headers['content-type'] = 'text/plain; charset=utf-8';
              }

              return Promise.resolve(
                new Response(readFileSync(candidate), { headers })
              );
            }
          }

          return Promise.resolve(new Response('Not Found', { status: 404 }));
        },
      },
    },
    {
      passThroughOnException: noop,
      waitUntil: noop,
    }
  );

const parseAttr = (tag: string, name: string): string | undefined => {
  const escaped = name.replaceAll(/[.*+?^${}()|[\]\\]/gu, String.raw`\$&`);
  const match = new RegExp(
    String.raw`\b${escaped}=(?:"(?<dq>[^"]*)"|'(?<sq>[^']*)')`,
    'iu'
  ).exec(tag);

  return match?.groups?.['dq'] ?? match?.groups?.['sq'];
};

const decodeHtmlEntities = (value: string): string =>
  value
    .replaceAll('&nbsp;', ' ')
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll(/&#39;|&apos;|&#x27;/gu, "'");

const normalizeVisibleMarkup = (markup: string): string =>
  decodeHtmlEntities(
    markup
      .replaceAll(/<script\b[^>]*>[\s\S]*?<\/script>/giu, ' ')
      .replaceAll(/<style\b[^>]*>[\s\S]*?<\/style>/giu, ' ')
      .replaceAll(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/giu, ' ')
      .replaceAll(/<svg\b[^>]*>[\s\S]*?<\/svg>/giu, ' ')
      .replaceAll(/<!--[\s\S]*?-->/gu, ' ')
      .replaceAll(/<[^>]+>/gu, ' ')
  )
    .replaceAll(/\s+/gu, ' ')
    .trim();

const extractVisibleBodyText = (html: string): string => {
  const bodyMatch = /<body\b[^>]*>(?<body>[\s\S]*?)<\/body>/iu.exec(html);

  return normalizeVisibleMarkup(bodyMatch?.groups?.['body'] ?? html);
};

const extractCollapsedFaqBodyText = (html: string): string => {
  const bodyMatch = /<body\b[^>]*>(?<body>[\s\S]*?)<\/body>/iu.exec(html);
  const body = bodyMatch?.groups?.['body'] ?? html;
  const collapsed = body.replaceAll(
    /<section\b[^>]*\bdata-faq-section\b[^>]*>[\s\S]*?<\/section>/giu,
    (sectionHtml) =>
      sectionHtml.replaceAll(
        /<details\b[^>]*>(?<inner>[\s\S]*?)<\/details>/giu,
        (_full, inner: string) => {
          const summary = /<summary\b[^>]*>[\s\S]*?<\/summary>/iu.exec(inner);

          return summary ? summary[0] : '';
        }
      )
  );

  return normalizeVisibleMarkup(collapsed);
};

const sha256Hex = (value: string): string =>
  createHash('sha256').update(value).digest('hex');

const collectGraphIds = (
  value: JsonValue | undefined,
  definedIds: Set<string>,
  duplicateDefinedIds: Set<string>,
  referencedIds: Set<string>,
  isRootNode = false
): void => {
  if (Array.isArray(value)) {
    for (const item of value) {
      collectGraphIds(
        item,
        definedIds,
        duplicateDefinedIds,
        referencedIds,
        false
      );
    }

    return;
  }

  if (!isJsonObject(value)) {
    return;
  }

  const keys = Object.keys(value);
  const idValue = value['@id'];

  if (isString(idValue)) {
    if (isRootNode || keys.length > 1) {
      if (definedIds.has(idValue)) {
        duplicateDefinedIds.add(idValue);
      }

      definedIds.add(idValue);
    } else {
      referencedIds.add(idValue);
    }
  }

  for (const [key, child] of Object.entries(value)) {
    if (key !== '@id') {
      collectGraphIds(
        child,
        definedIds,
        duplicateDefinedIds,
        referencedIds,
        false
      );
    }
  }
};

const getNodeTypes = (node: JsonObject): readonly string[] => {
  const raw = node['@type'];

  if (isString(raw)) {
    return [raw];
  }

  if (Array.isArray(raw)) {
    return raw.filter(isString);
  }

  return [];
};

const extractMetaContent = (
  html: string,
  attrName: 'name' | 'property',
  attrValue: string
): string | undefined => {
  for (const match of html.matchAll(/<meta\b[^>]*>/giu)) {
    const [tag] = match;

    if (parseAttr(tag, attrName)?.toLowerCase() === attrValue.toLowerCase()) {
      return parseAttr(tag, 'content');
    }
  }

  return undefined;
};

const extractHreflangs = (html: string): Map<string, string> => {
  const map = new Map<string, string>();

  for (const match of html.matchAll(/<link\b[^>]*>/giu)) {
    const [tag] = match;

    if (parseAttr(tag, 'rel') === 'alternate') {
      const lang = parseAttr(tag, 'hreflang');
      const href = parseAttr(tag, 'href');

      if (lang !== undefined && href !== undefined) {
        map.set(lang, href);
      }
    }
  }

  return map;
};

const extractMarkdownAlternates = (html: string): string[] => {
  const results: string[] = [];

  for (const match of html.matchAll(/<link\b[^>]*>/giu)) {
    const [tag] = match;

    if (
      parseAttr(tag, 'rel') === 'alternate' &&
      parseAttr(tag, 'type') === 'text/markdown'
    ) {
      const href = parseAttr(tag, 'href');

      if (href !== undefined) {
        results.push(href);
      }
    }
  }

  return results;
};

const extractCanonicals = (html: string): string[] => {
  const results: string[] = [];

  for (const match of html.matchAll(/<link\b[^>]*>/giu)) {
    const [tag] = match;

    if (parseAttr(tag, 'rel') === 'canonical') {
      const href = parseAttr(tag, 'href');

      if (href !== undefined) {
        results.push(href);
      }
    }
  }

  return results;
};

const extractJsonLdScripts = (html: string): JsonValue[] =>
  [
    ...html.matchAll(
      /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>(?<body>[\s\S]*?)<\/script>/giu
    ),
  ].map((match) => parseJsonValue(match.groups?.['body'] ?? '{}'));

const extractHeadingLevels = (html: string): number[] =>
  [...html.matchAll(/<h(?<level>[1-6])\b/giu)].map((match) =>
    Number(match.groups?.['level'])
  );

const checkResponseHeaderViolations = (route: RouteRender): string[] => {
  const violations: string[] = [];

  if (route.response.status !== 200) {
    violations.push(`${route.path}: status ${String(route.response.status)}`);
  }

  const cacheControl = route.response.headers.get('cache-control');

  if (cacheControl !== DEFAULT_HTML_CACHE_CONTROL) {
    violations.push(
      `${route.path}: expected Cache-Control "${DEFAULT_HTML_CACHE_CONTROL}", got "${String(cacheControl)}"`
    );
  }

  if (route.response.headers.get('vary') !== 'Accept, Accept-Encoding') {
    violations.push(
      `${route.path}: expected Vary: Accept, Accept-Encoding, got ${String(route.response.headers.get('vary'))}`
    );
  }

  const expectedMdUrl = toMarkdownUrl(route.url);
  const linkHeader = route.response.headers.get('link') ?? '';

  if (
    !linkHeader.includes(
      `<${expectedMdUrl}>; rel="alternate"; type="text/markdown"`
    )
  ) {
    violations.push(
      `${route.path}: missing Link alternate text/markdown header`
    );
  }

  if (
    !linkHeader.includes(
      `<${ORIGIN}/llms.txt>; rel="describedby"; type="text/plain"`
    )
  ) {
    violations.push(`${route.path}: missing Link describedby /llms.txt header`);
  }

  if (route.response.headers.get('x-content-type-options') !== 'nosniff') {
    violations.push(`${route.path}: missing nosniff`);
  }

  return violations;
};

const checkSocialMetaViolations = (route: RouteRender): string[] => {
  const violations: string[] = [];
  const isEn = route.path === '/en' || route.path.startsWith('/en/');
  const expectedLocale = isEn ? 'en_GB' : 'fr_FR';
  const expectedAlternate = isEn ? 'fr_FR' : 'en_GB';

  if (extractMetaContent(route.html, 'property', 'og:url') !== route.url) {
    violations.push(`${route.path}: og:url mismatch`);
  }

  if (
    extractMetaContent(route.html, 'property', 'og:locale') !== expectedLocale
  ) {
    violations.push(`${route.path}: og:locale mismatch`);
  }

  if (
    extractMetaContent(route.html, 'property', 'og:locale:alternate') !==
    expectedAlternate
  ) {
    violations.push(`${route.path}: og:locale:alternate mismatch`);
  }

  const ogImage = extractMetaContent(route.html, 'property', 'og:image') ?? '';

  if (!ogImage.startsWith(`${ORIGIN}/`)) {
    violations.push(`${route.path}: invalid og:image (${ogImage})`);
  }

  if (
    !(
      Number(extractMetaContent(route.html, 'property', 'og:image:width')) > 0
    ) ||
    !(Number(extractMetaContent(route.html, 'property', 'og:image:height')) > 0)
  ) {
    violations.push(`${route.path}: missing og:image dimensions`);
  }

  if (
    !extractMetaContent(route.html, 'property', 'og:image:alt')?.trim() ||
    extractMetaContent(route.html, 'name', 'twitter:card') !==
      'summary_large_image' ||
    !extractMetaContent(route.html, 'name', 'twitter:image:alt')?.trim()
  ) {
    violations.push(`${route.path}: incomplete social card tags`);
  }

  return violations;
};

const checkMetadataViolations = (route: RouteRender): string[] => {
  const violations = checkResponseHeaderViolations(route);
  const canonicals = extractCanonicals(route.html);

  if (canonicals.length !== 1 || canonicals[0] !== route.url) {
    violations.push(
      `${route.path}: canonical mismatch (${canonicals.join(', ')})`
    );
  }

  const expectedMdUrl = toMarkdownUrl(route.url);
  const mdAlternates = extractMarkdownAlternates(route.html);

  if (mdAlternates.length !== 1 || mdAlternates[0] !== expectedMdUrl) {
    violations.push(
      `${route.path}: <link rel="alternate" type="text/markdown"> mismatch (${mdAlternates.join(', ')})`
    );
  }

  const title = /<title>(?<title>[^<]+)<\/title>/iu
    .exec(route.html)
    ?.groups?.['title']?.trim();

  if (!title || title.length <= 5) {
    violations.push(`${route.path}: missing title`);
  }

  const description = extractMetaContent(
    route.html,
    'name',
    'description'
  )?.trim();

  if (!description || description.length <= 20) {
    violations.push(`${route.path}: missing description`);
  }

  violations.push(...checkSocialMetaViolations(route));

  return violations;
};

const checkFaqTruthfulness = (
  route: RouteRender,
  faqNode: JsonObject
): string[] => {
  const violations: string[] = [];
  const questions = faqNode['mainEntity'];

  if (!Array.isArray(questions) || questions.length === 0) {
    violations.push(`${route.path}: empty FAQPage mainEntity`);

    return violations;
  }

  const visibleText = extractVisibleBodyText(route.html);

  for (const entry of questions.filter(isJsonObject)) {
    const questionName = entry['name'];
    const answer = entry['acceptedAnswer'];
    const answerText = isJsonObject(answer) ? answer['text'] : undefined;

    if (
      isString(questionName) &&
      !visibleText.includes(questionName.replaceAll(/\s+/gu, ' ').trim())
    ) {
      violations.push(`${route.path}: invisible FAQ question ${questionName}`);
    }

    if (
      isString(answerText) &&
      !visibleText.includes(answerText.replaceAll(/\s+/gu, ' ').trim())
    ) {
      const label = isString(questionName) ? questionName : 'question';

      violations.push(`${route.path}: invisible FAQ answer for ${label}`);
    }
  }

  return violations;
};

const checkPreloadIntegrity = (route: RouteRender): string[] => {
  const violations: string[] = [];
  const avifSources = [
    ...route.html.matchAll(/<source\b[^>]*type=["']image\/avif["'][^>]*>/giu),
  ].map((match) => ({
    sizes: parseAttr(match[0], 'sizes') ?? '',
    srcSet: parseAttr(match[0], 'srcset') ?? '',
  }));

  for (const match of route.html.matchAll(
    /<link\b[^>]*rel=["']preload["'][^>]*as=["']image["'][^>]*>/giu
  )) {
    const [tag] = match;
    const plSrcSet = parseAttr(tag, 'imagesrcset');
    const plSizes = parseAttr(tag, 'imagesizes') ?? '';
    const plHref = parseAttr(tag, 'href');

    if (plSrcSet) {
      const matched = avifSources.find(
        (source) => source.srcSet === plSrcSet && source.sizes === plSizes
      );

      if (!matched) {
        violations.push(
          `${route.path}: image preload imagesrcset/imagesizes has no matching <source>`
        );
      }
    } else if (plHref && !route.html.includes(`src="${plHref}"`)) {
      violations.push(`${route.path}: unused image preload href (${plHref})`);
    }
  }

  const highPriorityImgs = [
    ...route.html.matchAll(/<img\b[^>]*fetchpriority=["']high["'][^>]*>/giu),
  ];

  if (highPriorityImgs.length > 1) {
    violations.push(
      `${route.path}: multiple fetchpriority="high" images (${String(highPriorityImgs.length)})`
    );
  }

  return violations;
};

const collectObjectsByType = (
  value: JsonValue | undefined,
  targetType: string,
  found: JsonObject[]
): void => {
  if (Array.isArray(value)) {
    for (const item of value) {
      collectObjectsByType(item, targetType, found);
    }

    return;
  }

  if (!isJsonObject(value)) {
    return;
  }

  if (getNodeTypes(value).includes(targetType)) {
    found.push(value);
  }

  for (const child of Object.values(value)) {
    collectObjectsByType(child, targetType, found);
  }
};

const checkVacationRentalAndOffers = (
  route: RouteRender,
  doc: JsonObject
): string[] => {
  const violations: string[] = [];
  const rentals: JsonObject[] = [];
  collectObjectsByType(doc, 'VacationRental', rentals);

  if (!route.path.includes('/hebergements/') && rentals.length > 0) {
    violations.push(
      `${route.path}: unexpected VacationRental node on non-housing route`
    );
  }

  for (const rental of rentals) {
    const { containsPlace, image: images } = rental;
    const occupancy = isJsonObject(containsPlace)
      ? containsPlace['occupancy']
      : undefined;

    if (
      !isString(rental['identifier']) ||
      !isNumber(rental['latitude']) ||
      !isNumber(rental['longitude']) ||
      !Array.isArray(images) ||
      images.length < 8 ||
      !isJsonObject(occupancy) ||
      !isNumber(occupancy['value'])
    ) {
      violations.push(
        `${route.path}: incomplete VacationRental rich-result fields`
      );
    }
  }

  const offers: JsonObject[] = [];
  collectObjectsByType(doc, 'Offer', offers);

  for (const offer of offers) {
    if (
      offer['priceCurrency'] !== undefined &&
      offer['price'] === undefined &&
      offer['priceSpecification'] === undefined
    ) {
      violations.push(
        `${route.path}: Offer emits priceCurrency without price or priceSpecification`
      );
    }
  }

  return violations;
};

const checkGraphReferences = (
  route: RouteRender,
  nodes: readonly JsonObject[]
): string[] => {
  const definedIds = new Set<string>();
  const duplicateDefinedIds = new Set<string>();
  const referencedIds = new Set<string>();
  const violations: string[] = [];

  for (const node of nodes) {
    collectGraphIds(node, definedIds, duplicateDefinedIds, referencedIds, true);
  }

  for (const dupId of duplicateDefinedIds) {
    violations.push(`${route.path}: duplicate @id definition ${dupId}`);
  }

  for (const refId of referencedIds) {
    if (refId.startsWith(ORIGIN) && !definedIds.has(refId)) {
      violations.push(`${route.path}: dangling @id reference ${refId}`);
    }
  }

  for (const id of [...definedIds, ...referencedIds]) {
    if (id.startsWith(`${ORIGIN}#`)) {
      violations.push(`${route.path}: unnormalized root fragment @id ${id}`);
    }
  }

  const logoNode = nodes.find((node) => node['@id'] === `${ORIGIN}/#logo`);

  if (logoNode) {
    const logoUrl = isString(logoNode['url']) ? logoNode['url'] : '';
    const logoWidth = isNumber(logoNode['width']) ? logoNode['width'] : 0;
    const logoHeight = isNumber(logoNode['height']) ? logoNode['height'] : 0;

    if (logoUrl.endsWith('.svg') || logoWidth < 112 || logoHeight < 112) {
      violations.push(
        `${route.path}: Organization logo must be raster >= 112x112 (${logoUrl} ${String(logoWidth)}x${String(logoHeight)})`
      );
    }
  } else {
    violations.push(`${route.path}: missing Organization #logo node`);
  }

  return violations;
};

const checkGraphViolations = (
  route: RouteRender,
  noFaqRoutes: ReadonlySet<string>
): string[] => {
  const violations: string[] = [];
  const scripts = extractJsonLdScripts(route.html);

  if (scripts.length !== 1) {
    return [
      `${route.path}: expected 1 JSON-LD script, got ${String(scripts.length)}`,
    ];
  }

  const [doc] = scripts;

  if (!isJsonObject(doc) || doc['@context'] !== 'https://schema.org') {
    return [`${route.path}: invalid JSON-LD @context`];
  }

  const graph = doc['@graph'];

  if (!Array.isArray(graph)) {
    return [`${route.path}: missing JSON-LD @graph`];
  }

  const nodes = graph.filter(isJsonObject);
  const types = new Set(nodes.flatMap(getNodeTypes));

  for (const requiredType of [
    'Organization',
    'Person',
    'LodgingBusiness',
    'WebSite',
    'BreadcrumbList',
    'ImageObject',
  ]) {
    if (!types.has(requiredType)) {
      violations.push(`${route.path}: missing @graph type ${requiredType}`);
    }
  }

  const hasWebPage = [
    'WebPage',
    'AboutPage',
    'ContactPage',
    'CollectionPage',
    'ImageGallery',
  ].some((pageType) => types.has(pageType));

  if (!hasWebPage) {
    violations.push(`${route.path}: missing WebPage subtype in @graph`);
  }

  if (route.path.includes('/hebergements/') && !types.has('VacationRental')) {
    violations.push(`${route.path}: missing VacationRental on housing page`);
  }

  violations.push(
    ...checkGraphReferences(route, nodes),
    ...checkVacationRentalAndOffers(route, doc)
  );

  const faqNodes = nodes.filter((node) =>
    getNodeTypes(node).includes('FAQPage')
  );

  if (noFaqRoutes.has(route.path) && faqNodes.length > 0) {
    violations.push(`${route.path}: emitted FAQPage without visible Q&A`);
  }

  for (const faqNode of faqNodes) {
    violations.push(...checkFaqTruthfulness(route, faqNode));
  }

  return violations;
};

const checkImageOnDisk = (src: string, context: string): string | undefined => {
  const [rawPath] = src.split('?');
  const cleanPath = decodeURIComponent(rawPath ?? src);

  if (!cleanPath.startsWith('/')) {
    return undefined;
  }

  return existsSync(path.join(PUBLIC_DIR, cleanPath))
    ? undefined
    : `${context}: missing image file on disk (${cleanPath})`;
};

const checkHeadingViolations = (route: RouteRender): string[] => {
  const violations: string[] = [];
  const headings = extractHeadingLevels(route.html);
  const h1Count = headings.filter((level) => level === 1).length;

  if (h1Count !== 1) {
    violations.push(`${route.path}: expected 1 <h1>, got ${String(h1Count)}`);
  }

  for (let i = 1; i < headings.length; i += 1) {
    const prev = headings[i - 1] ?? 1;
    const curr = headings[i] ?? 1;

    if (curr - prev > 1) {
      violations.push(
        `${route.path}: skipped heading h${String(prev)} -> h${String(curr)}`
      );
    }
  }

  return violations;
};

const checkMediaViolations = (route: RouteRender): string[] => {
  const violations: string[] = [];

  for (const match of route.html.matchAll(/<img\b[^>]*>/giu)) {
    const [tag] = match;
    const src = parseAttr(tag, 'src') ?? '';
    const alt = parseAttr(tag, 'alt');
    const ariaHidden = parseAttr(tag, 'aria-hidden');

    if (
      !(Number(parseAttr(tag, 'width')) > 0) ||
      !(Number(parseAttr(tag, 'height')) > 0)
    ) {
      violations.push(`${route.path}: img missing width/height (${src})`);
    }

    if (ariaHidden !== 'true' && !alt?.trim()) {
      violations.push(`${route.path}: img missing alt (${src})`);
    }

    const diskErr = checkImageOnDisk(src, route.path);

    if (diskErr !== undefined) {
      violations.push(diskErr);
    }
  }

  for (const match of route.html.matchAll(/<source\b[^>]*>/giu)) {
    const [tag] = match;
    const srcSet = parseAttr(tag, 'srcset');

    if (!srcSet) {
      continue;
    }

    for (const candidate of srcSet.split(',')) {
      const [urlPart] = candidate.trim().split(/\s+/u);

      if (urlPart) {
        const diskErr = checkImageOnDisk(urlPart, `${route.path} srcset`);

        if (diskErr !== undefined) {
          violations.push(diskErr);
        }
      }
    }
  }

  for (const match of route.html.matchAll(
    /<picture\b[^>]*>[\s\S]*?<\/picture>/giu
  )) {
    const [pictureHtml] = match;

    if (
      /en-vendee\.png/iu.test(pictureHtml) &&
      /type=["']image\/avif["']/iu.test(pictureHtml)
    ) {
      violations.push(
        `${route.path}: transparent PNG emitted opaque AVIF source`
      );
    }
  }

  return violations;
};

const checkDomAndCwvViolations = (
  route: RouteRender,
  heroRoutes: ReadonlySet<string>
): string[] => {
  const violations = [
    ...checkHeadingViolations(route),
    ...checkMediaViolations(route),
    ...checkPreloadIntegrity(route),
  ];

  if (
    heroRoutes.has(route.path) &&
    !/<link\b[^>]*rel="preload"[^>]*as="image"[^>]*fetchpriority="high"/iu.test(
      route.html
    )
  ) {
    violations.push(`${route.path}: missing high-priority LCP preload`);
  }

  if (
    route.path !== '/book' &&
    route.path !== '/en/book' &&
    route.html.includes('client="load"')
  ) {
    violations.push(`${route.path}: unexpected eager client:load island`);
  }

  return violations;
};

const collectIdsByPath = (
  renderedRoutes: readonly RouteRender[]
): Map<string, Set<string>> => {
  const idsByPath = new Map<string, Set<string>>();

  for (const route of renderedRoutes) {
    const ids = new Set<string>();

    for (const match of route.html.matchAll(
      /\bid=(?:"(?<dq>[^"]+)"|'(?<sq>[^']+)')/giu
    )) {
      const id = match.groups?.['dq'] ?? match.groups?.['sq'];

      if (id) {
        ids.add(id);
      }
    }

    idsByPath.set(route.path, ids);
  }

  return idsByPath;
};

const collectInternalLinksAndViolations = (
  renderedRoutes: readonly RouteRender[]
): InternalLinkAuditResult => {
  const internalPaths = new Set<string>();
  const idsByPath = collectIdsByPath(renderedRoutes);
  const violations: string[] = [];

  for (const route of renderedRoutes) {
    for (const match of route.html.matchAll(/<a\b[^>]*>/giu)) {
      const [tag] = match;
      const href = parseAttr(tag, 'href');

      if (!href) {
        continue;
      }

      if (
        /^https?:\/\/www\.(?:lepetitsaintthomas|leclosdupetitsaintthomas)\.com/iu.test(
          href
        )
      ) {
        violations.push(`${route.path}: non-canonical www link (${href})`);
      }

      if (href.startsWith('#') && href.length > 1) {
        const fragment = href.slice(1);

        if (!idsByPath.get(route.path)?.has(fragment)) {
          violations.push(`${route.path}: broken same-page #${fragment}`);
        }

        continue;
      }

      if (href.startsWith('/')) {
        const [rawPath, fragment] = href.split('#');
        const [cleanPath] = (rawPath ?? '/').split('?');

        if (cleanPath) {
          internalPaths.add(cleanPath);

          if (
            fragment &&
            idsByPath.has(cleanPath) &&
            !idsByPath.get(cleanPath)?.has(fragment)
          ) {
            violations.push(
              `${route.path}: broken fragment #${fragment} on ${cleanPath}`
            );
          }
        }
      }
    }
  }

  return { internalPaths, violations };
};

const checkMarkdownBodyViolations = (
  routePath: string,
  markdown: string
): string[] => {
  const violations: string[] = [];

  if (
    !markdown.startsWith('---\n') ||
    !markdown.includes('\n# ') ||
    markdown.includes('<script') ||
    markdown.includes('<!doctype')
  ) {
    violations.push(
      `${routePath}: markdown body malformed or contains HTML noise`
    );
  }

  const mdBodyOnly = markdown.replace(/^---[\s\S]*?---\n+/u, '');
  const mdHeadings = [...mdBodyOnly.matchAll(/^(?<hashes>#{1,6})\s/gmu)].map(
    (m) => (m.groups?.['hashes'] ?? '#').length
  );

  for (let i = 1; i < mdHeadings.length; i += 1) {
    const prev = mdHeadings[i - 1] ?? 1;
    const curr = mdHeadings[i] ?? 1;

    if (curr - prev > 1) {
      violations.push(
        `${routePath}: skipped Markdown heading h${String(prev)} -> h${String(curr)}`
      );
    }
  }

  return violations;
};

describe('lpst-housing built Worker SEO & copy-invariance audit', () => {
  let worker: WorkerFetcher;
  let renderedRoutes: RouteRender[] = [];
  const renderedByUrl = new Map<string, RouteRender>();

  beforeAll(async () => {
    worker = await loadWorker();
    const sitemapEntries = getSitemapEntries();

    renderedRoutes = await Promise.all(
      sitemapEntries.map(async (entry) => {
        const parsed = new URL(entry.url);
        const response = await fetchFromWorker(worker, new Request(entry.url));
        const html = await response.text();

        return {
          html,
          path: parsed.pathname,
          response,
          url: entry.url,
        };
      })
    );

    for (const route of renderedRoutes) {
      renderedByUrl.set(route.url, route);
    }
  }, 30_000);

  test('every built route returns 200 with expected HTML cache headers, security headers, exact canonical, and social metadata', () => {
    expect(renderedRoutes.length).toBe(46);

    const violations = renderedRoutes.flatMap(checkMetadataViolations);

    expect(violations).toEqual([]);
  });

  test('every route declares bidirectional reciprocal hreflang (fr, en, x-default) matching sitemap-index.xml -> sitemap.xml', async () => {
    const violations: string[] = [];

    for (const route of renderedRoutes) {
      const alternates = extractHreflangs(route.html);
      const frHref = alternates.get('fr');
      const enHref = alternates.get('en');
      const xDefaultHref = alternates.get('x-default');

      if (!frHref || !enHref || xDefaultHref !== frHref) {
        violations.push(`${route.path}: invalid hreflang set`);
        continue;
      }

      const frTarget = renderedByUrl.get(frHref);
      const enTarget = renderedByUrl.get(enHref);

      if (!frTarget || !enTarget) {
        violations.push(`${route.path}: hreflang target missing from routes`);
        continue;
      }

      if (extractHreflangs(frTarget.html).get('en') !== enHref) {
        violations.push(`${frTarget.path}: missing reciprocal en -> ${enHref}`);
      }

      if (extractHreflangs(enTarget.html).get('fr') !== frHref) {
        violations.push(`${enTarget.path}: missing reciprocal fr -> ${frHref}`);
      }
    }

    expect(violations).toEqual([]);

    const [indexRes, sitemapRes, robotsRes, manifestRes] = await Promise.all([
      fetchFromWorker(worker, new Request(`${ORIGIN}/sitemap-index.xml`)),
      fetchFromWorker(worker, new Request(`${ORIGIN}/sitemap.xml`)),
      fetchFromWorker(worker, new Request(`${ORIGIN}/robots.txt`)),
      fetchFromWorker(worker, new Request(`${ORIGIN}/manifest.webmanifest`)),
    ]);

    expect(indexRes.status).toBe(200);
    const indexXml = await indexRes.text();

    expect(indexXml).toContain('<sitemapindex');
    expect(indexXml).toContain(`<loc>${ORIGIN}/sitemap.xml</loc>`);

    expect(sitemapRes.status).toBe(200);
    const sitemapXml = await sitemapRes.text();
    const locs = [...sitemapXml.matchAll(/<loc>(?<loc>[^<]+)<\/loc>/gu)].map(
      (m) => m.groups?.['loc'] ?? ''
    );

    expect(new Set(locs).size).toBe(renderedRoutes.length);
    expect(renderedRoutes.every((route) => locs.includes(route.url))).toBe(
      true
    );

    expect(robotsRes.status).toBe(200);
    const robotsTxt = await robotsRes.text();

    expect(robotsTxt).toContain(`Sitemap: ${ORIGIN}/sitemap.xml`);
    expect(robotsTxt).toContain(`Sitemap: ${ORIGIN}/sitemap-index.xml`);
    expect(robotsTxt).toContain('Disallow: /api/');
    expect(robotsTxt).toContain(`# LLMs Index: ${ORIGIN}/llms.txt`);
    expect(robotsTxt).toContain(
      `# LLMs Full Documentation: ${ORIGIN}/llms-full.txt`
    );

    for (const bot of [
      ...AI_SEARCH_CITATION_CRAWLERS,
      ...AI_TRAINING_GROUNDING_CRAWLERS,
    ]) {
      expect(robotsTxt).toContain(`User-agent: ${bot}`);
    }

    expect(manifestRes.status).toBe(200);
    const manifestJson = parseJsonValue(await manifestRes.text());

    expect(isJsonObject(manifestJson)).toBe(true);

    if (isJsonObject(manifestJson)) {
      expect(manifestJson['theme_color']).toBe('#ede9e4');
      expect(manifestJson['background_color']).toBe('#ede9e4');
    }
  });

  test('build-generated /llms.txt, /llms-full.txt, Accept: text/markdown, .md routes, semantic landmarks, and no-JS FR/EN content work end-to-end', async () => {
    const builtLlmsPath = path.join(BUILT_ASSETS_DIR, 'llms.txt');
    const builtLlmsFullPath = path.join(BUILT_ASSETS_DIR, 'llms-full.txt');

    expect(existsSync(builtLlmsPath)).toBe(true);
    expect(existsSync(builtLlmsFullPath)).toBe(true);
    expect(readFileSync(builtLlmsPath, 'utf-8')).toBe(renderLlmsTxt());
    expect(readFileSync(builtLlmsFullPath, 'utf-8')).toBe(renderLlmsFullTxt());

    const [llmsRes, llmsFullRes] = await Promise.all([
      fetchFromWorker(worker, new Request(`${ORIGIN}/llms.txt`)),
      fetchFromWorker(worker, new Request(`${ORIGIN}/llms-full.txt`)),
    ]);

    expect(llmsRes.status).toBe(200);
    expect(await llmsRes.text()).toBe(renderLlmsTxt());
    expect(llmsFullRes.status).toBe(200);
    expect(await llmsFullRes.text()).toBe(renderLlmsFullTxt());

    const headersContent = readFileSync(BUILT_HEADERS_PATH, 'utf-8');

    expect(headersContent).toContain('/llms.txt');
    expect(headersContent).toContain('/llms-full.txt');

    const mdViolations: string[] = [];

    await Promise.all(
      renderedRoutes.map(async (route) => {
        const mainMatches = route.html.match(/<main\b/giu) ?? [];

        if (mainMatches.length !== 1) {
          mdViolations.push(
            `${route.path}: expected 1 <main> landmark, got ${String(mainMatches.length)}`
          );
        }

        if (!/<address\b/iu.test(route.html)) {
          mdViolations.push(`${route.path}: missing <address> landmark`);
        }

        const expectedMdUrl = toMarkdownUrl(route.url);
        const [negotiatedRes, companionRes] = await Promise.all([
          fetchFromWorker(
            worker,
            new Request(route.url, {
              headers: { accept: 'text/markdown, text/html;q=0.9, */*;q=0.8' },
            })
          ),
          fetchFromWorker(worker, new Request(expectedMdUrl)),
        ]);

        if (negotiatedRes.status !== 200) {
          mdViolations.push(
            `${route.path}: Accept text/markdown returned ${String(negotiatedRes.status)}`
          );
        }

        if (companionRes.status !== 200) {
          mdViolations.push(
            `${expectedMdUrl}: companion .md returned ${String(companionRes.status)}`
          );
        }

        if (
          negotiatedRes.headers.get('content-type') !==
          'text/markdown; charset=utf-8'
        ) {
          mdViolations.push(`${route.path}: wrong negotiated content-type`);
        }

        if (
          companionRes.headers.get('content-type') !==
          'text/markdown; charset=utf-8'
        ) {
          mdViolations.push(`${expectedMdUrl}: wrong companion content-type`);
        }

        if (
          !(companionRes.headers.get('link') ?? '').includes(
            `<${route.url}>; rel="canonical"`
          )
        ) {
          mdViolations.push(`${expectedMdUrl}: missing canonical Link header`);
        }

        const [negotiatedBody, companionBody] = await Promise.all([
          negotiatedRes.text(),
          companionRes.text(),
        ]);

        if (negotiatedBody !== companionBody) {
          mdViolations.push(
            `${route.path}: Accept: text/markdown body diverged from ${expectedMdUrl}`
          );
        }

        if (
          !(negotiatedRes.headers.get('cache-control') ?? '').startsWith(
            'private,'
          )
        ) {
          mdViolations.push(
            `${route.path}: negotiated Markdown must use private Cache-Control to avoid CDN cache poisoning`
          );
        }

        if (companionRes.headers.get('vary') !== 'Accept-Encoding') {
          mdViolations.push(
            `${expectedMdUrl}: companion .md should use Vary: Accept-Encoding`
          );
        }

        mdViolations.push(
          ...checkMarkdownBodyViolations(route.path, negotiatedBody)
        );
      })
    );

    expect(mdViolations).toEqual([]);

    // Verify edge cases: curl default (*/*) gets HTML, q=0 gets HTML, RFC 9110 wildcard precedence,
    // percent-encoded paths, HEAD works, /en/index.md 301s to /en.md, /book.md/ 301s to /book.md,
    // unknown .md & unknown */index.md & prototype property return 404, malformed % returns 400.
    const [
      curlDefault,
      qZeroMd,
      wildcardBeatsMd,
      encodedNegotiated,
      encodedMd,
      headMd,
      enIndexMdRedirect,
      trailingMdRedirect,
      missingMd,
      missingIndexMd,
      malformedPercentMd,
      protoMd404,
    ] = await Promise.all([
      fetchFromWorker(
        worker,
        new Request(`${ORIGIN}/book`, { headers: { accept: '*/*' } })
      ),
      fetchFromWorker(
        worker,
        new Request(`${ORIGIN}/book`, {
          headers: { accept: 'text/markdown;q=0, text/html;q=1' },
        })
      ),
      fetchFromWorker(
        worker,
        new Request(`${ORIGIN}/book`, {
          headers: { accept: 'text/markdown;q=0.5, */*;q=0.9' },
        })
      ),
      fetchFromWorker(
        worker,
        new Request(`${ORIGIN}/%62ook`, {
          headers: { accept: 'text/markdown' },
        })
      ),
      fetchFromWorker(worker, new Request(`${ORIGIN}/%62ook.md`)),
      fetchFromWorker(
        worker,
        new Request(`${ORIGIN}/book.md`, { method: 'HEAD' })
      ),
      fetchFromWorker(worker, new Request(`${ORIGIN}/en/index.md`)),
      fetchFromWorker(worker, new Request(`${ORIGIN}/book.md/`)),
      fetchFromWorker(worker, new Request(`${ORIGIN}/unknown-page.md`)),
      fetchFromWorker(worker, new Request(`${ORIGIN}/nonexistent/index.md`)),
      fetchFromWorker(worker, new Request(`${ORIGIN}/%c0%af.md`)),
      fetchFromWorker(
        worker,
        new Request(`${ORIGIN}/hebergements/constructor.md`)
      ),
    ]);

    expect(curlDefault.headers.get('content-type')).toContain('text/html');
    expect(qZeroMd.headers.get('content-type')).toContain('text/html');
    expect(wildcardBeatsMd.headers.get('content-type')).toContain('text/html');
    expect(encodedNegotiated.status).toBe(200);
    expect(encodedNegotiated.headers.get('content-type')).toBe(
      'text/markdown; charset=utf-8'
    );
    expect(encodedMd.status).toBe(200);
    expect(encodedMd.headers.get('content-type')).toBe(
      'text/markdown; charset=utf-8'
    );
    expect(headMd.status).toBe(200);
    expect(headMd.headers.get('content-type')).toBe(
      'text/markdown; charset=utf-8'
    );
    expect(await headMd.text()).toBe('');
    expect(enIndexMdRedirect.status).toBe(301);
    expect(enIndexMdRedirect.headers.get('location')).toBe(`${ORIGIN}/en.md`);
    expect(trailingMdRedirect.status).toBe(301);
    expect(trailingMdRedirect.headers.get('location')).toBe(
      `${ORIGIN}/book.md`
    );
    expect(missingMd.status).toBe(404);
    expect(missingMd.headers.get('cache-control')).toBe('no-store');
    expect(missingMd.headers.get('x-robots-tag')).toBe('noindex, nofollow');
    expect(missingIndexMd.status).toBe(404);
    expect(missingIndexMd.headers.get('cache-control')).toBe('no-store');
    expect(missingIndexMd.headers.get('x-robots-tag')).toBe(
      'noindex, nofollow'
    );
    expect(malformedPercentMd.status).toBe(400);
    expect(protoMd404.status).toBe(404);

    // Verify raw no-JS SSR HTML contains full FR & EN differentiators and semantic <dl>/<article>.
    const frVillaHtml =
      renderedByUrl.get(`${ORIGIN}/hebergements/la-villa-arty`)?.html ?? '';
    const enVillaHtml =
      renderedByUrl.get(`${ORIGIN}/en/hebergements/la-villa-arty`)?.html ?? '';
    const frBookHtml = renderedByUrl.get(`${ORIGIN}/book`)?.html ?? '';
    const enBookHtml = renderedByUrl.get(`${ORIGIN}/en/book`)?.html ?? '';
    const frServicesHtml = renderedByUrl.get(`${ORIGIN}/services`)?.html ?? '';
    const enServicesHtml =
      renderedByUrl.get(`${ORIGIN}/en/services`)?.html ?? '';
    const frContactHtml = renderedByUrl.get(`${ORIGIN}/contact`)?.html ?? '';

    expect(frVillaHtml).toContain('La Villa Arty');
    expect(frVillaHtml).toContain('Sauna finlandais');
    expect(frVillaHtml).toContain('<dl');
    expect(frVillaHtml).toContain('<dt');
    expect(frVillaHtml).toContain('<article');
    expect(enVillaHtml).toContain('La Villa Arty');
    expect(enVillaHtml).toContain('Finnish sauna');
    expect(frBookHtml).not.toContain(
      'Trois configurations 4 étoiles à La Garnache'
    );
    expect(enBookHtml).not.toContain(
      'Three 4-star heritage options in La Garnache, Vendée'
    );
    expect(frServicesHtml).toContain('Le Brunché');
    expect(frServicesHtml).toContain('120 €');
    expect(enServicesHtml).toContain('Le Brunché');
    expect(enServicesHtml).toContain('€120');
    expect(frContactHtml).toContain('<dl');
    expect(frContactHtml).toContain('16 Grand Rue');
  });

  test('every route emits a single valid interconnected JSON-LD @graph with VacationRental on housings and truthful FAQPage only on Q&A pages', () => {
    const noFaqRoutes = new Set([
      '/',
      '/en',
      '/about',
      '/en/about',
      '/activities',
      '/en/activities',
      '/gallery',
      '/en/gallery',
      '/actualites',
      '/en/actualites',
    ]);

    const violations = renderedRoutes.flatMap((route) =>
      checkGraphViolations(route, noFaqRoutes)
    );

    expect(violations).toEqual([]);
  });

  test('every route has single <h1>, clean heading hierarchy, valid image alt + dimensions, existing AVIF/WebP srcset files, and LCP preload', () => {
    const heroRoutes = new Set([
      '/',
      '/en',
      '/about',
      '/en/about',
      '/activities',
      '/en/activities',
      '/services',
      '/en/services',
      '/contact',
      '/en/contact',
      '/gallery',
      '/en/gallery',
      '/hebergements/la-villa-arty',
      '/en/hebergements/la-villa-arty',
    ]);

    const violations = renderedRoutes.flatMap((route) =>
      checkDomAndCwvViolations(route, heroRoutes)
    );

    expect(violations).toEqual([]);

    const headersContent = readFileSync(BUILT_HEADERS_PATH, 'utf-8');

    expect(headersContent).toContain('/_astro/*');
    expect(headersContent).toContain('/_img/*');
    expect(headersContent).toContain('immutable');
  });

  test('every route has accessible nav landmarks, light-top nav contrast, non-contents <h1>, distinct FR/EN titles, and localized embeds', () => {
    const lightTopRoutes = new Set([
      '/gallery',
      '/en/gallery',
      '/book',
      '/en/book',
      '/privacy-policy',
      '/en/privacy-policy',
      '/terms-conditions',
      '/en/terms-conditions',
      '/contrat',
      '/en/contrat',
    ]);

    const routeViolations = (route: RouteRender): string[] => {
      const issues: string[] = [];

      for (const match of route.html.matchAll(/<nav\b[^>]*>/giu)) {
        if (!parseAttr(match[0], 'aria-label')?.trim()) {
          issues.push(`${route.path}: <nav> missing aria-label`);
        }
      }

      if (extractMetaContent(route.html, 'name', 'theme-color') !== '#ede9e4') {
        issues.push(`${route.path}: theme-color meta mismatch`);
      }

      if (
        lightTopRoutes.has(route.path) &&
        !route.html.includes('data-tone="on-light"')
      ) {
        issues.push(`${route.path}: light-top page missing on-light nav tone`);
      }

      if (/<h1\b[^>]*\bclass="[^"]*\bcontents\b/iu.test(route.html)) {
        issues.push(`${route.path}: <h1> uses display:contents`);
      }

      return issues;
    };

    const violations = renderedRoutes.flatMap(routeViolations);

    for (const route of renderedRoutes) {
      if (route.path.startsWith('/en')) {
        continue;
      }

      const enPath = route.path === '/' ? '/en' : `/en${route.path}`;
      const enRoute = renderedByUrl.get(`${ORIGIN}${enPath}`);
      const frTitle = /<title>(?<t>[^<]+)<\/title>/iu.exec(route.html)
        ?.groups?.['t'];
      const enTitle = enRoute
        ? /<title>(?<t>[^<]+)<\/title>/iu.exec(enRoute.html)?.groups?.['t']
        : undefined;

      if (frTitle && enTitle && frTitle === enTitle) {
        violations.push(
          `${route.path} & ${enPath}: duplicate FR/EN <title> (${frTitle})`
        );
      }
    }

    const enClosHtml =
      renderedByUrl.get(
        `${ORIGIN}/en/hebergements/le-clos-du-petit-saint-thomas`
      )?.html ?? '';

    expect(enClosHtml).not.toContain('alt="Le salon"');
    expect(enClosHtml).not.toContain('alt="L&#39;entrée"');
    expect(enClosHtml).not.toContain(`alt="L'entrée"`);

    const enContactHtml = renderedByUrl.get(`${ORIGIN}/en/contact`)?.html ?? '';

    expect(enContactHtml).toContain('!3m2!1sen!2sfr');
    expect(enContactHtml).toContain('!5m2!1sen!2sfr');
    expect(violations).toEqual([]);
  });

  test('zero broken internal links, zero www sister links, clean 301 canonicalization, and noindex 404 handling', async () => {
    const { internalPaths, violations } =
      collectInternalLinksAndViolations(renderedRoutes);

    const linkChecks = await Promise.all(
      [...internalPaths].map(async (targetPath) => {
        const res = await fetchFromWorker(
          worker,
          new Request(`${ORIGIN}${targetPath}`)
        );

        return { status: res.status, targetPath };
      })
    );

    for (const check of linkChecks) {
      if (![200, 301, 308].includes(check.status)) {
        violations.push(
          `broken internal link ${check.targetPath} (${String(check.status)})`
        );
      }
    }

    expect(violations).toEqual([]);

    const [
      httpTrailing,
      wwwTrailing,
      wwwMidDupSlash,
      housingRedirect,
      housingSingleHop,
      fr404,
      en404,
      protoSlug404,
      enProtoSlug404,
    ] = await Promise.all([
      fetchFromWorker(
        worker,
        new Request('http://leclosdupetitsaintthomas.com/book/')
      ),
      fetchFromWorker(
        worker,
        new Request('https://www.leclosdupetitsaintthomas.com/en/services/')
      ),
      fetchFromWorker(
        worker,
        new Request('https://www.leclosdupetitsaintthomas.com/en//about')
      ),
      fetchFromWorker(worker, new Request(`${ORIGIN}/housing`)),
      fetchFromWorker(
        worker,
        new Request('http://www.leclosdupetitsaintthomas.com/housing/')
      ),
      fetchFromWorker(
        worker,
        new Request(`${ORIGIN}/page-inexistante-seo-test`)
      ),
      fetchFromWorker(worker, new Request(`${ORIGIN}/en/nonexistent-seo-test`)),
      fetchFromWorker(worker, new Request(`${ORIGIN}/hebergements/toString`)),
      fetchFromWorker(
        worker,
        new Request(`${ORIGIN}/en/hebergements/constructor`)
      ),
    ]);

    expect(httpTrailing.status).toBe(301);
    expect(httpTrailing.headers.get('location')).toBe(`${ORIGIN}/book`);

    expect(wwwTrailing.status).toBe(301);
    expect(wwwTrailing.headers.get('location')).toBe(`${ORIGIN}/en/services`);

    expect(wwwMidDupSlash.status).toBe(301);
    expect(wwwMidDupSlash.headers.get('location')).toBe(`${ORIGIN}/en/about`);

    expect(housingRedirect.status).toBe(301);
    expect(housingRedirect.headers.get('location')).toBe(
      '/hebergements/le-clos-du-petit-saint-thomas'
    );

    expect(housingSingleHop.status).toBe(301);
    expect(housingSingleHop.headers.get('location')).toBe(
      `${ORIGIN}/hebergements/le-clos-du-petit-saint-thomas`
    );

    const notFoundPayloads = await Promise.all(
      [fr404, en404, protoSlug404, enProtoSlug404].map(async (res) => ({
        html: await res.text(),
        res,
      }))
    );

    for (const { html: notFoundHtml, res: notFoundRes } of notFoundPayloads) {
      expect(notFoundRes.status).toBe(404);
      expect(notFoundRes.headers.get('cache-control')).toBe('no-store');
      expect(notFoundRes.headers.get('x-robots-tag')).toBe('noindex, nofollow');
      expect(extractMetaContent(notFoundHtml, 'name', 'robots')).toBe(
        'noindex, nofollow'
      );
      expect(extractCanonicals(notFoundHtml)).toEqual([]);
      expect(extractHreflangs(notFoundHtml).size).toBe(0);
      expect(extractJsonLdScripts(notFoundHtml)).toEqual([]);
      expect(notFoundHtml).toContain('data-tone="on-light"');
      expect(notFoundHtml).toContain('href="/" hreflang="fr"');
      expect(notFoundHtml).toContain('href="/en" hreflang="en"');
    }
  });

  test('zero diff in visible human-facing copy across all 46 routes vs pre-edit baseline', () => {
    const baselineMap = new Map<string, CopyBaselineEntry>(
      Object.entries(copyBaseline)
    );

    expect(baselineMap.size).toBe(renderedRoutes.length);

    const diffs: string[] = [];

    for (const route of renderedRoutes) {
      const expected = baselineMap.get(route.path);

      if (!expected) {
        diffs.push(`${route.path}: missing baseline`);
        continue;
      }

      const fullVisibleText = extractVisibleBodyText(route.html);
      const actualHash = sha256Hex(fullVisibleText);

      if (
        fullVisibleText.length !== expected.length ||
        actualHash !== expected.sha256
      ) {
        diffs.push(
          `${route.path}: copy mismatch (len ${String(fullVisibleText.length)} vs ${String(expected.length)})`
        );
      }

      if (expected.preEditCollapsedSha256 !== undefined) {
        const collapsedHash = sha256Hex(
          extractCollapsedFaqBodyText(route.html)
        );

        if (collapsedHash !== expected.preEditCollapsedSha256) {
          diffs.push(`${route.path}: initial collapsed FAQ copy mismatch`);
        }
      }
    }

    expect(diffs).toEqual([]);
  });
});
