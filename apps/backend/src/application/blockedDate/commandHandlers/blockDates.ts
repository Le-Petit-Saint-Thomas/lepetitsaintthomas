import { z } from 'zod';
import { ValidationException } from '@application/exceptions';
import { Dependencies } from '@infrastructure/di';
import { expandRange, isoDateSchema, MAX_RANGE_DAYS, toUtcDate } from '../dates';

const schema = z
  .object({
    date: isoDateSchema.optional(),
    from: isoDateSchema.optional(),
    to: isoDateSchema.optional(),
    dates: z.array(isoDateSchema).min(1).optional(),
    reason: z.string().trim().max(255).optional(),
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
    throw new ValidationException((error as z.ZodError).issues);
  }
};

export const buildBlockDatesHandler = ({
  blockedDateRepository,
  logger,
}: Pick<Dependencies, 'blockedDateRepository' | 'logger'>) => {
  return async function blockDatesCommand(command: BlockDatesCommand) {
    const { date, from, to, dates, reason } = await validate(command);

    const requested = new Set<string>();
    if (date) requested.add(date);
    if (dates) dates.forEach((d) => requested.add(d));
    if (from && to) expandRange(from, to).forEach((d) => requested.add(d));

    const normalizedReason = reason && reason.length > 0 ? reason : null;
    const inputs = [...requested].sort().map((d) => ({
      date: toUtcDate(d),
      reason: normalizedReason,
    }));

    const created = await blockedDateRepository.addMany(inputs);

    logger.info({
      message: 'Blocked dates',
      context: { requested: inputs.length, created },
    });

    return {
      requested: inputs.length,
      blocked: created,
      dates: [...requested].sort(),
    };
  };
};
