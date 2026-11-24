import type { Dependencies } from '@presentation/container';
import type { IRouter, RequestHandler } from 'express';

import { handleAsyncRoute } from '../handle-async-route';

export const Contact = ({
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
        const result = await dependencies.contact.commands.createContact(body);

        return response.status(201).json(result);
      } catch (error) {
        return next(error);
      }
    })
  );

  return router;
};
