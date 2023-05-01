import { Booking } from 'src/domain/entities';

export interface IBookingRepository {
  create(parameters: { booking: Booking }): Promise<{ id: string }>;
  // delete(parameters: { id: string }): Promise<void>;
  getById(parameters: { id: string }): Promise<Booking | null>;
  list(parameters: {
    pageNumber: number;
    pageSize: number;
  }): Promise<{ count: number; bookings: Array<Booking> }>;
  // update(parameters: { booking: Booking }): Promise<void>;
}
