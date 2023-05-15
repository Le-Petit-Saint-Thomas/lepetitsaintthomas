import { Dependencies } from '@infrastructure/di';
import { buildCreateBookingHandler } from './commandHandlers';
import { buildGetBookingHandler, buildListBookingHandler } from './queryHandlers';

export const buildBooking = (dependencies: Dependencies) => {
  return {
    commands: {
      createBooking: buildCreateBookingHandler(dependencies),
    },
    queries: {
      getBooking: buildGetBookingHandler(dependencies),
      listBooking: buildListBookingHandler(dependencies),
    },
  };
};
