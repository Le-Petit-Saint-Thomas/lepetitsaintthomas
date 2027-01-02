import { Option, Schema } from 'effect';

export type JsonLdValue =
  | string
  | number
  | boolean
  | null
  | undefined
  | JsonLdNode
  | JsonLdValue[];

export interface JsonLdNode {
  [key: string]: JsonLdValue;
}

export type JsonLdData = JsonLdNode | JsonLdNode[];

export interface JsonLdGraph {
  readonly '@context': 'https://schema.org';
  readonly '@graph': readonly JsonLdNode[];
}

const stripContext = (node: JsonLdNode): JsonLdNode => {
  const result: JsonLdNode = {};

  for (const [key, value] of Object.entries(node)) {
    if (key !== '@context' && value !== undefined) {
      result[key] = value;
    }
  }

  return result;
};

/** Combines multiple Schema.org nodes into a single interconnected `@graph` document. */
export const buildJsonLdGraph = (
  nodes: readonly (JsonLdNode | null | undefined)[]
): JsonLdGraph => ({
  '@context': 'https://schema.org',
  '@graph': nodes.flatMap((node) =>
    node !== null && node !== undefined ? [stripContext(node)] : []
  ),
});

const encodeJsonLd = Schema.encodeUnknownOption(
  Schema.fromJsonString(Schema.Unknown)
);

/** Escape HTML/script-closing markup and Unicode line separators while retaining valid JSON. */
export const serializeJsonLd = (data: JsonLdData | JsonLdGraph): string =>
  Option.getOrElse(encodeJsonLd(data), () => '{}')
    .replaceAll('<', String.raw`\u003c`)
    .replaceAll('>', String.raw`\u003e`)
    .replaceAll('&', String.raw`\u0026`)
    .replaceAll('\u2028', String.raw`\u2028`)
    .replaceAll('\u2029', String.raw`\u2029`);

export interface RobotsRule {
  readonly allow?: string | readonly string[];
  readonly comment?: string | readonly string[];
  readonly disallow?: string | readonly string[];
  readonly userAgent: string | readonly string[];
}

export interface RobotsConfig {
  readonly additionalSitemaps?: readonly string[];
  readonly footerComments?: readonly string[];
  readonly headerComments?: readonly string[];
  readonly host?: string;
  readonly rules: RobotsRule | readonly RobotsRule[];
  readonly sitemap: string;
}

/**
 * Search-engine, answer-engine indexing, and live user-triggered citation
 * crawlers that retrieve up-to-date facts to answer and cite queries.
 */
export const AI_SEARCH_CITATION_CRAWLERS = [
  'Googlebot',
  'Bingbot',
  'Applebot',
  'OAI-SearchBot',
  'ChatGPT-User',
  'PerplexityBot',
  'Perplexity-User',
  'Claude-SearchBot',
  'Claude-User',
  'MistralAI-User',
  'DuckAssistBot',
] as const;

/**
 * AI foundation-model training and grounding crawlers. Kept in a dedicated
 * robots.txt rule group separate from search/citation crawlers so training
 * access can be audited or toggled independently without affecting live search.
 */
export const AI_TRAINING_GROUNDING_CRAWLERS = [
  'GPTBot',
  'ClaudeBot',
  'Google-Extended',
  'Applebot-Extended',
  'Meta-ExternalAgent',
  'Amazonbot',
  'CCBot',
] as const;

/**
 * Builds a structured robots.txt configuration that explicitly separates
 * search/citation crawlers from AI model training/grounding crawlers while
 * protecting `/api/` endpoints and advertising sitemaps + `/llms.txt`.
 */
export const buildAiFriendlyRobotsConfig = (options: {
  readonly disallow?: readonly string[];
  readonly origin: string;
  readonly trainingPolicy?: 'allow' | 'disallow';
}): RobotsConfig => {
  const normalizedOrigin = options.origin.replace(/\/+$/u, '');
  const disallowedPaths = options.disallow ?? ['/api/'];
  const trainingPolicy = options.trainingPolicy ?? 'allow';

  const trainingRule: RobotsRule =
    trainingPolicy === 'disallow'
      ? {
          comment: [
            '2. AI Model Training & Foundation Grounding Crawlers (POLICY: DISALLOW)',
            'Separated from search/citation crawlers above so live AI search citations remain unaffected.',
          ],
          disallow: '/',
          userAgent: AI_TRAINING_GROUNDING_CRAWLERS,
        }
      : {
          allow: '/',
          comment: [
            '2. AI Model Training & Foundation Grounding Crawlers (POLICY: ALLOW PUBLIC FACTS)',
            'Intentionally separated from search/citation crawlers above so training policy can be toggled independently.',
            'Public hospitality facts (menus, capacities, hours, location) are opted in to prevent LLM hallucinations.',
          ],
          disallow: disallowedPaths,
          userAgent: AI_TRAINING_GROUNDING_CRAWLERS,
        };

  return {
    additionalSitemaps: [`${normalizedOrigin}/sitemap-index.xml`],
    headerComments: [
      `Robots & AI Crawler Policy for ${normalizedOrigin}`,
      `LLMs Index: ${normalizedOrigin}/llms.txt`,
      `LLMs Full Documentation: ${normalizedOrigin}/llms-full.txt`,
      'Markdown Representation: send `Accept: text/markdown` on any page URL or request `<path>.md` (`/index.md` for home).',
    ],
    host: normalizedOrigin,
    rules: [
      {
        allow: '/',
        comment: [
          '1. Search, Answer-Engine Indexing & Live Citation Crawlers (POLICY: ALLOW)',
          'Explicitly allow search indexing and live user-triggered retrieval for accurate citations.',
        ],
        disallow: disallowedPaths,
        userAgent: AI_SEARCH_CITATION_CRAWLERS,
      },
      trainingRule,
      {
        allow: '/',
        comment: '3. Default Policy for All Other Crawlers',
        disallow: disallowedPaths,
        userAgent: '*',
      },
    ],
    sitemap: `${normalizedOrigin}/sitemap.xml`,
  };
};

const isReadonlyArray = <T>(value: T | readonly T[]): value is readonly T[] =>
  Array.isArray(value);

const toList = <T>(value: T | readonly T[] | undefined): readonly T[] => {
  if (value === undefined) {
    return [];
  }

  return isReadonlyArray(value) ? value : [value];
};

const formatCommentLine = (line: string): string =>
  line.length === 0 ? '#' : `# ${line}`;

/** Serializes a structured robots.txt configuration to plain text. */
export const formatRobotsTxt = (config: RobotsConfig): string => {
  const lines: string[] = [];

  if (config.headerComments !== undefined && config.headerComments.length > 0) {
    for (const comment of config.headerComments) {
      lines.push(formatCommentLine(comment));
    }

    lines.push('');
  }

  for (const rule of toList(config.rules)) {
    for (const comment of toList(rule.comment)) {
      lines.push(formatCommentLine(comment));
    }

    for (const agent of toList(rule.userAgent)) {
      lines.push(`User-agent: ${agent}`);
    }

    for (const allow of toList(rule.allow)) {
      lines.push(`Allow: ${allow}`);
    }

    for (const disallow of toList(rule.disallow)) {
      lines.push(`Disallow: ${disallow}`);
    }

    lines.push('');
  }

  if (config.host !== undefined) {
    lines.push(`Host: ${config.host}`);
  }

  const seenSitemaps = new Set<string>();

  for (const sitemap of [
    config.sitemap,
    ...(config.additionalSitemaps ?? []),
  ]) {
    if (!seenSitemaps.has(sitemap)) {
      seenSitemaps.add(sitemap);
      lines.push(`Sitemap: ${sitemap}`);
    }
  }

  if (config.footerComments !== undefined && config.footerComments.length > 0) {
    lines.push('');

    for (const comment of config.footerComments) {
      lines.push(formatCommentLine(comment));
    }
  }

  return `${lines.join('\n')}\n`;
};

export interface SitemapIndexEntry {
  readonly lastModifiedIso?: string;
  readonly url: string;
}

export interface SitemapXmlEntry {
  readonly alternates: {
    readonly languages: Readonly<Record<string, string>>;
  };
  readonly changeFrequency: string;
  readonly lastModifiedIso?: string;
  readonly priority: number;
  readonly url: string;
}

const escapeXml = (value: string): string =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');

/** Serializes a sitemap index document referencing child sitemaps. */
export const formatSitemapIndexXml = (
  entries: readonly SitemapIndexEntry[]
): string => {
  const items = entries
    .map((entry) => {
      const lines = ['  <sitemap>', `    <loc>${escapeXml(entry.url)}</loc>`];

      if (entry.lastModifiedIso !== undefined) {
        lines.push(
          `    <lastmod>${escapeXml(entry.lastModifiedIso)}</lastmod>`
        );
      }

      lines.push('  </sitemap>');

      return lines.join('\n');
    })
    .join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    items,
    '</sitemapindex>',
    '',
  ].join('\n');
};

/** Serializes sitemap entries with `xhtml:link` alternates to XML. */
export const formatSitemapXml = (
  entries: readonly SitemapXmlEntry[]
): string => {
  const items = entries
    .map((entry) => {
      const links = Object.entries(entry.alternates.languages)
        .map(
          ([lang, target]) =>
            `    <xhtml:link rel="alternate" hreflang="${escapeXml(lang)}" href="${escapeXml(target)}" />`
        )
        .join('\n');

      const lines = ['  <url>', `    <loc>${escapeXml(entry.url)}</loc>`];

      if (links.length > 0) {
        lines.push(links);
      }

      if (entry.lastModifiedIso !== undefined) {
        lines.push(
          `    <lastmod>${escapeXml(entry.lastModifiedIso)}</lastmod>`
        );
      }

      lines.push(
        `    <changefreq>${escapeXml(entry.changeFrequency)}</changefreq>`,
        `    <priority>${entry.priority}</priority>`,
        '  </url>'
      );

      return lines.join('\n');
    })
    .join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    items,
    '</urlset>',
    '',
  ].join('\n');
};
