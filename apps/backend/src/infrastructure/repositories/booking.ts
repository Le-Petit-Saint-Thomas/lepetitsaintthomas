import type { IBookingRepository } from '@application/interfaces/i-booking-repository';
import { Booking } from '@domain/entities/booking';
import type { Dependencies } from '@infrastructure/di';
import type { Booking as BookingModel } from '@prisma/client';

const toEntity = (booking: BookingModel) => {
  const { comment, seats, arrivalDate, eventLocation } = booking;

  return new Booking({
    ...booking,
    arrivalDate: arrivalDate ?? undefined,
    comment: comment ?? undefined,
    eventLocation: eventLocation ?? undefined,
    seats: seats ?? undefined,
  });
};

export const buildBookingRepository = ({ db }: Pick<Dependencies, 'db'>): IBookingRepository => ({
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
        arrivalDate,
        category,
        comment,
        email,
        eventLocation,
        firstName,
        lastName,
        phone,
        seats,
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
      orderBy: { createdAt: 'desc' },
      skip: (pageNumber - 1) * pageSize,
      take: pageSize,
    });

    return {
      bookings: bookings.map(toEntity),
      count,
    };
  },
  async listAllEmails() {
    const bookings = await db.booking.findMany({
      distinct: ['email'],
      orderBy: { createdAt: 'desc' },
      select: { email: true, firstName: true, lastName: true },
    });

    return bookings;
  },
});
