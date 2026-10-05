import { ZodError } from 'zod';

export class ValidationError extends ZodError {
  override name = 'ValidationError';
}
