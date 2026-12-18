import { formatSitemapIndexXml, formatSitemapXml } from 'lpst-web-server/seo';

import { getContent } from '@/content';
import { HOUSING_INTENT_SLUGS } from '@/content/intent-pages';
import { ITINERARY_SLUGS } from '@/content/itinerary-guides';
import { routing } from '@/i18n/routing';

const BASE = 'https://leclosdupetitsaintthomas.com';

const STATIC_PATHS = [
  '',
  '/about',
  '/services',
  '/activities',
  '/gallery',
  '/contact',
  '/book',
  '/actualites',
  '/privacy-policy',
  '/terms-conditions',
  '/contrat',
] as const;

export interface SitemapEntry {
  readonly alternates: {
    readonly languages: Readonly<Record<string, string>>;
  };
  readonly changeFrequency: 'monthly' | 'weekly' | 'yearly';
  readonly priority: number;
  readonly url: string;
}

const href = (locale: string, path: string): string => {
  const prefix = locale === routing.defaultLocale ? '' : `/${locale}`;

  return `${BASE}${prefix}${path}`;
};

const resolvePriority = (path: string): number => {
  if (path === '') {
    return 1;
  }

  if (
    path === '/book' ||
    path === '/services' ||
    path.startsWith('/hebergements/')
  ) {
    return 0.9;
  }

  if (
    path === '/privacy-policy' ||
    path === '/terms-conditions' ||
    path === '/contrat'
  ) {
    return 0.2;
  }

  return 0.8;
};

const resolveChangeFrequency = (
  path: string
): 'monthly' | 'weekly' | 'yearly' => {
  if (path === '' || path === '/book' || path === '/actualites') {
    return 'weekly';
  }

  if (
    path === '/privacy-policy' ||
    path === '/terms-conditions' ||
    path === '/contrat'
  ) {
    return 'yearly';
  }

  return 'monthly';
};

export const getHousingSitemapPaths = (): readonly string[] => {
  const housingPaths = Object.keys(
    getContent(routing.defaultLocale).housingDetails
  ).map((slug) => `/hebergements/${slug}`);

  const intentPaths = HOUSING_INTENT_SLUGS.map((slug) => `/${slug}`);
  const itineraryPaths = ITINERARY_SLUGS.map((slug) => `/activities/${slug}`);

  return [...STATIC_PATHS, ...housingPaths, ...intentPaths, ...itineraryPaths];
};

/**
 * Emits one `<url>` entry per localized variant (FR and EN), each carrying the
 * complete bidirectional `fr`, `en`, and `x-default` `xhtml:link` set.
 */
export const getSitemapEntries = (): readonly SitemapEntry[] =>
  getHousingSitemapPaths().flatMap((path) => {
    const languages = {
      en: href('en', path),
      fr: href('fr', path),
      'x-default': href(routing.defaultLocale, path),
    };
    const priority = resolvePriority(path);
    const changeFrequency = resolveChangeFrequency(path);

    return routing.locales.map((locale) => ({
      alternates: { languages },
      changeFrequency,
      priority,
      url: href(locale, path),
    }));
  });

export const renderSitemapXml = (): string =>
  formatSitemapXml(getSitemapEntries());

export const renderSitemapIndexXml = (): string =>
  formatSitemapIndexXml([{ url: `${BASE}/sitemap.xml` }]);
