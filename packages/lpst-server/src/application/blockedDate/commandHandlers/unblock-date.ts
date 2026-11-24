import { ValidationError } from '@application/exceptions/validation';
import type { Dependencies } from '@infrastructure/di';
import { z } from 'zod';

import { isoDateSchema, toUtcDate } from '../dates';

const schema = z.object({
  date: isoDateSchema,
});

export type UnblockDateCommand = z.input<typeof schema>;

const validate = async (command: UnblockDateCommand) => {
  try {
    return await schema.parseAsync(command);
  } catch (error) {
    if (error instanceof z.ZodError) {
      throw new ValidationError(error.issues);
    }
    throw error;
  }
};

export const buildUnblockDateHandler = ({
  blockedDateRepository,
  logger,
}: Pick<Dependencies, 'blockedDateRepository' | 'logger'>) =>
  async function unblockDateCommand(command: UnblockDateCommand) {
    const { date } = await validate(command);

    const removed = await blockedDateRepository.removeByDate(toUtcDate(date));

    logger.info({ context: { date, removed }, message: 'Unblocked date' });

    return { date, removed };
  };
