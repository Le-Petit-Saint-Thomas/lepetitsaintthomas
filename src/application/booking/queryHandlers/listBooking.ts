import { ValidationException } from '@application/exceptions';
import { Booking } from '@domain/entities';
import { Dependencies } from '@infrastructure/di';
import { z } from 'zod';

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
    bookings: bookings.map((booking) => {
      const {
        id,
        firstName,
        lastName,
        email,
        phone,
        seats,
        arrivalDate,
        comment,
        category,
        createdAt,
        updatedAt,
      } = booking;

      return {
        id,
        firstName,
        lastName,
        email,
        phone,
        seats,
        arrivalDate,
        comment,
        category,
        createdAt,
        updatedAt,
      };
    }),
    totalPages,
  };
};

export type ListBookingsQuery = Readonly<{
  pageNumber: number;
  pageSize: number;
}>;

export const validate = async (query: ListBookingsQuery) => {
  try {
    const schema = z.object({
      pageNumber: z.number().min(1).int().positive(),
      pageSize: z.number().min(1).max(50).int().positive(),
    });

    await schema.safeParseAsync(query);
  } catch (error) {
    const zodError = error as z.ZodError;
    throw new ValidationException(zodError.issues);
  }
};

export const buildListBookingHandler = ({
  bookingRepository,
}: Pick<Dependencies, 'bookingRepository'>) => {
  return async function listBookingQuery(query: ListBookingsQuery) {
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
