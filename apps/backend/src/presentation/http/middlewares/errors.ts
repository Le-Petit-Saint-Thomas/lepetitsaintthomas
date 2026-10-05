import { NotFoundError } from '@application/exceptions/not-found';
import { ValidationError } from '@application/exceptions/validation';
import type { Dependencies } from '@presentation/container';
import type { NextFunction, Request, Response } from 'express';
import type { ZodIssue } from 'zod';

interface ExceptionResponse {
  // A human-readable explanation specific to this occurrence of the problem.
  detail?: string;
  // Error details (validation result etc)
  errors?: ZodIssue[];
  // The HTTP status code
  status: number;
  // A short, human-readable summary of the problem type
  title: string;
  // A URI reference that identifies the problem type. (https://datatracker.ietf.org/doc/html/rfc7231)
  type: string;
}

const notFoundExceptionResponse = ({ message }: NotFoundError): ExceptionResponse => ({
  ...(message && { detail: message }),
  status: 404,
  title: 'The specified resource was not found',
  type: 'https://tools.ietf.org/html/rfc7231#section-6.5.4',
});

const internalServerException = (): ExceptionResponse => ({
  status: 500,
  title: 'An error occurred while processing your request',
  type: 'https://tools.ietf.org/html/rfc7231#section-6.6.1',
});

const validationExceptionResponse = ({ message, issues }: ValidationError): ExceptionResponse => ({
  ...(message && { detail: message }),
  errors: issues,
  status: 400,
  title: 'The request was invalid',
  type: 'https://tools.ietf.org/html/rfc7231#section-6.5.1',
});

// This function is used to handle 404 errors
const handleNotFound = (_request: Request, response: Response) =>
  response.status(404).send({
    status: 404,
    title: 'The specified resource was not found.',
    type: 'https://tools.ietf.org/html/rfc7231#section-6.5.4',
  });

export const buildHandleNotFound = () => handleNotFound;

// This function is used to handle all other errors
export const buildHandleException = ({ logger }: Pick<Dependencies, 'logger'>) =>
  function handlerException(
    error: Error,
    _request: Request,
    response: Response,
    _next: NextFunction
  ) {
    let exception: ExceptionResponse | undefined;

    if (error instanceof ValidationError) {
      exception = validationExceptionResponse(error);
    } else if (error instanceof NotFoundError) {
      exception = notFoundExceptionResponse(error);
    } else {
      exception = internalServerException();

      logger.error({
        message: {
          ...exception,
          error,
        },
      });
    }

    return response.status(exception.status).json(exception);
  };
