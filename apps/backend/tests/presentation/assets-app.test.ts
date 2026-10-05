import type { OutgoingHttpHeaders, Server } from 'node:http';
import { Readable } from 'node:stream';

import { GetObjectCommand, HeadObjectCommand, S3Client } from '@aws-sdk/client-s3';
import type { configurePassport } from '@infrastructure/auth/passport';
import type { buildMailSender } from '@infrastructure/mail/index';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { buildAssetsApp } from '@presentation/assets-app';
import type { buildContainer } from '@presentation/container';

import { sendHttpRequest, startHttpServer, stopHttpServer } from '../helpers/http';

interface ContainerModule {
  buildContainer: typeof buildContainer;
}
interface AuthModule {
  configurePassport: typeof configurePassport;
}
interface MailModule {
  buildMailSender: typeof buildMailSender;
}

// A rollback asset process must not initialize the frozen DB, OAuth or mail.
jest.mock<ContainerModule>('@presentation/container', () => {
  throw new Error('Asset-only startup loaded the application container');
});
jest.mock<AuthModule>('@infrastructure/auth/passport', () => {
  throw new Error('Asset-only startup loaded OAuth');
});
jest.mock<MailModule>('@infrastructure/mail/index', () => {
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
      STORAGE_ACCESS_KEY_ID: 'test-access',
      STORAGE_BUCKET: 'lpst-menus',
      STORAGE_ENDPOINT: 'https://test-account.eu.r2.cloudflarestorage.com',
      STORAGE_PUBLIC_BASE_URL: 'https://assets.lepetitsaintthomas.com',
      STORAGE_REGION: 'auto',
      STORAGE_SECRET_ACCESS_KEY: 'test-secret',
    };
    commands = [];
    jest.spyOn(S3Client.prototype, 'send').mockImplementation((command) => {
      if (!(command instanceof GetObjectCommand || command instanceof HeadObjectCommand)) {
        throw new Error('Asset-only process must never mutate storage');
      }
      commands.push(command);
      const range = command instanceof GetObjectCommand && command.input.Range === 'bytes=0-3';
      // SAFETY: only checked GET/HEAD commands reach this fake. Their response
      // metadata is fixed and GET bodies are real Readable streams. Production
      // awaits the Promise overload, while Jest infers the callback overload.
      return Promise.resolve({
        $metadata: { httpStatusCode: range ? 206 : 200 },
        ContentLength: range ? 4 : pdf.length,
        ETag: '"rollback-pdf"',
        ...(range && { ContentRange: `bytes 0-3/${pdf.length}` }),
        ...(command instanceof GetObjectCommand && {
          Body: Readable.from([range ? pdf.subarray(0, 4) : pdf]),
        }),
      }) as never;
    });
    server = await startHttpServer(buildAssetsApp());
  });

  afterEach(async () => {
    if (server) {
      await stopHttpServer(server);
    }
    jest.restoreAllMocks();
    process.env = { ...originalEnv };
  });

  const send = (path: string, method = 'GET', headers: OutgoingHttpHeaders = {}) =>
    sendHttpRequest(server, { headers, method, path, timeout: 2000 });

  it('starts and reads PDFs with no DB, OAuth, session or SMTP configuration', async () => {
    const result = await send('/menu/files/menus/menu.pdf');
    expect(result.status).toBe(200);
    expect(result.body).toStrictEqual(pdf);
    expect(result.headers['set-cookie']).toBeUndefined();
    expect(commands[0].input).toMatchObject({ Bucket: 'lpst-menus', Key: 'menus/menu.pdf' });
  });

  it('keeps HEAD, Range and credential-free CORS while the writer stays unavailable', async () => {
    const head = await send('/menu/files/menus/menu.pdf', 'HEAD');
    expect(head.status).toBe(200);
    expect(head.body).toHaveLength(0);
    expect(commands[0]).toBeInstanceOf(HeadObjectCommand);
    const range = await send('/menu/files/menus/menu.pdf', 'GET', {
      Origin: 'https://lepetitsaintthomas.com',
      Range: 'bytes=0-3',
    });
    expect(range.status).toBe(206);
    expect(range.body.toString()).toBe('%PDF');
    expect(range.headers['content-range']).toBe(`bytes 0-3/${pdf.length}`);
    expect(range.headers['access-control-allow-origin']).toBe('https://lepetitsaintthomas.com');
    expect(range.headers['access-control-allow-credentials']).toBeUndefined();
  });

  it.each(['POST', 'PUT', 'PATCH', 'DELETE'])('%s rejects PDF mutations', async (method) => {
    const awaitedResult1 = await send('/menu/files/menus/menu.pdf', method);
    expect(awaitedResult1.status).toBe(405);
    expect(commands).toHaveLength(0);
  });

  it.each(['/booking', '/auth/google', '/menu', '/newsletter-subscription'])(
    'keeps application path %s in maintenance for reads and writes',
    async (path) => {
      const awaitedResult2 = await send(path);
      expect(awaitedResult2.status).toBe(503);
      const awaitedResult3 = await send(path, 'POST');
      expect(awaitedResult3.status).toBe(503);
      expect(commands).toHaveLength(0);
    }
  );

  it('reports asset-only liveness and answers a Range preflight without DB/storage access', async () => {
    const health = await send('/health');
    expect(health.status).toBe(200);
    expect(JSON.parse(health.body.toString())).toStrictEqual({ mode: 'assets-only', status: 'ok' });
    const options = await send('/menu/files/menus/menu.pdf', 'OPTIONS', {
      'Access-Control-Request-Headers': 'Range',
      'Access-Control-Request-Method': 'GET',
      Origin: 'https://lepetitsaintthomas.com',
    });
    expect(options.status).toBe(204);
    expect(options.headers['access-control-allow-methods']).toBe('GET,HEAD');
    expect(commands).toHaveLength(0);
  });
});
