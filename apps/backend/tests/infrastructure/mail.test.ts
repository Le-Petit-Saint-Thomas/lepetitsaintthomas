import { buildMailSender } from '@infrastructure/mail';
import { IMail } from '@application/interfaces';

import { TestSmtpServer, configureMailEnv, decodeBody, getHeader } from '../helpers/smtp';

// End-to-end check of the nodemailer 9 SMTP path: buildMailSender delivers a
// real message to an in-process SMTP server and we assert on the wire format.
describe('buildMailSender (nodemailer SMTP transport)', () => {
  const server = new TestSmtpServer();
  let mail: IMail;

  beforeAll(async () => {
    const port = await server.start();
    configureMailEnv(port);
    mail = buildMailSender();
  });

  afterAll(async () => {
    await server.stop();
  });

  beforeEach(() => {
    server.reset();
  });

  it('delivers an HTML message with envelope, headers and UTF-8 body intact', async () => {
    const html = '<h1>Bonjour Émilie</h1><p>Votre séjour est confirmé.</p>';

    const { response } = await mail.send({
      to: 'emilie@example.com',
      replyTo: 'visiteur@example.com',
      subject: 'Votre réservation est confirmée',
      html,
    });

    expect(response).toMatch(/^250/);
    expect(server.messages).toHaveLength(1);

    const message = server.messages[0];
    expect(message.mailFrom).toBe('no-reply@test.local');
    expect(message.rcptTo).toEqual(['emilie@example.com']);

    expect(getHeader(message.data, 'From')).toContain('no-reply@test.local');
    expect(getHeader(message.data, 'To')).toContain('emilie@example.com');
    expect(getHeader(message.data, 'Reply-To')).toContain('visiteur@example.com');
    expect(getHeader(message.data, 'Subject')).toBe('Votre réservation est confirmée');
    expect(getHeader(message.data, 'Content-Type')).toMatch(/text\/html/i);
    expect(getHeader(message.data, 'Content-Type')).toMatch(/charset=utf-?8/i);

    expect(decodeBody(message.data)).toContain(html);
  });

  it('omits Reply-To when not provided', async () => {
    await mail.send({
      to: 'dest@example.com',
      subject: 'Sans reply-to',
      html: '<p>ok</p>',
    });

    expect(server.messages).toHaveLength(1);
    expect(getHeader(server.messages[0].data, 'Reply-To')).toBeUndefined();
  });
});
