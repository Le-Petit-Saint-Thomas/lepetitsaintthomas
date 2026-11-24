import { hasLocale } from 'next-intl';
import { getRequestConfig } from 'next-intl/server';

import { routing } from './routing';

// Per-page/section namespaces, each in messages/<locale>/<ns>.json, merged on top
// of the shared base catalog messages/<locale>.json (nav, common, footer, …).
const NAMESPACES = [
  'heroSection',
  'aboutSection',
  'hotelsSection',
  'servicesSection',
  'activitiesSection',
  'gallerySection',
  'reserveSection',
  'homePage',
  'aboutPage',
  'servicesPage',
  'activitiesPage',
  'contactPage',
  'galleryPage',
  'bookPage',
  'privatisationPage',
  'legalPagePrivacy',
  'legalPageTerms',
  'legalPageContrat',
] as const;

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;

  const locale = hasLocale(routing.locales, requested)
    ? requested
    : routing.defaultLocale;

  const baseModule = await import(`../../messages/${locale}.json`);
  const base = baseModule.default;

  const nsEntries = await Promise.all(
    NAMESPACES.map(async (ns) => {
      try {
        const namespaceModule = await import(
          `../../messages/${locale}/${ns}.json`
        );

        return [ns, namespaceModule.default] as const;
      } catch {
        return [ns, {}] as const;
      }
    })
  );

  return {
    locale,
    messages: { ...base, ...Object.fromEntries(nsEntries) },
  };
});
