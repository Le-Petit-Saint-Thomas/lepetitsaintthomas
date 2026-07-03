import { z } from 'zod';
import { ValidationException } from '@application/exceptions';
import { BlockedDate } from '@domain/entities';
import { Dependencies } from '@infrastructure/di';
import { formatDate, isoDateSchema, toUtcDate } from '../dates';

const schema = z
  .object({
    from: isoDateSchema.optional(),
    to: isoDateSchema.optional(),
  })
  .superRefine((value, ctx) => {
    if (value.from && value.to && toUtcDate(value.from) > toUtcDate(value.to)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'from must be on or before to',
        path: ['from'],
      });
    }
  });

export type ListBlockedDatesQuery = z.input<typeof schema>;

export const ListBlockedDatesDTO = (blockedDates: BlockedDate[]) => ({
  blockedDates: blockedDates.map(({ date, reason }) => ({
    date: formatDate(date),
    reason,
  })),
});

const validate = async (query: ListBlockedDatesQuery) => {
  try {
    return await schema.parseAsync(query);
  } catch (error) {
    throw new ValidationException((error as z.ZodError).issues);
  }
};

export const buildListBlockedDatesHandler = ({
  blockedDateRepository,
}: Pick<Dependencies, 'blockedDateRepository'>) => {
  return async function listBlockedDatesQuery(query: ListBlockedDatesQuery = {}) {
    const { from, to } = await validate(query);

    const blockedDates = await blockedDateRepository.list({
      ...(from && { from: toUtcDate(from) }),
      ...(to && { to: toUtcDate(to) }),
    });

    return ListBlockedDatesDTO(blockedDates);
  };
};
