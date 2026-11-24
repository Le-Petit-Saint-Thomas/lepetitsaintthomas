import type { Dependencies } from '@presentation/container';
import type { IRouter } from 'express';

import { handleAsyncRoute } from '../handle-async-route';
import { isAuthenticated } from './auth';

export const BlockedDates = ({
  dependencies,
  router,
}: {
  dependencies: Dependencies;
  router: IRouter;
}): IRouter => {
  // Public: list blocked dates for the calendar to consume (optional ?from=&to= range)
  router.get(
    '/',
    handleAsyncRoute(async ({ query }, response, next) => {
      const { from, to } = query;

      try {
        const result = await dependencies.blockedDate.queries.listBlockedDates({
          ...(from !== undefined && { from: String(from) }),
          ...(to !== undefined && { to: String(to) }),
        });

        return response.status(200).json(result);
      } catch (error) {
        return next(error);
      }
    })
  );

  // Admin: block a single date, a list of dates, or a range (idempotent)
  router.post(
    '/',
    isAuthenticated,
    handleAsyncRoute(async (request, response, next) => {
      try {
        const result = await dependencies.blockedDate.commands.blockDates(request.body);

        return response.status(201).json(result);
      } catch (error) {
        return next(error);
      }
    })
  );

  // Admin: unblock a single date
  router.delete(
    '/:date',
    isAuthenticated,
    handleAsyncRoute(async (request, response, next) => {
      try {
        const result = await dependencies.blockedDate.commands.unblockDate({
          date: request.params.date,
        });

        return response.status(200).json(result);
      } catch (error) {
        return next(error);
      }
    })
  );

  return router;
};
