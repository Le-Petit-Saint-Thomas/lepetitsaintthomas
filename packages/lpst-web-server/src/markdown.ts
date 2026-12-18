export interface MarkdownDocument {
  readonly canonicalUrl: string;
  readonly markdown: string;
  readonly markdownUrl: string;
  readonly title: string;
}

export interface MarkdownNegotiationOptions {
  /** Optional `/llms.txt` absolute URL advertised in the RFC 8288 `Link` header on HTML pages. */
  readonly llmsTxtUrl?: string;
  /** Resolves a canonical page pathname (e.g. `/`, `/menu`, `/en/book`) to its Markdown representation. */
  readonly resolve: (pathname: string) => MarkdownDocument | undefined;
}

export interface LinkHeaderEntry {
  readonly href: string;
  readonly rel: string;
  readonly type?: string;
}

const MARKDOWN_MEDIA_TYPES = new Set(['text/markdown', 'text/x-markdown']);

/**
 * Hard CPU-protection bounds for untrusted `Accept` headers on Cloudflare
 * Workers: legitimate browser/agent headers are <300 bytes with <10 ranges.
 */
const MAX_ACCEPT_HEADER_LENGTH = 2048;
const MAX_ACCEPT_ENTRIES = 32;
const MAX_MEDIA_PARAMS = 16;

interface ParsedMediaRange {
  readonly index: number;
  readonly mediaType: string;
  readonly paramCount: number;
  readonly q: number;
}

const parseQuality = (raw: string): number | undefined => {
  const trimmed = raw.trim();

  if (!/^(?:0(?:\.\d{1,3})?|1(?:\.0{1,3})?)$/u.test(trimmed)) {
    return undefined;
  }

  const parsed = Number(trimmed);

  return Number.isFinite(parsed) ? parsed : undefined;
};

const parseMediaRange = (
  entry: string,
  index: number
): ParsedMediaRange | undefined => {
  const parts = entry.split(';');
  const rawType = parts[0]?.trim().toLowerCase() ?? '';

  if (rawType.length === 0 || !rawType.includes('/')) {
    return undefined;
  }

  let q = 1;
  let paramCount = 0;
  let seenQ = false;

  for (const param of parts.slice(1, MAX_MEDIA_PARAMS + 1)) {
    const eqIndex = param.indexOf('=');

    if (eqIndex === -1) {
      continue;
    }

    const key = param.slice(0, eqIndex).trim().toLowerCase();

    if (key === 'q') {
      const parsed = parseQuality(param.slice(eqIndex + 1));

      if (parsed === undefined) {
        return undefined;
      }

      q = parsed;
      seenQ = true;
    } else if (!seenQ && key.length > 0) {
      // RFC 9110 §12.5.1: parameters before `q` are media-type parameters
      // contributing to specificity; parameters after `q` are accept-ext.
      paramCount += 1;
    }
  }

  return { index, mediaType: rawType, paramCount, q };
};

interface MediaMatch {
  readonly index: number;
  readonly q: number;
  readonly specificity: number;
}

const pickMoreSpecificMatch = (
  current: MediaMatch | undefined,
  candidate: MediaMatch
): MediaMatch => {
  if (current === undefined) {
    return candidate;
  }

  if (candidate.specificity !== current.specificity) {
    return candidate.specificity > current.specificity ? candidate : current;
  }

  if (candidate.q !== current.q) {
    return candidate.q > current.q ? candidate : current;
  }

  return candidate.index < current.index ? candidate : current;
};

const matchHtmlSpecificity = (mediaType: string): number | undefined => {
  if (mediaType === 'text/html') {
    return 2;
  }

  if (mediaType === 'text/*') {
    return 1;
  }

  if (mediaType === '*/*') {
    return 0;
  }

  return undefined;
};

/**
 * Evaluates an HTTP `Accept` header per RFC 9110 §12.5.1 to decide whether the
 * client explicitly prefers a `text/markdown` representation over `text/html`.
 * Wildcards (`*\/*`, `text/*`) never opt into Markdown on their own so default
 * `curl` and browser requests continue receiving full SSR HTML, while still
 * participating in `text/html`'s effective quality score (e.g.
 * `text/markdown;q=0.5, *\/*;q=0.9` serves HTML).
 */
export const prefersMarkdown = (acceptHeader: string | null): boolean => {
  if (
    acceptHeader === null ||
    acceptHeader.length > MAX_ACCEPT_HEADER_LENGTH ||
    acceptHeader.trim().length === 0
  ) {
    return false;
  }

  let markdownMatch: MediaMatch | undefined;
  let htmlMatch: MediaMatch | undefined;

  const entries = acceptHeader.split(',').slice(0, MAX_ACCEPT_ENTRIES);

  for (const [index, rawEntry] of entries.entries()) {
    const parsed = parseMediaRange(rawEntry, index);

    if (parsed === undefined) {
      continue;
    }

    if (MARKDOWN_MEDIA_TYPES.has(parsed.mediaType)) {
      markdownMatch = pickMoreSpecificMatch(markdownMatch, {
        index: parsed.index,
        q: parsed.q,
        specificity: 2 + parsed.paramCount,
      });
    }

    const htmlBaseSpec = matchHtmlSpecificity(parsed.mediaType);

    if (htmlBaseSpec !== undefined) {
      htmlMatch = pickMoreSpecificMatch(htmlMatch, {
        index: parsed.index,
        q: parsed.q,
        specificity: htmlBaseSpec + parsed.paramCount,
      });
    }
  }

  if (markdownMatch === undefined || markdownMatch.q <= 0) {
    return false;
  }

  if (htmlMatch === undefined) {
    return true;
  }

  if (markdownMatch.q !== htmlMatch.q) {
    return markdownMatch.q > htmlMatch.q;
  }

  if (markdownMatch.specificity !== htmlMatch.specificity) {
    return markdownMatch.specificity > htmlMatch.specificity;
  }

  return markdownMatch.index < htmlMatch.index;
};

/**
 * Safely decodes percent-encoded URL path segments without turning encoded
 * slashes (`%2f`) or backslashes (`%5c`) into path delimiters. Returns
 * `undefined` on malformed percent-encoding instead of throwing `URIError`.
 */
export const safeDecodePathname = (pathname: string): string | undefined => {
  if (!pathname.includes('%')) {
    return pathname;
  }

  const segments = pathname.split('/');
  const decoded: string[] = [];

  for (const segment of segments) {
    try {
      const value = decodeURIComponent(segment);

      if (value.includes('/') || value.includes('\\')) {
        return undefined;
      }

      decoded.push(value);
    } catch {
      return undefined;
    }
  }

  return decoded.join('/');
};

/** Maps a canonical page pathname (`/`, `/en`, `/menu`) to its `.md` companion path. */
export const toMarkdownPath = (pathname: string): string => {
  const collapsed = pathname.replaceAll(/\/{2,}/gu, '/');
  const trimmed =
    collapsed.length > 1 && collapsed.endsWith('/')
      ? collapsed.slice(0, -1)
      : collapsed;

  if (trimmed === '' || trimmed === '/') {
    return '/index.md';
  }

  if (trimmed.endsWith('.md')) {
    return trimmed;
  }

  return `${trimmed}.md`;
};

/** Maps a canonical page URL (`https://example.com/` or `https://example.com/menu`) to its `.md` companion URL. */
export const toMarkdownUrl = (canonicalUrl: string): string => {
  const parsed = new URL(canonicalUrl);

  return `${parsed.origin}${toMarkdownPath(parsed.pathname)}`;
};

/**
 * Parses a `.md` companion pathname back to its canonical HTML page pathname.
 * Returns `redirectTo` when an alias like `/en/index.md` should 301 to `/en.md`.
 */
export const fromMarkdownPath = (
  pathname: string
): { readonly pagePath: string; readonly redirectTo?: string } | undefined => {
  if (!pathname.endsWith('.md')) {
    return undefined;
  }

  if (pathname === '/index.md') {
    return { pagePath: '/' };
  }

  if (pathname.endsWith('/index.md')) {
    const withoutIndex = pathname.slice(0, -'/index.md'.length);
    const pagePath = withoutIndex.length === 0 ? '/' : withoutIndex;

    return {
      pagePath,
      redirectTo: toMarkdownPath(pagePath),
    };
  }

  const pagePath = pathname.slice(0, -'.md'.length);

  if (pagePath.length === 0 || pagePath === '/') {
    return undefined;
  }

  return { pagePath };
};

/** Lightweight token estimate for the `x-markdown-tokens` response header. */
export const estimateMarkdownTokens = (markdown: string): number =>
  Math.max(1, Math.ceil(markdown.length / 4));

/** Formats RFC 8288 `Link` header entries. */
export const formatLinkHeader = (entries: readonly LinkHeaderEntry[]): string =>
  entries
    .map((entry) => {
      const parts = [`<${entry.href}>`, `rel="${entry.rel}"`];

      if (entry.type !== undefined) {
        parts.push(`type="${entry.type}"`);
      }

      return parts.join('; ');
    })
    .join(', ');

const escapeTableCell = (value: string): string =>
  value
    .replaceAll('|', String.raw`\|`)
    .replaceAll(/\r?\n/gu, ' ')
    .trim();

/** Formats a GitHub-Flavored Markdown table from headers and row tuples. */
export const formatMarkdownTable = (
  headers: readonly string[],
  rows: readonly (readonly string[])[]
): string => {
  if (headers.length === 0) {
    return '';
  }

  const headerLine = `| ${headers.map(escapeTableCell).join(' | ')} |`;
  const separatorLine = `| ${headers.map(() => '---').join(' | ')} |`;
  const bodyLines = rows.map(
    (row) => `| ${row.map(escapeTableCell).join(' | ')} |`
  );

  return [headerLine, separatorLine, ...bodyLines].join('\n');
};

const quoteYamlString = (value: string): string =>
  `"${value
    .replaceAll('\\', String.raw`\\`)
    .replaceAll('"', String.raw`\"`)
    .replaceAll(/\r?\n/gu, ' ')}"`;

/** Formats a compact YAML frontmatter header for agent-readable Markdown documents. */
export const formatMarkdownFrontmatter = (
  entries: readonly (readonly [key: string, value: string])[]
): string => {
  const lines = ['---'];

  for (const [key, value] of entries) {
    lines.push(`${key}: ${quoteYamlString(value)}`);
  }

  lines.push('---');

  return lines.join('\n');
};

/** Joins non-empty Markdown sections with blank-line separation and a single trailing newline. */
export const joinMarkdownBlocks = (
  blocks: readonly (string | undefined | null)[]
): string => {
  const filtered: string[] = [];

  for (const block of blocks) {
    if (block !== undefined && block !== null) {
      const trimmed = block.trim();

      if (trimmed.length > 0) {
        filtered.push(trimmed);
      }
    }
  }

  return `${filtered.join('\n\n')}\n`;
};
