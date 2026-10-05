import fs from 'node:fs';
import path from 'node:path';

import { ValidationError } from '@application/exceptions/validation';
import type { Category } from '@domain/entities/booking';
import { Booking } from '@domain/entities/booking';
import type { Dependencies } from '@infrastructure/di';
import { Category as CategoryEnum } from '@prisma/client';
import { compile } from 'handlebars';
import moment from 'moment-timezone';
import validator from 'validator';
import { z } from 'zod';

import { requireReservationEmail } from '../../mail-config';

export type CreateBookingCommand = Readonly<{
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  seats?: number;
  arrivalDate?: string;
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

const SERVICE_WINDOWS = new Map([
  [0, [LUNCH]],
  [3, [LUNCH, DINNER]],
  [4, [LUNCH, DINNER]],
  [5, [LUNCH, DINNER]],
  [6, [LUNCH, DINNER]],
]);

// Zero-padded HH:mm compares lexicographically, so plain string bounds are enough.
const isWithinServiceHours = (arrivalDate: string): boolean => {
  const local = moment.tz(arrivalDate, 'Europe/Paris');
  if (!local.isValid()) {
    return false;
  }

  const time = local.format('HH:mm');
  return (SERVICE_WINDOWS.get(local.day()) ?? []).some(
    ({ from, to }) => time >= from && time <= to
  );
};

export const validate = async (command: CreateBookingCommand) => {
  try {
    const baseSchema = z.object({
      arrivalDate: z.string().datetime(),
      category: z.nativeEnum(CategoryEnum),
      comment: z.string().optional(),
      email: z.string().email(),
      firstName: z.string(),
      lastName: z.string(),
      phone: z.string().refine(validator.isMobilePhone),
      seats: z.number().int().positive(),
    });

    const restaurantSchema = baseSchema.extend({
      // The dining room only takes bookings during an actual service.
      arrivalDate: z.string().datetime().refine(isWithinServiceHours, {
        message: 'arrivalDate is outside the restaurant service hours',
      }),
      category: z.enum([CategoryEnum.RESTAURANT]),
    });

    const cateringSchema = baseSchema.extend({
      arrivalDate: z.string().datetime().optional(),
      category: z.enum([CategoryEnum.CATERING]),
      comment: z.string().optional(),
      eventLocation: z.string().optional(),
      seats: z.number().int().positive().optional(),
    });

    const bookingSchema = z.discriminatedUnion('category', [restaurantSchema, cateringSchema]);

    await bookingSchema.parseAsync(command);
  } catch (error) {
    if (error instanceof z.ZodError) {
      throw new ValidationError(error.issues);
    }
    throw error;
  }
};

const formatDate = (date: Date): string => {
  const options: Intl.DateTimeFormatOptions = {
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    month: 'long',
    timeZone: 'Europe/Paris',
    weekday: 'long',
    year: 'numeric',
  };
  return date.toLocaleString('fr-FR', options);
};

export const buildCreateBookingHandler = ({
  bookingRepository,
  mail,
  logger,
}: Pick<Dependencies, 'logger' | 'mail' | 'bookingRepository'>) =>
  async function createBookingCommand(command: CreateBookingCommand) {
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
      arrivalDate: arrivalDate ? moment.tz(arrivalDate, 'Europe/Paris').toDate() : undefined,
      category,
      comment,
      createdAt: moment.tz(new Date(), 'Europe/Paris').toDate(),
      email,
      eventLocation,
      firstName,
      lastName,
      phone,
      seats,
      updatedAt: moment.tz(new Date(), 'Europe/Paris').toDate(),
    });

    const clientRestaurantTemplate = fs.readFileSync(
      path.join(__dirname, '/clientReservation.html.hbs'),
      'utf-8'
    );

    const clientDevisTemplate = fs.readFileSync(
      path.join(__dirname, '/clientDevis.html.hbs'),
      'utf-8'
    );

    const lpstTemplate = fs.readFileSync(
      path.join(__dirname, '/lpstReservation.html.hbs'),
      'utf-8'
    );

    const formattedBookingValues = {
      ...booking,
      date: arrivalDate ? formatDate(new Date(arrivalDate)) : undefined,
      firstname: firstName.charAt(0).toUpperCase() + firstName.slice(1).toLowerCase(),
      lastname: lastName.charAt(0).toUpperCase() + lastName.slice(1).toLowerCase(),
      seats: seats ?? undefined,
    };

    const [{ response: client }, { response: lepetitsaintthomas }] = await Promise.all([
      mail.send({
        html: compile(
          category === CategoryEnum.RESTAURANT ? clientRestaurantTemplate : clientDevisTemplate
        )(formattedBookingValues),
        subject: `Le Petit Saint Thomas - Votre demande de ${
          category === CategoryEnum.RESTAURANT ? 'réservation' : 'devis traiteur'
        } a bien été prise en compte`,
        to: email,
      }),
      mail.send({
        html: compile(lpstTemplate)(formattedBookingValues),
        subject: `Le Petit Saint Thomas - Demande de ${
          category === CategoryEnum.RESTAURANT ? 'réservation' : 'devis traiteur'
        }`,
        to: requireReservationEmail(),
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
