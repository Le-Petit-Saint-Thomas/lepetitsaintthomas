const resolveSiteUrl = (): string => {
  const fromVite = import.meta.env?.PUBLIC_SITE_URL?.trim();

  if (fromVite) {
    return fromVite.replace(/\/$/u, '');
  }

  const fromProcess =
    typeof process === 'undefined'
      ? undefined
      : process.env.PUBLIC_SITE_URL?.trim();

  if (fromProcess) {
    return fromProcess.replace(/\/$/u, '');
  }

  return 'https://lepetitsaintthomas.com';
};

export const SITE_URL = resolveSiteUrl();
export const SITE_NAME = 'Le Petit Saint Thomas';

export const DEFAULT_TITLE =
  'Le Petit Saint Thomas — Restaurant gastronomique en Vendée';

export const DEFAULT_DESCRIPTION =
  'Restaurant gastronomique sélectionné au Guide Michelin et Maître Restaurateur à La Garnache, en Vendée. Cuisine 100% fait-maison, produits locaux et de saison, entre Noirmoutier et Nantes.';

export const DEFAULT_OG_IMAGE = '/photos/restaurant/banner.jpg';
export const GOOGLE_SITE_VERIFICATION =
  'tMoMoIv-9Yo1sw2thaLfsx2xDTpiB5sT8v0CavN6l_8';

export const toAbsoluteUrl = (pathOrUrl: string): string => {
  if (pathOrUrl.startsWith('http://') || pathOrUrl.startsWith('https://')) {
    return pathOrUrl;
  }

  return `${SITE_URL}${pathOrUrl.startsWith('/') ? '' : '/'}${pathOrUrl}`;
};
