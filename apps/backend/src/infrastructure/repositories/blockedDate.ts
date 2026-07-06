import { PrismaClient } from '@prisma/client';
import { IBlockedDateRepository } from '@application/interfaces';
import { BlockedDate, CreateBlockedDateInput } from '@domain/entities';

type Dependencies = {
  db: PrismaClient;
};

export const buildBlockedDateRepository = ({ db }: Dependencies): IBlockedDateRepository => ({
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

  // Idempotent: rows whose unique `date` already exists are skipped. Returns how many were created.
  addMany: async (inputs: CreateBlockedDateInput[]): Promise<number> => {
    const result = await db.blockedDate.createMany({
      data: inputs,
      skipDuplicates: true,
    });
    return result.count;
  },

  removeByDate: async (date: Date): Promise<boolean> => {
    const result = await db.blockedDate.deleteMany({ where: { date } });
    return result.count > 0;
  },
});
