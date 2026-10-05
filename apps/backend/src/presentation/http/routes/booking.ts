import type { Dependencies } from '@presentation/container';
import type { IRouter, RequestHandler } from 'express';

import { handleAsyncRoute } from '../handle-async-route';
import { isAuthenticated } from './auth';

export const Booking = ({
  dependencies,
  router,
  publicEmailLimit,
}: {
  dependencies: Dependencies;
  router: IRouter;
  publicEmailLimit: RequestHandler;
}): IRouter => {
  router.post(
    '/',
    publicEmailLimit,
    handleAsyncRoute(async (request, response, next) => {
      const { body } = request;

      try {
        const result = await dependencies.booking.commands.createBooking(body);

        return response.status(201).json(result);
      } catch (error) {
        return next(error);
      }
    })
  );

  // Admin: list bookings with pagination
  router.get(
    '/',
    isAuthenticated,
    handleAsyncRoute(async ({ query }, response, next) => {
      const { pageNumber, pageSize } = query;

      try {
        const result = await dependencies.booking.queries.listBooking({
          pageNumber: Number(pageNumber ?? 1),
          pageSize: Number(pageSize ?? 10),
        });

        return response.status(200).json(result);
      } catch (error) {
        return next(error);
      }
    })
  );

  // Admin: export booking emails as CSV (for Brevo import)
  router.get(
    '/export/emails',
    isAuthenticated,
    handleAsyncRoute(async (_request, response, next) => {
      try {
        const csv = await dependencies.booking.queries.exportBookingEmails();

        response.setHeader('Content-Type', 'text/csv');
        response.setHeader('Content-Disposition', 'attachment; filename="booking-emails.csv"');

        return response.status(200).send(csv);
      } catch (error) {
        return next(error);
      }
    })
  );

  return router;
};
