import type { IBlockedDateRepository } from '@application/interfaces/i-blocked-date-repository';
import type { BlockedDate, CreateBlockedDateInput } from '@domain/entities/blocked-date';
import type { PrismaClient } from '@prisma/client';

interface Dependencies {
  db: PrismaClient;
}

export const buildBlockedDateRepository = ({ db }: Dependencies): IBlockedDateRepository => ({
  addMany: async (inputs: CreateBlockedDateInput[]): Promise<number> => {
    const result = await db.blockedDate.createMany({
      data: inputs,
      skipDuplicates: true,
    });
    return result.count;
  },
  list: async (range): Promise<BlockedDate[]> => {
    const dateFilter =
      range?.from || range?.to
        ? {
            ...(range.from && { gte: range.from }),
            ...(range.to && { lte: range.to }),
          }
        : undefined;

    const blockedDates = await db.blockedDate.findMany({
      ...(dateFilter && { where: { date: dateFilter } }),
      orderBy: { date: 'asc' },
    });
    return blockedDates;
  },
  removeByDate: async (date: Date): Promise<boolean> => {
    const result = await db.blockedDate.deleteMany({ where: { date } });
    return result.count > 0;
  },
});
