import { createTranslator } from 'lpst-web-server/i18n';
import type { MessageNode, Translator } from 'lpst-web-server/i18n';

import enBase from '../../messages/en.json';
import enAbout from '../../messages/en/about.json';
import enBooking from '../../messages/en/booking.json';
import enCatering from '../../messages/en/catering.json';
import enCgv from '../../messages/en/cgv.json';
import enHome from '../../messages/en/home.json';
import enLegalNotice from '../../messages/en/legalNotice.json';
import enMenu from '../../messages/en/menu.json';
import enOffer from '../../messages/en/offer.json';
import enRestaurant from '../../messages/en/restaurant.json';
import enTakeaway from '../../messages/en/takeaway.json';
import frBase from '../../messages/fr.json';
import frAbout from '../../messages/fr/about.json';
import frBooking from '../../messages/fr/booking.json';
import frCatering from '../../messages/fr/catering.json';
import frCgv from '../../messages/fr/cgv.json';
import frHome from '../../messages/fr/home.json';
import frLegalNotice from '../../messages/fr/legalNotice.json';
import frMenu from '../../messages/fr/menu.json';
import frOffer from '../../messages/fr/offer.json';
import frRestaurant from '../../messages/fr/restaurant.json';
import frTakeaway from '../../messages/fr/takeaway.json';
import { normalizeLocale } from './routing';
import type { Locale } from './routing';

const CATALOGS = {
  en: {
    ...enBase,
    about: enAbout,
    booking: enBooking,
    catering: enCatering,
    cgv: enCgv,
    home: enHome,
    legalNotice: enLegalNotice,
    menu: enMenu,
    offer: enOffer,
    restaurant: enRestaurant,
    takeaway: enTakeaway,
  },
  fr: {
    ...frBase,
    about: frAbout,
    booking: frBooking,
    catering: frCatering,
    cgv: frCgv,
    home: frHome,
    legalNotice: frLegalNotice,
    menu: frMenu,
    offer: frOffer,
    restaurant: frRestaurant,
    takeaway: frTakeaway,
  },
} as const;

export type RestaurantMessages = (typeof CATALOGS)['fr'];

export type RestaurantNamespace = keyof RestaurantMessages;

export const getMessages = (locale: string): RestaurantMessages => {
  const normalized: Locale = normalizeLocale(locale);

  return CATALOGS[normalized];
};

export const getTranslations = (
  locale: string,
  namespace: RestaurantNamespace
): Translator => {
  const scope: MessageNode = getMessages(locale)[namespace];

  return createTranslator(scope, namespace, locale);
};
