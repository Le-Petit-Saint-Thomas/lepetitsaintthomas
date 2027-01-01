import { Effect } from 'effect';

import { StructuredLoggerLive, withRequestLogging } from './logger';
import {
  estimateMarkdownTokens,
  formatLinkHeader,
  fromMarkdownPath,
  prefersMarkdown,
  safeDecodePathname,
} from './markdown';
import type {
  LinkHeaderEntry,
  MarkdownDocument,
  MarkdownNegotiationOptions,
} from './markdown';

export interface ExactRedirectRule {
  readonly destination: string;
  readonly kind: 'exact';
  readonly preserveQuery?: boolean;
  readonly source: string;
  readonly status: 301 | 302 | 307 | 308;
}

export interface PrefixRedirectRule {
  readonly destinationPrefix: string;
  readonly kind: 'prefix';
  readonly preserveQuery?: boolean;
  readonly sourcePrefix: string;
  readonly status: 301 | 302 | 307 | 308;
}

export type RedirectRule = ExactRedirectRule | PrefixRedirectRule;

export interface SecurityHeadersOptions {
  /** Optional per-app Content-Security-Policy header value (not clobbering existing CSP). */
  readonly contentSecurityPolicy?: string;
  readonly noIndex?: boolean;
}

export interface CanonicalUrlOptions {
  /** Alternate hostnames (e.g. `www.*` or legacy domains) that 301 to `origin`. */
  readonly aliasHosts?: readonly string[];
  /** Canonical HTTPS origin without trailing slash (e.g. `https://lepetitsaintthomas.com`). */
  readonly origin: string;
}

export interface CacheControlOptions {
  /** Cache-Control for 404/5xx error responses. Defaults to `no-store`. */
  readonly error?: string;
  /** Cache-Control for 200 `text/html` pages and `.md` companion URLs. Defaults to `public, max-age=300, s-maxage=3600, stale-while-revalidate=86400`. */
  readonly html?: string;
  /**
   * Cache-Control for `Accept: text/markdown` content-negotiated responses served
   * at a canonical HTML URL. Defaults to `private, max-age=300, no-transform` so
   * shared CDNs/proxies that ignore `Vary: Accept` can never serve cached Markdown
   * to human HTML browsers.
   */
  readonly negotiatedMarkdown?: string;
  /** Cache-Control for permanent 301/308 redirects. Defaults to `public, max-age=3600, s-maxage=86400`. */
  readonly permanentRedirect?: string;
}

export const DEFAULT_HTML_CACHE_CONTROL =
  'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400';

export const DEFAULT_NEGOTIATED_MARKDOWN_CACHE_CONTROL =
  'private, max-age=300, no-transform';

export const DEFAULT_REDIRECT_CACHE_CONTROL =
  'public, max-age=3600, s-maxage=86400';

export const DEFAULT_SECURITY_HEADERS = {
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'SAMEORIGIN',
} as const satisfies Readonly<Record<string, string>>;

const LOCAL_DEV_HOSTS = new Set(['127.0.0.1', '[::1]', '::1', 'localhost']);

const SKIP_CANONICAL_PREFIXES = ['/_astro/', '/_img/', '/api/'];

const stripTrailingSlash = (pathname: string): string =>
  pathname.length > 1 && pathname.endsWith('/')
    ? pathname.slice(0, -1)
    : pathname;

const canonicalizePathname = (pathname: string): string => {
  const collapsed = pathname.replaceAll(/\/{2,}/gu, '/');

  return stripTrailingSlash(collapsed);
};

const shouldSkipCanonicalization = (pathname: string): boolean =>
  pathname === '/api' ||
  SKIP_CANONICAL_PREFIXES.some((prefix) => pathname.startsWith(prefix));

const parseForwardedProto = (
  request: Request
): 'http:' | 'https:' | undefined => {
  const forwarded = request.headers
    .get('x-forwarded-proto')
    ?.split(',')[0]
    ?.trim()
    .toLowerCase();

  if (forwarded === 'http' || forwarded === 'https') {
    return `${forwarded}:`;
  }

  return undefined;
};

const resolveForwardedProto = (request: Request, url: URL): string =>
  parseForwardedProto(request) ?? url.protocol;

/**
 * Returns true when an incoming `x-forwarded-proto` header disagrees with the
 * request URL's own scheme. Redirects driven by a spoofable forwarded-proto
 * header must NEVER be stored in shared caches (`s-maxage`), or an attacker
 * sending `X-Forwarded-Proto: http` to an `https://` URL can poison the edge
 * cache with a 24-hour 301 self-redirect loop.
 */
export const hasMismatchedForwardedProto = (
  request: Request,
  url: URL
): boolean => {
  const forwarded = parseForwardedProto(request);

  return forwarded !== undefined && forwarded !== url.protocol;
};

/**
 * Resolves the safe target scheme for path-only redirects on non-canonical or
 * preview hosts: allows upgrading `http:` -> `https:` behind a TLS proxy, but
 * NEVER downgrades an already-`https:` request to `http:` via a spoofed header.
 */
const resolveNonDowngradingProto = (request: Request, url: URL): string => {
  if (url.protocol === 'https:') {
    return 'https:';
  }

  return parseForwardedProto(request) ?? url.protocol;
};

const isNonCanonicalPreviewHost = (
  url: URL,
  canonical?: CanonicalUrlOptions
): boolean => {
  if (canonical === undefined) {
    return false;
  }

  const requestHost = url.hostname.toLowerCase();

  if (LOCAL_DEV_HOSTS.has(requestHost)) {
    return false;
  }

  const canonicalHost = new URL(canonical.origin).hostname.toLowerCase();

  if (requestHost === canonicalHost) {
    return false;
  }

  const aliasSet = new Set(
    (canonical.aliasHosts ?? []).map((host) => host.toLowerCase())
  );

  return !aliasSet.has(requestHost);
};

/**
 * Evaluates edge-level 301 URL canonicalization (protocol, host, duplicate
 * slashes, trailing slash). Skips non-GET/HEAD methods, `/api/*`, and static
 * asset prefixes so form posts and dev/preview hosts keep working safely.
 */
export const matchCanonicalRedirect = (
  request: Request,
  canonical: CanonicalUrlOptions
): { readonly location: string; readonly status: 301 } | undefined => {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return undefined;
  }

  const url = new URL(request.url);

  if (shouldSkipCanonicalization(url.pathname)) {
    return undefined;
  }

  const canonicalUrl = new URL(canonical.origin);
  const canonicalHost = canonicalUrl.hostname.toLowerCase();
  const requestHost = url.hostname.toLowerCase();
  const effectiveProto = resolveForwardedProto(request, url);
  const isLocalHost = LOCAL_DEV_HOSTS.has(requestHost);
  const aliasSet = new Set(
    (canonical.aliasHosts ?? []).map((host) => host.toLowerCase())
  );

  const isAliasHost = aliasSet.has(requestHost);
  const isCanonicalHost = requestHost === canonicalHost;

  const needsOriginFix =
    !isLocalHost &&
    (isAliasHost ||
      (isCanonicalHost &&
        (effectiveProto !== canonicalUrl.protocol ||
          url.hostname !== canonicalHost ||
          url.port !== canonicalUrl.port)));

  const normalizedPathname = canonicalizePathname(url.pathname);
  const needsPathFix = normalizedPathname !== url.pathname;

  if (!needsOriginFix && !needsPathFix) {
    return undefined;
  }

  let targetOrigin = `${resolveNonDowngradingProto(request, url)}//${url.host}`;

  if (isLocalHost) {
    targetOrigin = url.origin;
  } else if (isAliasHost || isCanonicalHost) {
    targetOrigin = canonicalUrl.origin;
  }

  return {
    location: `${targetOrigin}${normalizedPathname}${url.search}`,
    status: 301,
  };
};

const appendRedirectQuery = (
  destination: string,
  search: string,
  preserveQuery?: boolean
): string => {
  if (preserveQuery === false || search.length === 0) {
    return destination;
  }

  if (destination.includes('?')) {
    const stripped = search.startsWith('?') ? search.slice(1) : search;

    return stripped.length === 0 ? destination : `${destination}&${stripped}`;
  }

  return `${destination}${search}`;
};

/** Matches a URL against declarative redirect rules, preserving query strings when configured. */
export const matchRedirect = (
  url: URL,
  rules: readonly RedirectRule[]
):
  | { readonly location: string; readonly status: 301 | 302 | 307 | 308 }
  | undefined => {
  const collapsed = url.pathname.replaceAll(/\/{2,}/gu, '/');
  const pathname = stripTrailingSlash(collapsed);

  for (const rule of rules) {
    if (rule.kind === 'exact') {
      if (pathname === canonicalizePathname(rule.source)) {
        return {
          location: appendRedirectQuery(
            rule.destination,
            url.search,
            rule.preserveQuery
          ),
          status: rule.status,
        };
      }
    } else {
      const normalizedPrefix = canonicalizePathname(rule.sourcePrefix);

      if (collapsed.startsWith(`${normalizedPrefix}/`)) {
        // Strip repeated leading/internal/trailing slashes and leading
        // backslashes so `/fr//evil.com` can never become a protocol-relative
        // open redirect (`//evil.com`) or a multi-hop duplicate-slash chain.
        const rest = collapsed
          .slice(normalizedPrefix.length + 1)
          .replace(/^[/\\]+/u, '')
          .replace(/\/+$/u, '');
        const destBase = rule.destinationPrefix.endsWith('/')
          ? rule.destinationPrefix
          : `${rule.destinationPrefix}/`;

        return {
          location: appendRedirectQuery(
            `${destBase}${rest}`,
            url.search,
            rule.preserveQuery
          ),
          status: rule.status,
        };
      }
    }
  }

  return undefined;
};

/** Clones a Response and attaches standard security headers without clobbering existing headers. */
export const applySecurityHeaders = (
  response: Response,
  options: SecurityHeadersOptions = {}
): Response => {
  const headers = new Headers(response.headers);

  for (const [key, value] of Object.entries(DEFAULT_SECURITY_HEADERS)) {
    if (!headers.has(key)) {
      headers.set(key, value);
    }
  }

  if (options.noIndex === true && !headers.has('x-robots-tag')) {
    headers.set('x-robots-tag', 'noindex, nofollow');
  }

  if (
    options.contentSecurityPolicy !== undefined &&
    options.contentSecurityPolicy.trim().length > 0 &&
    !headers.has('content-security-policy')
  ) {
    headers.set(
      'content-security-policy',
      options.contentSecurityPolicy.trim()
    );
  }

  return new Response(response.body, {
    headers,
    status: response.status,
    statusText: response.statusText,
  });
};

const appendVaryTokens = (
  headers: Headers,
  tokens: readonly string[]
): boolean => {
  const existing = headers.get('vary');
  const currentTokens =
    existing === null
      ? []
      : existing
          .split(',')
          .map((token) => token.trim())
          .filter((token) => token.length > 0);
  const lowerSet = new Set(currentTokens.map((token) => token.toLowerCase()));
  let changed = false;

  for (const token of tokens) {
    if (!lowerSet.has(token.toLowerCase())) {
      currentTokens.push(token);
      lowerSet.add(token.toLowerCase());
      changed = true;
    }
  }

  if (changed) {
    headers.set('vary', currentTokens.join(', '));
  }

  return changed;
};

const appendLinkEntries = (
  headers: Headers,
  entries: readonly LinkHeaderEntry[]
): void => {
  if (entries.length === 0) {
    return;
  }

  const formatted = formatLinkHeader(entries);
  const existing = headers.get('link');

  headers.set(
    'link',
    existing === null || existing.trim().length === 0
      ? formatted
      : `${existing}, ${formatted}`
  );
};

const buildMarkdownResponse = (options: {
  readonly cacheControl?: CacheControlOptions;
  readonly doc: MarkdownDocument;
  readonly includeSelfAlternate: boolean;
  readonly isHead: boolean;
  readonly llmsTxtUrl?: string;
}): Response => {
  const links: LinkHeaderEntry[] = [
    { href: options.doc.canonicalUrl, rel: 'canonical' },
  ];

  if (options.includeSelfAlternate) {
    links.push({
      href: options.doc.markdownUrl,
      rel: 'alternate',
      type: 'text/markdown',
    });
  }

  links.push({
    href: options.doc.canonicalUrl,
    rel: 'alternate',
    type: 'text/html',
  });

  if (options.llmsTxtUrl !== undefined) {
    links.push({
      href: options.llmsTxtUrl,
      rel: 'describedby',
      type: 'text/plain',
    });
  }

  const cacheControlHeader = options.includeSelfAlternate
    ? (options.cacheControl?.negotiatedMarkdown ??
      DEFAULT_NEGOTIATED_MARKDOWN_CACHE_CONTROL)
    : (options.cacheControl?.html ?? DEFAULT_HTML_CACHE_CONTROL);

  return new Response(options.isHead ? null : options.doc.markdown, {
    headers: {
      'cache-control': cacheControlHeader,
      'content-type': 'text/markdown; charset=utf-8',
      link: formatLinkHeader(links),
      vary: options.includeSelfAlternate
        ? 'Accept, Accept-Encoding'
        : 'Accept-Encoding',
      'x-markdown-tokens': String(estimateMarkdownTokens(options.doc.markdown)),
    },
    status: 200,
  });
};

const buildMarkdownNotFoundResponse = (options: {
  readonly cacheControl?: CacheControlOptions;
  readonly isHead: boolean;
  readonly vary?: string;
}): Response => {
  const headers = new Headers({
    'cache-control': options.cacheControl?.error ?? 'no-store',
    'content-type': 'text/markdown; charset=utf-8',
    'x-robots-tag': 'noindex, nofollow',
  });

  if (options.vary !== undefined) {
    headers.set('vary', options.vary);
  }

  return new Response(options.isHead ? null : '# 404 Not Found\n', {
    headers,
    status: 404,
  });
};

const applyResponseCachingAndRobots = (
  response: Response,
  options: {
    readonly cacheControl?: CacheControlOptions;
    readonly hasAuthorization: boolean;
    readonly isReadMethod: boolean;
    readonly markdownContext?: {
      readonly doc: MarkdownDocument | undefined;
      readonly llmsTxtUrl?: string;
    };
  }
): Response => {
  const { cacheControl, hasAuthorization, isReadMethod, markdownContext } =
    options;
  const headers = new Headers(response.headers);
  const contentType = headers.get('content-type')?.toLowerCase() ?? '';
  let changed = false;

  if (response.status === 404) {
    if (!headers.has('x-robots-tag')) {
      headers.set('x-robots-tag', 'noindex, nofollow');
      changed = true;
    }

    if (!headers.has('cache-control')) {
      headers.set('cache-control', cacheControl?.error ?? 'no-store');
      changed = true;
    }
  } else if (response.status >= 400) {
    if (!headers.has('cache-control')) {
      headers.set('cache-control', cacheControl?.error ?? 'no-store');
      changed = true;
    }
  } else if (response.status === 200 && contentType.startsWith('text/html')) {
    if (isReadMethod) {
      const hasMarkdownAlternate = markdownContext?.doc !== undefined;

      if (hasMarkdownAlternate && markdownContext.doc !== undefined) {
        const links: LinkHeaderEntry[] = [
          {
            href: markdownContext.doc.markdownUrl,
            rel: 'alternate',
            type: 'text/markdown',
          },
        ];

        if (markdownContext.llmsTxtUrl !== undefined) {
          links.push({
            href: markdownContext.llmsTxtUrl,
            rel: 'describedby',
            type: 'text/plain',
          });
        }

        appendLinkEntries(headers, links);
        appendVaryTokens(headers, ['Accept', 'Accept-Encoding']);
        changed = true;
      }

      if (hasAuthorization) {
        if (!headers.has('cache-control')) {
          headers.set('cache-control', 'private, no-store');
          changed = true;
        }
      } else if (!headers.has('cache-control') && !headers.has('set-cookie')) {
        headers.set(
          'cache-control',
          cacheControl?.html ?? DEFAULT_HTML_CACHE_CONTROL
        );
        appendVaryTokens(headers, ['Accept-Encoding']);
        changed = true;
      }
    } else if (!headers.has('cache-control')) {
      headers.set('cache-control', 'no-store');
      changed = true;
    }
  }

  if (!changed) {
    return response;
  }

  return new Response(response.body, {
    headers,
    status: response.status,
    statusText: response.statusText,
  });
};

const resolveSingleHopRedirectLocation = (
  matchedLocation: string,
  canonicalRedirect:
    | { readonly location: string; readonly status: 301 }
    | undefined
): string => {
  if (
    canonicalRedirect === undefined ||
    matchedLocation.startsWith('http://') ||
    matchedLocation.startsWith('https://')
  ) {
    return matchedLocation;
  }

  const targetOrigin = new URL(canonicalRedirect.location).origin;

  return `${targetOrigin}${matchedLocation.startsWith('/') ? '' : '/'}${matchedLocation}`;
};

/**
 * Effect-backed middleware runner for Astro on Cloudflare Workers:
 * evaluates edge canonicalization + redirects in a single hop, delegates to
 * `next()`, attaches cache-control + security headers, enforces `noindex` on
 * 404s, and emits structured logs for redirects and 5xx responses.
 */
export const runWebMiddleware = (options: {
  readonly appName: string;
  readonly cacheControl?: CacheControlOptions;
  readonly canonical?: CanonicalUrlOptions;
  readonly markdown?: MarkdownNegotiationOptions;
  readonly next: () => Promise<Response>;
  readonly redirects?: readonly RedirectRule[];
  readonly request: Request;
  readonly security?: SecurityHeadersOptions;
}): Promise<Response> => {
  const program = withRequestLogging(
    options.appName,
    options.request,
    Effect.gen(function* handleMiddleware() {
      const url = new URL(options.request.url);
      const effectiveSecurity: SecurityHeadersOptions =
        options.security?.noIndex === true ||
        isNonCanonicalPreviewHost(url, options.canonical)
          ? { ...options.security, noIndex: true }
          : (options.security ?? {});
      const mismatchedProto = hasMismatchedForwardedProto(options.request, url);
      const canonicalRedirect =
        options.canonical === undefined
          ? undefined
          : matchCanonicalRedirect(options.request, options.canonical);
      const matched =
        options.redirects === undefined
          ? undefined
          : matchRedirect(url, options.redirects);

      if (matched !== undefined) {
        const location = resolveSingleHopRedirectLocation(
          matched.location,
          canonicalRedirect
        );

        yield* Effect.logInfo('Redirecting request').pipe(
          Effect.annotateLogs({
            location,
            status: matched.status,
          })
        );

        const redirectHeaders = new Headers({ location });

        if (matched.status === 301 || matched.status === 308) {
          redirectHeaders.set(
            'cache-control',
            mismatchedProto
              ? 'no-store'
              : (options.cacheControl?.permanentRedirect ??
                  DEFAULT_REDIRECT_CACHE_CONTROL)
          );
        }

        const redirectResponse = new Response(null, {
          headers: redirectHeaders,
          status: matched.status,
        });

        return applySecurityHeaders(redirectResponse, effectiveSecurity);
      }

      if (canonicalRedirect !== undefined) {
        let canonicalLocation = canonicalRedirect.location;

        if (options.markdown !== undefined) {
          const canonicalUrl = new URL(canonicalLocation);
          const decodedCanonicalPath = safeDecodePathname(
            canonicalUrl.pathname
          );
          const canonicalMd =
            decodedCanonicalPath === undefined
              ? undefined
              : fromMarkdownPath(decodedCanonicalPath);

          if (
            canonicalMd?.redirectTo !== undefined &&
            options.markdown.resolve(canonicalMd.pagePath) !== undefined
          ) {
            canonicalUrl.pathname = canonicalMd.redirectTo;
            canonicalLocation = canonicalUrl.toString();
          }
        }

        yield* Effect.logInfo('Canonicalizing request URL').pipe(
          Effect.annotateLogs({
            location: canonicalLocation,
            status: canonicalRedirect.status,
          })
        );

        const canonicalResponse = new Response(null, {
          headers: {
            'cache-control': mismatchedProto
              ? 'no-store'
              : (options.cacheControl?.permanentRedirect ??
                DEFAULT_REDIRECT_CACHE_CONTROL),
            location: canonicalLocation,
          },
          status: canonicalRedirect.status,
        });

        return applySecurityHeaders(canonicalResponse, effectiveSecurity);
      }

      const isReadMethod =
        options.request.method === 'GET' || options.request.method === 'HEAD';
      const isHead = options.request.method === 'HEAD';
      const hasAuthorization = options.request.headers.has('authorization');
      const decodedPathname = safeDecodePathname(url.pathname);
      const wantsMarkdown =
        options.markdown !== undefined &&
        isReadMethod &&
        prefersMarkdown(options.request.headers.get('accept'));

      if (options.markdown !== undefined && isReadMethod) {
        if (decodedPathname === undefined) {
          if (url.pathname.toLowerCase().endsWith('.md')) {
            return applySecurityHeaders(
              buildMarkdownNotFoundResponse({
                cacheControl: options.cacheControl,
                isHead,
              }),
              effectiveSecurity
            );
          }
        } else {
          const parsedMd = fromMarkdownPath(decodedPathname);

          if (parsedMd !== undefined) {
            const mdDoc = options.markdown.resolve(parsedMd.pagePath);

            if (mdDoc === undefined) {
              return applySecurityHeaders(
                buildMarkdownNotFoundResponse({
                  cacheControl: options.cacheControl,
                  isHead,
                }),
                effectiveSecurity
              );
            }

            if (parsedMd.redirectTo !== undefined) {
              const targetProto = resolveNonDowngradingProto(
                options.request,
                url
              );
              const targetOrigin = LOCAL_DEV_HOSTS.has(
                url.hostname.toLowerCase()
              )
                ? url.origin
                : `${targetProto}//${url.host}`;
              const location = `${targetOrigin}${parsedMd.redirectTo}${url.search}`;
              const mdRedirect = new Response(null, {
                headers: {
                  'cache-control': mismatchedProto
                    ? 'no-store'
                    : (options.cacheControl?.permanentRedirect ??
                      DEFAULT_REDIRECT_CACHE_CONTROL),
                  location,
                },
                status: 301,
              });

              return applySecurityHeaders(mdRedirect, effectiveSecurity);
            }

            return applySecurityHeaders(
              buildMarkdownResponse({
                cacheControl: options.cacheControl,
                doc: mdDoc,
                includeSelfAlternate: false,
                isHead,
                llmsTxtUrl: options.markdown.llmsTxtUrl,
              }),
              effectiveSecurity
            );
          }

          if (wantsMarkdown) {
            const negotiatedDoc = options.markdown.resolve(decodedPathname);

            if (negotiatedDoc !== undefined) {
              const negotiatedResponse = buildMarkdownResponse({
                cacheControl: options.cacheControl,
                doc: negotiatedDoc,
                includeSelfAlternate: true,
                isHead,
                llmsTxtUrl: options.markdown.llmsTxtUrl,
              });

              return applySecurityHeaders(
                negotiatedResponse,
                effectiveSecurity
              );
            }
          }
        }
      }

      const downstream = yield* Effect.promise(() => options.next());

      if (downstream.status === 404 && wantsMarkdown) {
        const stream = downstream.body;

        if (stream !== null) {
          yield* Effect.tryPromise({
            catch: () => undefined,
            try: () => stream.cancel(),
          }).pipe(Effect.ignore);
        }

        return applySecurityHeaders(
          buildMarkdownNotFoundResponse({
            cacheControl: options.cacheControl,
            isHead,
            vary: 'Accept, Accept-Encoding',
          }),
          effectiveSecurity
        );
      }

      if (downstream.status >= 500) {
        yield* Effect.logError('Downstream route returned server error').pipe(
          Effect.annotateLogs({ status: downstream.status })
        );
      }

      const htmlMarkdownContext =
        options.markdown !== undefined &&
        isReadMethod &&
        downstream.status === 200 &&
        decodedPathname !== undefined
          ? {
              doc: options.markdown.resolve(decodedPathname),
              llmsTxtUrl: options.markdown.llmsTxtUrl,
            }
          : undefined;

      return applySecurityHeaders(
        applyResponseCachingAndRobots(downstream, {
          cacheControl: options.cacheControl,
          hasAuthorization,
          isReadMethod,
          markdownContext: htmlMarkdownContext,
        }),
        effectiveSecurity
      );
    }).pipe(
      Effect.catchCause((cause) =>
        Effect.logError(
          'Downstream route threw unhandled exception',
          cause
        ).pipe(
          Effect.as(
            applySecurityHeaders(
              new Response('Internal server error', {
                headers: {
                  'cache-control': 'no-store',
                  'content-type': 'text/plain; charset=utf-8',
                },
                status: 500,
              }),
              { noIndex: true }
            )
          )
        )
      )
    )
  ).pipe(Effect.provide(StructuredLoggerLive));

  return Effect.runPromise(program);
};
