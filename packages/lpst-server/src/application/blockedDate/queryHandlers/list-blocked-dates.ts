import { ValidationError } from '@application/exceptions/validation';
import type { BlockedDate } from '@domain/entities/blocked-date';
import type { Dependencies } from '@infrastructure/di';
import { z } from 'zod';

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
    if (error instanceof z.ZodError) {
      throw new ValidationError(error.issues);
    }
    throw error;
  }
};

export const buildListBlockedDatesHandler = ({
  blockedDateRepository,
}: Pick<Dependencies, 'blockedDateRepository'>) =>
  async function listBlockedDatesQuery(query: ListBlockedDatesQuery = {}) {
    const { from, to } = await validate(query);

    const blockedDates = await blockedDateRepository.list({
      ...(from && { from: toUtcDate(from) }),
      ...(to && { to: toUtcDate(to) }),
    });

    return ListBlockedDatesDTO(blockedDates);
  };
