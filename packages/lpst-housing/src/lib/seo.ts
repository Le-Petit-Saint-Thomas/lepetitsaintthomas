// Per-page canonical + hreflang alternates and OpenGraph/Twitter for Next's
// Metadata API. fr is the default locale (served at /), en is prefixed (/en).
// Emits a self canonical per locale plus fr/en/x-default language alternates.
import type { Metadata } from 'next';

const BASE = 'https://leclosdupetitsaintthomas.com';
const SITE_NAME = 'Le Clos du Petit Saint Thomas';
const DEFAULT_OG_IMAGE = '/photos/home/banner.jpg';

export const localeAlternates = (locale: string, path: string) => {
  const clean = path === '/' ? '' : path;
  const fr = `${BASE}${clean}`;
  const en = `${BASE}/en${clean}`;

  return {
    canonical: locale === 'fr' ? fr : en,
    languages: { en, fr, 'x-default': fr },
  };
};

/**
 * Full per-page metadata (title, description, canonical/hreflang, OpenGraph,
 * Twitter). Next.js shallow-merges the `openGraph` field as a whole — a page
 * that sets only `og:title` would drop the layout's siteName/locale/image — so
 * every page emits a COMPLETE openGraph block via this helper. Without it, all
 * inner pages inherited the home page's og:title/description/url.
 */
export const pageMetadata = ({
  locale,
  path,
  title,
  description,
  image = DEFAULT_OG_IMAGE,
}: {
  locale: string;
  path: string;
  title: string;
  description: string;
  image?: string;
}): Metadata => {
  const alternates = localeAlternates(locale, path);

  return {
    alternates,
    description,
    openGraph: {
      description,
      images: [{ alt: SITE_NAME, url: image }],
      locale: locale === 'fr' ? 'fr_FR' : 'en_GB',
      siteName: SITE_NAME,
      title,
      type: 'website',
      url: alternates.canonical,
    },
    title,
    twitter: {
      card: 'summary_large_image',
      description,
      images: [image],
      title,
    },
  };
};
