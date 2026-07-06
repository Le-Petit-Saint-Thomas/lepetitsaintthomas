import { GiftCard } from '@domain/entities';

export interface IGiftCardRepository {
  create(parameters: {
    giftCard: Omit<GiftCard, 'id' | 'createdAt' | 'updatedAt'>;
  }): Promise<{ id: string; giftId: string }>;
  getLastSequenceForDate(parameters: { date: Date }): Promise<number>;
}
