import * as Schema from 'effect/Schema';
import { Route } from 'effect/ui';

export const AdminRoute = Route.union({
  Announcement: Route.make('/announcement'),
  Availability: Route.make('/availability'),
  Bookings: Route.make('/bookings'),
  GiftCards: Route.make('/gift-cards'),
  Home: Route.make('/', {
    search: {
      error: Schema.optional(Schema.String),
    },
  }),
  Menus: Route.make('/menus'),
  NotFound: Route.make('/*'),
});

export type AdminRoute = typeof AdminRoute.Type;
