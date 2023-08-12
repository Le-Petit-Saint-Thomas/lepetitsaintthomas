import { z } from 'zod';
import { Category } from '@prisma/client';
import validator from 'validator';

import { ValidationException } from '@application/exceptions';
import { Dependencies } from '@infrastructure/di';
import { Booking } from '@domain/entities';

import fs from 'fs';
import { compile } from 'handlebars';
import path from 'path';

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
      arrivalDate: z.string().datetime(),
      comment: z.string().optional(),
      category: z.nativeEnum(Category),
    });

    await schema.parseAsync(command);
  } catch (error) {
    const zodError = error as z.ZodError;
    throw new ValidationException(zodError.issues);
  }
};

export const buildCreateBookingHandler = ({
  bookingRepository,
  mail,
  logger,
}: Pick<Dependencies, 'logger' | 'mail' | 'bookingRepository'>) => {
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

    const emailTemplateSource = fs.readFileSync(path.join(__dirname, '/booking.html.hbs'), 'utf8');

    const [{ response: client } /* , { response: lepetitsaintthomas } */] = await Promise.all([
      await mail.send({
        to: email,
        subject: `Votre réservation a bien été prise en compte pour ${seats} personne(s), le ${arrivalDate}`,
        html: compile(emailTemplateSource)(booking),
      }),

      // await mail.send({
      //   to: process.env.LPST_RESERVATION_EMAIL!, // FIX: non-null assertion
      //   subject: `Vous avez reçu une réservation pour ${seats} personne(s), pour le ${category} (${arrivalDate})`,
      //   html: `<body><h1>On aime pas les végans : ${comment}</h1></body>`,
      // }),
    ]);

    logger.info({
      message: {
        client,
        // lepetitsaintthomas,
      },
    });

    const { id } = await bookingRepository.create({ booking });

    return {
      id,
    };
  };
};
