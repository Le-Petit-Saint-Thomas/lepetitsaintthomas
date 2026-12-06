// Site-wide constants used for SEO metadata (canonical URLs, Open Graph, etc.).
// The public site URL can be overridden per environment via NEXT_PUBLIC_SITE_URL.
export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ?? 'https://lepetitsaintthomas.com';

export const SITE_NAME = 'Le Petit Saint Thomas';

// Default <title> used on pages that don't set a more specific one (home page).
export const DEFAULT_TITLE =
  'Le Petit Saint Thomas — Restaurant gastronomique en Vendée';

export const DEFAULT_DESCRIPTION =
  'Restaurant gastronomique sélectionné au Guide Michelin et Maître Restaurateur à La Garnache, en Vendée. Cuisine 100% fait-maison, produits locaux et de saison, entre Noirmoutier et Nantes.';

// Real photo used as the default social-share (Open Graph / Twitter) image.
export const DEFAULT_OG_IMAGE = '/photos/restaurant/banner.jpg';

/** Resolve a path or URL to an absolute URL against SITE_URL. */
export const toAbsoluteUrl = (pathOrUrl: string): string => {
  if (pathOrUrl.startsWith('http://') || pathOrUrl.startsWith('https://')) {
    return pathOrUrl;
  }

  return `${SITE_URL}${pathOrUrl.startsWith('/') ? '' : '/'}${pathOrUrl}`;
};
