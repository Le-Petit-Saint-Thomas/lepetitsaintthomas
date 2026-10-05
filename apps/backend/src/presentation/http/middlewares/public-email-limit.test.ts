import type { Server } from 'node:http';

import { buildCreateBookingHandler } from '@application/booking/commandHandlers/create-booking';
import { buildCreateContactHandler } from '@application/contact/commandHandlers/create-contact';
import type { IBookingRepository } from '@application/interfaces/i-booking-repository';
import type { ILogger } from '@application/interfaces/i-logger';
import type { IMail } from '@application/interfaces/i-mail';
import type { INewsletterSubscriptionRepository } from '@application/interfaces/i-newsletter-repository';
import { buildCreateNewsletterSubscriptionHandler } from '@application/newsletterSubscription/commandHandlers/create-newsletter-subscription';
import { buildApp } from '@presentation/app';
import type { Dependencies } from '@presentation/container';
import { MemoryStore } from 'express-session';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  buildTestBookingRepository,
  buildTestDependencies,
  buildTestNewsletterRepository,
} from '../../../test-support/dependencies';
import { sendHttpRequest, startHttpServer, stopHttpServer } from '../../../test-support/http';

interface PublicTestBody {
  arrivalDate?: string;
  attempt?: number;
  category?: string;
  comment?: string;
  email?: unknown;
  eventLocation?: string;
  extra?: string;
  firstName?: string;
  lastName?: string;
  message?: string;
  phone?: string;
  seats?: number;
}
const isRawBody = (body: PublicTestBody | string): body is string => typeof body === 'string';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const routes = ['/contact', '/booking', '/newsletterSubscription'];
const originalEnv = { ...process.env };

const payload = (route: string, email: string, sequence = 0): PublicTestBody => {
  const base = { email, firstName: 'Public', lastName: 'Fixture' };
  if (route === '/contact') {
    return { ...base, message: `Message ${sequence}` };
  }
  if (route === '/booking') {
    return { ...base, category: 'CATERING', comment: `Request ${sequence}`, phone: '+33612345678' };
  }
  return { attempt: sequence, email };
};

describe('public email admission on the real HTTP app', () => {
  let server: Server;
  let now: number;
  let mails: Parameters<IMail['send']>[0][];
  let records: { route: string; email: string }[];
  let dependencies: Dependencies;

  beforeEach(() => {
    process.env = {
      ...originalEnv,
      GOOGLE_CLIENT_ID: 'fixture-client',
      GOOGLE_CLIENT_SECRET: 'fixture-secret',
      LCST_CONTACT_EMAIL: 'owner@example.invalid',
      LPST_RESERVATION_EMAIL: 'owner@example.invalid',
      NODE_ENV: 'production',
      SESSION_KEY: 'fixture-session-secret',
    };
    now = 0;
    mails = [];
    records = [];
    const logger: ILogger = { debug: () => {}, error: () => {}, info: () => {}, warn: () => {} };
    const mail: IMail = {
      send: (message) => {
        mails.push(message);
        return Promise.resolve({ response: 'no-delivery' });
      },
    };
    const bookingRepository = buildTestBookingRepository({
      create: ({ booking }: Parameters<IBookingRepository['create']>[0]) => {
        records.push({ email: booking.email, route: '/booking' });
        return Promise.resolve({ id: String(records.length) });
      },
    });
    const newsletterSubscriptionRepository = buildTestNewsletterRepository({
      create: ({
        newsletterSubscription,
      }: Parameters<INewsletterSubscriptionRepository['create']>[0]) => {
        records.push({ email: newsletterSubscription.email, route: '/newsletterSubscription' });
        return Promise.resolve({ id: String(records.length) });
      },
    });
    dependencies = buildTestDependencies({
      blockedDate: { commands: {}, queries: {} },
      booking: {
        commands: { createBooking: buildCreateBookingHandler({ bookingRepository, logger, mail }) },
        queries: {},
      },
      contact: { commands: { createContact: buildCreateContactHandler({ logger, mail }) } },
      logger,
      mail,
      newsletterSubscription: {
        commands: {
          createNewsletterSubscription: buildCreateNewsletterSubscriptionHandler({
            logger,
            mail,
            newsletterSubscriptionRepository,
          }),
        },
      },
    });
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(async () => {
    if (server) {
      await stopHttpServer(server);
    }
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  const start = async (maxKeys?: number) => {
    const app = buildApp(dependencies, {
      publicEmailLimit: { maxKeys, now: () => now },
      sessionStore: new MemoryStore(),
    });
    server = await startHttpServer(app);
  };

  const send = async (
    route: string,
    body: PublicTestBody | string,
    forwarded = '203.0.113.1',
    method = 'POST'
  ) => {
    const response = await sendHttpRequest(server, {
      body: isRawBody(body) ? body : JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': forwarded },
      method,
      path: route,
    });
    return { ...response, body: response.body.toString() };
  };

  const rejected = async (route: string, body: PublicTestBody, ip?: string, retry?: number) => {
    const effects = [mails.length, records.length];
    const result = await send(route, body, ip);
    expect(result.status).toBe(429);
    expect(Number(result.headers['retry-after'])).toBeGreaterThan(0);
    expect(Number(result.headers['retry-after'])).toStrictEqual(retry ?? expect.any(Number));
    expect([mails.length, records.length]).toStrictEqual(effects);
    return result;
  };

  // Missing route protection or a guard that rejects every request breaks these.
  it.each(routes)('accepts a legitimate first submission on %s', async (route) => {
    await start();
    const awaitedResult1 = await send(route, payload(route, 'first@example.invalid'));
    expect(awaitedResult1.status).toBe(201);
    expect(mails).toHaveLength(route === '/newsletterSubscription' ? 1 : 2);
    expect(mails[0].to).toBe(
      route === '/newsletterSubscription' ? 'owner@example.invalid' : 'first@example.invalid'
    );
    expect(records).toHaveLength(route === '/contact' ? 0 : 1);
  });

  // The app mount accepts double-slash aliases that an exact app.post guard
  // misses. Every accepted spelling must reach the same handler admission.
  it.each(routes)('shares IP quotas through slash and case aliases of %s', async (route) => {
    await start();
    const aliases = [
      `${route}//`,
      `${route.toUpperCase()}//`,
      `${route}/`,
      route.toUpperCase(),
      route,
    ];
    for (let i = 0; i < 10; i += 1) {
      const responseResult1 = await send(
        aliases[i % aliases.length],
        payload(route, `alias-${i}@example.invalid`)
      );
      expect(responseResult1.status).toBe(201);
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
    const aliasResponse = await send(`${route}//`, body);
    expect(aliasResponse.status).toBe(201);
    for (const alias of [route, `${route}/`, `${route.toUpperCase()}//`]) {
      await rejected(alias, { ...body, email: 'ALIAS-RETRY@example.invalid' }, '203.0.113.2', 900);
    }
    expect(mails).toHaveLength(route === '/newsletterSubscription' ? 1 : 2);
    expect(records).toHaveLength(route === '/contact' ? 0 : 1);
  });

  // A route-local limiter or accounting after await admits too many submissions.
  it('shares the rolling 10 per 15 minute IP limit across all routes', async () => {
    await start();
    now = 7 * MINUTE;
    for (let i = 0; i < 10; i += 1) {
      const route = routes[i % 3];
      const awaitedResult2 = await send(route, payload(route, `ip-${i}@example.invalid`));
      expect(awaitedResult2.status).toBe(201);
    }
    await rejected('/booking', payload('/booking', 'eleventh@example.invalid'), undefined, 900);
    // A calendar-aligned fixed window would incorrectly reset here.
    now = 15 * MINUTE;
    await rejected('/contact', payload('/contact', 'fixed-window@example.invalid'), undefined, 420);
    now = 22 * MINUTE - 1;
    await rejected(
      '/newsletterSubscription',
      payload('/newsletterSubscription', 'next@example.invalid'),
      undefined,
      1
    );
    now += 1;
    const awaitedResult3 = await send('/contact', payload('/contact', 'next@example.invalid'));
    expect(awaitedResult3.status).toBe(201);
  });

  it('keeps the 100 per IP daily limit after short windows expire', async () => {
    await start();
    for (let batch = 0; batch < 10; batch += 1) {
      now = batch * 15 * MINUTE;
      for (let i = 0; i < 10; i += 1) {
        const awaitedResult4 = await send('/newsletterSubscription', {
          email: `daily-${batch}-${i}@example.invalid`,
        });
        expect(awaitedResult4.status).toBe(201);
      }
    }
    now = 10 * 15 * MINUTE;
    await rejected(
      '/contact',
      payload('/contact', 'daily-blocked@example.invalid'),
      undefined,
      77_400
    );
    now = DAY;
    const awaitedResult5 = await send(
      '/booking',
      payload('/booking', 'daily-open@example.invalid')
    );
    expect(awaitedResult5.status).toBe(201);
  });

  it('shares normalized recipient hourly quotas across routes and IPs', async () => {
    await start();
    const emails = [
      'Visitor@EXAMPLE.invalid',
      'visitor@example.invalid',
      ' visitor@example.invalid ',
    ];
    for (let i = 0; i < 3; i += 1) {
      const route = i === 2 ? '/contact' : routes[i];
      const awaitedResult6 = await send(route, payload(route, emails[i], i), `203.0.113.${i + 1}`);
      expect(awaitedResult6.status).toBe(201);
    }
    await rejected(
      '/newsletterSubscription',
      { email: 'VISITOR@example.invalid' },
      '203.0.113.4',
      3600
    );
    now = HOUR;
    const awaitedResult7 = await send(
      '/newsletterSubscription',
      { email: 'visitor@example.invalid' },
      '203.0.113.4'
    );
    expect(awaitedResult7.status).toBe(201);
  });

  it('enforces 10 per recipient per day while hourly quotas reset', async () => {
    await start();
    for (let i = 0; i < 10; i += 1) {
      now = Math.floor(i / 3) * HOUR;
      const route = routes[i % 3];
      const awaitedResult8 = await send(
        route,
        payload(route, 'daily-recipient@example.invalid', i),
        `203.0.113.${i + 1}`
      );
      expect(awaitedResult8.status).toBe(201);
    }
    await rejected(
      '/contact',
      payload('/contact', 'DAILY-RECIPIENT@example.invalid', 11),
      '203.0.113.20',
      75_600
    );
    now = DAY;
    const awaitedResult9 = await send(
      '/booking',
      payload('/booking', 'daily-recipient@example.invalid', 12)
    );
    expect(awaitedResult9.status).toBe(201);
  });

  it('caps global admissions at 200 per hour across routes and distinct IPs', async () => {
    await start();
    for (let i = 0; i < 200; i += 1) {
      const route = routes[i % 3];
      const awaitedResult10 = await send(
        route,
        payload(route, `global-${i}@example.invalid`),
        `198.51.100.${i + 1}`
      );
      expect(awaitedResult10.status).toBe(201);
    }
    await rejected(
      '/booking',
      payload('/booking', 'global-blocked@example.invalid'),
      '192.0.2.1',
      3600
    );
    now = HOUR;
    const awaitedResult11 = await send(
      '/newsletterSubscription',
      { email: 'global-blocked@example.invalid' },
      '192.0.2.1'
    );
    expect(awaitedResult11.status).toBe(201);
  });

  it('reserves quotas before concurrent command effects', async () => {
    await start();
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        send('/booking', payload('/booking', `parallel-${i}@example.invalid`))
      )
    );
    expect(results.filter(({ status }) => status === 201)).toHaveLength(10);
    expect(results.filter(({ status }) => status === 429)).toHaveLength(10);
    expect(mails).toHaveLength(20);
    expect(records).toHaveLength(10);
  });

  it('ignores forged leftmost forwarding values under the production one-hop proxy trust', async () => {
    await start();
    for (let i = 0; i < 10; i += 1) {
      const awaitedResult12 = await send(
        '/contact',
        payload('/contact', `forged-${i}@example.invalid`),
        `198.51.100.${i + 1}, 203.0.113.9`
      );
      expect(awaitedResult12.status).toBe(201);
    }
    await rejected(
      '/booking',
      payload('/booking', 'forged-blocked@example.invalid'),
      '192.0.2.66, 203.0.113.9'
    );
    const awaitedResult13 = await send(
      '/booking',
      payload('/booking', 'other-client@example.invalid'),
      '203.0.113.10'
    );
    expect(awaitedResult13.status).toBe(201);
  });

  it('ignores all forwarding headers when the app does not trust proxies', async () => {
    process.env.NODE_ENV = 'test';
    await start();
    for (let i = 0; i < 10; i += 1) {
      const awaitedResult14 = await send(
        '/contact',
        payload('/contact', `direct-${i}@example.invalid`),
        `198.51.100.${i + 1}`
      );
      expect(awaitedResult14.status).toBe(201);
    }
    const blocked = await rejected(
      '/newsletterSubscription',
      { email: 'direct-blocked@example.invalid' },
      '192.0.2.99'
    );
    expect(blocked.status).toBe(429);
  });

  it.each(routes)('suppresses identical retries on %s for 15 minutes', async (route) => {
    await start();
    const body = payload(route, 'retry@example.invalid');
    const awaitedResult15 = await send(route, body);
    expect(awaitedResult15.status).toBe(201);
    await rejected(route, { ...body, email: 'RETRY@example.invalid' }, '203.0.113.2', 900);
    now = 15 * MINUTE;
    const awaitedResult16 = await send(route, body, '203.0.113.3');
    expect(awaitedResult16.status).toBe(201);
  });

  it('fingerprints equivalent JSON key orders and normalizes trimmed recipient values', async () => {
    await start();
    const awaitedResult17 = await send('/contact', payload('/contact', 'retry@example.invalid'));
    expect(awaitedResult17.status).toBe(201);
    await rejected(
      '/contact',
      {
        email: ' retry@EXAMPLE.invalid ',
        firstName: 'Public',
        lastName: 'Fixture',
        message: 'Message 0',
      },
      '203.0.113.2'
    );
    const awaitedResult18 = await send('/contact', payload('/contact', 'retry@example.invalid', 1));
    expect(awaitedResult18.status).toBe(201);
  });

  it('rejects concurrent identical retries before sending mail or storing records', async () => {
    await start();
    const results = await Promise.all(
      Array.from({ length: 8 }, (_, i) =>
        send('/booking', payload('/booking', 'same@example.invalid'), `203.0.113.${i + 1}`)
      )
    );
    expect(results.filter(({ status }) => status === 201)).toHaveLength(1);
    expect(results.filter(({ status }) => status === 429)).toHaveLength(7);
    expect(mails).toHaveLength(2);
    expect(records).toStrictEqual([{ email: 'same@example.invalid', route: '/booking' }]);
  });

  it('fails closed atomically at key capacity and reclaims stale entries', async () => {
    // one IP, one recipient and one fixed-size fingerprint.
    await start(3);
    const awaitedResult19 = await send('/contact', payload('/contact', 'capacity@example.invalid'));
    expect(awaitedResult19.status).toBe(201);
    await rejected('/booking', payload('/booking', 'new@example.invalid'), '203.0.113.2', 86_400);
    now = 15 * MINUTE;
    const awaitedResult20 = await send('/booking', payload('/booking', 'capacity@example.invalid'));
    expect(awaitedResult20.status).toBe(201);
    await rejected('/contact', payload('/contact', 'new@example.invalid'), '203.0.113.2');
    now = DAY + 15 * MINUTE;
    const awaitedResult21 = await send(
      '/newsletterSubscription',
      { email: 'new@example.invalid' },
      '203.0.113.2'
    );
    expect(awaitedResult21.status).toBe(201);
  });

  it('allows health, preflight and protected admin GETs after public quotas fill', async () => {
    await start();
    for (let i = 0; i < 10; i += 1) {
      await send('/contact', payload('/contact', `scoped-${i}@example.invalid`));
    }
    const awaitedResult22 = await send('/health', {}, undefined, 'GET');
    expect(awaitedResult22.status).toBe(200);
    const awaitedResult23 = await send('/booking', {}, undefined, 'GET');
    expect(awaitedResult23.status).toBe(401);
    const awaitedResult24 = await send('/booking', {}, undefined, 'OPTIONS');
    expect(awaitedResult24.status).toBe(204);
  });

  it('preserves restaurant service-hour validation without effects', async () => {
    await start();
    const result = await send('/booking', {
      ...payload('/booking', 'hours@example.invalid'),
      arrivalDate: '2026-10-05T10:15:00Z',
      category: 'RESTAURANT',
      seats: 2,
    });
    // Monday is closed in Paris.
    expect(result.status).toBe(400);
    expect(mails).toHaveLength(0);
    expect(records).toHaveLength(0);
  });

  it('charges admitted invalid submissions but does not charge rejected requests', async () => {
    await start();
    for (let i = 0; i < 10; i += 1) {
      const awaitedResult25 = await send('/contact', { email: `invalid-${i}@example.invalid` });
      expect(awaitedResult25.status).toBe(400);
    }
    await rejected('/contact', payload('/contact', 'valid@example.invalid'));
    now = 15 * MINUTE;
    const awaitedResult26 = await send('/contact', payload('/contact', 'valid@example.invalid'));
    expect(awaitedResult26.status).toBe(201);
    expect(mails).toHaveLength(2);
    expect(records).toHaveLength(0);
  });

  // Recursing through unvalidated JSON extras turns bounded requests into 500s;
  // hashing extras also lets callers evade duplicate suppression with noise.
  it('ignores arbitrary deeply nested extras when fingerprinting flat commands', async () => {
    await start();
    const input = JSON.stringify(payload('/contact', 'deep@example.invalid'));
    const body = `${input.slice(0, -1)},"extra":${'['.repeat(12_000)}0${']'.repeat(12_000)}}`;
    const awaitedResult27 = await send('/contact', body);
    expect(awaitedResult27.status).toBe(201);
    await rejected(
      '/contact',
      { ...payload('/contact', 'deep@example.invalid'), extra: 'different noise' },
      '203.0.113.2'
    );
    expect(mails).toHaveLength(2);
  });
});
