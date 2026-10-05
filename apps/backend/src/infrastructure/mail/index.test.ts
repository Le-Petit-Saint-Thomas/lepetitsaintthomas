import type { IMail } from '@application/interfaces/i-mail';
import { buildMailSender } from '@infrastructure/mail/index';
import nodemailer from 'nodemailer';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { TestSmtpServer, configureMailEnv, decodeBody, getHeader } from '../../test-support/smtp';

// Observe the adapter's immutable named import while retaining real SMTP delivery.
vi.mock(import('nodemailer'), { spy: true });

const originalEnv = { ...process.env };

describe('buildMailSender TLS configuration', () => {
  beforeEach(() => {
    process.env = { ...originalEnv };
    configureMailEnv(587);
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    process.env = { ...originalEnv };
  });

  it.each([
    {
      expected: { requireTLS: true, secure: true },
      mailRequireTLS: undefined,
      mailSecure: undefined,
      name: 'retains default implicit TLS when both settings are absent',
    },
    {
      expected: { requireTLS: false, secure: false },
      mailRequireTLS: undefined,
      mailSecure: 'false',
      name: 'retains plaintext mode when MAIL_REQUIRE_TLS is absent',
    },
    {
      expected: { requireTLS: true, secure: false },
      mailRequireTLS: 'true',
      mailSecure: 'false',
      name: 'requires STARTTLS on port 587 without implicit TLS',
    },
    {
      expected: { requireTLS: false, secure: true },
      mailRequireTLS: 'false',
      mailSecure: undefined,
      name: 'honors explicit false for MAIL_REQUIRE_TLS independently of implicit TLS',
    },
    {
      expected: { requireTLS: false, secure: false },
      mailRequireTLS: 'false',
      mailSecure: 'false',
      name: 'allows explicitly disabled TLS for a local plaintext catcher',
    },
  ])('$name', ({ mailSecure, mailRequireTLS, expected }) => {
    if (mailSecure === undefined) {
      delete process.env.MAIL_SECURE;
    } else {
      process.env.MAIL_SECURE = mailSecure;
    }
    if (mailRequireTLS === undefined) {
      delete process.env.MAIL_REQUIRE_TLS;
    } else {
      process.env.MAIL_REQUIRE_TLS = mailRequireTLS;
    }

    // Observe the options passed to the real transport; no socket is opened
    // until send(), which the SMTP delivery tests below exercise separately.
    const createTransport = vi.spyOn(nodemailer, 'createTransport');
    buildMailSender();

    expect(createTransport).toHaveBeenCalledWith(
      expect.objectContaining({ host: '127.0.0.1', port: 587, ...expected })
    );
  });
});

// End-to-end check of the nodemailer 10 SMTP path: buildMailSender delivers a
// real message to an in-process SMTP server and we assert on the wire format.
describe('buildMailSender (nodemailer SMTP transport)', () => {
  const server = new TestSmtpServer();
  let mail: IMail;
  let port: number;

  beforeAll(async () => {
    port = await server.start();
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

  afterAll(async () => {
    await server.stop();
  });

  it('delivers an HTML message with envelope, headers and UTF-8 body intact', async () => {
    const html = '<h1>Bonjour Émilie</h1><p>Votre séjour est confirmé.</p>';

    const { response } = await mail.send({
      html,
      replyTo: 'visiteur@example.com',
      subject: 'Votre réservation est confirmée',
      to: 'emilie@example.com',
    });

    expect(response).toMatch(/^250/u);
    expect(server.messages).toHaveLength(1);

    const [message] = server.messages;
    expect(message.mailFrom).toBe('no-reply@test.local');
    expect(message.rcptTo).toStrictEqual(['emilie@example.com']);

    expect(getHeader(message.data, 'From')).toContain('no-reply@test.local');
    expect(getHeader(message.data, 'To')).toContain('emilie@example.com');
    expect(getHeader(message.data, 'Reply-To')).toContain('visiteur@example.com');
    expect(getHeader(message.data, 'Subject')).toBe('Votre réservation est confirmée');
    expect(getHeader(message.data, 'Content-Type')).toMatch(/text\/html/iu);
    expect(getHeader(message.data, 'Content-Type')).toMatch(/charset=utf-?8/iu);

    expect(decodeBody(message.data)).toContain(html);
  });

  it('omits Reply-To when not provided', async () => {
    await mail.send({
      html: '<p>ok</p>',
      subject: 'Sans reply-to',
      to: 'dest@example.com',
    });

    expect(server.messages).toHaveLength(1);
    expect(getHeader(server.messages[0].data, 'Reply-To')).toBeUndefined();
  });

  it('rejects delivery when a plaintext catcher cannot provide required STARTTLS', async () => {
    process.env.MAIL_REQUIRE_TLS = 'true';

    await expect(
      buildMailSender().send({
        html: '<p>test</p>',
        subject: 'TLS test',
        to: 'dest@example.com',
      })
    ).rejects.toMatchObject({ code: 'ETLS', command: 'STARTTLS' });
    expect(server.messages).toHaveLength(0);
  });

  it('delivers to a plaintext catcher when both TLS settings are explicitly false', async () => {
    process.env.MAIL_REQUIRE_TLS = 'false';

    const { response } = await buildMailSender().send({
      html: '<p>test</p>',
      subject: 'Plaintext test',
      to: 'dest@example.com',
    });

    expect(response).toMatch(/^250/u);
    expect(server.messages).toHaveLength(1);
  });

  it('resets an inherited TLS requirement when configuring the plaintext catcher', async () => {
    process.env.MAIL_REQUIRE_TLS = 'true';
    configureMailEnv(port);

    const { response } = await buildMailSender().send({
      html: '<p>test</p>',
      subject: 'Isolated catcher test',
      to: 'dest@example.com',
    });

    expect(response).toMatch(/^250/u);
    expect(server.messages).toHaveLength(1);
  });
});
