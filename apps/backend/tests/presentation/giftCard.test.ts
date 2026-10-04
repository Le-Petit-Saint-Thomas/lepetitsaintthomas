import { request, Server } from 'http';
import { AddressInfo } from 'net';
import { readFileSync } from 'fs';
import path from 'path';
import { buildApp } from '@presentation/app';
import { Dependencies } from '@presentation/container';
import { buildCreateGiftCardHandler } from '@application/giftCard/commandHandlers/createGiftCard';
import { IGiftCardRepository, ILogger } from '@application/interfaces';

// Real HTTP app and command; only external Postgres/session persistence is local.
jest.mock('connect-pg-simple', () => () => require('express-session').MemoryStore);
jest.mock('pg', () => ({ Pool: class {} }));

const originalEnv = { ...process.env };
const token = 'a'.repeat(64); // Deliberately synthetic test credential.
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
    jest.spyOn(console, 'log').mockImplementation(() => {});
    process.env = {
      ...originalEnv,
      NODE_ENV: 'test',
      GIFT_CARD_API_KEY: token,
      GOOGLE_CLIENT_ID: 'fixture-client',
      GOOGLE_CLIENT_SECRET: 'fixture-secret',
      SESSION_KEY: 'fixture-session-secret',
    };
    records = [];
    reads = [];
    const logger: ILogger = { info: () => {}, debug: () => {}, warn: () => {}, error: () => {} };
    const giftCardRepository: IGiftCardRepository = {
      getLastSequenceForDate: async ({ date }) => {
        reads.push(date);
        return (
          records.filter(
            (r) => r.paymentDate.toISOString().slice(0, 10) === date.toISOString().slice(0, 10),
          ).length + 1
        );
      },
      create: async ({ giftCard }) => {
        records.push(giftCard);
        return { id: String(records.length), giftId: giftCard.giftId };
      },
    };
    handler = buildCreateGiftCardHandler({ giftCardRepository, logger });
    const dependencies = {
      logger,
      userRepository: {},
      menuRepository: {},
      storageService: {},
      announcementRepository: {},
      booking: { commands: {}, queries: {} },
      contact: { commands: {} },
      newsletterSubscription: { commands: {} },
      giftCard: { commands: { createGiftCard: handler } },
      blockedDate: { commands: {}, queries: {} },
    } as unknown as Dependencies;
    await new Promise<void>((resolve) => {
      server = buildApp(dependencies).listen(0, '127.0.0.1', resolve);
    });
  });

  afterEach(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    process.env = { ...originalEnv };
    jest.restoreAllMocks();
  });

  function send(route: string, body: unknown = input, headers: Record<string, string> = {}) {
    return new Promise<{
      status: number;
      body: string;
      headers: import('http').IncomingHttpHeaders;
    }>((resolve, reject) => {
      const req = request(
        {
          host: '127.0.0.1',
          port: (server.address() as AddressInfo).port,
          path: route,
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Connection: 'close', ...headers },
        },
        (res) => {
          let result = '';
          res.on('data', (chunk) => {
            result += chunk.toString();
          });
          res.on('end', () =>
            resolve({ status: res.statusCode!, body: result, headers: res.headers }),
          );
        },
      );
      req.on('error', reject);
      req.setTimeout(5000, () => req.destroy(new Error('Gift-card fixture timed out')));
      req.end(typeof body === 'string' ? body : JSON.stringify(body));
    });
  }

  // Missing/mis-mounted authorization must reject before parser and repository reads/writes.
  it.each(aliases)('rejects anonymous writes before parsing on %s', async (route) => {
    expect((await send(route)).status).toBe(401);
    expect((await send(route, '{')).status).toBe(401);
    expect((await send(route, 'x'.repeat(110000))).status).toBe(401);
    expect(reads).toHaveLength(0);
    expect(records).toHaveLength(0);
  });

  it.each([
    'Bearer ' + 'b'.repeat(64),
    'Bearer short',
    'Basic ' + token,
    'Bearer ' + token + 'x',
    'Bearer ' + 'A'.repeat(64),
  ])('rejects invalid header %s before parsing', async (authorization) => {
    expect((await send('/gift-card//', '{', { Authorization: authorization })).status).toBe(401);
    expect(reads).toHaveLength(0);
    expect(records).toHaveLength(0);
  });

  it.each([undefined, '', 'short', 'A'.repeat(64), 'a'.repeat(65), 'g'.repeat(64), token + '\n'])(
    'fails closed with invalid configuration %s',
    async (key) => {
      if (key === undefined) delete process.env.GIFT_CARD_API_KEY;
      else process.env.GIFT_CARD_API_KEY = key;
      expect((await send('/GIFT-CARD//', '{', { Authorization: 'Bearer ' + token })).status).toBe(
        503,
      );
      expect(reads).toHaveLength(0);
      expect(records).toHaveLength(0);
    },
  );

  it('ignores body, query, cookie and trusted origin credentials', async () => {
    expect(
      (
        await send(
          '/gift-card?apiKey=' + token,
          { ...input, apiKey: token },
          {
            Cookie: 'GIFT_CARD_API_KEY=' + token,
            Origin: 'https://lepetitsaintthomas.com',
          },
        )
      ).status,
    ).toBe(401);
    expect(records).toHaveLength(0);
  });

  it.each(aliases)('preserves authorized 201 giftId and Latin-1 names on %s', async (route) => {
    const result = await send(route, input, { Authorization: 'Bearer ' + token });
    expect(result.status).toBe(201);
    expect(JSON.parse(result.body)).toEqual({ giftId: 'D04102026-2' });
    expect(records[0]).toEqual({
      giftId: 'D04102026-2',
      customerName: 'Gaëtan Dupont',
      paymentDate: new Date('2026-10-04T11:52:52Z'),
      dailySequence: 2,
    });
    expect(result.headers['set-cookie']).toBeUndefined();
  });

  it('accepts encoded Latin-1 names within the decoded name limit', async () => {
    const result = await send(
      '/gift-card',
      { ...input, firstName: '%C9'.repeat(100) },
      {
        Authorization: 'Bearer ' + token,
      },
    );
    expect(result.status).toBe(201);
    expect(records[0].customerName).toBe('É' + 'é'.repeat(99) + ' Dupont');
  });

  it('rejects a combined decoded customer name exceeding the database limit', async () => {
    const result = await send(
      '/gift-card',
      {
        ...input,
        firstName: '%41'.repeat(128),
        lastName: '%42'.repeat(127),
      },
      { Authorization: 'Bearer ' + token },
    );
    expect(result.status).toBe(400); // 128 + separator + 127 = 256; VARCHAR(255).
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
      { Authorization: 'Bearer ' + token },
    );
    expect(result.status).toBe(201);
    expect(records[0].customerName).toBe('A' + 'a'.repeat(126) + ' B' + 'b'.repeat(126));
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
    { ...input, paymentDate: 'x'.repeat(65537) },
    { ...input, paymentDate: 'junk ' + input.paymentDate },
    { ...input, paymentDate: '04:52:52 Oct 32, 2026 PDT' },
    { ...input, paymentDate: '04:52:52 Feb 29, 2025 PST' },
    { ...input, paymentDate: '24:52:52 Oct 04, 2026 PDT' },
    { ...input, paymentDate: '04:60:52 Oct 04, 2026 PDT' },
    { ...input, paymentDate: '04:52:60 Oct 04, 2026 PDT' },
    { ...input, paymentDate: '04:52:52 Oct 04, 2026 UNKNOWN' },
    { ...input, paymentDate: '{"payment_date":1}' },
    { ...input, paymentDate: '{"other":"' + input.paymentDate + '"}' },
    { ...input, paymentDate: '["' + input.paymentDate + '"]' },
  ])('rejects malformed authorized command %# with 400', async (body) => {
    expect((await send('/gift-card', body, { Authorization: 'Bearer ' + token })).status).toBe(400);
    expect(reads).toHaveLength(0);
    expect(records).toHaveLength(0);
  });

  it('reports malformed authorized JSON as 400 with no effects', async () => {
    expect((await send('/gift-card', '{', { Authorization: 'Bearer ' + token })).status).toBe(400);
    expect(records).toHaveLength(0);
  });

  it('bounds the authorized JSON body before repository access', async () => {
    const result = await send(
      '/gift-card',
      { ...input, extra: 'x'.repeat(110000) },
      {
        Authorization: 'Bearer ' + token,
      },
    );
    expect(result.status).toBe(413);
    expect(reads).toHaveLength(0);
    expect(records).toHaveLength(0);
  });

  it('validates direct core callers before repository access', async () => {
    await expect(handler({ ...input, paymentDate: 'bad' })).rejects.toMatchObject({
      name: 'ZodError',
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
      expect(await handler({ ...input, paymentDate })).toEqual({ giftId });
      expect(records[0].paymentDate.toISOString()).toBe(date);
    },
  );

  it('feeds the actual verified Make voucher/document/PDF/email mappings locally', async () => {
    const mappings = JSON.parse(
      readFileSync(path.join(__dirname, '../fixtures/gift-card-make-mappings.json'), 'utf8'),
    );
    // Synthetic IPN and recipient only; Make's observed replace leaves all raw JSON.
    const raw = JSON.stringify({
      payment_date: input.paymentDate,
      payment_status: 'Completed',
      payer_email: 'voucher@example.invalid',
      item_name1: 'Fixture coffret',
      mc_gross: '100.00',
    });
    const values: Record<string, string> = {
      '6.payer.firstName': 'Ga%EBtan',
      '6.payer.lastName': 'DUPONT',
      '9.item_name1': 'Fixture coffret',
      '11.dateValiditeFR': '4 octobre 2027',
      '6.payer.email': 'voucher@example.invalid',
      '7.id': 'local-document',
    };
    const map = (text: string) =>
      text.replace(/{{([^}]+)}}/g, (_, key) => {
        if (!(key in values)) throw new Error('Unrecognized fixture mapping: ' + key);
        return values[key];
      });
    const names = {
      firstName: map(mappings.http.body.firstName),
      lastName: map(mappings.http.body.lastName),
    };
    const decoded = await send('/make/decode-name', names);
    expect(decoded.status).toBe(200);
    const cleanNames = JSON.parse(decoded.body);
    values['12.data.firstName'] = cleanNames.firstName;
    values['12.data.lastName'] = cleanNames.lastName;
    values['12.data.fullName'] = cleanNames.fullName;
    const result = await send(
      '/gift-card',
      { ...names, paymentDate: '\n' + raw },
      {
        Authorization: 'Bearer ' + token,
      },
    );
    expect(result.status).toBe(201);
    values['16.data.giftId'] = JSON.parse(result.body).giftId;
    expect(map(mappings.sheet.voucher)).toBe('D04102026-2');
    expect(map(mappings.document.name)).toBe('D04102026-2.Gaëtan Dupont');
    expect(map(mappings.document.requests.numero_bon_cadeau)).toBe('D04102026-2');
    expect(map(mappings.document.requests.nom_client)).toBe('Gaëtan Dupont');
    expect(map(mappings.pdf.file)).toBe('/local-document');
    expect(mappings.pdf.formatDocuments).toBe('application/pdf');
    // Local Google/mail boundary: stand-in PDF bytes only, no production rendering/delivery.
    const pdf = Buffer.from('%PDF-1.7\nfixture D04102026-2\n');
    values['10.data'] = pdf.toString('base64');
    values['10.name'] = 'D04102026-2.Gaëtan Dupont.pdf';
    expect(map(mappings.email.to[0])).toBe('voucher@example.invalid');
    expect(map(mappings.email.giftIdToken)).toBe('D04102026-2');
    expect(map(mappings.email.attachments[0].filename)).toBe('D04102026-2.Gaëtan Dupont.pdf');
    expect(Buffer.from(map(mappings.email.attachments[0].data), 'base64')).toEqual(pdf);
    expect(records[0].customerName).toBe('Gaëtan Dupont');
  });
});
