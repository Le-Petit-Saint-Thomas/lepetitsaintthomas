import { IRouter } from 'express';
import { Dependencies } from '@presentation/container';

export const Booking = ({
  dependencies,
  router,
}: {
  dependencies: Dependencies;
  router: IRouter;
}): IRouter => {
  router.post('/', async function createBooking(request, response, next) {
    const { body } = request;

    try {
      const result = await dependencies.booking.commands.createBooking(body);

      return response.status(201).json(result);
    } catch (error) {
      return next(error);
    }
  });

  // router.get('/:id', async function getBooking({ params }, response, next) {
  //   const { id } = params;

  //   try {
  //     const result = await dependencies.booking.queries.getBooking({
  //       id,
  //     });

  //     return response.status(200).json(result);
  //   } catch (error) {
  //     return next(error);
  //   }
  // });

  // router.get('/', async function listBooking({ query }, response, next) {
  //   const { pageNumber, pageSize } = query;

  //   try {
  //     const result = await dependencies.booking.queries.listBooking({
  //       pageNumber: Number(pageNumber ?? 1),
  //       pageSize: Number(pageSize ?? 10),
  //     });

  //     return response.status(200).json(result);
  //   } catch (error) {
  //     return next(error);
  //   }
  // });

  return router;
};
