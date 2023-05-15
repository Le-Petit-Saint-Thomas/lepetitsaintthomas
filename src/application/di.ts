import { asFunction, Resolver } from 'awilix';
import { buildBooking } from './booking';

export type Dependencies = {
  booking: ReturnType<typeof buildBooking>;
};

export function buildApplication(): {
  [dependency in keyof Dependencies]: Resolver<Dependencies[dependency]>;
} {
  return {
    booking: asFunction(buildBooking).singleton(),
  };
}
