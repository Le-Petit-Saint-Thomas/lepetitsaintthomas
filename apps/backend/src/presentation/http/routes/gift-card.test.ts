import type { OutgoingHttpHeaders, Server } from 'node:http';

import { buildCreateGiftCardHandler } from '@application/giftCard/commandHandlers/create-gift-card';
import type { IGiftCardRepository } from '@application/interfaces/i-gift-card-repository';
import type { ILogger } from '@application/interfaces/i-logger';
import { buildApp } from '@presentation/app';
import { MemoryStore } from 'express-session';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { buildTestDependencies } from '../../../test-support/dependencies';
import { sendHttpRequest, startHttpServer, stopHttpServer } from '../../../test-support/http';
import mappings from './test-support/gift-card-make-mappings.json';

const originalEnv = { ...process.env };
// Deliberately synthetic test credential.
const token = 'a'.repeat(64);
const input = {
  firstName: 'Ga%EBtan',
  lastName: 'DUPONT',
  paymentDate: '04:52:52 Oct 04, 2026 PDT',
};
const aliases = ['/gift-card', '/gift-card/', '/gift-card//', '/GIFT-CARD', '/GIFT-CARD//'];

describe('gift-card authorization and verified Make input on the actual app', () => {
  let server: Server;
  let records: Parameters<IGiftCardRepository['create']>[0]['giftCard'][];
  let reads: Date[];
  let handler: ReturnType<typeof buildCreateGiftCardHandler>;

  beforeEach(async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    process.env = {
      ...originalEnv,
      GIFT_CARD_API_KEY: token,
      GOOGLE_CLIENT_ID: 'fixture-client',
      GOOGLE_CLIENT_SECRET: 'fixture-secret',
      NODE_ENV: 'test',
      SESSION_KEY: 'fixture-session-secret',
    };
    records = [];
    reads = [];
    const logger: ILogger = { debug: () => {}, error: () => {}, info: () => {}, warn: () => {} };
    const giftCardRepository: IGiftCardRepository = {
      create: ({ giftCard }) => {
        records.push(giftCard);
        return Promise.resolve({ giftId: giftCard.giftId, id: String(records.length) });
      },
      getLastSequenceForDate: ({ date }) => {
        reads.push(date);
        return Promise.resolve(
          records.filter(
            (r) => r.paymentDate.toISOString().slice(0, 10) === date.toISOString().slice(0, 10)
          ).length + 1
        );
      },
    };
    handler = buildCreateGiftCardHandler({ giftCardRepository, logger });
    const dependencies = buildTestDependencies({
      giftCard: { commands: { createGiftCard: handler } },
      logger,
    });
    server = await startHttpServer(buildApp(dependencies, { sessionStore: new MemoryStore() }));
  });

  afterEach(async () => {
    await stopHttpServer(server);
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  interface GiftCardBody {
    apiKey?: string;
    extra?: string;
    firstName?: string | number;
    lastName?: string;
    paymentDate?: string | number;
  }
  type GiftCardPayload = GiftCardBody | GiftCardPayload[] | string | number | boolean | null;
  const isRawBody = (body: GiftCardPayload): body is string => typeof body === 'string';

  const send = async (
    route: string,
    body: GiftCardPayload = input,
    headers: OutgoingHttpHeaders = {}
  ) => {
    const response = await sendHttpRequest(server, {
      body: isRawBody(body) ? body : JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', ...headers },
      method: 'POST',
      path: route,
    });
    return { ...response, body: response.body.toString() };
  };

  // Missing/mis-mounted authorization must reject before parser and repository reads/writes.
  it.each(aliases)('rejects anonymous writes before parsing on %s', async (route) => {
    const awaitedResult1 = await send(route);
    expect(awaitedResult1.status).toBe(401);
    const awaitedResult2 = await send(route, '{');
    expect(awaitedResult2.status).toBe(401);
    const awaitedResult3 = await send(route, 'x'.repeat(110_000));
    expect(awaitedResult3.status).toBe(401);
    expect(reads).toHaveLength(0);
    expect(records).toHaveLength(0);
  });

  it.each([
    `Bearer ${'b'.repeat(64)}`,
    'Bearer short',
    `Basic ${token}`,
    `Bearer ${token}x`,
    `Bearer ${'A'.repeat(64)}`,
  ])('rejects invalid header %s before parsing', async (authorization) => {
    const awaitedResult4 = await send('/gift-card//', '{', { Authorization: authorization });
    expect(awaitedResult4.status).toBe(401);
    expect(reads).toHaveLength(0);
    expect(records).toHaveLength(0);
  });

  it.each([undefined, '', 'short', 'A'.repeat(64), 'a'.repeat(65), 'g'.repeat(64), `${token}\n`])(
    'fails closed with invalid configuration %s',
    async (key) => {
      if (key === undefined) {
        delete process.env.GIFT_CARD_API_KEY;
      } else {
        process.env.GIFT_CARD_API_KEY = key;
      }
      const awaitedResult5 = await send('/GIFT-CARD//', '{', { Authorization: `Bearer ${token}` });
      expect(awaitedResult5.status).toBe(503);
      expect(reads).toHaveLength(0);
      expect(records).toHaveLength(0);
    }
  );

  it('ignores body, query, cookie and trusted origin credentials', async () => {
    const awaitedResult6 = await send(
      `/gift-card?apiKey=${token}`,
      { ...input, apiKey: token },
      {
        Cookie: `GIFT_CARD_API_KEY=${token}`,
        Origin: 'https://lepetitsaintthomas.com',
      }
    );
    expect(awaitedResult6.status).toBe(401);
    expect(records).toHaveLength(0);
  });

  it.each(aliases)('preserves authorized 201 giftId and Latin-1 names on %s', async (route) => {
    const result = await send(route, input, { Authorization: `Bearer ${token}` });
    expect(result.status).toBe(201);
    expect(JSON.parse(result.body)).toStrictEqual({ giftId: 'D04102026-2' });
    expect(records[0]).toStrictEqual({
      customerName: 'Gaëtan Dupont',
      dailySequence: 2,
      giftId: 'D04102026-2',
      paymentDate: new Date('2026-10-04T11:52:52Z'),
    });
    expect(result.headers['set-cookie']).toBeUndefined();
  });

  it('accepts encoded Latin-1 names within the decoded name limit', async () => {
    const result = await send(
      '/gift-card',
      { ...input, firstName: '%C9'.repeat(100) },
      {
        Authorization: `Bearer ${token}`,
      }
    );
    expect(result.status).toBe(201);
    expect(records[0].customerName).toBe(`É${'é'.repeat(99)} Dupont`);
  });

  it('rejects a combined decoded customer name exceeding the database limit', async () => {
    const result = await send(
      '/gift-card',
      {
        ...input,
        firstName: '%41'.repeat(128),
        lastName: '%42'.repeat(127),
      },
      { Authorization: `Bearer ${token}` }
    );
    // 128 + separator + 127 = 256; VARCHAR(255).
    expect(result.status).toBe(400);
    expect(reads).toHaveLength(0);
    expect(records).toHaveLength(0);
  });

  it('accepts a 255-character combined decoded customer name', async () => {
    const result = await send(
      '/gift-card',
      {
        ...input,
        firstName: '%41'.repeat(127),
        lastName: '%42'.repeat(127),
      },
      { Authorization: `Bearer ${token}` }
    );
    expect(result.status).toBe(201);
    expect(records[0].customerName).toBe(`A${'a'.repeat(126)} B${'b'.repeat(126)}`);
  });

  // Wrong parsing, calendar rollover or an unbounded input must not touch persistence.
  it.each([
    null,
    [],
    {},
    { ...input, firstName: 1 },
    { ...input, firstName: '' },
    { ...input, firstName: 'a'.repeat(257) },
    { ...input, lastName: '%00' },
    { ...input, paymentDate: 1 },
    { ...input, paymentDate: 'x'.repeat(65_537) },
    { ...input, paymentDate: `junk ${input.paymentDate}` },
    { ...input, paymentDate: '04:52:52 Oct 32, 2026 PDT' },
    { ...input, paymentDate: '04:52:52 Feb 29, 2025 PST' },
    { ...input, paymentDate: '24:52:52 Oct 04, 2026 PDT' },
    { ...input, paymentDate: '04:60:52 Oct 04, 2026 PDT' },
    { ...input, paymentDate: '04:52:60 Oct 04, 2026 PDT' },
    { ...input, paymentDate: '04:52:52 Oct 04, 2026 UNKNOWN' },
    { ...input, paymentDate: '{"payment_date":1}' },
    { ...input, paymentDate: `{"other":"${input.paymentDate}"}` },
    { ...input, paymentDate: `["${input.paymentDate}"]` },
  ])('rejects malformed authorized command %# with 400', async (body) => {
    const awaitedResult7 = await send('/gift-card', body, { Authorization: `Bearer ${token}` });
    expect(awaitedResult7.status).toBe(400);
    expect(reads).toHaveLength(0);
    expect(records).toHaveLength(0);
  });

  it('reports malformed authorized JSON as 400 with no effects', async () => {
    const awaitedResult8 = await send('/gift-card', '{', { Authorization: `Bearer ${token}` });
    expect(awaitedResult8.status).toBe(400);
    expect(records).toHaveLength(0);
  });

  it('bounds the authorized JSON body before repository access', async () => {
    const result = await send(
      '/gift-card',
      { ...input, extra: 'x'.repeat(110_000) },
      {
        Authorization: `Bearer ${token}`,
      }
    );
    expect(result.status).toBe(413);
    expect(reads).toHaveLength(0);
    expect(records).toHaveLength(0);
  });

  it('validates direct core callers before repository access', async () => {
    await expect(handler({ ...input, paymentDate: 'bad' })).rejects.toMatchObject({
      name: 'ValidationError',
    });
    expect(reads).toHaveLength(0);
    expect(records).toHaveLength(0);
  });

  it.each([
    ['23:30:00 Dec 31, 2026 PST', 'D01012027-2', '2027-01-01T07:30:00.000Z'],
    ['23:30:00 Feb 29, 2024 UTC', 'D29022024-2', '2024-02-29T23:30:00.000Z'],
  ])(
    'uses UTC voucher days independently of the host timezone: %s',
    async (paymentDate, giftId, date) => {
      await expect(handler({ ...input, paymentDate })).resolves.toStrictEqual({ giftId });
      expect(records[0].paymentDate.toISOString()).toBe(date);
    }
  );

  it('feeds the actual verified Make voucher/document/PDF/email mappings locally', async () => {
    // Synthetic IPN and recipient only; Make's observed replace leaves all raw JSON.
    const raw = JSON.stringify({
      item_name1: 'Fixture coffret',
      mc_gross: '100.00',
      payer_email: 'voucher@example.invalid',
      payment_date: input.paymentDate,
      payment_status: 'Completed',
    });
    const values = new Map(
      Object.entries({
        '11.dateValiditeFR': '4 octobre 2027',
        '6.payer.email': 'voucher@example.invalid',
        '6.payer.firstName': 'Ga%EBtan',
        '6.payer.lastName': 'DUPONT',
        '7.id': 'local-document',
        '9.item_name1': 'Fixture coffret',
      })
    );
    const map = (text: string) =>
      text.replaceAll(/\{\{(?<key>[^}]+)\}\}/gu, (_, key) => {
        const value = values.get(key);
        if (value === undefined) {
          throw new Error(`Unrecognized fixture mapping: ${key}`);
        }
        return value;
      });
    const names = {
      firstName: map(mappings.http.body.firstName),
      lastName: map(mappings.http.body.lastName),
    };
    const decoded = await send('/make/decode-name', names);
    expect(decoded.status).toBe(200);
    const cleanNames = JSON.parse(decoded.body);
    values.set('12.data.firstName', cleanNames.firstName);
    values.set('12.data.lastName', cleanNames.lastName);
    values.set('12.data.fullName', cleanNames.fullName);
    const result = await send(
      '/gift-card',
      { ...names, paymentDate: `\n${raw}` },
      {
        Authorization: `Bearer ${token}`,
      }
    );
    expect(result.status).toBe(201);
    values.set('16.data.giftId', JSON.parse(result.body).giftId);
    expect(map(mappings.sheet.voucher)).toBe('D04102026-2');
    expect(map(mappings.document.name)).toBe('D04102026-2.Gaëtan Dupont');
    expect(map(mappings.document.requests.numero_bon_cadeau)).toBe('D04102026-2');
    expect(map(mappings.document.requests.nom_client)).toBe('Gaëtan Dupont');
    expect(map(mappings.pdf.file)).toBe('/local-document');
    expect(mappings.pdf.formatDocuments).toBe('application/pdf');
    // Local Google/mail boundary: stand-in PDF bytes only, no production rendering/delivery.
    const pdf = Buffer.from('%PDF-1.7\nfixture D04102026-2\n');
    values.set('10.data', pdf.toString('base64'));
    values.set('10.name', 'D04102026-2.Gaëtan Dupont.pdf');
    expect(map(mappings.email.to[0])).toBe('voucher@example.invalid');
    expect(map(mappings.email.giftIdToken)).toBe('D04102026-2');
    expect(map(mappings.email.attachments[0].filename)).toBe('D04102026-2.Gaëtan Dupont.pdf');
    expect(Buffer.from(map(mappings.email.attachments[0].data), 'base64')).toStrictEqual(pdf);
    expect(records[0].customerName).toBe('Gaëtan Dupont');
  });
});
