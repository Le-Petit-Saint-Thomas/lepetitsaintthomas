import {
  buildCreateBookingHandler,
  validate,
} from '@application/booking/commandHandlers/create-booking';
import { ValidationError } from '@application/exceptions/validation';
import type { IBookingRepository } from '@application/interfaces/i-booking-repository';
import type { ILogger } from '@application/interfaces/i-logger';
import type { IMail } from '@application/interfaces/i-mail';
import { buildMailSender } from '@infrastructure/mail/index';
import { Category } from '@prisma/client';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { buildTestBookingRepository } from '../../../test-support/dependencies';
import {
  TestSmtpServer,
  configureMailEnv,
  decodeBody,
  findByRecipient,
  getHeader,
} from '../../../test-support/smtp';

const restaurantCommand = (arrivalDate: string) => ({
  arrivalDate,
  category: Category.RESTAURANT,
  email: 'jean.martin@example.com',
  firstName: 'jean',
  lastName: 'MARTIN',
  phone: '+33612345678',
  seats: 4,
});

const RESERVATION_EMAIL = 'reservation@test.local';

const logger: ILogger = {
  debug: vi.fn<ILogger['debug']>(),
  error: vi.fn<ILogger['error']>(),
  info: vi.fn<ILogger['info']>(),
  warn: vi.fn<ILogger['warn']>(),
};

// The real booking flow end-to-end for both categories: validation, category
// template selection, .hbs rendering and delivery through nodemailer 10.
describe('createBooking mail flow', () => {
  const server = new TestSmtpServer();
  let mail: IMail;
  let bookingRepository: IBookingRepository;

  beforeAll(async () => {
    const port = await server.start();
    configureMailEnv(port);
    process.env.LPST_RESERVATION_EMAIL = RESERVATION_EMAIL;
    mail = buildMailSender();
  });

  beforeEach(() => {
    server.reset();
    bookingRepository = buildTestBookingRepository({
      create: vi.fn<IBookingRepository['create']>().mockResolvedValue({ id: 'booking-1' }),
    });
  });

  afterAll(async () => {
    await server.stop();
  });

  it('rESTAURANT: sends the reservation confirmation to the client and the request to the restaurant', async () => {
    const handler = buildCreateBookingHandler({ bookingRepository, logger, mail });

    const result = await handler({
      arrivalDate: '2026-08-15T17:30:00.000Z',
      category: Category.RESTAURANT,
      email: 'jean.martin@example.com',
      firstName: 'jean',
      lastName: 'MARTIN',
      phone: '+33612345678',
      seats: 4,
    });

    expect(result).toStrictEqual({ id: 'booking-1' });
    expect(bookingRepository.create).toHaveBeenCalledOnce();
    expect(server.messages).toHaveLength(2);

    const clientMessage = findByRecipient(server.messages, 'jean.martin@example.com');
    expect(clientMessage).toBeDefined();
    expect(getHeader(clientMessage.data, 'Subject')).toContain(
      'Votre demande de réservation a bien été prise en compte'
    );
    const clientBody = decodeBody(clientMessage.data);
    expect(clientBody).toContain('Votre réservation');
    // Names are re-capitalized by the handler.
    expect(clientBody).toContain('Jean');
    // Rendered in Europe/Paris French long format.
    expect(clientBody).toContain('15 août 2026');

    const restaurantMessage = findByRecipient(server.messages, RESERVATION_EMAIL);
    expect(restaurantMessage).toBeDefined();
    expect(getHeader(restaurantMessage.data, 'Subject')).toContain('Demande de réservation');
    const restaurantBody = decodeBody(restaurantMessage.data);
    expect(restaurantBody).toContain('jean.martin@example.com');
    expect(restaurantBody).toContain('+33612345678');
  });

  it('cATERING: sends the devis confirmation to the client and the request to the restaurant', async () => {
    const handler = buildCreateBookingHandler({ bookingRepository, logger, mail });

    const result = await handler({
      category: Category.CATERING,
      comment: 'Environ 80 convives.',
      email: 'marie.durand@example.com',
      eventLocation: 'Salle des fêtes de La Chapelle-Basse-Mer',
      firstName: 'marie',
      lastName: 'durand',
      phone: '+33698765432',
    });

    expect(result).toStrictEqual({ id: 'booking-1' });
    expect(server.messages).toHaveLength(2);

    const clientMessage = findByRecipient(server.messages, 'marie.durand@example.com');
    expect(clientMessage).toBeDefined();
    expect(getHeader(clientMessage.data, 'Subject')).toContain(
      'Votre demande de devis traiteur a bien été prise en compte'
    );
    const clientBody = decodeBody(clientMessage.data);
    expect(clientBody.toLowerCase()).toContain('devis');
    expect(clientBody).not.toContain('Votre réservation');

    const restaurantMessage = findByRecipient(server.messages, RESERVATION_EMAIL);
    expect(restaurantMessage).toBeDefined();
    expect(getHeader(restaurantMessage.data, 'Subject')).toContain('Demande de devis traiteur');
    const restaurantBody = decodeBody(restaurantMessage.data);
    expect(restaurantBody).toContain('Salle des fêtes de La Chapelle-Basse-Mer');
    expect(restaurantBody).toContain('Environ 80 convives.');
  });
});

// The restaurant serves Sunday lunch only; dinner runs Wednesday–Saturday.
// Times below are Europe/Paris, expressed as UTC instants (CEST = UTC+2).
describe('createBooking service hours', () => {
  it('rejects a Sunday dinner booking', async () => {
    // Sunday 16 August 2026, 20:00 Paris.
    await expect(validate(restaurantCommand('2026-08-16T18:00:00.000Z'))).rejects.toBeInstanceOf(
      ValidationError
    );
  });

  it('accepts a Sunday lunch booking', async () => {
    // Sunday 16 August 2026, 12:30 Paris.
    await expect(validate(restaurantCommand('2026-08-16T10:30:00.000Z'))).resolves.toBeUndefined();
  });

  it('accepts a Saturday dinner booking', async () => {
    // Saturday 15 August 2026, 20:00 Paris.
    await expect(validate(restaurantCommand('2026-08-15T18:00:00.000Z'))).resolves.toBeUndefined();
  });

  it('rejects a booking on a closed day', async () => {
    // Monday 17 August 2026, 12:30 Paris.
    await expect(validate(restaurantCommand('2026-08-17T10:30:00.000Z'))).rejects.toBeInstanceOf(
      ValidationError
    );
  });

  it('leaves catering unrestricted', async () => {
    // Sunday evening, and without an arrival date at all.
    await expect(
      validate({
        arrivalDate: '2026-08-16T18:00:00.000Z',
        category: Category.CATERING,
        email: 'marie.durand@example.com',
        eventLocation: 'Salle des fêtes',
        firstName: 'marie',
        lastName: 'durand',
        phone: '+33698765432',
      })
    ).resolves.toBeUndefined();

    await expect(
      validate({
        category: Category.CATERING,
        email: 'marie.durand@example.com',
        firstName: 'marie',
        lastName: 'durand',
        phone: '+33698765432',
      })
    ).resolves.toBeUndefined();
  });
});
