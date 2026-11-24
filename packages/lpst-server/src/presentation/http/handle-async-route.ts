import type { NextFunction, Request, RequestHandler, Response } from 'express';

type AsyncRoute<Params, Result> = (
  request: Request<Params>,
  response: Response,
  next: NextFunction
) => Promise<Result>;

// Express 4 does not observe promises returned by route handlers. This bridge
// always settles rejections through the application's error middleware.
export const handleAsyncRoute = <Params = Request['params'], Result = Response | undefined>(
  handler: AsyncRoute<Params, Result>
): RequestHandler<Params> => {
  const execute = async (
    request: Request<Params>,
    response: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      await handler(request, response, next);
    } catch (error) {
      return next(error);
    }
  };
  return (request, response, next) => {
    void execute(request, response, next);
  };
};
