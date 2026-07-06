import { Booking as BookingModel } from '@prisma/client';
import { IBookingRepository } from '@application/interfaces';
import { Dependencies } from '@infrastructure/di';
import { Booking } from '@domain/entities';

export const buildBookingRepository = ({ db }: Pick<Dependencies, 'db'>): IBookingRepository => {
  const toEntity = (booking: BookingModel) => {
    const { comment, seats, arrivalDate, eventLocation } = booking;

    return new Booking({
      ...booking,
      seats: seats ?? undefined,
      arrivalDate: arrivalDate ?? undefined,
      eventLocation: eventLocation ?? undefined,
      comment: comment ?? undefined,
    });
  };

  return {
    async create({ booking }) {
      const {
        firstName,
        lastName,
        email,
        phone,
        seats,
        eventLocation,
        arrivalDate,
        comment,
        category,
      } = booking;

      const { id } = await db.booking.create({
        data: {
          firstName,
          lastName,
          email,
          phone,
          seats,
          eventLocation,
          arrivalDate,
          comment,
          category,
        },
      });

      return {
        id,
      };
    },
    async getById({ id }) {
      const booking = await db.booking.findFirst({ where: { id } });

      if (!booking) {
        return null;
      }

      return toEntity(booking);
    },
    async list({ pageNumber, pageSize }) {
      const count = await db.booking.count();

      const bookings = await db.booking.findMany({
        skip: (pageNumber - 1) * pageSize,
        take: pageSize,
        orderBy: { createdAt: 'desc' },
      });

      return {
        count,
        bookings: bookings.map(toEntity),
      };
    },
    async listAllEmails() {
      const bookings = await db.booking.findMany({
        select: { email: true, firstName: true, lastName: true },
        distinct: ['email'],
        orderBy: { createdAt: 'desc' },
      });

      return bookings;
    },
  };
};
