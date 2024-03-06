import { asFunction, Resolver } from 'awilix';
import { buildBooking } from './booking';
import { buildNewsletterSubscription } from './newsletterSubscription';

export type Dependencies = {
  booking: ReturnType<typeof buildBooking>;
  newsletterSubscription: ReturnType<typeof buildNewsletterSubscription>;
};

export function buildApplication(): {
  [dependency in keyof Dependencies]: Resolver<Dependencies[dependency]>;
} {
  return {
    booking: asFunction(buildBooking).singleton(),
    newsletterSubscription: asFunction(buildNewsletterSubscription).singleton(),
  };
}
