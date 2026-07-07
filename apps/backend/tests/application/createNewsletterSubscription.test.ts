import { buildCreateNewsletterSubscriptionHandler } from '@application/newsletterSubscription/commandHandlers/createNewsletterSubscription';
import { ILogger, IMail, INewsletterSubscriptionRepository } from '@application/interfaces';
import { buildMailSender } from '@infrastructure/mail';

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

  afterAll(async () => {
    await server.stop();
  });

  beforeEach(() => {
    server.reset();
  });

  it('notifies the restaurant of the new subscriber', async () => {
    const newsletterSubscriptionRepository = {
      create: jest.fn().mockResolvedValue({ id: 'subscription-1' }),
    } as unknown as INewsletterSubscriptionRepository;

    const handler = buildCreateNewsletterSubscriptionHandler({
      newsletterSubscriptionRepository,
      mail,
      logger,
    });

    const result = await handler({ email: 'lecteur@example.com' });

    expect(result).toEqual({ id: 'subscription-1' });
    expect(newsletterSubscriptionRepository.create).toHaveBeenCalledTimes(1);
    expect(server.messages).toHaveLength(1);

    const message = server.messages[0];
    expect(message.rcptTo).toEqual([RESERVATION_EMAIL]);
    expect(getHeader(message.data, 'Subject')).toContain(
      'Nouvelle inscription à notre newsletter',
    );
    const body = decodeBody(message.data);
    expect(body).toContain('lecteur@example.com');
    expect(body).toContain('inscription à la newsletter');
  });
});
