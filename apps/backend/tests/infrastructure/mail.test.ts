import nodemailer from 'nodemailer';
import { buildMailSender } from '@infrastructure/mail';
import { IMail } from '@application/interfaces';

import { TestSmtpServer, configureMailEnv, decodeBody, getHeader } from '../helpers/smtp';

const originalEnv = { ...process.env };

describe('buildMailSender TLS configuration', () => {
  beforeEach(() => {
    process.env = { ...originalEnv };
    configureMailEnv(587);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    process.env = { ...originalEnv };
  });

  it.each([
    {
      name: 'retains default implicit TLS when both settings are absent',
      mailSecure: undefined,
      mailRequireTLS: undefined,
      expected: { secure: true, requireTLS: true },
    },
    {
      name: 'retains plaintext mode when MAIL_REQUIRE_TLS is absent',
      mailSecure: 'false',
      mailRequireTLS: undefined,
      expected: { secure: false, requireTLS: false },
    },
    {
      name: 'requires STARTTLS on port 587 without implicit TLS',
      mailSecure: 'false',
      mailRequireTLS: 'true',
      expected: { secure: false, requireTLS: true },
    },
    {
      name: 'honors explicit false for MAIL_REQUIRE_TLS independently of implicit TLS',
      mailSecure: undefined,
      mailRequireTLS: 'false',
      expected: { secure: true, requireTLS: false },
    },
    {
      name: 'allows explicitly disabled TLS for a local plaintext catcher',
      mailSecure: 'false',
      mailRequireTLS: 'false',
      expected: { secure: false, requireTLS: false },
    },
  ])('$name', ({ mailSecure, mailRequireTLS, expected }) => {
    if (mailSecure === undefined) delete process.env.MAIL_SECURE;
    else process.env.MAIL_SECURE = mailSecure;
    if (mailRequireTLS === undefined) delete process.env.MAIL_REQUIRE_TLS;
    else process.env.MAIL_REQUIRE_TLS = mailRequireTLS;

    // Observe the options passed to the real transport; no socket is opened
    // until send(), which the SMTP delivery tests below exercise separately.
    const createTransport = jest.spyOn(nodemailer, 'createTransport');
    buildMailSender();

    expect(createTransport).toHaveBeenCalledWith(
      expect.objectContaining({ host: '127.0.0.1', port: 587, ...expected }),
    );
  });
});

// End-to-end check of the nodemailer 9 SMTP path: buildMailSender delivers a
// real message to an in-process SMTP server and we assert on the wire format.
describe('buildMailSender (nodemailer SMTP transport)', () => {
  const server = new TestSmtpServer();
  let mail: IMail;
  let port: number;

  beforeAll(async () => {
    port = await server.start();
  });

  afterAll(async () => {
    await server.stop();
  });

  beforeEach(() => {
    process.env = { ...originalEnv };
    configureMailEnv(port);
    server.reset();
    mail = buildMailSender();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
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

  it('rejects delivery when a plaintext catcher cannot provide required STARTTLS', async () => {
    process.env.MAIL_REQUIRE_TLS = 'true';

    await expect(
      buildMailSender().send({
        to: 'dest@example.com',
        subject: 'TLS test',
        html: '<p>test</p>',
      }),
    ).rejects.toMatchObject({ code: 'ETLS', command: 'STARTTLS' });
    expect(server.messages).toHaveLength(0);
  });

  it('delivers to a plaintext catcher when both TLS settings are explicitly false', async () => {
    process.env.MAIL_REQUIRE_TLS = 'false';

    const { response } = await buildMailSender().send({
      to: 'dest@example.com',
      subject: 'Plaintext test',
      html: '<p>test</p>',
    });

    expect(response).toMatch(/^250/);
    expect(server.messages).toHaveLength(1);
  });

  it('resets an inherited TLS requirement when configuring the plaintext catcher', async () => {
    process.env.MAIL_REQUIRE_TLS = 'true';
    configureMailEnv(port);

    const { response } = await buildMailSender().send({
      to: 'dest@example.com',
      subject: 'Isolated catcher test',
      html: '<p>test</p>',
    });

    expect(response).toMatch(/^250/);
    expect(server.messages).toHaveLength(1);
  });
});
