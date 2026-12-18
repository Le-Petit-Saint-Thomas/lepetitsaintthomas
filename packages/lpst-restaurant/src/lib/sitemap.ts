import { formatSitemapIndexXml, formatSitemapXml } from 'lpst-web-server/seo';

import { hreflangUrls, localizedUrl } from '@/config/seo';
import { SITE_URL } from '@/config/site';
import { routing } from '@/i18n/routing';

type ChangeFrequency = 'weekly' | 'monthly' | 'yearly';

export const RESTAURANT_SITEMAP_ROUTES: readonly {
  readonly changeFrequency: ChangeFrequency;
  readonly path: string;
  readonly priority: number;
}[] = [
  { changeFrequency: 'weekly', path: '/', priority: 1 },
  { changeFrequency: 'monthly', path: '/restaurant', priority: 0.9 },
  { changeFrequency: 'weekly', path: '/menu', priority: 0.9 },
  { changeFrequency: 'monthly', path: '/catering', priority: 0.9 },
  { changeFrequency: 'monthly', path: '/booking', priority: 0.9 },
  { changeFrequency: 'monthly', path: '/about', priority: 0.8 },
  { changeFrequency: 'monthly', path: '/offer', priority: 0.7 },
  { changeFrequency: 'monthly', path: '/takeaway', priority: 0.7 },
  { changeFrequency: 'weekly', path: '/actualites', priority: 0.8 },
  {
    changeFrequency: 'monthly',
    path: '/sejour-gastronomique-vendee',
    priority: 0.9,
  },
  {
    changeFrequency: 'monthly',
    path: '/restaurant-gastronomique-challans',
    priority: 0.8,
  },
  {
    changeFrequency: 'monthly',
    path: '/traiteur-mariage-vendee',
    priority: 0.8,
  },
  {
    changeFrequency: 'monthly',
    path: '/bon-cadeau-restaurant-vendee',
    priority: 0.8,
  },
  {
    changeFrequency: 'monthly',
    path: '/restaurant-gastronomique-noirmoutier-nantes',
    priority: 0.8,
  },
  { changeFrequency: 'yearly', path: '/cgv', priority: 0.2 },
  { changeFrequency: 'yearly', path: '/mentions-legales', priority: 0.2 },
];

export interface SitemapEntry {
  readonly alternates: { readonly languages: Readonly<Record<string, string>> };
  readonly changeFrequency: ChangeFrequency;
  readonly priority: number;
  readonly url: string;
}

/**
 * Emits one `<url>` entry per localized variant (FR and EN), each carrying the
 * complete bidirectional `fr`, `en`, and `x-default` `xhtml:link` set.
 */
export const getSitemapEntries = (): readonly SitemapEntry[] =>
  RESTAURANT_SITEMAP_ROUTES.flatMap(({ path, changeFrequency, priority }) => {
    const languages = hreflangUrls(path);

    return routing.locales.map((locale) => ({
      alternates: { languages },
      changeFrequency,
      priority,
      url: localizedUrl(locale, path),
    }));
  });

export const renderSitemapXml = (): string =>
  formatSitemapXml(getSitemapEntries());

export const renderSitemapIndexXml = (): string =>
  formatSitemapIndexXml([{ url: `${SITE_URL}/sitemap.xml` }]);
