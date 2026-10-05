import { NotFoundError } from '@application/exceptions/not-found';
import type { Booking } from '@domain/entities/booking';
import type { Dependencies } from '@infrastructure/di';

export const GetBookingDTO = (booking: Booking) => ({
  arrivalDate: booking.arrivalDate,
  category: booking.category,
  comment: booking.comment,
  createdAt: booking.createdAt,
  email: booking.email,
  firstName: booking.firstName,
  id: booking.id,
  lastName: booking.lastName,
  phone: booking.phone,
  seats: booking.seats,
  updatedAt: booking.updatedAt,
});

export type GetBookingQuery = Readonly<{
  id: string;
}>;

export const buildGetBookingHandler = ({
  bookingRepository,
}: Pick<Dependencies, 'bookingRepository'>) =>
  async function getBookingQuery({ id }: GetBookingQuery) {
    const booking = await bookingRepository.getById({ id });
    if (!booking) {
      throw new NotFoundError(`Booking ${id} does does not exist`);
    }
    return GetBookingDTO(booking);
  };
