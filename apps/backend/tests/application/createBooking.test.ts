import { Category } from '@prisma/client';

import {
  buildCreateBookingHandler,
  validate,
} from '@application/booking/commandHandlers/createBooking';
import { ValidationException } from '@application/exceptions';
import { IBookingRepository, ILogger, IMail } from '@application/interfaces';
import { buildMailSender } from '@infrastructure/mail';

import {
  TestSmtpServer,
  configureMailEnv,
  decodeBody,
  findByRecipient,
  getHeader,
} from '../helpers/smtp';

const RESERVATION_EMAIL = 'reservation@test.local';

const logger: ILogger = { debug: jest.fn(), error: jest.fn(), info: jest.fn(), warn: jest.fn() };

// The real booking flow end-to-end for both categories: validation, category
// template selection, .hbs rendering and delivery through nodemailer 9.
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

  afterAll(async () => {
    await server.stop();
  });

  beforeEach(() => {
    server.reset();
    bookingRepository = {
      create: jest.fn().mockResolvedValue({ id: 'booking-1' }),
    } as unknown as IBookingRepository;
  });

  it('RESTAURANT: sends the reservation confirmation to the client and the request to the restaurant', async () => {
    const handler = buildCreateBookingHandler({ bookingRepository, mail, logger });

    const result = await handler({
      firstName: 'jean',
      lastName: 'MARTIN',
      email: 'jean.martin@example.com',
      phone: '+33612345678',
      seats: 4,
      // The zod schema validates an ISO datetime string; the command type
      // says Date but the HTTP route passes the raw body string through.
      // Saturday 19:30 Europe/Paris (CEST, UTC+2) — inside the dinner service.
      arrivalDate: '2026-08-15T17:30:00.000Z' as unknown as Date,
      category: Category.RESTAURANT,
    });

    expect(result).toEqual({ id: 'booking-1' });
    expect(bookingRepository.create).toHaveBeenCalledTimes(1);
    expect(server.messages).toHaveLength(2);

    const clientMessage = findByRecipient(server.messages, 'jean.martin@example.com');
    expect(clientMessage).toBeDefined();
    expect(getHeader(clientMessage!.data, 'Subject')).toContain(
      'Votre demande de réservation a bien été prise en compte',
    );
    const clientBody = decodeBody(clientMessage!.data);
    expect(clientBody).toContain('Votre réservation');
    // Names are re-capitalized by the handler.
    expect(clientBody).toContain('Jean');
    // Rendered in Europe/Paris French long format.
    expect(clientBody).toContain('15 août 2026');

    const restaurantMessage = findByRecipient(server.messages, RESERVATION_EMAIL);
    expect(restaurantMessage).toBeDefined();
    expect(getHeader(restaurantMessage!.data, 'Subject')).toContain('Demande de réservation');
    const restaurantBody = decodeBody(restaurantMessage!.data);
    expect(restaurantBody).toContain('jean.martin@example.com');
    expect(restaurantBody).toContain('+33612345678');
  });

  it('CATERING: sends the devis confirmation to the client and the request to the restaurant', async () => {
    const handler = buildCreateBookingHandler({ bookingRepository, mail, logger });

    const result = await handler({
      firstName: 'marie',
      lastName: 'durand',
      email: 'marie.durand@example.com',
      phone: '+33698765432',
      eventLocation: 'Salle des fêtes de La Chapelle-Basse-Mer',
      comment: 'Environ 80 convives.',
      category: Category.CATERING,
    });

    expect(result).toEqual({ id: 'booking-1' });
    expect(server.messages).toHaveLength(2);

    const clientMessage = findByRecipient(server.messages, 'marie.durand@example.com');
    expect(clientMessage).toBeDefined();
    expect(getHeader(clientMessage!.data, 'Subject')).toContain(
      'Votre demande de devis traiteur a bien été prise en compte',
    );
    const clientBody = decodeBody(clientMessage!.data);
    expect(clientBody.toLowerCase()).toContain('devis');
    expect(clientBody).not.toContain('Votre réservation');

    const restaurantMessage = findByRecipient(server.messages, RESERVATION_EMAIL);
    expect(restaurantMessage).toBeDefined();
    expect(getHeader(restaurantMessage!.data, 'Subject')).toContain('Demande de devis traiteur');
    const restaurantBody = decodeBody(restaurantMessage!.data);
    expect(restaurantBody).toContain('Salle des fêtes de La Chapelle-Basse-Mer');
    expect(restaurantBody).toContain('Environ 80 convives.');
  });
});

// The restaurant serves Sunday lunch only; dinner runs Wednesday–Saturday.
// Times below are Europe/Paris, expressed as UTC instants (CEST = UTC+2).
describe('createBooking service hours', () => {
  const restaurantCommand = (arrivalDate: string) => ({
    firstName: 'jean',
    lastName: 'MARTIN',
    email: 'jean.martin@example.com',
    phone: '+33612345678',
    seats: 4,
    arrivalDate: arrivalDate as unknown as Date,
    category: Category.RESTAURANT,
  });

  it('rejects a Sunday dinner booking', async () => {
    // Sunday 16 August 2026, 20:00 Paris.
    await expect(validate(restaurantCommand('2026-08-16T18:00:00.000Z'))).rejects.toBeInstanceOf(
      ValidationException,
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
      ValidationException,
    );
  });

  it('leaves catering unrestricted', async () => {
    // Sunday evening, and without an arrival date at all.
    await expect(
      validate({
        firstName: 'marie',
        lastName: 'durand',
        email: 'marie.durand@example.com',
        phone: '+33698765432',
        arrivalDate: '2026-08-16T18:00:00.000Z' as unknown as Date,
        eventLocation: 'Salle des fêtes',
        category: Category.CATERING,
      }),
    ).resolves.toBeUndefined();

    await expect(
      validate({
        firstName: 'marie',
        lastName: 'durand',
        email: 'marie.durand@example.com',
        phone: '+33698765432',
        category: Category.CATERING,
      }),
    ).resolves.toBeUndefined();
  });
});
