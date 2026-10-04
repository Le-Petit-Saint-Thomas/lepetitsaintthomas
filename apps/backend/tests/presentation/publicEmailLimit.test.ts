import { request, Server, IncomingHttpHeaders } from 'http';
import { AddressInfo } from 'net';
import { buildApp } from '@presentation/app';
import { Dependencies } from '@presentation/container';
import { buildCreateContactHandler } from '@application/contact/commandHandlers/createContact';
import { buildCreateBookingHandler } from '@application/booking/commandHandlers/createBooking';
import { buildCreateNewsletterSubscriptionHandler } from '@application/newsletterSubscription/commandHandlers/createNewsletterSubscription';
import {
  ILogger,
  IMail,
  IBookingRepository,
  INewsletterSubscriptionRepository,
} from '@application/interfaces';

// Only the external session/Postgres boundary is replaced. Real app, routes,
// validation, templates and commands run; mail and repositories capture effects.
jest.mock('connect-pg-simple', () => () => require('express-session').MemoryStore);
jest.mock('pg', () => ({ Pool: class {} }));

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const routes = ['/contact', '/booking', '/newsletterSubscription'];
const originalEnv = { ...process.env };

function payload(route: string, email: string, sequence = 0): Record<string, unknown> {
  const base = { email, firstName: 'Public', lastName: 'Fixture' };
  if (route === '/contact') return { ...base, message: `Message ${sequence}` };
  if (route === '/booking')
    return { ...base, phone: '+33612345678', category: 'CATERING', comment: `Request ${sequence}` };
  return { email, attempt: sequence };
}

describe('public email admission on the real HTTP app', () => {
  let server: Server;
  let now: number;
  let mails: Parameters<IMail['send']>[0][];
  let records: { route: string; email: string }[];
  let dependencies: Dependencies;

  beforeEach(() => {
    process.env = {
      ...originalEnv,
      NODE_ENV: 'production',
      GOOGLE_CLIENT_ID: 'fixture-client',
      GOOGLE_CLIENT_SECRET: 'fixture-secret',
      SESSION_KEY: 'fixture-session-secret',
      LPST_RESERVATION_EMAIL: 'owner@example.invalid',
      LCST_CONTACT_EMAIL: 'owner@example.invalid',
    };
    now = 0;
    mails = [];
    records = [];
    const logger: ILogger = { info: () => {}, debug: () => {}, warn: () => {}, error: () => {} };
    const mail: IMail = {
      send: async (message) => {
        mails.push(message);
        return { response: 'no-delivery' };
      },
    };
    const bookingRepository = {
      create: async ({ booking }: Parameters<IBookingRepository['create']>[0]) => {
        records.push({ route: '/booking', email: booking.email });
        return { id: String(records.length) };
      },
    } as IBookingRepository;
    const newsletterSubscriptionRepository = {
      create: async ({
        newsletterSubscription,
      }: Parameters<INewsletterSubscriptionRepository['create']>[0]) => {
        records.push({ route: '/newsletterSubscription', email: newsletterSubscription.email });
        return { id: String(records.length) };
      },
    } as INewsletterSubscriptionRepository;
    dependencies = {
      logger,
      mail,
      userRepository: {},
      menuRepository: {},
      storageService: {},
      announcementRepository: {},
      booking: {
        commands: { createBooking: buildCreateBookingHandler({ bookingRepository, mail, logger }) },
        queries: {},
      },
      contact: { commands: { createContact: buildCreateContactHandler({ mail, logger }) } },
      newsletterSubscription: {
        commands: {
          createNewsletterSubscription: buildCreateNewsletterSubscriptionHandler({
            newsletterSubscriptionRepository,
            mail,
            logger,
          }),
        },
      },
      giftCard: { commands: {}, queries: {} },
      blockedDate: { commands: {}, queries: {} },
    } as unknown as Dependencies;
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(async () => {
    if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
    process.env = { ...originalEnv };
    jest.restoreAllMocks();
  });

  async function start(maxKeys?: number) {
    const app = buildApp(dependencies, {
      publicEmailLimit: { now: () => now, maxKeys },
    });
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', resolve);
    });
  }

  function send(
    route: string,
    body: Record<string, unknown> | string,
    forwarded = '203.0.113.1',
    method = 'POST',
  ) {
    return new Promise<{ status: number; headers: IncomingHttpHeaders; body: string }>(
      (resolve, reject) => {
        const req = request(
          {
            host: '127.0.0.1',
            port: (server.address() as AddressInfo).port,
            path: route,
            method,
            headers: {
              'Content-Type': 'application/json',
              'X-Forwarded-For': forwarded,
              Connection: 'close',
            },
          },
          (res) => {
            let result = '';
            res.on('data', (chunk) => {
              result += chunk.toString();
            });
            res.on('end', () =>
              resolve({ status: res.statusCode!, headers: res.headers, body: result }),
            );
          },
        );
        req.on('error', reject);
        req.setTimeout(5000, () => req.destroy(new Error('Public submission request timed out')));
        req.end(typeof body === 'string' ? body : JSON.stringify(body));
      },
    );
  }

  async function rejected(
    route: string,
    body: Record<string, unknown>,
    ip?: string,
    retry?: number,
  ) {
    const effects = [mails.length, records.length];
    const result = await send(route, body, ip);
    expect(result.status).toBe(429);
    expect(Number(result.headers['retry-after'])).toBeGreaterThan(0);
    if (retry !== undefined) expect(result.headers['retry-after']).toBe(String(retry));
    expect([mails.length, records.length]).toEqual(effects);
    return result;
  }

  // Missing route protection or a guard that rejects every request breaks these.
  it.each(routes)('accepts a legitimate first submission on %s', async (route) => {
    await start();
    expect((await send(route, payload(route, 'first@example.invalid'))).status).toBe(201);
    expect(mails.length).toBe(route === '/newsletterSubscription' ? 1 : 2);
    expect(mails[0].to).toBe(
      route === '/newsletterSubscription' ? 'owner@example.invalid' : 'first@example.invalid',
    );
    expect(records).toHaveLength(route === '/contact' ? 0 : 1);
  });

  // The app mount accepts double-slash aliases that an exact app.post guard
  // misses. Every accepted spelling must reach the same handler admission.
  it.each(routes)('shares IP quotas through slash and case aliases of %s', async (route) => {
    await start();
    const aliases = [
      route + '//',
      route.toUpperCase() + '//',
      route + '/',
      route.toUpperCase(),
      route,
    ];
    for (let i = 0; i < 10; i++) {
      expect(
        (await send(aliases[i % aliases.length], payload(route, `alias-${i}@example.invalid`)))
          .status,
      ).toBe(201);
    }
    for (const alias of aliases) {
      await rejected(alias, payload(route, 'alias-blocked@example.invalid'), undefined, 900);
    }
    expect(mails).toHaveLength(route === '/newsletterSubscription' ? 10 : 20);
    expect(records).toHaveLength(route === '/contact' ? 0 : 10);
  });

  it.each(routes)('preserves duplicate identity across accepted aliases of %s', async (route) => {
    await start();
    const body = payload(route, 'alias-retry@example.invalid');
    expect((await send(route + '//', body)).status).toBe(201);
    for (const alias of [route, route + '/', route.toUpperCase() + '//']) {
      await rejected(alias, { ...body, email: 'ALIAS-RETRY@example.invalid' }, '203.0.113.2', 900);
    }
    expect(mails).toHaveLength(route === '/newsletterSubscription' ? 1 : 2);
    expect(records).toHaveLength(route === '/contact' ? 0 : 1);
  });

  // A route-local limiter or accounting after await admits too many submissions.
  it('shares the rolling 10 per 15 minute IP limit across all routes', async () => {
    await start();
    now = 7 * MINUTE;
    for (let i = 0; i < 10; i++) {
      const route = routes[i % 3];
      expect((await send(route, payload(route, `ip-${i}@example.invalid`))).status).toBe(201);
    }
    await rejected('/booking', payload('/booking', 'eleventh@example.invalid'), undefined, 900);
    now = 15 * MINUTE; // A calendar-aligned fixed window would incorrectly reset here.
    await rejected('/contact', payload('/contact', 'fixed-window@example.invalid'), undefined, 420);
    now = 22 * MINUTE - 1;
    await rejected(
      '/newsletterSubscription',
      payload('/newsletterSubscription', 'next@example.invalid'),
      undefined,
      1,
    );
    now++;
    expect((await send('/contact', payload('/contact', 'next@example.invalid'))).status).toBe(201);
  });

  it('keeps the 100 per IP daily limit after short windows expire', async () => {
    await start();
    for (let batch = 0; batch < 10; batch++) {
      now = batch * 15 * MINUTE;
      for (let i = 0; i < 10; i++) {
        expect(
          (await send('/newsletterSubscription', { email: `daily-${batch}-${i}@example.invalid` }))
            .status,
        ).toBe(201);
      }
    }
    now = 10 * 15 * MINUTE;
    await rejected(
      '/contact',
      payload('/contact', 'daily-blocked@example.invalid'),
      undefined,
      77400,
    );
    now = DAY;
    expect((await send('/booking', payload('/booking', 'daily-open@example.invalid'))).status).toBe(
      201,
    );
  });

  it('shares normalized recipient hourly quotas across routes and IPs', async () => {
    await start();
    const emails = [
      'Visitor@EXAMPLE.invalid',
      'visitor@example.invalid',
      ' visitor@example.invalid ',
    ];
    for (let i = 0; i < 3; i++) {
      const route = i === 2 ? '/contact' : routes[i];
      expect((await send(route, payload(route, emails[i], i), `203.0.113.${i + 1}`)).status).toBe(
        201,
      );
    }
    await rejected(
      '/newsletterSubscription',
      { email: 'VISITOR@example.invalid' },
      '203.0.113.4',
      3600,
    );
    now = HOUR;
    expect(
      (await send('/newsletterSubscription', { email: 'visitor@example.invalid' }, '203.0.113.4'))
        .status,
    ).toBe(201);
  });

  it('enforces 10 per recipient per day while hourly quotas reset', async () => {
    await start();
    for (let i = 0; i < 10; i++) {
      now = Math.floor(i / 3) * HOUR;
      const route = routes[i % 3];
      expect(
        (
          await send(
            route,
            payload(route, 'daily-recipient@example.invalid', i),
            `203.0.113.${i + 1}`,
          )
        ).status,
      ).toBe(201);
    }
    await rejected(
      '/contact',
      payload('/contact', 'DAILY-RECIPIENT@example.invalid', 11),
      '203.0.113.20',
      75600,
    );
    now = DAY;
    expect(
      (await send('/booking', payload('/booking', 'daily-recipient@example.invalid', 12))).status,
    ).toBe(201);
  });

  it('caps global admissions at 200 per hour across routes and distinct IPs', async () => {
    await start();
    for (let i = 0; i < 200; i++) {
      const route = routes[i % 3];
      expect(
        (await send(route, payload(route, `global-${i}@example.invalid`), `198.51.100.${i + 1}`))
          .status,
      ).toBe(201);
    }
    await rejected(
      '/booking',
      payload('/booking', 'global-blocked@example.invalid'),
      '192.0.2.1',
      3600,
    );
    now = HOUR;
    expect(
      (
        await send(
          '/newsletterSubscription',
          { email: 'global-blocked@example.invalid' },
          '192.0.2.1',
        )
      ).status,
    ).toBe(201);
  });

  it('reserves quotas before concurrent command effects', async () => {
    await start();
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, i) => {
        return send('/booking', payload('/booking', `parallel-${i}@example.invalid`));
      }),
    );
    expect(results.filter(({ status }) => status === 201)).toHaveLength(10);
    expect(results.filter(({ status }) => status === 429)).toHaveLength(10);
    expect(mails).toHaveLength(20);
    expect(records).toHaveLength(10);
  });

  it('ignores forged leftmost forwarding values under the production one-hop proxy trust', async () => {
    await start();
    for (let i = 0; i < 10; i++) {
      expect(
        (
          await send(
            '/contact',
            payload('/contact', `forged-${i}@example.invalid`),
            `198.51.100.${i + 1}, 203.0.113.9`,
          )
        ).status,
      ).toBe(201);
    }
    await rejected(
      '/booking',
      payload('/booking', 'forged-blocked@example.invalid'),
      '192.0.2.66, 203.0.113.9',
    );
    expect(
      (await send('/booking', payload('/booking', 'other-client@example.invalid'), '203.0.113.10'))
        .status,
    ).toBe(201);
  });

  it('ignores all forwarding headers when the app does not trust proxies', async () => {
    process.env.NODE_ENV = 'test';
    await start();
    for (let i = 0; i < 10; i++) {
      expect(
        (
          await send(
            '/contact',
            payload('/contact', `direct-${i}@example.invalid`),
            `198.51.100.${i + 1}`,
          )
        ).status,
      ).toBe(201);
    }
    await rejected(
      '/newsletterSubscription',
      { email: 'direct-blocked@example.invalid' },
      '192.0.2.99',
    );
  });

  it.each(routes)('suppresses identical retries on %s for 15 minutes', async (route) => {
    await start();
    const body = payload(route, 'retry@example.invalid');
    expect((await send(route, body)).status).toBe(201);
    await rejected(route, { ...body, email: 'RETRY@example.invalid' }, '203.0.113.2', 900);
    now = 15 * MINUTE;
    expect((await send(route, body, '203.0.113.3')).status).toBe(201);
  });

  it('fingerprints equivalent JSON key orders and normalizes trimmed recipient values', async () => {
    await start();
    expect((await send('/contact', payload('/contact', 'retry@example.invalid'))).status).toBe(201);
    await rejected(
      '/contact',
      {
        message: 'Message 0',
        email: ' retry@EXAMPLE.invalid ',
        lastName: 'Fixture',
        firstName: 'Public',
      },
      '203.0.113.2',
    );
    expect((await send('/contact', payload('/contact', 'retry@example.invalid', 1))).status).toBe(
      201,
    );
  });

  it('rejects concurrent identical retries before sending mail or storing records', async () => {
    await start();
    const results = await Promise.all(
      Array.from({ length: 8 }, (_, i) =>
        send('/booking', payload('/booking', 'same@example.invalid'), `203.0.113.${i + 1}`),
      ),
    );
    expect(results.filter(({ status }) => status === 201)).toHaveLength(1);
    expect(results.filter(({ status }) => status === 429)).toHaveLength(7);
    expect(mails).toHaveLength(2);
    expect(records).toEqual([{ route: '/booking', email: 'same@example.invalid' }]);
  });

  it('fails closed atomically at key capacity and reclaims stale entries', async () => {
    await start(3); // one IP, one recipient and one fixed-size fingerprint.
    expect((await send('/contact', payload('/contact', 'capacity@example.invalid'))).status).toBe(
      201,
    );
    await rejected('/booking', payload('/booking', 'new@example.invalid'), '203.0.113.2', 86400);
    now = 15 * MINUTE;
    expect((await send('/booking', payload('/booking', 'capacity@example.invalid'))).status).toBe(
      201,
    );
    await rejected('/contact', payload('/contact', 'new@example.invalid'), '203.0.113.2');
    now = DAY + 15 * MINUTE;
    expect(
      (await send('/newsletterSubscription', { email: 'new@example.invalid' }, '203.0.113.2'))
        .status,
    ).toBe(201);
  });

  it('allows health, preflight and protected admin GETs after public quotas fill', async () => {
    await start();
    for (let i = 0; i < 10; i++)
      await send('/contact', payload('/contact', `scoped-${i}@example.invalid`));
    expect((await send('/health', {}, undefined, 'GET')).status).toBe(200);
    expect((await send('/booking', {}, undefined, 'GET')).status).toBe(401);
    expect((await send('/booking', {}, undefined, 'OPTIONS')).status).toBe(204);
  });

  it('preserves restaurant service-hour validation without effects', async () => {
    await start();
    const result = await send('/booking', {
      ...payload('/booking', 'hours@example.invalid'),
      category: 'RESTAURANT',
      seats: 2,
      arrivalDate: '2026-10-05T10:15:00Z',
    });
    expect(result.status).toBe(400); // Monday is closed in Paris.
    expect(mails).toHaveLength(0);
    expect(records).toHaveLength(0);
  });

  it('charges admitted invalid submissions but does not charge rejected requests', async () => {
    await start();
    for (let i = 0; i < 10; i++) {
      expect((await send('/contact', { email: `invalid-${i}@example.invalid` })).status).toBe(400);
    }
    await rejected('/contact', payload('/contact', 'valid@example.invalid'));
    now = 15 * MINUTE;
    expect((await send('/contact', payload('/contact', 'valid@example.invalid'))).status).toBe(201);
    expect(mails).toHaveLength(2);
    expect(records).toHaveLength(0);
  });
  // Recursing through unvalidated JSON extras turns bounded requests into 500s;
  // hashing extras also lets callers evade duplicate suppression with noise.
  it('ignores arbitrary deeply nested extras when fingerprinting flat commands', async () => {
    await start();
    const input = JSON.stringify(payload('/contact', 'deep@example.invalid'));
    const body =
      input.slice(0, -1) + ',"extra":' + '['.repeat(12000) + '0' + ']'.repeat(12000) + '}';
    expect((await send('/contact', body)).status).toBe(201);
    await rejected(
      '/contact',
      { ...payload('/contact', 'deep@example.invalid'), extra: 'different noise' },
      '203.0.113.2',
    );
    expect(mails).toHaveLength(2);
  });
});
