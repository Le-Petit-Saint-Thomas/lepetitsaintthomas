import type { Dependencies } from '@infrastructure/di';

import { buildCreateBookingHandler } from './commandHandlers/create-booking';
import { buildExportBookingEmailsHandler } from './queryHandlers/export-booking-emails';
import { buildGetBookingHandler } from './queryHandlers/get-booking';
import { buildListBookingHandler } from './queryHandlers/list-booking';

export const buildBooking = (dependencies: Dependencies) => ({
  commands: {
    createBooking: buildCreateBookingHandler(dependencies),
  },
  queries: {
    exportBookingEmails: buildExportBookingEmailsHandler(dependencies),
    getBooking: buildGetBookingHandler(dependencies),
    listBooking: buildListBookingHandler(dependencies),
  },
});
