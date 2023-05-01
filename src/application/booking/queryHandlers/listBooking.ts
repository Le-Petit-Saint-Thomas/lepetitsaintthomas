import { Booking } from 'src/domain/entities';
import { Dependencies } from 'src/infrastructure/di';

export const ListBookingDTO = ({
  count,
  pageNumber,
  pageSize,
  bookings,
}: {
  count: number;
  pageNumber: number;
  pageSize: number;
  bookings: Booking[];
}) => {
  const totalPages = Math.ceil(count / pageSize);

  return {
    count,
    hasPreviousPage: pageNumber > 1,
    hasNextPage: pageNumber < totalPages,
    pageNumber,
    pageSize,
    bookings: bookings.map((booking) => ({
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
    })),
    totalPages,
  };
};

export type ListBookingsQuery = Readonly<{
  pageNumber: number;
  pageSize: number;
}>;

export const makeListPostQuery = ({
  bookingRepository,
}: Pick<Dependencies, 'bookingRepository'>) => {
  return async function listPostsQuery(query: ListBookingsQuery) {
    await validate(query);

    const { pageNumber, pageSize } = query;

    const { count, bookings } = await bookingRepository.list({ pageNumber, pageSize });

    return ListBookingDTO({
      count,
      pageNumber,
      pageSize,
      bookings,
    });
  };
};
