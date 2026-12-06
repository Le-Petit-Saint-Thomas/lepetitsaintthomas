import type { MetadataRoute } from 'next';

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
];

const href = (locale: string, path: string) => {
  const prefix = locale === routing.defaultLocale ? '' : `/${locale}`;

  return `${BASE}${prefix}${path}`;
};

const sitemap = (): MetadataRoute.Sitemap => {
  const housingPaths = Object.keys(
    getContent(routing.defaultLocale).housingDetails
  ).map((slug) => `/hebergements/${slug}`);

  const intentPaths = HOUSING_INTENT_SLUGS.map((slug) => `/${slug}`);
  const itineraryPaths = ITINERARY_SLUGS.map((slug) => `/activities/${slug}`);

  const paths = [
    ...STATIC_PATHS,
    ...housingPaths,
    ...intentPaths,
    ...itineraryPaths,
  ];

  return paths.map((path) => ({
    alternates: {
      languages: {
        ...Object.fromEntries(routing.locales.map((l) => [l, href(l, path)])),
        'x-default': href(routing.defaultLocale, path),
      },
    },
    changeFrequency: 'monthly',
    priority: path === '' ? 1 : 0.7,
    url: href(routing.defaultLocale, path),
  }));
};

export default sitemap;
