export const routing = {
  defaultLocale: 'fr' as const,
  localePrefix: 'as-needed' as const,
  locales: ['fr', 'en'] as const,
};

export type Locale = (typeof routing.locales)[number];

export const normalizeLocale = (value: string | undefined): Locale =>
  value === 'en' ? 'en' : 'fr';

export const switchLocalePath = (
  currentPathname: string,
  targetLocale: Locale
): string => {
  let withoutEn = currentPathname || '/';

  if (currentPathname === '/en') {
    withoutEn = '/';
  } else if (currentPathname.startsWith('/en/')) {
    withoutEn = currentPathname.slice(3);
  }

  if (targetLocale === 'fr') {
    return withoutEn;
  }

  return withoutEn === '/' ? '/en' : `/en${withoutEn}`;
};
