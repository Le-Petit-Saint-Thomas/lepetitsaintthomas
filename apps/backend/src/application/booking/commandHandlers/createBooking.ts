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

// Restaurant service windows, in Europe/Paris local time, mirroring the
// published opening hours (website messages + `openingHoursSpecification`):
// closed Monday and Tuesday, Wednesday–Saturday lunch and dinner, Sunday lunch
// only. Bounds are inclusive and are the single source of the hours below.
const LUNCH = { from: '12:15', to: '13:45' };
const DINNER = { from: '19:30', to: '21:00' };

const SERVICE_WINDOWS: Readonly<Record<number, ReadonlyArray<typeof LUNCH>>> = {
  0: [LUNCH], // Sunday — lunch service only
  3: [LUNCH, DINNER], // Wednesday
  4: [LUNCH, DINNER], // Thursday
  5: [LUNCH, DINNER], // Friday
  6: [LUNCH, DINNER], // Saturday
};

// Zero-padded HH:mm compares lexicographically, so plain string bounds are enough.
export const isWithinServiceHours = (arrivalDate: string): boolean => {
  const local = moment.tz(arrivalDate, 'Europe/Paris');
  if (!local.isValid()) return false;

  const time = local.format('HH:mm');
  return (SERVICE_WINDOWS[local.day()] ?? []).some(({ from, to }) => time >= from && time <= to);
};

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
      // The dining room only takes bookings during an actual service.
      arrivalDate: z.string().datetime().refine(isWithinServiceHours, {
        message: 'arrivalDate is outside the restaurant service hours',
      }),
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

    const clientRestaurantTemplate = fs.readFileSync(
      path.join(__dirname, '/clientReservation.html.hbs'),
      'utf8',
    );

    const clientDevisTemplate = fs.readFileSync(
      path.join(__dirname, '/clientDevis.html.hbs'),
      'utf8',
    );

    const lpstTemplate = fs.readFileSync(path.join(__dirname, '/lpstReservation.html.hbs'), 'utf8');

    const formatDate = (date: Date): string => {
      const options: Intl.DateTimeFormatOptions = {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        hour: 'numeric',
        minute: 'numeric',
        timeZone: 'Europe/Paris',
      };
      return date.toLocaleString('fr-FR', options);
    };

    const formattedBookingValues = {
      ...booking,
      firstname: firstName.charAt(0).toUpperCase() + firstName.slice(1).toLowerCase(),
      lastname: lastName.charAt(0).toUpperCase() + lastName.slice(1).toLowerCase(),
      seats: seats ?? undefined,
      date: arrivalDate ? formatDate(new Date(arrivalDate)) : undefined,
    };

    const [{ response: client }, { response: lepetitsaintthomas }] = await Promise.all([
      await mail.send({
        to: email,
        subject: `Le Petit Saint Thomas - Votre demande de ${
          category === CategoryEnum.RESTAURANT ? 'réservation' : 'devis traiteur'
        } a bien été prise en compte`,
        html: compile(
          category === CategoryEnum.RESTAURANT ? clientRestaurantTemplate : clientDevisTemplate,
        )(formattedBookingValues),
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
