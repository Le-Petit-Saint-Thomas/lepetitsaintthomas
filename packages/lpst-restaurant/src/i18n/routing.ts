import { defineRouting } from 'next-intl/routing';

export const routing = defineRouting({
  defaultLocale: 'fr',
  // French (default) lives at "/", English at "/en".
  localePrefix: 'as-needed',
  locales: ['fr', 'en'],
});

export type Locale = (typeof routing.locales)[number];
