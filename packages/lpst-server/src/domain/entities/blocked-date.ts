export interface BlockedDate {
  id: string;
  date: Date;
  reason: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateBlockedDateInput {
  date: Date;
  reason?: string | null;
}
