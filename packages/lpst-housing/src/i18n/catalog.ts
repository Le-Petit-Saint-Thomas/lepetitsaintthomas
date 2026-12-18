import { createTranslator } from 'lpst-web-server/i18n';
import type { MessageNode, Translator } from 'lpst-web-server/i18n';

import enBase from '../../messages/en.json';
import enAboutPage from '../../messages/en/aboutPage.json';
import enAboutSection from '../../messages/en/aboutSection.json';
import enActivitiesPage from '../../messages/en/activitiesPage.json';
import enActivitiesSection from '../../messages/en/activitiesSection.json';
import enBookPage from '../../messages/en/bookPage.json';
import enContactPage from '../../messages/en/contactPage.json';
import enGalleryPage from '../../messages/en/galleryPage.json';
import enGallerySection from '../../messages/en/gallerySection.json';
import enHeroSection from '../../messages/en/heroSection.json';
import enHomePage from '../../messages/en/homePage.json';
import enHotelsSection from '../../messages/en/hotelsSection.json';
import enLegalPageContrat from '../../messages/en/legalPageContrat.json';
import enLegalPagePrivacy from '../../messages/en/legalPagePrivacy.json';
import enLegalPageTerms from '../../messages/en/legalPageTerms.json';
import enPrivatisationPage from '../../messages/en/privatisationPage.json';
import enReserveSection from '../../messages/en/reserveSection.json';
import enServicesPage from '../../messages/en/servicesPage.json';
import enServicesSection from '../../messages/en/servicesSection.json';
import frBase from '../../messages/fr.json';
import frAboutPage from '../../messages/fr/aboutPage.json';
import frAboutSection from '../../messages/fr/aboutSection.json';
import frActivitiesPage from '../../messages/fr/activitiesPage.json';
import frActivitiesSection from '../../messages/fr/activitiesSection.json';
import frBookPage from '../../messages/fr/bookPage.json';
import frContactPage from '../../messages/fr/contactPage.json';
import frGalleryPage from '../../messages/fr/galleryPage.json';
import frGallerySection from '../../messages/fr/gallerySection.json';
import frHeroSection from '../../messages/fr/heroSection.json';
import frHomePage from '../../messages/fr/homePage.json';
import frHotelsSection from '../../messages/fr/hotelsSection.json';
import frLegalPageContrat from '../../messages/fr/legalPageContrat.json';
import frLegalPagePrivacy from '../../messages/fr/legalPagePrivacy.json';
import frLegalPageTerms from '../../messages/fr/legalPageTerms.json';
import frPrivatisationPage from '../../messages/fr/privatisationPage.json';
import frReserveSection from '../../messages/fr/reserveSection.json';
import frServicesPage from '../../messages/fr/servicesPage.json';
import frServicesSection from '../../messages/fr/servicesSection.json';
import { normalizeLocale } from './routing';
import type { Locale } from './routing';

const CATALOGS = {
  en: {
    ...enBase,
    aboutPage: enAboutPage,
    aboutSection: enAboutSection,
    activitiesPage: enActivitiesPage,
    activitiesSection: enActivitiesSection,
    bookPage: enBookPage,
    contactPage: enContactPage,
    galleryPage: enGalleryPage,
    gallerySection: enGallerySection,
    heroSection: enHeroSection,
    homePage: enHomePage,
    hotelsSection: enHotelsSection,
    legalPageContrat: enLegalPageContrat,
    legalPagePrivacy: enLegalPagePrivacy,
    legalPageTerms: enLegalPageTerms,
    privatisationPage: enPrivatisationPage,
    reserveSection: enReserveSection,
    servicesPage: enServicesPage,
    servicesSection: enServicesSection,
  },
  fr: {
    ...frBase,
    aboutPage: frAboutPage,
    aboutSection: frAboutSection,
    activitiesPage: frActivitiesPage,
    activitiesSection: frActivitiesSection,
    bookPage: frBookPage,
    contactPage: frContactPage,
    galleryPage: frGalleryPage,
    gallerySection: frGallerySection,
    heroSection: frHeroSection,
    homePage: frHomePage,
    hotelsSection: frHotelsSection,
    legalPageContrat: frLegalPageContrat,
    legalPagePrivacy: frLegalPagePrivacy,
    legalPageTerms: frLegalPageTerms,
    privatisationPage: frPrivatisationPage,
    reserveSection: frReserveSection,
    servicesPage: frServicesPage,
    servicesSection: frServicesSection,
  },
} as const;

export type HousingMessages = (typeof CATALOGS)['fr'];

export type HousingNamespace = keyof HousingMessages;

export const getMessages = (locale: string): HousingMessages => {
  const normalized: Locale = normalizeLocale(locale);

  return CATALOGS[normalized];
};

export const getTranslations = (
  locale: string,
  namespace: HousingNamespace
): Translator => {
  const scope: MessageNode = getMessages(locale)[namespace];

  return createTranslator(scope, namespace, locale);
};

export interface AnchorParts {
  readonly after: string;
  readonly before: string;
  readonly linkText: string;
}

/**
 * Splits a translation string containing a single `<a>...</a>` marker into
 * plain text parts so Astro and React can render the link cleanly without raw HTML.
 */
export const splitAnchorTag = (value: string): AnchorParts | null => {
  const match =
    /^(?<before>[\s\S]*?)<a>(?<linkText>[\s\S]*?)<\/a>(?<after>[\s\S]*)$/u.exec(
      value
    );

  if (!match?.groups) {
    return null;
  }

  return {
    after: match.groups['after'] ?? '',
    before: match.groups['before'] ?? '',
    linkText: match.groups['linkText'] ?? '',
  };
};
