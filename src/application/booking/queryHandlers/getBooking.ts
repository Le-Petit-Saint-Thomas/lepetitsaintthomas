import { Dependencies } from 'src/infrastructure/di';
import { NotFoundException } from 'src/application/exceptions';
import { Booking } from 'src/domain/entities';

export function GetBookingDTO(booking: Booking) {
  return {
    id: booking.id,
    firstName: booking.firstName,
    lastName: booking.lastName,
    email: booking.email,
    phone: booking.phone,
    seats: booking.seats,
    arrivalDate: booking.arrivalDate,
    comment: booking.comment,
    category: booking.category,
    createdAt: booking.createdAt,
    updatedAt: booking.updatedAt,
  };
}

export type GetBookingQuery = Readonly<{
  id: string;
}>;

export function buildGetBookingHandler({
  bookingRepository,
}: Pick<Dependencies, 'bookingRepository'>) {
  return async function getPostQuery({ id }: GetBookingQuery) {
    const booking = await bookingRepository.getById({ id });

    if (!booking) {
      throw new NotFoundException(`Booking ${id} does does not exist`);
    }

    return GetBookingDTO(booking);
  };
}
