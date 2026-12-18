import type { RedirectRule } from 'lpst-web-server';

/**
 * Permanent redirects preserving equity from the legacy `/housing` route
 * (formerly #2 ranked URL) and default-locale `/fr` URLs (`localePrefix: 'as-needed'`).
 * Evaluated in the Effect v4 Astro middleware.
 */
export const HOUSING_REDIRECTS: readonly RedirectRule[] = [
  {
    destination: '/hebergements/le-clos-du-petit-saint-thomas',
    kind: 'exact',
    source: '/housing',
    status: 301,
  },
  {
    destination: '/en/hebergements/le-clos-du-petit-saint-thomas',
    kind: 'exact',
    source: '/en/housing',
    status: 301,
  },
  {
    destination: '/',
    kind: 'exact',
    preserveQuery: true,
    source: '/fr',
    status: 308,
  },
  {
    destinationPrefix: '/',
    kind: 'prefix',
    preserveQuery: true,
    sourcePrefix: '/fr',
    status: 308,
  },
];
