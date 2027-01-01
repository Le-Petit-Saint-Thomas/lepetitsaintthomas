import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';

import type { JsonObject } from '#app/http.ts';
import type { GiftCardAnalyticsResponse } from '#gift-card/analytics.ts';
import { ADMIN, post, startApp } from '#test/app.ts';
import type { TestApp } from '#test/app.ts';

const GIFT_KEY = 'c'.repeat(64);

interface MenuPlaceholderItem {
  readonly id: string | null;
  readonly type: string;
}

interface SavedMenuPayload {
  readonly isActive: boolean;
  readonly pdfUrl: string;
}

const isMenuPlaceholderItem = (value: unknown): value is MenuPlaceholderItem =>
  typeof value === 'object' &&
  value !== null &&
  'id' in value &&
  'type' in value &&
  typeof value.type === 'string';

const isMenuPlaceholderList = (value: unknown): value is readonly MenuPlaceholderItem[] =>
  Array.isArray(value) && value.every(isMenuPlaceholderItem);

const isSavedMenuPayload = (value: unknown): value is SavedMenuPayload =>
  typeof value === 'object' &&
  value !== null &&
  'isActive' in value &&
  typeof value.isActive === 'boolean' &&
  'pdfUrl' in value &&
  typeof value.pdfUrl === 'string';

const hasId = (value: unknown): value is { readonly id: string } =>
  typeof value === 'object' && value !== null && 'id' in value && typeof value.id === 'string';

const isGiftCardAnalyticsBody = (value: unknown): value is GiftCardAnalyticsResponse =>
  typeof value === 'object' &&
  value !== null &&
  'byCoffret' in value &&
  'comparison' in value &&
  'current' in value &&
  'daily' in value &&
  'delta' in value &&
  'meta' in value &&
  'period' in value;

let app: TestApp;

beforeAll(async () => {
  app = await startApp({ env: { GIFT_CARD_API_KEY: GIFT_KEY } });
});

afterAll(async () => {
  await app.dispose();
});

beforeEach(async () => {
  await app.reset();
});

const pdf = new TextEncoder().encode('%PDF-1.7 a menu');

const upload = (isActive: string, file?: File) => {
  const body = new FormData();

  body.set('isActive', isActive);

  if (file !== undefined) {
    body.set('pdf', file);
  }

  return { body, headers: ADMIN, method: 'PUT' };
};

test('every backoffice route refuses a visitor', async () => {
  const routes: readonly [string, string][] = [
    ['GET', '/menu'],
    ['PUT', '/menu/menu'],
    ['PATCH', '/menu/menu/toggle'],
    ['DELETE', '/menu/menu'],
    ['GET', '/announcement'],
    ['PUT', '/announcement'],
    ['PATCH', '/announcement/toggle'],
    ['POST', '/blocked-dates'],
    ['DELETE', '/blocked-dates/2026-12-25'],
    ['GET', '/gift-card/analytics?from=2026-12-03&to=2026-12-18'],
  ];

  for (const [method, path] of routes) {
    const answer = await app.request(path, { method });

    expect([method, path, answer.status]).toEqual([method, path, 401]);
    await expect(answer.json()).resolves.toEqual({ error: 'Not authenticated' });
  }
});

test('a menu is uploaded, published, read publicly, replaced and deleted', async () => {
  const listed = await app.request('/menu', { headers: ADMIN });
  const placeholders: unknown = await listed.json();

  if (!isMenuPlaceholderList(placeholders)) {
    throw new Error('Expected menu placeholder list');
  }

  expect(placeholders.map((menu) => menu.type)).toEqual([
    'menu',
    'takeaway',
    'valentine_day',
    'christmas',
    'new_year_eve',
  ]);
  expect(placeholders.every((menu) => menu.id === null)).toBe(true);

  const created = await app.request(
    '/menu/menu',
    upload('true', new File([pdf], 'carte.pdf', { type: 'application/pdf' }))
  );

  const menu: unknown = await created.json();

  if (!isSavedMenuPayload(menu)) {
    throw new Error('Expected saved menu payload');
  }

  expect(created.status).toBe(200);
  expect(menu.isActive).toBe(true);
  expect(menu.pdfUrl).toMatch(/^https:\/\/assets\.example\.test\/menus\/menu\/\d+\.pdf$/u);
  expect(app.bucket.size).toBe(1);

  const publicMenu = await app.request('/menu/public/menu');

  await expect(publicMenu.json()).resolves.toMatchObject({ pdfUrl: menu.pdfUrl });

  const publicList: unknown = await (await app.request('/menu/public')).json();

  expect(Array.isArray(publicList) ? publicList : []).toHaveLength(1);

  // Replacing the PDF even within the same millisecond produces a fresh URL and deletes only the old PDF.
  const replaced = await app.request(
    '/menu/menu',
    upload('true', new File([pdf], 'carte.pdf', { type: 'application/pdf' }))
  );

  const replacedMenu: unknown = await replaced.json();

  if (!isSavedMenuPayload(replacedMenu)) {
    throw new Error('Expected replaced menu payload');
  }

  expect(replacedMenu.pdfUrl).not.toBe(menu.pdfUrl);
  expect(app.bucket.size).toBe(1);
  const replacedKey = new URL(replacedMenu.pdfUrl).pathname.slice(1);
  expect(app.bucket.has(replacedKey)).toBe(true);

  const toggled = await app.request('/menu/menu/toggle', {
    headers: ADMIN,
    method: 'PATCH',
  });

  await expect(toggled.json()).resolves.toMatchObject({ isActive: false });
  expect((await app.request('/menu/public/menu')).status).toBe(404);

  const removed = await app.request('/menu/menu', {
    headers: ADMIN,
    method: 'DELETE',
  });

  await expect(removed.json()).resolves.toEqual({ success: true });
  expect(app.bucket.size).toBe(0);
});

test('a menu upload must be a PDF of a known type', async () => {
  const text = await app.request(
    '/menu/menu',
    upload('true', new File(['hello'], 'notes.txt', { type: 'text/plain' }))
  );

  expect(text.status).toBe(400);
  await expect(text.json()).resolves.toEqual({ error: 'Only PDF files are allowed' });

  const spoofedPdf = await app.request(
    '/menu/menu',
    upload('true', new File(['<html>not a pdf</html>'], 'fake.pdf', { type: 'application/pdf' }))
  );

  expect(spoofedPdf.status).toBe(400);
  await expect(spoofedPdf.json()).resolves.toEqual({ error: 'Only PDF files are allowed' });

  const emptyPdf = await app.request(
    '/menu/menu',
    upload('true', new File([], 'empty.pdf', { type: 'application/pdf' }))
  );

  expect(emptyPdf.status).toBe(400);

  const unknown = await app.request('/menu/brunch', upload('true'));

  expect(unknown.status).toBe(400);
  expect((await app.request('/menu/public/brunch')).status).toBe(400);
  expect(
    (
      await app.request('/menu/takeaway/toggle', {
        headers: ADMIN,
        method: 'PATCH',
      })
    ).status
  ).toBe(404);
});

test('menu PDFs are served publicly, with ranges, validators and their own CORS', async () => {
  app.bucket.set('menus/menu/1.pdf', pdf);

  const origin = { origin: 'https://lepetitsaintthomas.com' };

  const whole = await app.request('/menu/files/menus/menu/1.pdf', {
    headers: origin,
  });

  expect(whole.status).toBe(200);
  expect(whole.headers.get('content-type')).toBe('application/pdf');
  expect(whole.headers.get('cache-control')).toBe('public, max-age=60');
  expect(whole.headers.get('access-control-allow-origin')).toBe(origin.origin);
  expect(whole.headers.get('access-control-allow-credentials')).toBeNull();
  expect(new Uint8Array(await whole.arrayBuffer())).toEqual(pdf);

  // Versioned timestamped menu PDFs are never overwritten in place and get immutable caching.
  app.bucket.set('menus/menu/1796375340938.pdf', pdf);
  const immutablePdf = await app.request('/menu/files/menus/menu/1796375340938.pdf');

  expect(immutablePdf.status).toBe(200);
  expect(immutablePdf.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');

  const part = await app.request('/menu/files/menus/menu/1.pdf', {
    headers: { range: 'bytes=0-3' },
  });

  expect(part.status).toBe(206);
  expect(part.headers.get('content-range')).toBe(`bytes 0-3/${pdf.byteLength}`);
  await expect(part.text()).resolves.toBe('%PDF');

  const head = await app.request('/menu/files/menus/menu/1.pdf', {
    method: 'HEAD',
  });

  expect(head.status).toBe(200);
  expect(head.headers.get('content-length')).toBe(String(pdf.byteLength));

  const etag = whole.headers.get('etag') ?? '';

  const fresh = await app.request('/menu/files/menus/menu/1.pdf', {
    headers: { 'if-none-match': etag },
  });

  expect(fresh.status).toBe(304);
  expect(fresh.headers.get('content-range')).toBeNull();
  expect(fresh.headers.get('content-length')).toBeNull();

  // Weak ETag comparison (`W/"..."`) and conditional validator precedence over Range (RFC 9110).
  const weakFreshWithRange = await app.request('/menu/files/menus/menu/1.pdf', {
    headers: {
      'if-none-match': `W/${etag}`,
      range: 'bytes=9999-10000',
    },
  });

  expect(weakFreshWithRange.status).toBe(304);
  expect(weakFreshWithRange.headers.get('content-range')).toBeNull();

  const outOfBoundsRange = await app.request('/menu/files/menus/menu/1.pdf', {
    headers: { range: 'bytes=999-' },
  });

  expect(outOfBoundsRange.status).toBe(416);
  expect(outOfBoundsRange.headers.get('content-range')).toBe(`bytes */${pdf.byteLength}`);

  for (const [path, init, status] of [
    ['/menu/files/menus/menu/missing.pdf', {}, 404],
    ['/menu/files/secrets/1.pdf', {}, 404],
    ['/menu/files/menus/../menu/1.pdf', {}, 404],
    ['/menu/files/menus/%2e%2e/1.pdf', {}, 404],
    ['/menu/files/menus/%E0%A4%A.pdf', {}, 404],
    ['/menu/files/menus/menu/1.pdf', { headers: { range: 'bytes=9-2' } }, 416],
    ['/menu/files/menus/menu/1.pdf', { headers: { range: 'bytes=-0' } }, 416],
    ['/menu/files/menus/menu/1.pdf', { method: 'DELETE' }, 405],
  ] as const) {
    const answer = await app.request(path, init);

    expect([path, answer.status]).toEqual([path, status]);
  }
});

test('the announcement is edited by the backoffice and shown when active', async () => {
  await expect((await app.request('/announcement/public')).json()).resolves.toEqual({
    active: false,
  });

  const missing = await app.request('/announcement', {
    ...post({ title: 'Fêtes' }),
    headers: { ...ADMIN, 'content-type': 'application/json' },
    method: 'PUT',
  });

  expect(missing.status).toBe(400);

  const put = (body: JsonObject) =>
    app.request('/announcement', {
      body: JSON.stringify(body),
      headers: { ...ADMIN, 'content-type': 'application/json' },
      method: 'PUT',
    });

  const saved = await put({
    content: '<p>Menu de Noël</p>',
    isActive: true,
    title: 'Fêtes',
  });

  const first: unknown = await saved.json();

  if (!hasId(first)) {
    throw new Error('Expected announcement id');
  }

  await expect((await app.request('/announcement/public')).json()).resolves.toEqual({
    active: true,
    content: '<p>Menu de Noël</p>',
    title: 'Fêtes',
  });

  const blankTitle = await put({ content: 'x', isActive: true, title: '   ' });

  expect(blankTitle.status).toBe(400);

  // Non-boolean `isActive: "false"` must not coerce to true.
  const stringFalse = await put({ content: 'x', isActive: 'false', title: 'Noël' });

  await expect(stringFalse.json()).resolves.toMatchObject({ isActive: false });

  // Saving again edits the same announcement.
  const edited = await put({ content: 'x', isActive: true, title: 'Noël' });
  const editedBody: unknown = await edited.json();

  if (!hasId(editedBody)) {
    throw new Error('Expected edited announcement id');
  }

  expect(editedBody.id).toBe(first.id);

  await app.request('/announcement/toggle', { headers: ADMIN, method: 'PATCH' });

  await expect((await app.request('/announcement/public')).json()).resolves.toEqual({
    active: false,
  });
});

test('days are blocked one by one, by list or by range, once each', async () => {
  const block = (body: JsonObject) => app.request('/blocked-dates', post(body, ADMIN));

  const range = await block({
    from: '2026-12-24',
    reason: ' Noël ',
    to: '2026-12-26',
  });

  expect(range.status).toBe(201);
  await expect(range.json()).resolves.toEqual({
    blocked: 3,
    dates: ['2026-12-24', '2026-12-25', '2026-12-26'],
    requested: 3,
  });

  const overlap = await block({ dates: ['2026-12-26', '2026-12-31'] });

  await expect(overlap.json()).resolves.toMatchObject({ blocked: 1, requested: 2 });

  const listed = await app.request('/blocked-dates?from=2026-12-25&to=2026-12-31');

  await expect(listed.json()).resolves.toEqual({
    blockedDates: [
      { date: '2026-12-25', reason: 'Noël' },
      { date: '2026-12-26', reason: 'Noël' },
      { date: '2026-12-31', reason: null },
    ],
  });

  const unblocked = await app.request('/blocked-dates/2026-12-25', {
    headers: ADMIN,
    method: 'DELETE',
  });

  await expect(unblocked.json()).resolves.toEqual({ date: '2026-12-25', removed: true });

  for (const body of [
    {},
    { date: '2026-02-30' },
    { from: '2026-12-26' },
    { from: '2026-12-26', to: '2026-12-24' },
    { from: '2026-01-01', to: '2028-01-01' },
    { dates: [] },
  ]) {
    expect([body, (await block(body)).status]).toEqual([body, 400]);
  }

  expect((await app.request('/blocked-dates?from=nope')).status).toBe(400);

  const tooManyListed = await block({
    dates: Array.from({ length: 367 }, (_, index) => {
      const date = new Date(Date.UTC(2028, 0, 1 + index));

      return date.toISOString().slice(0, 10);
    }),
  });

  expect(tooManyListed.status).toBe(400);

  // Multi-month ranges exceed D1's 100-parameter per-statement limit unless chunked.
  const longRange = await block({
    from: '2027-01-01',
    reason: 'Fermeture annuelle',
    to: '2027-02-15',
  });

  expect(longRange.status).toBe(201);
  await expect(longRange.json()).resolves.toMatchObject({
    blocked: 46,
    requested: 46,
  });
});

test('gift card analytics validates query parameters and aggregates YoY sales', async () => {
  for (const query of [
    '',
    '?from=2026-12-03',
    '?to=2026-12-18',
    '?from=2026-02-30&to=2026-03-01',
    '?from=2026-12-18&to=2026-12-03',
    '?from=2025-01-01&to=2026-06-01',
    '?from=2026-12-03&to=2026-12-18&compareYear=1999',
    '?from=2026-12-03&to=2026-12-18&compareYear=abc',
  ]) {
    const answer = await app.request(`/gift-card/analytics${query}`, { headers: ADMIN });

    expect([query, answer.status]).toEqual([query, 400]);
  }

  const issueHeaders = { authorization: `Bearer ${GIFT_KEY}` };

  const issue = (body: JsonObject) => app.request('/gift-card', post(body, issueHeaders));

  // Invalid optional fields on POST /gift-card are rejected with 400.
  expect(
    (
      await issue({
        amount: 'not-a-number',
        firstName: 'Camille',
        lastName: 'Martin',
        paymentDate: '06:00:00 Dec 03, 2026 PST',
      })
    ).status
  ).toBe(400);
  expect(
    (
      await issue({
        firstName: 'Camille',
        lastName: 'Martin',
        paymentDate: '06:00:00 Dec 03, 2026 PST',
        status: 'unknown',
      })
    ).status
  ).toBe(400);

  // 2025 comparison window (Dec 3–5, 2025)
  expect(
    (
      await issue({
        amount: '167.00',
        coffretType: 'Coffret Decouverte',
        firstName: 'Alice',
        lastName: 'Durand',
        paymentDate: '06:00:00 Dec 03, 2025 PST',
      })
    ).status
  ).toBe(201);
  expect(
    (
      await issue({
        amount: 107,
        coffretType: 'Coffret Saint Thomas',
        firstName: 'Paul',
        lastName: 'Moreau',
        paymentDate: '08:00:00 Dec 05, 2025 PST',
      })
    ).status
  ).toBe(201);

  // 2026 current window (Dec 3–5, 2026)
  // 1) Explicit amount + unaccented coffret name
  expect(
    (
      await issue({
        amount: '147.00',
        coffretType: 'Coffret Maraichin',
        firstName: 'Claire',
        lastName: 'Petit',
        paymentDate: '05:00:00 Dec 03, 2026 PST',
      })
    ).status
  ).toBe(201);
  // 2) PayPal IPN JSON fallback (15:30 PST = 23:30 UTC Dec 3 = 00:30 CET Dec 4 in Europe/Paris!)
  expect(
    (
      await issue({
        firstName: 'Lucas',
        lastName: 'Bernard',
        paymentDate: JSON.stringify({
          item_name1: 'Coffret Decouverte',
          mc_gross: '167.00',
          payment_date: '15:30:00 Dec 03, 2026 PST',
        }),
      })
    ).status
  ).toBe(201);
  // 3) Sur mesure
  expect(
    (
      await issue({
        amount: '120,00',
        coffretType: 'Coffret Sur Mesure',
        firstName: 'Julie',
        lastName: 'Roux',
        paymentDate: '07:00:00 Dec 05, 2026 PST',
      })
    ).status
  ).toBe(201);
  // 4) Excluded refunded card in range
  expect(
    (
      await issue({
        amount: '-167.00',
        coffretType: 'Coffret Decouverte',
        firstName: 'Marc',
        lastName: 'Lefevre',
        notes: 'remboursement',
        paymentDate: '06:00:00 Dec 04, 2026 PST',
      })
    ).status
  ).toBe(201);
  // 5) Legacy unpriced card (no amount) in range
  expect(
    (
      await issue({
        firstName: 'Sophie',
        lastName: 'Garnier',
        paymentDate: '06:00:00 Dec 05, 2026 PST',
      })
    ).status
  ).toBe(201);

  const response = await app.request('/gift-card/analytics?from=2026-12-03&to=2026-12-05', {
    headers: ADMIN,
  });

  expect(response.status).toBe(200);

  const rawBody: unknown = await response.json();

  if (!isGiftCardAnalyticsBody(rawBody)) {
    throw new Error('Expected gift card analytics body');
  }

  const body = rawBody;

  expect(body.period).toEqual({
    compareFrom: '2025-12-03',
    compareTo: '2025-12-05',
    daysCount: 3,
    from: '2026-12-03',
    to: '2026-12-05',
  });
  expect(body.current).toEqual({
    averageCents: 14_467,
    count: 3,
    volumeCents: 43_400,
  });
  expect(body.comparison).toEqual({
    averageCents: 13_700,
    count: 2,
    volumeCents: 27_400,
  });
  expect(body.delta).toEqual({
    averageDeltaCents: 767,
    averageDeltaPct: 5.6,
    countDelta: 1,
    countDeltaPct: 50,
    volumeDeltaCents: 16_000,
    volumeDeltaPct: 58.4,
  });
  // Verify Paris day bucketing: Lucas (23:30 UTC Dec 3) lands on 2026-12-04!
  expect(body.daily.map((d) => [d.currentDate, d.currentCount, d.currentVolumeCents])).toEqual([
    ['2026-12-03', 1, 14_700],
    ['2026-12-04', 1, 16_700],
    ['2026-12-05', 1, 12_000],
  ]);
  expect(body.daily.at(-1)).toMatchObject({
    compareCumulativeCents: 27_400,
    currentCumulativeCents: 43_400,
  });
  expect(body.byCoffret).toEqual([
    {
      coffretType: 'Coffret Découverte',
      compareCount: 1,
      compareVolumeCents: 16_700,
      countDelta: 0,
      currentCount: 1,
      currentVolumeCents: 16_700,
      volumeDeltaCents: 0,
      volumeDeltaPct: 0,
    },
    {
      coffretType: 'Coffret Maraîchin',
      compareCount: 0,
      compareVolumeCents: 0,
      countDelta: 1,
      currentCount: 1,
      currentVolumeCents: 14_700,
      volumeDeltaCents: 14_700,
      volumeDeltaPct: null,
    },
    {
      coffretType: 'Coffret Sur Mesure',
      compareCount: 0,
      compareVolumeCents: 0,
      countDelta: 1,
      currentCount: 1,
      currentVolumeCents: 12_000,
      volumeDeltaCents: 12_000,
      volumeDeltaPct: null,
    },
    {
      coffretType: 'Coffret Saint Thomas',
      compareCount: 1,
      compareVolumeCents: 10_700,
      countDelta: -1,
      currentCount: 0,
      currentVolumeCents: 0,
      volumeDeltaCents: -10_700,
      volumeDeltaPct: -100,
    },
  ]);
  expect(body.meta).toEqual({
    availableYears: [2025, 2026],
    excludedInRange: 1,
    maxDate: '2026-12-05',
    minDate: '2025-12-03',
    totalValidCards: 5,
    unpricedInRange: 1,
  });
});
