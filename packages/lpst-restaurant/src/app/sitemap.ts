import type { MetadataRoute } from 'next';

import { localizedUrl, hreflangUrls } from '@/config/seo';
import { routing } from '@/i18n/routing';

// Public, indexable routes. Each entry is emitted for the default locale with
// per-locale <xhtml:link rel="alternate" hreflang> annotations so Google pairs
// the FR and EN versions. Keep in sync with src/app/[locale]/(site)/*.
const ROUTES: {
  path: string;
  changeFrequency: MetadataRoute.Sitemap[number]['changeFrequency'];
  priority: number;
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
  // Accommodation is intentionally absent: it lives entirely on the external
  // leclosdupetitsaintthomas.com site (where the nav + home card point). The
  // restaurant site no longer carries its own /housing page or copy, so Google
  // surfaces the restaurant description rather than the sister-site's.
  { changeFrequency: 'yearly', path: '/cgv', priority: 0.2 },
  { changeFrequency: 'yearly', path: '/mentions-legales', priority: 0.2 },
];

const sitemap = (): MetadataRoute.Sitemap => {
  // Stamp every entry at build time. Google leans on <lastmod>; priority and
  // changeFrequency are largely ignored. The build is the freshest signal we
  // have for these static marketing routes.
  const lastModified = new Date();

  return ROUTES.map(({ path, changeFrequency, priority }) => ({
    alternates: { languages: hreflangUrls(path) },
    changeFrequency,
    lastModified,
    priority,
    url: localizedUrl(routing.defaultLocale, path),
  }));
};

export default sitemap;
