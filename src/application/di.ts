import { asFunction, Resolver } from 'awilix';
import { buildBooking } from './booking';
import { buildNewsletterSubscription } from './newsletterSubscription';
import { buildGiftCard } from './giftCard';

export type Dependencies = {
  booking: ReturnType<typeof buildBooking>;
  newsletterSubscription: ReturnType<typeof buildNewsletterSubscription>;
  giftCard: ReturnType<typeof buildGiftCard>;
};

export function buildApplication(): {
  [dependency in keyof Dependencies]: Resolver<Dependencies[dependency]>;
} {
  return {
    booking: asFunction(buildBooking).singleton(),
    newsletterSubscription: asFunction(buildNewsletterSubscription).singleton(),
    giftCard: asFunction(buildGiftCard).singleton(),
  };
}
