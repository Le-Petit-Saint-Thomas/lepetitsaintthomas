import { z } from 'zod';
import { Category as CategoryEnum } from '@prisma/client';
import validator from 'validator';

import { ValidationException } from '@application/exceptions';
import { Dependencies } from '@infrastructure/di';
import { Booking, Category } from '@domain/entities';

import fs from 'fs';
import { compile } from 'handlebars';
import path from 'path';
import moment from 'moment-timezone';

export type CreateBookingCommand = Readonly<{
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  seats?: number;
  arrivalDate?: Date;
  eventLocation?: string;
  comment?: string;
  category: Category;
}>;

export const validate = async (command: CreateBookingCommand) => {
  try {
    const baseSchema = z.object({
      firstName: z.string(),
      lastName: z.string(),
      email: z.string().email(),
      phone: z.string().refine(validator.isMobilePhone),
      seats: z.number().int().positive(),
      arrivalDate: z.string().datetime(),
      comment: z.string().optional(),
      category: z.nativeEnum(CategoryEnum),
    });

    const restaurantSchema = baseSchema.extend({
      category: z.enum([CategoryEnum.RESTAURANT]),
    });

    const cateringSchema = baseSchema.extend({
      seats: z.number().int().positive().optional(),
      arrivalDate: z.string().datetime().optional(),
      eventLocation: z.string().optional(),
      comment: z.string().optional(),
      category: z.enum([CategoryEnum.CATERING]),
    });

    const bookingSchema = z.discriminatedUnion('category', [restaurantSchema, cateringSchema]);

    await bookingSchema.parseAsync(command);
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
    const {
      firstName,
      lastName,
      email,
      phone,
      seats,
      arrivalDate,
      eventLocation,
      comment,
      category,
    } = command;

    await validate(command);

    const booking = new Booking({
      firstName,
      lastName,
      email,
      phone,
      seats,
      arrivalDate: arrivalDate ? moment.tz(arrivalDate, 'Europe/Paris').toDate() : undefined,
      eventLocation,
      comment,
      category,
      createdAt: moment.tz(new Date(), 'Europe/Paris').toDate(),
      updatedAt: moment.tz(new Date(), 'Europe/Paris').toDate(),
    });

    const clientTemplate = fs.readFileSync(
      path.join(__dirname, '/clientReservation.html.hbs'),
      'utf8',
    );

    const lpstTemplate = fs.readFileSync(path.join(__dirname, '/lpstReservation.html.hbs'), 'utf8');

    const day = arrivalDate
      ? arrivalDate.toLocaleString('fr-FR', { weekday: 'long', timeZone: 'Europe/Paris' })
      : undefined;
    const date = arrivalDate
      ? arrivalDate.toLocaleString('fr-FR', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
          timeZone: 'Europe/Paris',
        })
      : undefined;
    const hour = arrivalDate
      ? arrivalDate.toLocaleString('fr-FR', {
          hour: 'numeric',
          minute: 'numeric',
          hour12: false,
          timeZone: 'Europe/Paris',
        })
      : undefined;
    // console.log({ day, date, hour });

    const formattedBookingValues = {
      ...booking,
      firstname: firstName.charAt(0).toUpperCase() + firstName.slice(1).toLowerCase(),
      lastname: lastName.charAt(0).toUpperCase() + lastName.slice(1).toLowerCase(),
      day,
      date,
      hour,
    };

    const [{ response: client }, { response: lepetitsaintthomas }] = await Promise.all([
      await mail.send({
        to: email,
        subject: `Le Petit Saint Thomas - Votre ${
          category === CategoryEnum.RESTAURANT ? 'réservation' : 'demande de devis traiteur'
        } a bien été prise en compte`,
        html: compile(clientTemplate)(formattedBookingValues),
      }),
      await mail.send({
        to: process.env.LPST_RESERVATION_EMAIL!,
        subject: `Le Petit Saint Thomas - Demande de ${
          category === CategoryEnum.RESTAURANT ? 'réservation' : 'devis traiteur'
        }`,
        html: compile(lpstTemplate)(formattedBookingValues),
      }),
    ]);

    logger.info({
      message: {
        client,
        lepetitsaintthomas,
      },
    });

    const { id } = await bookingRepository.create({ booking });

    return {
      id,
    };
  };
};
