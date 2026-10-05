import type { Dependencies } from '@presentation/container';
import type { IRouter, RequestHandler } from 'express';

import { handleAsyncRoute } from '../handle-async-route';

export const NewsletterSubscription = ({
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
        const result =
          await dependencies.newsletterSubscription.commands.createNewsletterSubscription(body);

        return response.status(201).json(result);
      } catch (error) {
        return next(error);
      }
    })
  );

  // router.get('/:id', async function getNewsletterSubscription({ params }, response, next) {
  //   const { id } = params;

  //   try {
  //     const result = await dependencies.newsletterSubscription.queries.getNewsletterSubscription({
  //       id,
  //     });

  //     return response.status(200).json(result);
  //   } catch (error) {
  //     return next(error);
  //   }
  // });

  // router.get('/', async function listNewsletterSubscription({ query }, response, next) {
  //   const { pageNumber, pageSize } = query;

  //   try {
  //     const result = await dependencies.newsletterSubscription.queries.listNewsletterSubscription({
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
