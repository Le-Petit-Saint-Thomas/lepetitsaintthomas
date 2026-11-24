import type { Booking } from '@domain/entities/booking';

export interface IBookingRepository {
  create: (parameters: { booking: Booking }) => Promise<{
    id: string;
  }>;
  getById: (parameters: { id: string }) => Promise<Booking | null>;
  list: (parameters: { pageNumber: number; pageSize: number }) => Promise<{
    count: number;
    bookings: Booking[];
  }>;
  listAllEmails: () => Promise<
    {
      email: string;
      firstName: string;
      lastName: string;
    }[]
  >;
}
