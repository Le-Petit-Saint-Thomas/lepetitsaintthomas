import { ValidationError } from '@application/exceptions/validation';
import type { Booking } from '@domain/entities/booking';
import type { Dependencies } from '@infrastructure/di';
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
        arrivalDate,
        category,
        comment,
        createdAt,
        email,
        firstName,
        id,
        lastName,
        phone,
        seats,
        updatedAt,
      };
    }),
    count,
    hasNextPage: pageNumber < totalPages,
    hasPreviousPage: pageNumber > 1,
    pageNumber,
    pageSize,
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

    await schema.parseAsync(query);
  } catch (error) {
    if (error instanceof z.ZodError) {
      throw new ValidationError(error.issues);
    }
    throw error;
  }
};

export const buildListBookingHandler = ({
  bookingRepository,
}: Pick<Dependencies, 'bookingRepository'>) =>
  async function listBookingQuery(query: ListBookingsQuery) {
    await validate(query);

    const { pageNumber, pageSize } = query;

    const { count, bookings } = await bookingRepository.list({ pageNumber, pageSize });

    return ListBookingDTO({
      bookings,
      count,
      pageNumber,
      pageSize,
    });
  };
