export const routing = {
  defaultLocale: 'fr' as const,
  localePrefix: 'as-needed' as const,
  locales: ['fr', 'en'] as const,
};

export type Locale = (typeof routing.locales)[number];

export const isLocale = (value: string | undefined): value is Locale =>
  value === 'fr' || value === 'en';

export const normalizeLocale = (value: string | undefined): Locale =>
  value === 'en' ? 'en' : 'fr';

/**
 * Localizes an internal path for the active locale (`fr` has no prefix;
 * `en` is prefixed with `/en`). External URLs and hash-only links pass through.
 */
export const localizedPath = (locale: string, path: string): string => {
  if (
    path.startsWith('http://') ||
    path.startsWith('https://') ||
    path.startsWith('mailto:') ||
    path.startsWith('tel:') ||
    path.startsWith('#')
  ) {
    return path;
  }

  const normalized = path.startsWith('/') ? path : `/${path}`;

  if (normalizeLocale(locale) === 'fr') {
    return normalized;
  }

  if (normalized === '/') {
    return '/en';
  }

  if (normalized === '/en' || normalized.startsWith('/en/')) {
    return normalized;
  }

  return `/en${normalized}`;
};

/**
 * Switches a current pathname (e.g. `/about` or `/en/about`) to the target
 * locale (`fr` -> `/about`, `en` -> `/en/about`).
 */
export const switchLocalePath = (
  currentPathname: string,
  targetLocale: Locale
): string => {
  let withoutEn = currentPathname || '/';

  if (currentPathname === '/en') {
    withoutEn = '/';
  } else if (currentPathname.startsWith('/en/')) {
    withoutEn = currentPathname.slice(3);
  }

  return localizedPath(targetLocale, withoutEn);
};
