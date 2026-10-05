import type { GiftCard } from '@domain/entities/gift-card';

export interface IGiftCardRepository {
  create: (parameters: { giftCard: Omit<GiftCard, 'id' | 'createdAt' | 'updatedAt'> }) => Promise<{
    id: string;
    giftId: string;
  }>;
  getLastSequenceForDate: (parameters: { date: Date }) => Promise<number>;
}
