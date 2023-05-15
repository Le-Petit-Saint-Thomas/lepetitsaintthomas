import { z } from 'zod';
import { Category } from '@prisma/client';
import validator from 'validator';

import { ValidationException } from '@application/exceptions';
import { Dependencies } from '@infrastructure/di';
import { Booking } from '@domain/entities';

export type CreateBookingCommand = Readonly<{
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  seats: number;
  arrivalDate: Date;
  comment?: string;
  category: Category;
}>;

export const validate = async (command: CreateBookingCommand) => {
  try {
    const schema = z.object({
      firstName: z.string(),
      lastName: z.string(),
      email: z.string().email(),
      phone: z.string().refine(validator.isMobilePhone),
      seats: z.number().int().positive(),
      arrivalDate: z.date(),
      comment: z.string().optional(),
      category: z.nativeEnum(Category),
    });

    await schema.safeParseAsync(command);
  } catch (error) {
    const zodError = error as z.ZodError;
    throw new ValidationException(zodError.issues);
  }
};

export const buildCreateBookingHandler = ({
  bookingRepository,
}: Pick<Dependencies, 'bookingRepository'>) => {
  return async function createBookingCommand(command: CreateBookingCommand) {
    const { firstName, lastName, email, phone, seats, arrivalDate, comment, category } = command;

    await validate(command);

    const booking = new Booking({
      firstName,
      lastName,
      email,
      phone,
      seats,
      arrivalDate,
      comment,
      category,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    // TODO: Send email to the customer using `nodemailer` before saving the booking

    const { id } = await bookingRepository.create({ booking });

    return {
      id,
    };
  };
};
