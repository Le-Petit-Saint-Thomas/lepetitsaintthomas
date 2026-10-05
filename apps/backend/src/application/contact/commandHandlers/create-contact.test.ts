import { buildCreateContactHandler } from '@application/contact/commandHandlers/create-contact';
import type { ILogger } from '@application/interfaces/i-logger';
import type { IMail } from '@application/interfaces/i-mail';
import { buildMailSender } from '@infrastructure/mail/index';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  TestSmtpServer,
  configureMailEnv,
  decodeBody,
  findByRecipient,
  getHeader,
} from '../../../test-support/smtp';

const OWNER_EMAIL = 'contact-owner@test.local';

const logger: ILogger = {
  debug: vi.fn<ILogger['debug']>(),
  error: vi.fn<ILogger['error']>(),
  info: vi.fn<ILogger['info']>(),
  warn: vi.fn<ILogger['warn']>(),
};

// The real contact flow end-to-end: zod validation, .hbs template rendering
// and delivery through nodemailer 10 to an in-process SMTP server.
describe('createContact mail flow', () => {
  const server = new TestSmtpServer();
  let mail: IMail;

  beforeAll(async () => {
    const port = await server.start();
    configureMailEnv(port);
    process.env.LCST_CONTACT_EMAIL = OWNER_EMAIL;
    mail = buildMailSender();
  });

  beforeEach(() => {
    server.reset();
  });

  afterAll(async () => {
    await server.stop();
  });

  it('sends the confirmation to the visitor and the notification to the contact inbox', async () => {
    const handler = buildCreateContactHandler({ logger, mail });

    const result = await handler({
      email: 'amelie.dupont@example.com',
      firstName: 'Amélie',
      lastName: 'Dupont',
      message: 'Bonjour, votre gîte est-il disponible en août ?',
      phone: '+33612345678',
    });

    expect(result).toStrictEqual({ success: true });
    expect(server.messages).toHaveLength(2);

    const clientMessage = findByRecipient(server.messages, 'amelie.dupont@example.com');
    expect(clientMessage).toBeDefined();
    expect(getHeader(clientMessage.data, 'Subject')).toContain(
      'Nous avons bien reçu votre message'
    );
    expect(getHeader(clientMessage.data, 'Reply-To')).toBeUndefined();
    const clientBody = decodeBody(clientMessage.data);
    expect(clientBody).toContain('Amélie');
    expect(clientBody).toContain('Bonjour, votre gîte est-il disponible en août ?');

    const ownerMessage = findByRecipient(server.messages, OWNER_EMAIL);
    expect(ownerMessage).toBeDefined();
    expect(getHeader(ownerMessage.data, 'Subject')).toContain('Nouveau message de Amélie Dupont');
    // Reply-to is the visitor so the owner can answer directly.
    expect(getHeader(ownerMessage.data, 'Reply-To')).toContain('amelie.dupont@example.com');
    const ownerBody = decodeBody(ownerMessage.data);
    expect(ownerBody).toContain('amelie.dupont@example.com');
    expect(ownerBody).toContain('+33612345678');
    expect(ownerBody).toContain('Bonjour, votre gîte est-il disponible en août ?');
  });
});
