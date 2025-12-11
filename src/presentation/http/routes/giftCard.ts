import { IRouter } from 'express';
import { Dependencies } from '@presentation/container';

export const GiftCard = ({
  dependencies,
  router,
}: {
  dependencies: Dependencies;
  router: IRouter;
}): IRouter => {
  /**
   * POST /gift-card
   * Creates a new gift card order and returns the generated giftId
   *
   * Request body:
   * {
   *   "firstName": "Ga%EBtan",
   *   "lastName": "DUPONT",
   *   "paymentDate": "06:25:43 Dec 03, 2025 PST"
   * }
   *
   * Response:
   * {
   *   "giftId": "D03122025-1"
   * }
   */
  router.post('/', async function createGiftCard(request, response, next) {
    const { firstName, lastName, paymentDate } = request.body;

    try {
      const result = await dependencies.giftCard.commands.createGiftCard({
        firstName,
        lastName,
        paymentDate,
      });

      return response.status(201).json(result);
    } catch (error) {
      return next(error);
    }
  });

  return router;
};
