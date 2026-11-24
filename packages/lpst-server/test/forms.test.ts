import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';

import { ADMIN, caughtMail, clearMail, post, startApp } from '#test/app.ts';
import type { TestApp } from '#test/app.ts';

let app: TestApp;

beforeAll(() => {
  app = startApp();
});

afterAll(async () => {
  await app.dispose();
});

beforeEach(async () => {
  await clearMail();
  // A day later: every budget window has passed.
  app.advance(25 * 60 * 60 * 1000);
});

// Saturday 5 December 2026, 12:15 in Paris (CET, UTC+1).
const table = {
  arrivalDate: '2026-12-05T11:15:00.000Z',
  category: 'RESTAURANT',
  email: 'camille@example.com',
  firstName: 'camille',
  lastName: 'MARTIN',
  phone: '+33612345678',
  seats: 4,
};

test('a table request is recorded and both emails leave', async () => {
  const answer = await app.request('/booking', post(table));

  expect(answer.status).toBe(201);
  await expect(answer.json()).resolves.toEqual({ id: expect.any(String) });

  const mail = await caughtMail();

  expect(mail.map((message) => message.To[0]?.Address).toSorted()).toEqual([
    'camille@example.com',
    'restaurant@example.test',
  ]);
  expect(mail.map((message) => message.Subject)).toContain(
    'Le Petit Saint Thomas - Demande de réservation'
  );

  const listed = await app.request('/booking?pageSize=5', { headers: ADMIN });

  const page = (await listed.json()) as {
    bookings: readonly Record<string, unknown>[];
    count: number;
  };

  expect(page.count).toBe(1);
  expect(page.bookings[0]).toMatchObject({
    arrivalDate: '2026-12-05T11:15:00.000Z',
    category: 'RESTAURANT',
    email: 'camille@example.com',
    seats: 4,
  });
});

test.each([
  ['a Monday', '2026-12-07T11:15:00.000Z'],
  ['between services', '2026-12-05T15:00:00.000Z'],
  ['a Sunday evening', '2026-12-06T18:30:00.000Z'],
])('a table outside a service is refused: %s', async (_when, arrivalDate) => {
  const answer = await app.request('/booking', post({ ...table, arrivalDate }));

  expect(answer.status).toBe(400);
  await expect(answer.json()).resolves.toMatchObject({
    errors: [
      {
        message: 'arrivalDate is outside the restaurant service hours',
        path: ['arrivalDate'],
      },
    ],
    status: 400,
  });
  await expect(caughtMail()).resolves.toHaveLength(0);
});

test('a catering quote needs neither a party nor a date', async () => {
  const answer = await app.request(
    '/booking',
    post({
      category: 'CATERING',
      email: 'camille@example.com',
      eventLocation: 'Challans',
      firstName: 'Camille',
      lastName: 'Martin',
      phone: '+33612345678',
    })
  );

  expect(answer.status).toBe(201);
  expect((await caughtMail()).map((message) => message.Subject)).toContain(
    'Le Petit Saint Thomas - Demande de devis traiteur'
  );
});

test('every invalid field is reported at once', async () => {
  const answer = await app.request(
    '/booking',
    post({ category: 'RESTAURANT', email: 'nope', phone: '12' })
  );

  const { errors } = (await answer.json()) as {
    errors: readonly { path: readonly string[] }[];
  };

  expect(answer.status).toBe(400);
  expect(errors.map((issue) => issue.path[0]).toSorted()).toEqual([
    'arrivalDate',
    'email',
    'firstName',
    'lastName',
    'phone',
    'seats',
  ]);
});

test('the backoffice lists and exports bookings; visitors cannot', async () => {
  await app.request('/booking', post({ ...table, firstName: '=cmd()', lastName: 'A "B"' }));

  expect((await app.request('/booking')).status).toBe(401);
  expect((await app.request('/booking/export/emails')).status).toBe(401);

  const csv = await app.request('/booking/export/emails', { headers: ADMIN });

  expect(csv.headers.get('content-type')).toContain('text/csv');
  await expect(csv.text()).resolves.toBe(
    'email,firstName,lastName\n"camille@example.com","\'=cmd()","A ""B"""'
  );

  const refused = await app.request('/booking?pageSize=500', {
    headers: ADMIN,
  });

  expect(refused.status).toBe(400);
});

test('a contact message goes to the visitor and, with reply-to, to Le Clos', async () => {
  const answer = await app.request(
    '/contact',
    post({
      email: ' camille@example.com ',
      firstName: 'Camille',
      lastName: 'Martin',
      message: 'Bonjour',
      phone: '',
    })
  );

  expect(answer.status).toBe(201);
  await expect(answer.json()).resolves.toEqual({ success: true });

  const owners = (await caughtMail()).find(
    (message) => message.To[0]?.Address === 'clos@example.test'
  );

  expect(owners?.ReplyTo[0]?.Address).toBe('camille@example.com');
  expect(owners?.Subject).toBe('Le Clos du Petit Saint Thomas - Nouveau message de Camille Martin');
});

test('a newsletter subscription is recorded and announced', async () => {
  const answer = await app.request(
    '/newsletterSubscription',
    post({ email: 'camille@example.com' })
  );

  expect(answer.status).toBe(201);
  expect((await caughtMail())[0]?.Subject).toBe(
    'Le Petit Saint Thomas - Nouvelle inscription à notre newsletter !'
  );

  const invalid = await app.request('/newsletterSubscription', post({ email: 'not-an-address' }));

  expect(invalid.status).toBe(400);
});

test('the same submission twice within fifteen minutes is refused', async () => {
  const body = post({ email: 'twice@example.com' });

  expect((await app.request('/newsletterSubscription', body)).status).toBe(201);

  const again = await app.request('/newsletterSubscription', body);

  expect(again.status).toBe(429);
  expect(again.headers.get('retry-after')).toBe('900');

  app.advance(15 * 60 * 1000);

  expect((await app.request('/newsletterSubscription', body)).status).toBe(201);
});

test('one recipient gets at most three submissions an hour', async () => {
  const send = (lastName: string) =>
    app.request(
      '/contact',
      post({
        email: 'flood@example.com',
        firstName: 'A',
        lastName,
        message: 'x',
      })
    );

  expect((await send('one')).status).toBe(201);
  expect((await send('two')).status).toBe(201);
  expect((await send('three')).status).toBe(201);
  expect((await send('four')).status).toBe(429);
});

test('a malformed or oversized body is refused before any work', async () => {
  const malformed = await app.request('/booking', {
    body: '{not json',
    headers: { 'content-type': 'application/json' },
    method: 'POST',
  });

  expect(malformed.status).toBe(400);

  const huge = await app.request('/contact', post({ message: 'x'.repeat(200 * 1024) }));

  expect(huge.status).toBe(413);
});

test('a visitor cannot dodge the per-address budget with a header of their own', async () => {
  const send = (index: number) =>
    app.request(
      '/newsletterSubscription',
      post(
        { email: `visitor-${index}@example.com` },
        {
          // Believed only when the request came through the tunnel.
          'cf-connecting-ip': `198.51.100.${index}`,
          'x-forwarded-for': '203.0.113.7',
        }
      )
    );

  for (let index = 0; index < 10; index += 1) {
    const admitted = await send(index);

    expect([index, admitted.status]).toEqual([index, 201]);
  }

  const refused = await send(10);

  expect(refused.status).toBe(429);
});

test('behind the tunnel, each visitor has their own budget', async () => {
  const send = (index: number) =>
    app.request(
      '/newsletterSubscription',
      post(
        { email: `tunnel-${index}@example.com` },
        {
          'cf-connecting-ip': `198.51.100.${index}`,
          // The peer Caddy saw: cloudflared, on the server itself.
          'x-forwarded-for': '127.0.0.1',
        }
      )
    );

  for (let index = 0; index < 12; index += 1) {
    const admitted = await send(index);

    expect([index, admitted.status]).toEqual([index, 201]);
  }
});

test('a body sent in chunks is cut off at the limit too', async () => {
  const chunk = new TextEncoder().encode('x'.repeat(64 * 1024));

  const answer = await app.request('/contact', {
    body: new ReadableStream({
      pull(controller) {
        controller.enqueue(chunk);
      },
    }),
    duplex: 'half',
    headers: { 'content-type': 'application/json' },
    method: 'POST',
  });

  expect(answer.status).toBe(413);
});

test('an address with a display name is not an address', async () => {
  const answer = await app.request(
    '/newsletterSubscription',
    post({ email: 'Someone<victim@example.com>' })
  );

  expect(answer.status).toBe(400);
});
