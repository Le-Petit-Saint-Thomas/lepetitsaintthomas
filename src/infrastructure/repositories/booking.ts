import { Booking as BookingModel } from '@prisma/client';
import { IBookingRepository } from 'src/application/interfaces';
import { Dependencies } from 'src/infrastructure/di';
import { Booking } from 'src/domain/entities';

export const buildBookingRepository = ({ db }: Pick<Dependencies, 'db'>): IBookingRepository => {
  const toEntity = (booking: BookingModel) => {
    return new Booking({
      id: booking.id,
      firstName: booking.firstName,
      lastName: booking.lastName,
      email: booking.email,
      phone: booking.phone,
      seats: booking.seats,
      arrivalDate: booking.arrivalDate,
      comment: booking.comment ?? undefined,
      category: booking.category,
      createdAt: booking.createdAt,
      updatedAt: booking.updatedAt,
    });
  };

  return {
    async create({ booking }) {
      const { id } = await db.booking.create({
        data: {
          firstName: booking.firstName,
          lastName: booking.lastName,
          email: booking.email,
          phone: booking.phone,
          seats: booking.seats,
          arrivalDate: booking.arrivalDate,
          comment: booking.comment,
          category: booking.category,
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
      });

      return {
        count,
        bookings: bookings.map(toEntity),
      };
    },
  };
};
