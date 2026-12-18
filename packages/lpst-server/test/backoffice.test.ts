import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';

import type { JsonObject } from '#app/http.ts';
import { ADMIN, post, startApp } from '#test/app.ts';
import type { TestApp } from '#test/app.ts';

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

let app: TestApp;

beforeAll(async () => {
  app = await startApp();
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

  // Replacing the PDF deletes the one it replaces.
  await new Promise((resolve) => {
    setTimeout(resolve, 5);
  });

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
  expect(whole.headers.get('access-control-allow-origin')).toBe(origin.origin);
  expect(whole.headers.get('access-control-allow-credentials')).toBeNull();
  expect(new Uint8Array(await whole.arrayBuffer())).toEqual(pdf);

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

  const fresh = await app.request('/menu/files/menus/menu/1.pdf', {
    headers: { 'if-none-match': whole.headers.get('etag') ?? '' },
  });

  expect(fresh.status).toBe(304);

  for (const [path, init, status] of [
    ['/menu/files/menus/menu/missing.pdf', {}, 404],
    ['/menu/files/secrets/1.pdf', {}, 404],
    ['/menu/files/menus/../menu/1.pdf', {}, 404],
    ['/menu/files/menus/%2e%2e/1.pdf', {}, 404],
    ['/menu/files/menus/%E0%A4%A.pdf', {}, 404],
    ['/menu/files/menus/menu/1.pdf', { headers: { range: 'bytes=9-2' } }, 416],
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
