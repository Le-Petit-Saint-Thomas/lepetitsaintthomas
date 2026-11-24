import type { BlockedDate, CreateBlockedDateInput } from '@domain/entities/blocked-date';

export interface IBlockedDateRepository {
  list: (range?: { from?: Date; to?: Date }) => Promise<BlockedDate[]>;
  addMany: (inputs: CreateBlockedDateInput[]) => Promise<number>;
  removeByDate: (date: Date) => Promise<boolean>;
}
