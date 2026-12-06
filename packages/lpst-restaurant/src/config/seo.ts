// SEO helpers shared by page metadata and the dynamic sitemap. Centralises the
// canonical / hreflang logic so every public page advertises its FR ↔ EN pair
// consistently with the `as-needed` locale prefix (fr at "/", en at "/en").
import type { Metadata } from 'next';

import { routing } from '@/i18n/routing';

import { SITE_URL, SITE_NAME, DEFAULT_OG_IMAGE } from './site';

interface HreflangUrls {
  [hreflang: string]: string;
}

// next-intl app locale -> BCP-47 hreflang code emitted in <link rel="alternate">.
export const HREFLANG = {
  en: 'en-GB',
  fr: 'fr-FR',
};

/**
 * Path for a route in a given locale, honouring the `as-needed` prefix: the
 * default locale (fr) lives at the bare path, others under `/<locale>`.
 * `path` is the un-prefixed route ("/" for home, "/about", …).
 */
export const localizedPath = (locale: string, path: string): string => {
  const clean = path === '/' ? '' : path;

  // Default locale lives at the bare path; "" for home resolves to the slash-free
  // root so the canonical and the sitemap <loc> agree exactly.
  if (locale === routing.defaultLocale) {
    return clean === '' ? '/' : clean;
  }

  return `/${locale}${clean}`;
};

/** Like localizedPath but with no trailing slash on the root (for absolute URLs). */
const localizedPathForUrl = (locale: string, path: string): string => {
  const p = localizedPath(locale, path);

  return p === '/' ? '' : p;
};

/** Absolute URL for a route in a given locale (no trailing slash on the root). */
export const localizedUrl = (locale: string, path: string): string =>
  `${SITE_URL}${localizedPathForUrl(locale, path)}`;

/**
 * hreflang -> absolute URL map for one route, including an x-default pointing at
 * the default locale. Used by the sitemap so its alternates match the <head>.
 */
export const hreflangUrls = (path: string): HreflangUrls => {
  const languages: HreflangUrls = {};

  for (const loc of routing.locales) {
    languages[HREFLANG[loc] ?? loc] = localizedUrl(loc, path);
  }

  languages['x-default'] = localizedUrl(routing.defaultLocale, path);

  return languages;
};

/**
 * Canonical + hreflang alternates for one route. Self-referencing canonical per
 * locale, one <link rel="alternate" hreflang> per locale, plus an x-default
 * pointing at the default (fr) locale. Paths are relative and resolve against
 * the `metadataBase` set in the layouts.
 */
export const buildAlternates = (
  locale: string,
  path: string
): Metadata['alternates'] => {
  const languages: HreflangUrls = {};

  for (const loc of routing.locales) {
    languages[HREFLANG[loc] ?? loc] = localizedPath(loc, path);
  }

  languages['x-default'] = localizedPath(routing.defaultLocale, path);

  return {
    canonical: localizedPath(locale, path),
    languages,
  };
};

/** Default social-share image with explicit dimensions so crawlers render it. */
export const DEFAULT_OG_IMAGE_META = {
  alt: SITE_NAME,
  height: 720,
  url: DEFAULT_OG_IMAGE,
  width: 1271,
};
