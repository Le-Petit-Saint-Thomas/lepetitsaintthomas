import { ValidationError } from '@application/exceptions/validation';
import type { Dependencies } from '@infrastructure/di';
import { z } from 'zod';

import { expandRange, isoDateSchema, MAX_RANGE_DAYS, toUtcDate } from '../dates';

const schema = z
  .object({
    date: isoDateSchema.optional(),
    dates: z.array(isoDateSchema).min(1).optional(),
    from: isoDateSchema.optional(),
    reason: z.string().trim().max(255).optional(),
    to: isoDateSchema.optional(),
  })
  .superRefine((value, ctx) => {
    const hasSingle = value.date !== undefined;
    const hasList = value.dates !== undefined;
    const hasRange = value.from !== undefined || value.to !== undefined;

    if (!hasSingle && !hasList && !hasRange) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Provide one of: date, dates[], or a from/to range',
      });
      return;
    }

    if (hasRange && (value.from === undefined || value.to === undefined)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'A range requires both from and to',
        path: [value.from === undefined ? 'from' : 'to'],
      });
      return;
    }

    if (value.from !== undefined && value.to !== undefined) {
      if (toUtcDate(value.from) > toUtcDate(value.to)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'from must be on or before to',
          path: ['from'],
        });
        return;
      }
      if (expandRange(value.from, value.to).length > MAX_RANGE_DAYS) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Range is too large (max ${MAX_RANGE_DAYS} days)`,
          path: ['to'],
        });
      }
    }
  });

export type BlockDatesCommand = z.input<typeof schema>;

const validate = async (command: BlockDatesCommand) => {
  try {
    return await schema.parseAsync(command);
  } catch (error) {
    if (error instanceof z.ZodError) {
      throw new ValidationError(error.issues);
    }
    throw error;
  }
};

export const buildBlockDatesHandler = ({
  blockedDateRepository,
  logger,
}: Pick<Dependencies, 'blockedDateRepository' | 'logger'>) =>
  async function blockDatesCommand(command: BlockDatesCommand) {
    const { date, from, to, dates, reason } = await validate(command);

    const requested = new Set<string>();
    if (date) {
      requested.add(date);
    }
    if (dates) {
      for (const value of dates) {
        requested.add(value);
      }
    }
    if (from && to) {
      for (const value of expandRange(from, to)) {
        requested.add(value);
      }
    }

    const normalizedReason = reason && reason.length > 0 ? reason : null;
    const inputs = [...requested].sort().map((d) => ({
      date: toUtcDate(d),
      reason: normalizedReason,
    }));

    const created = await blockedDateRepository.addMany(inputs);

    logger.info({
      context: { created, requested: inputs.length },
      message: 'Blocked dates',
    });

    return {
      blocked: created,
      dates: [...requested].sort(),
      requested: inputs.length,
    };
  };
