import { Dependencies } from '@infrastructure/di';
import { buildCreateBookingHandler } from './commandHandlers';
import { buildGetBookingHandler, buildListBookingQuery } from './queryHandlers';

export function buildBooking(dependencies: Dependencies) {
  return {
    commands: {
      createBooking: buildCreateBookingHandler(dependencies),
    },
    queries: {
      getBooking: buildGetBookingQuery(dependencies),
      listBooking: buildListBookingQuery(dependencies),
    },
  };
}
