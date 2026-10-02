import { GetObjectCommand, HeadObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { request, Server } from 'http';
import { AddressInfo } from 'net';
import { Readable } from 'stream';
import { buildAssetsApp } from '@presentation/assetsApp';

// A rollback asset process must not initialize the frozen DB, OAuth or mail.
jest.mock('@presentation/container', () => {
  throw new Error('Asset-only startup loaded the application container');
});
jest.mock('@infrastructure/auth', () => {
  throw new Error('Asset-only startup loaded OAuth');
});
jest.mock('@infrastructure/mail', () => {
  throw new Error('Asset-only startup loaded SMTP');
});

const originalEnv = { ...process.env };
const pdf = Buffer.from('%PDF-1.7\nrollback\n');

describe('rollback assets with the application writer unavailable', () => {
  let server: Server;
  let commands: (GetObjectCommand | HeadObjectCommand)[];

  beforeEach(async () => {
    process.env = {
      NODE_ENV: 'test',
      STORAGE_ENDPOINT: 'https://test-account.eu.r2.cloudflarestorage.com',
      STORAGE_REGION: 'auto',
      STORAGE_BUCKET: 'lpst-menus',
      STORAGE_ACCESS_KEY_ID: 'test-access',
      STORAGE_SECRET_ACCESS_KEY: 'test-secret',
      STORAGE_PUBLIC_BASE_URL: 'https://assets.lepetitsaintthomas.com',
    };
    commands = [];
    jest.spyOn(S3Client.prototype, 'send').mockImplementation((command: unknown) => {
      if (!(command instanceof GetObjectCommand || command instanceof HeadObjectCommand)) {
        throw new Error('Asset-only process must never mutate storage');
      }
      commands.push(command);
      const range = command instanceof GetObjectCommand && command.input.Range === 'bytes=0-3';
      return Promise.resolve({
        ContentLength: range ? 4 : pdf.length,
        ETag: '"rollback-pdf"',
        ...(range && { ContentRange: `bytes 0-3/${pdf.length}` }),
        ...(command instanceof GetObjectCommand && {
          Body: Readable.from([range ? pdf.subarray(0, 4) : pdf]),
        }),
      }) as never;
    });
    await new Promise<void>((resolve) => {
      server = buildAssetsApp().listen(0, '127.0.0.1', resolve);
    });
  });

  afterEach(async () => {
    if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
    jest.restoreAllMocks();
    process.env = { ...originalEnv };
  });

  const send = (path: string, method = 'GET', headers: Record<string, string> = {}) =>
    new Promise<{ status: number; headers: Record<string, any>; body: Buffer }>((resolve, reject) => {
      const req = request({ host: '127.0.0.1', port: (server.address() as AddressInfo).port,
        path, method, headers: { ...headers, Connection: 'close' } }, (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => resolve({ status: res.statusCode!, headers: res.headers,
          body: Buffer.concat(chunks) }));
      });
      req.on('error', reject);
      req.setTimeout(2000, () => req.destroy(new Error('Asset-only request timed out')));
      req.end();
    });

  it('starts and reads PDFs with no DB, OAuth, session or SMTP configuration', async () => {
    const result = await send('/menu/files/menus/menu.pdf');
    expect(result.status).toBe(200);
    expect(result.body).toEqual(pdf);
    expect(result.headers['set-cookie']).toBeUndefined();
    expect(commands[0].input).toMatchObject({ Bucket: 'lpst-menus', Key: 'menus/menu.pdf' });
  });

  it('keeps HEAD, Range and credential-free CORS while the writer stays unavailable', async () => {
    const head = await send('/menu/files/menus/menu.pdf', 'HEAD');
    expect(head.status).toBe(200);
    expect(head.body.length).toBe(0);
    expect(commands[0]).toBeInstanceOf(HeadObjectCommand);
    const range = await send('/menu/files/menus/menu.pdf', 'GET', {
      Range: 'bytes=0-3', Origin: 'https://lepetitsaintthomas.com',
    });
    expect(range.status).toBe(206);
    expect(range.body.toString()).toBe('%PDF');
    expect(range.headers['content-range']).toBe(`bytes 0-3/${pdf.length}`);
    expect(range.headers['access-control-allow-origin']).toBe('https://lepetitsaintthomas.com');
    expect(range.headers['access-control-allow-credentials']).toBeUndefined();
  });

  it.each(['POST', 'PUT', 'PATCH', 'DELETE'])('%s rejects PDF mutations', async (method) => {
    expect((await send('/menu/files/menus/menu.pdf', method)).status).toBe(405);
    expect(commands).toHaveLength(0);
  });

  it.each(['/booking', '/auth/google', '/menu', '/newsletter-subscription'])(
    'keeps application path %s in maintenance for reads and writes', async (path) => {
      expect((await send(path)).status).toBe(503);
      expect((await send(path, 'POST')).status).toBe(503);
      expect(commands).toHaveLength(0);
    },
  );

  it('reports asset-only liveness and answers a Range preflight without DB/storage access', async () => {
    const health = await send('/health');
    expect(health.status).toBe(200);
    expect(JSON.parse(health.body.toString())).toEqual({ status: 'ok', mode: 'assets-only' });
    const options = await send('/menu/files/menus/menu.pdf', 'OPTIONS', {
      Origin: 'https://lepetitsaintthomas.com', 'Access-Control-Request-Method': 'GET',
      'Access-Control-Request-Headers': 'Range',
    });
    expect(options.status).toBe(204);
    expect(options.headers['access-control-allow-methods']).toBe('GET,HEAD');
    expect(commands).toHaveLength(0);
  });
});
