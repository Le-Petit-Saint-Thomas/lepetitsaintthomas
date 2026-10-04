import { IRouter, RequestHandler } from 'express';
import { Dependencies } from '@presentation/container';

export const Contact = ({
  dependencies,
  router,
  publicEmailLimit,
}: {
  dependencies: Dependencies;
  router: IRouter;
  publicEmailLimit: RequestHandler;
}): IRouter => {
  router.post('/', publicEmailLimit, async function createContact(request, response, next) {
    const { body } = request;

    try {
      const result = await dependencies.contact.commands.createContact(body);

      return response.status(201).json(result);
    } catch (error) {
      return next(error);
    }
  });

  return router;
};
