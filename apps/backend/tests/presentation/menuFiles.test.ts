import { GetObjectCommand, HeadObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { request, Server } from 'http';
import { AddressInfo } from 'net';
import { Readable } from 'stream';
import { buildStorageService } from '@infrastructure/storage/s3';
import { buildApp } from '@presentation/app';
import { Dependencies } from '@presentation/container';

const originalEnv = { ...process.env };
const pdf = Buffer.from('%PDF-1.7\nfixture\n');

describe('public menu PDFs (real application HTTP)', () => {
  let server: Server;
  let commands: (GetObjectCommand | HeadObjectCommand)[];

  beforeEach(async () => {
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    process.env = {
      ...originalEnv,
      NODE_ENV: 'test',
      GOOGLE_CLIENT_ID: 'test-client',
      GOOGLE_CLIENT_SECRET: 'test-secret',
      SESSION_KEY: 'test-session',
      STORAGE_ENDPOINT: 'https://test-account.eu.r2.cloudflarestorage.com',
      STORAGE_REGION: 'auto',
      STORAGE_BUCKET: 'lpst-menus',
      STORAGE_ACCESS_KEY_ID: 'test-access',
      STORAGE_SECRET_ACCESS_KEY: 'test-secret',
      STORAGE_PUBLIC_BASE_URL: 'https://assets.lepetitsaintthomas.com',
    };
    commands = [];
    // Only the remote storage transport is replaced; real SDK configuration,
    // commands, router registration, streaming and middleware remain in use.
    jest.spyOn(S3Client.prototype, 'send').mockImplementation((command: unknown) => {
      if (!(command instanceof GetObjectCommand || command instanceof HeadObjectCommand)) {
        throw new Error('The public route must never mutate storage');
      }
      commands.push(command);
      if (command.input.Bucket !== 'lpst-menus' || !command.input.Key?.startsWith('menus/')) {
        return Promise.reject({ name: 'NoSuchKey', $metadata: { httpStatusCode: 404 } }) as never;
      }
      const metadata = {
        ContentType: 'application/pdf',
        ContentLength: 17,
        ETag: '"pdf-etag"',
        LastModified: new Date('2026-10-01T12:00:00Z'),
        $metadata: { httpStatusCode: 200 },
      };
      if (command instanceof HeadObjectCommand) return Promise.resolve(metadata) as never;
      if (command.input.Range === 'bytes=0-3') {
        return Promise.resolve({
          ...metadata,
          Body: Readable.from([pdf.subarray(0, 4)]),
          ContentLength: 4,
          ContentRange: 'bytes 0-3/17',
          $metadata: { httpStatusCode: 206 },
        }) as never;
      }
      return Promise.resolve({ ...metadata, Body: Readable.from([pdf]) }) as never;
    });
    const dependencies = {
      storageService: buildStorageService(),
      userRepository: {},
      logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
    } as unknown as Dependencies;
    const app = buildApp(dependencies);
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', resolve);
    });
  });

  afterEach(async () => {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
    jest.restoreAllMocks();
    process.env = { ...originalEnv };
  });

  const send = (
    path = '/menu/files/menus/menu.pdf',
    method = 'GET',
    headers: Record<string, string> = {},
  ) =>
    new Promise<{ status: number; headers: Record<string, any>; body: Buffer }>(
      (resolve, reject) => {
        const req = request(
          {
            host: '127.0.0.1',
            port: (server.address() as AddressInfo).port,
            path,
            method,
            headers: { ...headers, Connection: 'close' },
          },
          (res) => {
            const chunks: Buffer[] = [];
            res.on('data', (chunk) => chunks.push(chunk));
            res.on('end', () =>
              resolve({
                status: res.statusCode!,
                headers: res.headers,
                body: Buffer.concat(chunks),
              }),
            );
          },
        );
        req.on('error', reject);
        req.setTimeout(2000, () => req.destroy(new Error('PDF request timed out')));
        req.end();
      },
    );

  it('streams a public PDF without authentication or a session cookie', async () => {
    const result = await send();
    expect(result.status).toBe(200);
    expect(result.body).toEqual(pdf);
    expect(result.headers['content-type']).toBe('application/pdf');
    expect(result.headers['content-length']).toBe('17');
    expect(result.headers['accept-ranges']).toBe('bytes');
    expect(result.headers.etag).toBe('"pdf-etag"');
    expect(result.headers['set-cookie']).toBeUndefined();
  });

  it('serves a byte range with the original total length', async () => {
    const result = await send(undefined, 'GET', { Range: 'bytes=0-3' });
    expect(result.status).toBe(206);
    expect(result.body.toString()).toBe('%PDF');
    expect(result.headers['content-range']).toBe('bytes 0-3/17');
    expect(result.headers['content-length']).toBe('4');
  });

  it('sends a full representation when an If-Range validator cannot be verified', async () => {
    const result = await send(undefined, 'GET', { Range: 'bytes=0-3', 'If-Range': '"older-pdf"' });
    expect(result.status).toBe(200);
    expect(result.body).toEqual(pdf);
    expect(commands[0].input.Range).toBeUndefined();
  });

  it.each(['bytes=0-3,5-6', 'items=0-3', 'bytes=-', 'bytes=4-3', 'bytes=9007199254740993-'])(
    'rejects unsupported or malformed range %s before storage access',
    async (range) => {
      expect((await send(undefined, 'GET', { Range: range })).status).toBe(416);
      expect(commands).toHaveLength(0);
    },
  );

  it.each([
    [404, 404],
    [416, 416],
    [403, 502],
    [503, 502],
  ])(
    'maps upstream status %s to public status %s without exposing diagnostics',
    async (upstream, expected) => {
      jest.mocked(S3Client.prototype.send).mockRejectedValueOnce({
        message: 'private endpoint and credential diagnostic',
        $metadata: { httpStatusCode: upstream },
      } as never);
      const result = await send();
      expect(result.status).toBe(expected);
      expect(result.body.toString()).not.toContain('private endpoint');
      expect(result.body.toString()).not.toContain('credential');
    },
  );

  it('HEAD returns metadata without downloading a body or applying a GET range', async () => {
    const result = await send(undefined, 'HEAD', { Range: 'bytes=0-3' });
    expect(result.status).toBe(200);
    expect(result.body.length).toBe(0);
    expect(result.headers['content-length']).toBe('17');
    expect(commands).toHaveLength(1);
    expect(commands[0]).toBeInstanceOf(HeadObjectCommand);
  });

  it.each(['GET', 'HEAD'])(
    '%s honors a matching PDF cache validator without a body',
    async (method) => {
      const result = await send(undefined, method, { 'If-None-Match': '"pdf-etag"' });
      expect(result.status).toBe(304);
      expect(result.body.length).toBe(0);
      expect(result.headers.etag).toBe('"pdf-etag"');
    },
  );

  it('cancels a pending storage read when the HTTP client disconnects', async () => {
    let began!: () => void;
    const started = new Promise<void>((resolve) => {
      began = resolve;
    });
    let cancel!: (aborted: boolean) => void;
    const cancelled = new Promise<boolean>((resolve) => {
      cancel = resolve;
    });
    let release!: () => void;
    jest
      .mocked(S3Client.prototype.send)
      .mockImplementationOnce((_command: unknown, options: unknown) => {
        const signal = (options as { abortSignal?: AbortSignal })?.abortSignal;
        return new Promise((_resolve, reject) => {
          release = () => reject(new Error('test transport closed'));
          signal?.addEventListener(
            'abort',
            () => {
              cancel(true);
              release();
            },
            { once: true },
          );
          began();
        }) as never;
      });
    const req = request({
      host: '127.0.0.1',
      port: (server.address() as AddressInfo).port,
      path: '/menu/files/menus/menu.pdf',
    });
    req.on('error', () => undefined);
    req.end();
    await started;
    req.destroy();
    const timeout = setTimeout(() => cancel(false), 1000);
    try {
      expect(await cancelled).toBe(true);
    } finally {
      clearTimeout(timeout);
      release();
    }
  });

  it('decodes the object key exactly once', async () => {
    expect((await send('/menu/files/menus/menu%20%C3%A9t%C3%A9%2520.pdf')).status).toBe(200);
    expect(commands[0].input).toMatchObject({ Bucket: 'lpst-menus', Key: 'menus/menu été%20.pdf' });
  });

  it.each([
    '/menu/files/backups/database.dump.age',
    '/menu/files/menus/../database.pdf',
    '/menu/files/menus/%2e%2e/database.pdf',
    '/menu/files/menus/bad%5Cname.pdf',
    '/menu/files/menus/bad%00name.pdf',
    '/menu/files/menus/not-a-pdf.txt',
    '/menu/files/menus/bad%zz.pdf',
    '/menu/files/menus/bad%FF.pdf',
  ])('never exposes private or unsafe path %s', async (path) => {
    expect((await send(path)).status).toBe(404);
    expect(commands).toHaveLength(0);
  });

  it.each(['POST', 'PUT', 'PATCH', 'DELETE'])(
    '%s cannot mutate the public file route',
    async (method) => {
      expect((await send(undefined, method)).status).toBe(405);
      expect(commands).toHaveLength(0);
    },
  );

  it.each([
    'https://lepetitsaintthomas.com',
    'https://admin.lepetitsaintthomas.com',
    'https://leclosdupetitsaintthomas.com',
  ])('exposes PDF range metadata to %s without credentialed CORS', async (origin) => {
    const result = await send(undefined, 'GET', { Origin: origin });
    expect(result.status).toBe(200);
    expect(result.headers['access-control-allow-origin']).toBe(origin);
    expect(result.headers['access-control-expose-headers']).toContain('Content-Range');
    expect(result.headers['access-control-allow-credentials']).toBeUndefined();
    expect(result.headers.vary).toContain('Origin');
  });

  it('does not grant PDF CORS access to an unrelated origin', async () => {
    const result = await send(undefined, 'GET', { Origin: 'https://unrelated.example' });
    expect(result.status).toBe(200);
    expect(result.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('handles a PDF range preflight without storage access', async () => {
    const result = await send(undefined, 'OPTIONS', {
      Origin: 'https://lepetitsaintthomas.com',
      'Access-Control-Request-Method': 'GET',
      'Access-Control-Request-Headers': 'Range,If-None-Match',
    });
    expect(result.status).toBe(204);
    expect(result.headers['access-control-allow-methods']).toBe('GET,HEAD');
    expect(result.headers['access-control-allow-headers'].toLowerCase()).toContain('range');
    expect(result.headers['access-control-allow-headers'].toLowerCase()).toContain('if-none-match');
    expect(commands).toHaveLength(0);
  });
});
