import { IGiftCardRepository } from '@application/interfaces';
import { Dependencies } from '@infrastructure/di';

export const buildGiftCardRepository = ({ db }: Pick<Dependencies, 'db'>): IGiftCardRepository => {
  return {
    async create({ giftCard }) {
      const { giftId, paymentDate, customerName, dailySequence } = giftCard;

      const created = await db.giftCard.create({
        data: {
          giftId,
          paymentDate,
          customerName,
          dailySequence,
        },
      });

      return {
        id: created.id,
        giftId: created.giftId,
      };
    },

    async getLastSequenceForDate({ date }) {
      // Get start and end of the day in UTC
      const startOfDay = new Date(date);
      startOfDay.setUTCHours(0, 0, 0, 0);

      const endOfDay = new Date(date);
      endOfDay.setUTCHours(23, 59, 59, 999);

      const lastGiftCard = await db.giftCard.findFirst({
        where: {
          paymentDate: {
            gte: startOfDay,
            lte: endOfDay,
          },
        },
        orderBy: {
          dailySequence: 'desc',
        },
      });

      return lastGiftCard?.dailySequence ?? 0;
    },
  };
};
