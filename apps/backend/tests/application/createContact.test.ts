import { buildCreateContactHandler } from '@application/contact/commandHandlers/createContact';
import { ILogger, IMail } from '@application/interfaces';
import { buildMailSender } from '@infrastructure/mail';

import {
  TestSmtpServer,
  configureMailEnv,
  decodeBody,
  findByRecipient,
  getHeader,
} from '../helpers/smtp';

const OWNER_EMAIL = 'contact-owner@test.local';

const logger: ILogger = { debug: jest.fn(), error: jest.fn(), info: jest.fn(), warn: jest.fn() };

// The real contact flow end-to-end: zod validation, .hbs template rendering
// and delivery through nodemailer 9 to an in-process SMTP server.
describe('createContact mail flow', () => {
  const server = new TestSmtpServer();
  let mail: IMail;

  beforeAll(async () => {
    const port = await server.start();
    configureMailEnv(port);
    process.env.LCST_CONTACT_EMAIL = OWNER_EMAIL;
    mail = buildMailSender();
  });

  afterAll(async () => {
    await server.stop();
  });

  beforeEach(() => {
    server.reset();
  });

  it('sends the confirmation to the visitor and the notification to the contact inbox', async () => {
    const handler = buildCreateContactHandler({ mail, logger });

    const result = await handler({
      firstName: 'Amélie',
      lastName: 'Dupont',
      email: 'amelie.dupont@example.com',
      phone: '+33612345678',
      message: 'Bonjour, votre gîte est-il disponible en août ?',
    });

    expect(result).toEqual({ success: true });
    expect(server.messages).toHaveLength(2);

    const clientMessage = findByRecipient(server.messages, 'amelie.dupont@example.com');
    expect(clientMessage).toBeDefined();
    expect(getHeader(clientMessage!.data, 'Subject')).toContain(
      'Nous avons bien reçu votre message',
    );
    expect(getHeader(clientMessage!.data, 'Reply-To')).toBeUndefined();
    const clientBody = decodeBody(clientMessage!.data);
    expect(clientBody).toContain('Amélie');
    expect(clientBody).toContain('Bonjour, votre gîte est-il disponible en août ?');

    const ownerMessage = findByRecipient(server.messages, OWNER_EMAIL);
    expect(ownerMessage).toBeDefined();
    expect(getHeader(ownerMessage!.data, 'Subject')).toContain(
      'Nouveau message de Amélie Dupont',
    );
    // Reply-to is the visitor so the owner can answer directly.
    expect(getHeader(ownerMessage!.data, 'Reply-To')).toContain('amelie.dupont@example.com');
    const ownerBody = decodeBody(ownerMessage!.data);
    expect(ownerBody).toContain('amelie.dupont@example.com');
    expect(ownerBody).toContain('+33612345678');
    expect(ownerBody).toContain('Bonjour, votre gîte est-il disponible en août ?');
  });
});
