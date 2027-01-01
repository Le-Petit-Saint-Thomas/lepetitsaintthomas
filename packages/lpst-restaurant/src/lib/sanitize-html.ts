// Strict allowlist HTML sanitizer for admin-authored announcement banners.
// Runs without DOMParser so it works identically in browser and Bun unit tests.

const ALLOWED_TAGS = new Set([
  'a',
  'b',
  'br',
  'em',
  'h1',
  'h2',
  'h3',
  'i',
  'li',
  'ol',
  'p',
  'span',
  'strong',
  'u',
  'ul',
]);

const VOID_TAGS = new Set(['br']);

// Elements whose entire inner text/markup must be dropped, not merely unwrapped.
const DROP_CONTENT_TAGS = new Set([
  'iframe',
  'math',
  'noscript',
  'object',
  'script',
  'style',
  'svg',
  'template',
]);

const SAFE_HREF_PROTOCOLS = new Set(['http:', 'https:', 'mailto:', 'tel:']);

const decodeBasicEntities = (value: string): string =>
  value
    .replaceAll(/&#x(?<hex>[0-9a-f]+);?/giu, (_, hex: string) => {
      const code = Number.parseInt(hex, 16);

      return Number.isFinite(code) && code > 0 && code <= 0x10_ff_ff
        ? String.fromCodePoint(code)
        : '';
    })
    .replaceAll(/&#(?<dec>\d+);?/gu, (_, dec: string) => {
      const code = Math.trunc(Number(dec));

      return Number.isFinite(code) && code > 0 && code <= 0x10_ff_ff
        ? String.fromCodePoint(code)
        : '';
    })
    .replaceAll('&quot;', '"')
    .replaceAll('&apos;', "'")
    .replaceAll('&#39;', "'")
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&amp;', '&');

const escapeAttr = (value: string): string =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');

const sanitizeHref = (raw: string): string | undefined => {
  const decoded = decodeBasicEntities(raw).trim();

  // Strip ASCII control characters and whitespace when checking the scheme
  // (browsers ignore tabs/newlines inside `java\tscript:` URLs).
  const normalized = decoded.replaceAll(/[\p{Cc}\s]+/gu, '');

  if (normalized.length === 0) {
    return undefined;
  }

  if (normalized.startsWith('/') && !normalized.startsWith('//')) {
    return decoded;
  }

  if (normalized.startsWith('#')) {
    return decoded;
  }

  try {
    const parsed = new URL(normalized);

    if (SAFE_HREF_PROTOCOLS.has(parsed.protocol.toLowerCase())) {
      return decoded;
    }
  } catch {
    return undefined;
  }

  return undefined;
};

const parseAnchorAttributes = (rawAttrs: string): string => {
  const attrPattern =
    /(?<name>[a-z][a-z0-9:-]*)\s*(?:=\s*(?:"(?<dq>[^"]*)"|'(?<sq>[^']*)'|(?<uq>[^\s"'=<>`]+)))?/giu;
  let safeHref: string | undefined;
  let openInNewTab = false;

  for (const match of rawAttrs.matchAll(attrPattern)) {
    const name = match.groups?.['name']?.toLowerCase();
    const rawValue =
      match.groups?.['dq'] ??
      match.groups?.['sq'] ??
      match.groups?.['uq'] ??
      '';

    if (name === 'href') {
      safeHref = sanitizeHref(rawValue);
    } else if (
      name === 'target' &&
      rawValue.trim().toLowerCase() === '_blank'
    ) {
      openInNewTab = true;
    }
  }

  if (safeHref === undefined) {
    return '';
  }

  const attrs = [`href="${escapeAttr(safeHref)}"`];

  if (openInNewTab) {
    attrs.push('target="_blank"', 'rel="noopener noreferrer"');
  }

  return ` ${attrs.join(' ')}`;
};

interface SanitizeState {
  dropDepth: number;
  dropTag: string | undefined;
  readonly openStack: string[];
  readonly out: string[];
}

const closeToTag = (state: SanitizeState, name: string): void => {
  const stackIdx = state.openStack.lastIndexOf(name);

  if (stackIdx === -1) {
    return;
  }

  for (let i = state.openStack.length - 1; i >= stackIdx; i -= 1) {
    const popped = state.openStack.pop();

    if (popped !== undefined) {
      state.out.push(`</${popped}>`);
    }
  }
};

const updateDropState = (
  state: SanitizeState,
  name: string,
  isClosing: boolean,
  selfClosing: boolean
): boolean => {
  if (state.dropDepth > 0) {
    if (name === state.dropTag) {
      if (isClosing) {
        state.dropDepth -= 1;

        if (state.dropDepth === 0) {
          state.dropTag = undefined;
        }
      } else if (!selfClosing) {
        state.dropDepth += 1;
      }
    }

    return true;
  }

  if (DROP_CONTENT_TAGS.has(name)) {
    if (!isClosing && !selfClosing) {
      state.dropTag = name;
      state.dropDepth = 1;
    }

    return true;
  }

  return false;
};

const handleTagToken = (
  state: SanitizeState,
  name: string,
  rawAttrs: string,
  isClosing: boolean
): void => {
  const selfClosing = rawAttrs.trimEnd().endsWith('/');

  if (updateDropState(state, name, isClosing, selfClosing)) {
    return;
  }

  if (!ALLOWED_TAGS.has(name)) {
    return;
  }

  if (isClosing) {
    closeToTag(state, name);

    return;
  }

  if (VOID_TAGS.has(name)) {
    state.out.push(`<${name}>`);

    return;
  }

  const attrs = name === 'a' ? parseAnchorAttributes(rawAttrs) : '';
  state.out.push(`<${name}${attrs}>`);

  if (!selfClosing) {
    state.openStack.push(name);
  }
};

/**
 * Sanitizes rich HTML content using a strict tag/attribute allowlist so
 * announcement banners cannot execute scripts or inject unsafe markup.
 */
export const sanitizeAnnouncementHtml = (input: string): string => {
  if (input.length === 0) {
    return '';
  }

  const withoutComments = input.replaceAll(/<!--[\s\S]*?-->/gu, '');
  const state: SanitizeState = {
    dropDepth: 0,
    dropTag: undefined,
    openStack: [],
    out: [],
  };
  let cursor = 0;

  const tagPattern =
    /<(?<closing>\/)?(?<name>[a-z][a-z0-9:-]*)(?<attrs>(?:"[^"]*"|'[^']*'|[^>"'])*)>/giu;

  for (const match of withoutComments.matchAll(tagPattern)) {
    const index = match.index ?? 0;

    if (index > cursor && state.dropDepth === 0) {
      state.out.push(withoutComments.slice(cursor, index));
    }

    cursor = index + match[0].length;
    handleTagToken(
      state,
      (match.groups?.['name'] ?? '').toLowerCase(),
      match.groups?.['attrs'] ?? '',
      match.groups?.['closing'] === '/'
    );
  }

  if (cursor < withoutComments.length && state.dropDepth === 0) {
    state.out.push(withoutComments.slice(cursor));
  }

  while (state.openStack.length > 0) {
    const popped = state.openStack.pop();

    if (popped !== undefined) {
      state.out.push(`</${popped}>`);
    }
  }

  return state.out.join('');
};
