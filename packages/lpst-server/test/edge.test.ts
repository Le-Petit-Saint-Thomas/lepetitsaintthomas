import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'vitest';

import { post, startApp } from '#test/app.ts';
import type { TestApp } from '#test/app.ts';

const KEY = 'a'.repeat(64);

let app: TestApp;

beforeAll(async () => {
  app = await startApp({ env: { GIFT_CARD_API_KEY: ` ${KEY}\n` } });
});

afterAll(async () => {
  await app.dispose();
});

beforeEach(async () => {
  await app.reset();
});

afterEach(() => {
  app.advance(25 * 60 * 60 * 1000);
});

const KEY_HEADER = { authorization: `Bearer ${KEY}` };

const paid = (paymentDate: string, headers = KEY_HEADER) =>
  app.request(
    '/gift-card',
    post({ firstName: 'Ga%EBtan', lastName: 'DUPONT', paymentDate }, headers)
  );

test('gift cards are numbered per payment day, in UTC', async () => {
  const first = await paid('06:25:43 Dec 03, 2025 PST');

  expect(first.status).toBe(201);
  await expect(first.json()).resolves.toEqual({ giftId: 'D03122025-1' });
  await expect((await paid('07:00:00 Dec 03, 2025 PST')).json()).resolves.toEqual({
    giftId: 'D03122025-2',
  });
  // 17:00 PST is already the next day in UTC.
  await expect((await paid('17:00:00 Dec 03, 2025 PST')).json()).resolves.toEqual({
    giftId: 'D04122025-1',
  });
});

const isGiftCardAnswer = (value: unknown): value is { readonly giftId: string } =>
  typeof value === 'object' &&
  value !== null &&
  'giftId' in value &&
  typeof value.giftId === 'string';

test('concurrent same-day gift-card purchases serialize via atomic D1 sequence counter without unique-constraint 500s', async () => {
  const responses = await Promise.all(
    Array.from({ length: 5 }, (_, index) => paid(`0${index + 1}:15:00 Jun 12, 2026 PST`))
  );

  expect(responses.map((response) => response.status)).toEqual([201, 201, 201, 201, 201]);

  const issuedIds = (
    await Promise.all(
      responses.map(async (response) => {
        const body: unknown = await response.json();

        return isGiftCardAnswer(body) ? body.giftId : '';
      })
    )
  ).toSorted();

  expect(issuedIds).toEqual([
    'D12062026-1',
    'D12062026-2',
    'D12062026-3',
    'D12062026-4',
    'D12062026-5',
  ]);
});

test("Make's whole IPN is accepted in place of the date", async () => {
  const ipn = `\n${JSON.stringify({
    mc_gross: '50.00',
    payment_date: '10:00:00 Jan 05, 2026 PST',
  })}`;

  await expect((await paid(ipn)).json()).resolves.toEqual({ giftId: 'D05012026-1' });
});

test('a gift card needs the dedicated key, checked before the body', async () => {
  const none = await app.request('/gift-card', post({}));

  expect(none.status).toBe(401);
  expect(none.headers.get('www-authenticate')).toBe('Bearer');

  const wrong = await paid('06:25:43 Dec 03, 2025 PST', {
    authorization: `Bearer ${'b'.repeat(64)}`,
  });

  expect(wrong.status).toBe(401);

  const malformed = await app.request('/gift-card', {
    body: '{',
    headers: {
      authorization: `Bearer ${KEY}`,
      'content-type': 'application/json',
    },
    method: 'POST',
  });

  expect(malformed.status).toBe(400);
  await expect(malformed.json()).resolves.toEqual({
    status: 400,
    title: 'Invalid gift-card request body',
  });

  for (const paymentDate of ['yesterday', '25:00:00 Dec 03, 2025 PST', '{"x":1}']) {
    expect([paymentDate, (await paid(paymentDate)).status]).toEqual([paymentDate, 400]);
  }
});

test("PayPal's Latin-1 names are decoded for Make", async () => {
  const answer = await app.request(
    '/make/decode-name',
    post({ firstName: '  Ga%EBtan  ', lastName: ' DUPONT ' })
  );

  await expect(answer.json()).resolves.toEqual({
    firstName: 'Gaëtan',
    fullName: 'Gaëtan Dupont',
    lastName: 'Dupont',
  });
});

test('known sites get credentialed CORS; others are refused', async () => {
  const admin = 'https://admin.lepetitsaintthomas.com';

  const preflight = await app.request('/booking', {
    headers: {
      'access-control-request-headers': 'content-type',
      'access-control-request-method': 'POST',
      origin: admin,
    },
    method: 'OPTIONS',
  });

  expect(preflight.status).toBe(204);
  expect(preflight.headers.get('access-control-allow-origin')).toBe(admin);
  expect(preflight.headers.get('access-control-allow-credentials')).toBe('true');

  const read = await app.request('/menu/public', { headers: { origin: admin } });

  expect(read.headers.get('access-control-allow-origin')).toBe(admin);

  for (const localAdmin of ['http://localhost:3001', 'http://127.0.0.1:3001']) {
    const devPreflight = await app.request('/auth/get-session', {
      headers: {
        'access-control-request-headers': 'content-type',
        'access-control-request-method': 'GET',
        origin: localAdmin,
      },
      method: 'OPTIONS',
    });

    expect(devPreflight.status).toBe(204);
    expect(devPreflight.headers.get('access-control-allow-origin')).toBe(localAdmin);
    expect(devPreflight.headers.get('access-control-allow-credentials')).toBe('true');
  }

  const foreign = await app.request('/menu/public', {
    headers: { origin: 'https://evil.example' },
  });

  expect(foreign.status).toBe(403);
  expect(foreign.headers.get('access-control-allow-origin')).toBeNull();
});

test('every answer carries the security headers, unknown paths included', async () => {
  const health = await app.request('/health');

  await expect(health.text()).resolves.toBe('OK');

  const unknown = await app.request('/nowhere');

  expect(unknown.status).toBe(404);
  await expect(unknown.json()).resolves.toMatchObject({ status: 404 });

  for (const answer of [health, unknown]) {
    expect(answer.headers.get('x-content-type-options')).toBe('nosniff');
    expect(answer.headers.get('x-frame-options')).toBe('DENY');
    expect(answer.headers.get('strict-transport-security')).toContain('max-age=');
    expect(answer.headers.get('content-security-policy')).toContain("default-src 'none'");
  }
});
