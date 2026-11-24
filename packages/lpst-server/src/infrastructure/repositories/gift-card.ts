import type { IGiftCardRepository } from '@application/interfaces/i-gift-card-repository';
import type { Dependencies } from '@infrastructure/di';

export const buildGiftCardRepository = ({ db }: Pick<Dependencies, 'db'>): IGiftCardRepository => ({
  async create({ giftCard }) {
    const { giftId, paymentDate, customerName, dailySequence } = giftCard;

    const created = await db.giftCard.create({
      data: {
        customerName,
        dailySequence,
        giftId,
        paymentDate,
      },
    });

    return {
      giftId: created.giftId,
      id: created.id,
    };
  },

  async getLastSequenceForDate({ date }) {
    // Get start and end of the day in UTC
    const startOfDay = new Date(date);
    startOfDay.setUTCHours(0, 0, 0, 0);

    const endOfDay = new Date(date);
    endOfDay.setUTCHours(23, 59, 59, 999);

    const lastGiftCard = await db.giftCard.findFirst({
      orderBy: {
        dailySequence: 'desc',
      },
      where: {
        paymentDate: {
          gte: startOfDay,
          lte: endOfDay,
        },
      },
    });

    return lastGiftCard?.dailySequence ?? 0;
  },
});
