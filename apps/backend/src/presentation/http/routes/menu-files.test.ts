import { once } from 'node:events';
import type { OutgoingHttpHeaders, Server } from 'node:http';
import { request } from 'node:http';
import { Readable } from 'node:stream';

import type { ILogger } from '@application/interfaces/i-logger';
import { GetObjectCommand, HeadObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { buildStorageService } from '@infrastructure/storage/s3';
import { buildApp } from '@presentation/app';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { buildTestDependencies } from '../../../test-support/dependencies';
import {
  sendHttpRequest,
  serverPort,
  startHttpServer,
  stopHttpServer,
} from '../../../test-support/http';

interface AbortOptions {
  abortSignal: AbortSignal;
}

const isAbortOptions = (value: unknown): value is AbortOptions =>
  value !== null &&
  typeof value === 'object' &&
  'abortSignal' in value &&
  value.abortSignal instanceof AbortSignal;

const originalEnv = { ...process.env };
const pdf = Buffer.from('%PDF-1.7\nfixture\n');

describe('public menu PDFs (real application HTTP)', () => {
  let server: Server;
  let commands: (GetObjectCommand | HeadObjectCommand)[];

  beforeEach(async () => {
    vi.spyOn(console, 'log').mockReturnValue();
    process.env = {
      ...originalEnv,
      GOOGLE_CLIENT_ID: 'test-client',
      GOOGLE_CLIENT_SECRET: 'test-secret',
      NODE_ENV: 'test',
      SESSION_KEY: 'test-session',
      STORAGE_ACCESS_KEY_ID: 'test-access',
      STORAGE_BUCKET: 'lpst-menus',
      STORAGE_ENDPOINT: 'https://test-account.eu.r2.cloudflarestorage.com',
      STORAGE_PUBLIC_BASE_URL: 'https://assets.lepetitsaintthomas.com',
      STORAGE_REGION: 'auto',
      STORAGE_SECRET_ACCESS_KEY: 'test-secret',
    };
    commands = [];
    // Only the remote storage transport is replaced; real SDK configuration,
    // commands, router registration, streaming and middleware remain in use.
    vi.spyOn(S3Client.prototype, 'send').mockImplementation((command) => {
      if (!(command instanceof GetObjectCommand || command instanceof HeadObjectCommand)) {
        throw new Error('The public route must never mutate storage');
      }
      commands.push(command);
      if (command.input.Bucket !== 'lpst-menus' || !command.input.Key?.startsWith('menus/')) {
        throw Object.assign(new Error('NoSuchKey'), { $metadata: { httpStatusCode: 404 } });
      }
      const metadata = {
        $metadata: { httpStatusCode: 200 },
        ContentLength: 17,
        ContentType: 'application/pdf',
        ETag: '"pdf-etag"',
        LastModified: new Date('2026-10-01T12:00:00Z'),
      };
      const body =
        command instanceof GetObjectCommand
          ? Readable.from([command.input.Range === 'bytes=0-3' ? pdf.subarray(0, 4) : pdf])
          : undefined;
      const ranged = command instanceof GetObjectCommand && command.input.Range === 'bytes=0-3';
      const result = {
        ...metadata,
        Body: body,
        ...(ranged && {
          $metadata: { httpStatusCode: 206 },
          ContentLength: 4,
          ContentRange: 'bytes 0-3/17',
        }),
      };
      // SAFETY: both command kinds are checked above and each literal response
      // supplies that command's metadata/body contract. Production awaits the
      // Promise overload; Vitest infers the final callback overload's return.
      return Promise.resolve(result) as never;
    });
    const dependencies = buildTestDependencies({
      logger: {
        debug: vi.fn<ILogger['debug']>(),
        error: vi.fn<ILogger['error']>(),
        info: vi.fn<ILogger['info']>(),
        warn: vi.fn<ILogger['warn']>(),
      },
      storageService: buildStorageService(),
    });
    const app = buildApp(dependencies);
    server = await startHttpServer(app);
  });

  afterEach(async () => {
    await stopHttpServer(server);
    vi.restoreAllMocks();
    process.env = { ...originalEnv };
  });

  const send = (
    path = '/menu/files/menus/menu.pdf',
    method = 'GET',
    headers: OutgoingHttpHeaders = {}
  ) => sendHttpRequest(server, { headers, method, path, timeout: 2000 });

  it('streams a public PDF without authentication or a session cookie', async () => {
    const result = await send();
    expect(result.status).toBe(200);
    expect(result.body).toStrictEqual(pdf);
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
    const result = await send(undefined, 'GET', { 'If-Range': '"older-pdf"', Range: 'bytes=0-3' });
    expect(result.status).toBe(200);
    expect(result.body).toStrictEqual(pdf);
    expect(commands[0].input.Range).toBeUndefined();
  });

  it.each(['bytes=0-3,5-6', 'items=0-3', 'bytes=-', 'bytes=4-3', 'bytes=9007199254740993-'])(
    'rejects unsupported or malformed range %s before storage access',
    async (range) => {
      const awaitedResult1 = await send(undefined, 'GET', { Range: range });
      expect(awaitedResult1.status).toBe(416);
      expect(commands).toHaveLength(0);
    }
  );

  it.each([
    [404, 404],
    [416, 416],
    [403, 502],
    [503, 502],
  ])(
    'maps upstream status %s to public status %s without exposing diagnostics',
    async (upstream, expected) => {
      vi.mocked(S3Client.prototype.send).mockImplementationOnce(() => {
        throw Object.assign(new Error('Private endpoint and credential diagnostic'), {
          $metadata: { httpStatusCode: upstream },
        });
      });
      const result = await send();
      expect(result.status).toBe(expected);
      expect(result.body.toString()).not.toContain('private endpoint');
      expect(result.body.toString()).not.toContain('credential');
    }
  );

  it('hEAD returns metadata without downloading a body or applying a GET range', async () => {
    const result = await send(undefined, 'HEAD', { Range: 'bytes=0-3' });
    expect(result.status).toBe(200);
    expect(result.body).toHaveLength(0);
    expect(result.headers['content-length']).toBe('17');
    expect(commands).toHaveLength(1);
    expect(commands[0]).toBeInstanceOf(HeadObjectCommand);
  });

  it.each(['GET', 'HEAD'])(
    '%s honors a matching PDF cache validator without a body',
    async (method) => {
      const result = await send(undefined, method, { 'If-None-Match': '"pdf-etag"' });
      expect(result.status).toBe(304);
      expect(result.body).toHaveLength(0);
      expect(result.headers.etag).toBe('"pdf-etag"');
    }
  );

  it('cancels a pending storage read when the HTTP client disconnects', async () => {
    const transport = new EventTarget();
    const started = once(transport, 'started');
    const cancelled = once(transport, 'cancelled', { signal: AbortSignal.timeout(1000) });

    const readUntilReleased = async (): Promise<never> => {
      await once(transport, 'release');
      throw new Error('Test transport closed');
    };
    vi.mocked(S3Client.prototype.send).mockImplementationOnce((_command, options) => {
      if (!isAbortOptions(options)) {
        throw new Error('Storage read requires a client abort signal');
      }
      const read = readUntilReleased();
      options.abortSignal.addEventListener(
        'abort',
        () => {
          transport.dispatchEvent(new Event('cancelled'));
          transport.dispatchEvent(new Event('release'));
        },
        { once: true }
      );
      transport.dispatchEvent(new Event('started'));
      // SAFETY: the production adapter awaits the Promise overload and this fake
      // rejects only after the registered abort/cleanup event. Vitest selects the
      // final callback overload of S3Client.send when inferring mock returns.
      return read as never;
    });
    const req = request({
      host: '127.0.0.1',
      path: '/menu/files/menus/menu.pdf',
      port: serverPort(server),
    });
    req.on('error', () => {});
    req.end();
    await started;
    req.destroy();
    let result;
    try {
      result = await cancelled;
    } finally {
      transport.dispatchEvent(new Event('release'));
    }
    expect(result).toHaveLength(1);
    expect(result[0].type).toBe('cancelled');
  });

  it('decodes the object key exactly once', async () => {
    const awaitedResult2 = await send('/menu/files/menus/menu%20%C3%A9t%C3%A9%2520.pdf');
    expect(awaitedResult2.status).toBe(200);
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
    const awaitedResult3 = await send(path);
    expect(awaitedResult3.status).toBe(404);
    expect(commands).toHaveLength(0);
  });

  it.each(['POST', 'PUT', 'PATCH', 'DELETE'])(
    '%s cannot mutate the public file route',
    async (method) => {
      const awaitedResult4 = await send(undefined, method);
      expect(awaitedResult4.status).toBe(405);
      expect(commands).toHaveLength(0);
    }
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
      'Access-Control-Request-Headers': 'Range,If-None-Match',
      'Access-Control-Request-Method': 'GET',
      Origin: 'https://lepetitsaintthomas.com',
    });
    expect(result.status).toBe(204);
    expect(result.headers['access-control-allow-methods']).toBe('GET,HEAD');
    expect(String(result.headers['access-control-allow-headers']).toLowerCase()).toContain('range');
    expect(String(result.headers['access-control-allow-headers']).toLowerCase()).toContain(
      'if-none-match'
    );
    expect(commands).toHaveLength(0);
  });
});
