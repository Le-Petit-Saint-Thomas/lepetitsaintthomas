// Per-page canonical + hreflang alternates and OpenGraph/Twitter metadata.
// fr is the default locale (served at /), en is prefixed (/en).
// Emits a self canonical per locale plus fr/en/x-default language alternates.
import { formatSrcSet, getImageMeta } from '@/lib/image-manifest';

export const SITE_BASE = 'https://leclosdupetitsaintthomas.com';
export const SITE_NAME = 'Le Clos du Petit Saint Thomas';
export const DEFAULT_OG_IMAGE = '/photos/home/banner.jpg';
export const GOOGLE_SITE_VERIFICATION =
  'chja_ulQW4iDmxVRxYnEyBgqVLm9RvdACEkaCK7bBJM';

export const DEFAULT_OG_IMAGE_META = {
  alt: SITE_NAME,
  height: 1200,
  type: 'image/jpeg',
  url: DEFAULT_OG_IMAGE,
  width: 1600,
} as const;

export interface PageSeoMetadata {
  readonly alternateOgLocale: 'fr_FR' | 'en_GB';
  readonly canonical: string;
  readonly description: string;
  readonly hreflang: {
    readonly en: string;
    readonly fr: string;
    readonly 'x-default': string;
  };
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

export const localeAlternates = (locale: string, path: string) => {
  const clean = path === '/' ? '' : path;
  const fr = `${SITE_BASE}${clean}`;
  const en = `${SITE_BASE}/en${clean}`;

  return {
    canonical: locale === 'fr' ? fr : en,
    languages: { en, fr, 'x-default': fr },
  };
};

export const pageMetadata = ({
  locale,
  path,
  title,
  description,
  image = DEFAULT_OG_IMAGE,
  imageAlt,
  noIndex = false,
}: {
  readonly description: string;
  readonly image?: string;
  readonly imageAlt?: string;
  readonly locale: string;
  readonly noIndex?: boolean;
  readonly path: string;
  readonly title: string;
}): PageSeoMetadata => {
  const alternates = localeAlternates(locale, path);
  const absoluteImage = image.startsWith('http')
    ? image
    : `${SITE_BASE}${image}`;
  const imageMeta = getImageMeta(image);

  return {
    alternateOgLocale: locale === 'fr' ? 'en_GB' : 'fr_FR',
    canonical: alternates.canonical,
    description,
    hreflang: alternates.languages,
    image: absoluteImage,
    imageAlt: imageAlt ?? title,
    imageHeight: imageMeta?.height ?? DEFAULT_OG_IMAGE_META.height,
    imagePath: image,
    imageType: imageMeta?.mimeType ?? DEFAULT_OG_IMAGE_META.type,
    imageWidth: imageMeta?.width ?? DEFAULT_OG_IMAGE_META.width,
    noIndex,
    ogLocale: locale === 'fr' ? 'fr_FR' : 'en_GB',
    siteName: SITE_NAME,
    title,
  };
};

export const heroPictureProps = (src: string) => {
  const meta = getImageMeta(src);

  return {
    imageAvifSrcSet:
      meta?.avif && meta.avif.length > 0 ? formatSrcSet(meta.avif) : undefined,
    imageHeight: meta?.height,
    imageWebpSrcSet:
      meta?.webp && meta.webp.length > 0 ? formatSrcSet(meta.webp) : undefined,
    imageWidth: meta?.width,
  };
};
