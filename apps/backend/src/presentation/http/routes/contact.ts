import { IRouter } from 'express';
import { Dependencies } from '@presentation/container';

export const Contact = ({
  dependencies,
  router,
}: {
  dependencies: Dependencies;
  router: IRouter;
}): IRouter => {
  router.post('/', async function createContact(request, response, next) {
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
