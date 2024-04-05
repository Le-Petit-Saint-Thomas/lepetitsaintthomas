import { ZodIssue } from 'zod';
import { NextFunction, Request, Response } from 'express';

import { Dependencies } from '@presentation/container';

import { NotFoundException, ValidationException } from '@application/exceptions';

type ExceptionResponse = {
  detail?: string; // A human-readable explanation specific to this occurrence of the problem.
  errors?: ZodIssue[]; // Error details (validation result etc)
  status: number; // The HTTP status code
  title: string; // A short, human-readable summary of the problem type
  type: string; // A URI reference that identifies the problem type. (https://datatracker.ietf.org/doc/html/rfc7231)
};

const notFoundExceptionResponse = ({ message }: NotFoundException): ExceptionResponse => {
  return {
    ...(message && { detail: message }),
    status: 404,
    title: 'The specified resource was not found',
    type: 'https://tools.ietf.org/html/rfc7231#section-6.5.4',
  };
};

const internalServerException = (): ExceptionResponse => {
  return {
    status: 500,
    title: 'An error occurred while processing your request',
    type: 'https://tools.ietf.org/html/rfc7231#section-6.6.1',
  };
};

const validationExceptionResponse = ({
  message,
  issues,
}: ValidationException): ExceptionResponse => {
  return {
    ...(message && { detail: message }),
    errors: issues,
    status: 400,
    title: 'The request was invalid',
    type: 'https://tools.ietf.org/html/rfc7231#section-6.5.1',
  };
};

// This function is used to handle 404 errors
export const buildHandleNotFound = () => {
  return function handler(_request: Request, response: Response) {
    return response.status(404).send({
      status: 404,
      title: 'The specified resource was not found.',
      type: 'https://tools.ietf.org/html/rfc7231#section-6.5.4',
    });
  };
};

// This function is used to handle all other errors
export const buildHandleException = ({ logger }: Pick<Dependencies, 'logger'>) => {
  return function handlerException(
    error: Error,
    _request: Request,
    response: Response,
    _: NextFunction,
  ) {
    let exception: ExceptionResponse | undefined;

    if (error instanceof ValidationException) {
      exception = validationExceptionResponse(error);
    } else if (error instanceof NotFoundException) {
      exception = notFoundExceptionResponse(error);
    } else {
      exception = internalServerException();

      logger.error({
        message: {
          ...exception,
          error,
        },
      });

      return response.status(exception.status).json(exception);
    }
  };
};
