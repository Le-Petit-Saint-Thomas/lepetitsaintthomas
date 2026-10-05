import type { ILogger } from '@application/interfaces/i-logger';
import type { IMail } from '@application/interfaces/i-mail';
import type { INewsletterSubscriptionRepository } from '@application/interfaces/i-newsletter-repository';
import { buildCreateNewsletterSubscriptionHandler } from '@application/newsletterSubscription/commandHandlers/create-newsletter-subscription';
import { buildMailSender } from '@infrastructure/mail/index';
import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { buildTestNewsletterRepository } from '../helpers/dependencies';
import { TestSmtpServer, configureMailEnv, decodeBody, getHeader } from '../helpers/smtp';

const RESERVATION_EMAIL = 'reservation@test.local';

const logger: ILogger = { debug: jest.fn(), error: jest.fn(), info: jest.fn(), warn: jest.fn() };

// The real newsletter flow end-to-end: .hbs rendering and delivery through
// nodemailer 9 to an in-process SMTP server.
describe('createNewsletterSubscription mail flow', () => {
  const server = new TestSmtpServer();
  let mail: IMail;

  beforeAll(async () => {
    const port = await server.start();
    configureMailEnv(port);
    process.env.LPST_RESERVATION_EMAIL = RESERVATION_EMAIL;
    mail = buildMailSender();
  });

  beforeEach(() => {
    server.reset();
  });

  afterAll(async () => {
    await server.stop();
  });

  it('notifies the restaurant of the new subscriber', async () => {
    const newsletterSubscriptionRepository = buildTestNewsletterRepository({
      create: jest
        .fn<INewsletterSubscriptionRepository['create']>()
        .mockResolvedValue({ id: 'subscription-1' }),
    });

    const handler = buildCreateNewsletterSubscriptionHandler({
      logger,
      mail,
      newsletterSubscriptionRepository,
    });

    const result = await handler({ email: 'lecteur@example.com' });

    expect(result).toStrictEqual({ id: 'subscription-1' });
    expect(newsletterSubscriptionRepository.create).toHaveBeenCalledTimes(1);
    expect(server.messages).toHaveLength(1);

    const [message] = server.messages;
    expect(message.rcptTo).toStrictEqual([RESERVATION_EMAIL]);
    expect(getHeader(message.data, 'Subject')).toContain('Nouvelle inscription à notre newsletter');
    const body = decodeBody(message.data);
    expect(body).toContain('lecteur@example.com');
    expect(body).toContain('inscription à la newsletter');
  });
});
