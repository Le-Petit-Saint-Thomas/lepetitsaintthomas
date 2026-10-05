import type { Resolver } from 'awilix';
import { asFunction } from 'awilix';

import { buildBlockedDate } from './blockedDate/index';
import { buildBooking } from './booking/index';
import { buildContact } from './contact/index';
import { buildGiftCard } from './giftCard/index';
import { buildNewsletterSubscription } from './newsletterSubscription/index';

export interface Dependencies {
  booking: ReturnType<typeof buildBooking>;
  newsletterSubscription: ReturnType<typeof buildNewsletterSubscription>;
  giftCard: ReturnType<typeof buildGiftCard>;
  contact: ReturnType<typeof buildContact>;
  blockedDate: ReturnType<typeof buildBlockedDate>;
}

type DependencyResolvers = {
  [Dependency in keyof Dependencies]: Resolver<Dependencies[Dependency]>;
};

export const buildApplication = (): DependencyResolvers => ({
  blockedDate: asFunction(buildBlockedDate).singleton(),
  booking: asFunction(buildBooking).singleton(),
  contact: asFunction(buildContact).singleton(),
  giftCard: asFunction(buildGiftCard).singleton(),
  newsletterSubscription: asFunction(buildNewsletterSubscription).singleton(),
});
