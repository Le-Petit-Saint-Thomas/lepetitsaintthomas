import { z } from 'zod';
import { ValidationException } from '@application/exceptions';
import { Dependencies } from '@infrastructure/di';
import { isoDateSchema, toUtcDate } from '../dates';

const schema = z.object({
  date: isoDateSchema,
});

export type UnblockDateCommand = z.input<typeof schema>;

const validate = async (command: UnblockDateCommand) => {
  try {
    return await schema.parseAsync(command);
  } catch (error) {
    throw new ValidationException((error as z.ZodError).issues);
  }
};

export const buildUnblockDateHandler = ({
  blockedDateRepository,
  logger,
}: Pick<Dependencies, 'blockedDateRepository' | 'logger'>) => {
  return async function unblockDateCommand(command: UnblockDateCommand) {
    const { date } = await validate(command);

    const removed = await blockedDateRepository.removeByDate(toUtcDate(date));

    logger.info({ message: 'Unblocked date', context: { date, removed } });

    return { date, removed };
  };
};
