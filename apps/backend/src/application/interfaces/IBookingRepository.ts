import { Booking } from '@domain/entities';

export interface IBookingRepository {
  create(parameters: { booking: Booking }): Promise<{ id: string }>;
  getById(parameters: { id: string }): Promise<Booking | null>;
  list(parameters: {
    pageNumber: number;
    pageSize: number;
  }): Promise<{ count: number; bookings: Array<Booking> }>;
  listAllEmails(): Promise<Array<{ email: string; firstName: string; lastName: string }>>;
}
