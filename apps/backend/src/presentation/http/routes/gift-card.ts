import { timingSafeEqual } from 'node:crypto';

import type { Dependencies } from '@presentation/container';
import type {
  IRouter,
  RequestHandler,
  ErrorRequestHandler,
  Request,
  Response,
  NextFunction,
} from 'express';
import { json } from 'express';

import { handleAsyncRoute } from '../handle-async-route';

const authorize: RequestHandler = (request, response, next) => {
  const key = process.env.GIFT_CARD_API_KEY;
  if (!key || !/^[a-f0-9]{64}$/u.test(key)) {
    response.status(503).json({ status: 503, title: 'Gift-card integration unavailable' });
    return;
  }

  const match = /^Bearer (?<token>[a-f0-9]{64})$/u.exec(request.headers.authorization ?? '');
  if (!match || !timingSafeEqual(Buffer.from(match[1], 'hex'), Buffer.from(key, 'hex'))) {
    response.setHeader('WWW-Authenticate', 'Bearer');
    response.status(401).json({ status: 401, title: 'Unauthorized' });
    return;
  }
  next();
};

// Handle parser errors here so unrelated routes keep their existing behavior.
const handleBodyError: ErrorRequestHandler = (error, _request, response, next) => {
  const status = error instanceof Error && 'status' in error ? error.status : undefined;
  if (status === 400 || status === 413 || status === 415) {
    response.status(status).json({ status, title: 'Invalid gift-card request body' });
    return;
  }
  next(error);
};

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
  router.post(
    '/',
    authorize,
    json({ limit: '100kb' }),
    handleBodyError,
    handleAsyncRoute(async (request: Request, response: Response, next: NextFunction) => {
      try {
        const result = await dependencies.giftCard.commands.createGiftCard(request.body);

        return response.status(201).json(result);
      } catch (error) {
        return next(error);
      }
    })
  );

  return router;
};
