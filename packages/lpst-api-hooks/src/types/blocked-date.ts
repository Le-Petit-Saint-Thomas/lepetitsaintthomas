export interface BlockedDate {
  /** ISO calendar day, `YYYY-MM-DD` (UTC), as returned by the API. */
  date: string;
  reason: string | null;
}

export interface BlockedDatesResponse {
  blockedDates: BlockedDate[];
}
