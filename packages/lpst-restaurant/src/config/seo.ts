import { routing } from '@/i18n/routing';
import { getImageMeta } from '@/lib/image-manifest';

import {
  DEFAULT_DESCRIPTION,
  DEFAULT_OG_IMAGE,
  SITE_NAME,
  SITE_URL,
  toAbsoluteUrl,
} from './site';

export interface HreflangUrls {
  [hreflang: string]: string;
}

export const HREFLANG = {
  en: 'en',
  fr: 'fr',
} as const;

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

  const clean = path === '/' ? '' : path;

  if (locale === routing.defaultLocale) {
    return clean === '' ? '/' : clean;
  }

  return `/${locale}${clean}`;
};

const localizedPathForUrl = (locale: string, path: string): string => {
  const p = localizedPath(locale, path);

  return p === '/' ? '' : p;
};

export const localizedUrl = (locale: string, path: string): string =>
  `${SITE_URL}${localizedPathForUrl(locale, path)}`;

export const hreflangUrls = (path: string): HreflangUrls => {
  const languages: HreflangUrls = {};

  for (const loc of routing.locales) {
    languages[HREFLANG[loc]] = localizedUrl(loc, path);
  }

  languages['x-default'] = localizedUrl(routing.defaultLocale, path);

  return languages;
};

export const DEFAULT_OG_IMAGE_META = {
  alt: SITE_NAME,
  height: 906,
  type: 'image/jpeg',
  url: DEFAULT_OG_IMAGE,
  width: 1600,
} as const;

export interface RestaurantSeoMetadata {
  readonly alternateOgLocale: 'fr_FR' | 'en_GB';
  readonly canonical: string;
  readonly description: string;
  readonly hreflang: HreflangUrls;
  readonly image: string;
  readonly imageAlt: string;
  readonly imageHeight: number;
  readonly imagePath: string;
  readonly imageType: string;
  readonly imageWidth: number;
  readonly noIndex?: boolean;
  readonly ogLocale: 'fr_FR' | 'en_GB';
  readonly siteName: string;
  readonly title: string;
}

export const pageSeo = ({
  locale,
  path,
  title,
  absoluteTitle,
  description = DEFAULT_DESCRIPTION,
  image = DEFAULT_OG_IMAGE,
  imageAlt,
  noIndex = false,
}: {
  readonly absoluteTitle?: string;
  readonly description?: string;
  readonly image?: string;
  readonly imageAlt?: string;
  readonly locale: string;
  readonly noIndex?: boolean;
  readonly path: string;
  readonly title?: string;
}): RestaurantSeoMetadata => {
  const resolvedTitle =
    absoluteTitle ?? (title ? `${title} — ${SITE_NAME}` : SITE_NAME);
  const imageMeta = getImageMeta(image);

  return {
    alternateOgLocale: locale === 'fr' ? 'en_GB' : 'fr_FR',
    canonical: localizedUrl(locale, path),
    description,
    hreflang: hreflangUrls(path),
    image: toAbsoluteUrl(image),
    imageAlt: imageAlt ?? resolvedTitle,
    imageHeight: imageMeta?.height ?? DEFAULT_OG_IMAGE_META.height,
    imagePath: image,
    imageType: imageMeta?.mimeType ?? DEFAULT_OG_IMAGE_META.type,
    imageWidth: imageMeta?.width ?? DEFAULT_OG_IMAGE_META.width,
    noIndex,
    ogLocale: locale === 'fr' ? 'fr_FR' : 'en_GB',
    siteName: SITE_NAME,
    title: resolvedTitle,
  };
};
