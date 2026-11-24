import type { Server } from 'node:http';

import type { ILogger } from '@application/interfaces/i-logger';
import type { IMenuRepository } from '@application/interfaces/i-menu-repository';
import type { IStorageService } from '@application/interfaces/i-storage-service';
import type { Menu as MenuEntity } from '@domain/entities/menu';
import { Menu } from '@presentation/http/routes/menu';
import type { ErrorRequestHandler } from 'express';
import express, { Router } from 'express';
import passport from 'passport';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mocked } from 'vitest';

import { buildTestDependencies } from '../../../test-support/dependencies';
import { sendHttpRequest, startHttpServer, stopHttpServer } from '../../../test-support/http';

const errors: ErrorRequestHandler = (error, _req, res, _next) => {
  res.status(400).json({ error: error.message });
};

const multipart = (contentType = 'application/pdf', buffer = Buffer.from('%PDF-test')) =>
  Buffer.concat([
    Buffer.from(
      `--menu-test\r\nContent-Disposition: form-data; name="pdf"; filename="menu.pdf"\r\nContent-Type: ${contentType}\r\n\r\n`
    ),
    buffer,
    Buffer.from('\r\n--menu-test--\r\n'),
  ]);

const testAdmin: Express.User = {
  createdAt: new Date('2026-01-01'),
  displayName: 'Fixture Admin',
  email: 'admin@example.invalid',
  firstName: 'Fixture',
  googleId: 'fixture-google-id',
  id: 'fixture-user-id',
  lastName: 'Admin',
  picture: null,
  updatedAt: new Date('2026-01-01'),
};

const originalEnv = { ...process.env };
const oldMenu: MenuEntity = {
  createdAt: new Date('2026-01-01'),
  id: 'menu-id',
  isActive: true,
  name: 'Menu',
  pdfUrl: 'https://assets.lepetitsaintthomas.com/menus/menu%20%C3%A9t%C3%A9%2520.pdf',
  type: 'menu',
  updatedAt: new Date('2026-01-01'),
};

describe('menu storage routes (real HTTP and multipart)', () => {
  let server: Server;
  let repository: Mocked<IMenuRepository>;
  let storage: Mocked<IStorageService>;

  beforeEach(async () => {
    process.env = {
      ...originalEnv,
      STORAGE_BUCKET: 'lpst-menus',
      STORAGE_PUBLIC_BASE_URL: 'https://assets.lepetitsaintthomas.com/',
    };
    delete process.env.AWS_S3_BUCKET;
    repository = {
      create: vi.fn<IMenuRepository['create']>(),
      delete: vi.fn<IMenuRepository['delete']>(() => Promise.resolve()),
      findAll: vi.fn<IMenuRepository['findAll']>(),
      findById: vi.fn<IMenuRepository['findById']>(),
      findByType: vi.fn<IMenuRepository['findByType']>().mockResolvedValue(oldMenu),
      update: vi
        .fn<IMenuRepository['update']>()
        .mockResolvedValue({ ...oldMenu, pdfUrl: 'https://assets.lepetitsaintthomas.com/new.pdf' }),
    };
    storage = {
      deleteFile: vi.fn<IStorageService['deleteFile']>(() => Promise.resolve()),
      getFile: vi.fn<IStorageService['getFile']>(),
      getSignedUrl: vi.fn<IStorageService['getSignedUrl']>(),
      uploadFile: vi
        .fn<IStorageService['uploadFile']>()
        .mockResolvedValue('https://assets.lepetitsaintthomas.com/new.pdf'),
    };
    const app = express();
    app.use(passport.initialize());
    app.use((req, _res, next) => {
      if (req.headers.authorization === 'Bearer test-admin') {
        req.user = testAdmin;
      }
      next();
    });
    const dependencies = buildTestDependencies({
      logger: {
        debug: vi.fn<ILogger['debug']>(),
        error: vi.fn<ILogger['error']>(),
        info: vi.fn<ILogger['info']>(),
        warn: vi.fn<ILogger['warn']>(),
      },
      menuRepository: repository,
      storageService: storage,
    });
    app.use('/menus', Menu({ dependencies, router: Router() }));

    app.use(errors);
    server = await startHttpServer(app);
  });

  afterEach(async () => {
    await stopHttpServer(server);
    process.env = { ...originalEnv };
  });

  const send = async (method: string, body?: Buffer, authenticated = true) => {
    const headers = {
      'Content-Type': 'multipart/form-data; boundary=menu-test',
      ...(authenticated && { Authorization: 'Bearer test-admin' }),
      ...(body && { 'Content-Length': body.length }),
    };
    const response = await sendHttpRequest(server, { body, headers, method, path: '/menus/menu' });
    return { json: JSON.parse(response.body.toString()), status: response.status };
  };

  it('replacement upload removes the old R2 object with its key decoded once', async () => {
    const response = await send('PUT', multipart());
    expect(response.status).toBe(200);
    expect(storage.deleteFile).toHaveBeenCalledWith('menus/menu été%20.pdf');
    expect(storage.uploadFile).toHaveBeenCalledWith(
      expect.stringMatching(/^menus\/menu\/\d+\.pdf$/u),
      Buffer.from('%PDF-test'),
      'application/pdf'
    );
    expect(repository.update).toHaveBeenCalledWith('menu-id', {
      pdfUrl: 'https://assets.lepetitsaintthomas.com/new.pdf',
    });
  });

  it('menu deletion removes the R2 object and its database record', async () => {
    const awaitedResult1 = await send('DELETE');
    expect(awaitedResult1.json).toStrictEqual({ success: true });
    expect(storage.deleteFile).toHaveBeenCalledWith('menus/menu été%20.pdf');
    expect(repository.delete).toHaveBeenCalledWith('menu-id');
  });

  it.each(['PUT', 'DELETE'])(
    '%s supports legacy S3 URLs during the R2 transition',
    async (method) => {
      repository.findByType.mockResolvedValue({
        ...oldMenu,
        pdfUrl: 'https://lpst-menus.s3.eu-west-2.amazonaws.com/menus/menu%20%C3%A9t%C3%A9.pdf',
      });
      const awaitedResult2 = await send(method, method === 'PUT' ? multipart() : undefined);
      expect(awaitedResult2.status).toBe(200);
      expect(storage.deleteFile).toHaveBeenCalledWith('menus/menu été.pdf');
    }
  );

  it.each(['PUT', 'DELETE'])(
    '%s never deletes an object inferred from a foreign origin',
    async (method) => {
      repository.findByType.mockResolvedValue({
        ...oldMenu,
        pdfUrl: 'https://other.example.amazonaws.com/menus/foreign.pdf',
      });
      const awaitedResult3 = await send(method, method === 'PUT' ? multipart() : undefined);
      expect(awaitedResult3.status).toBe(200);
      expect(storage.deleteFile).not.toHaveBeenCalled();
    }
  );

  it.each(['PUT', 'DELETE'])(
    '%s still rejects an unauthenticated request before storage changes',
    async (method) => {
      const awaitedResult4 = await send(method, method === 'PUT' ? multipart() : undefined, false);
      expect(awaitedResult4.status).toBe(401);
      expect(storage.uploadFile).not.toHaveBeenCalled();
      expect(storage.deleteFile).not.toHaveBeenCalled();
      expect(repository.findByType).not.toHaveBeenCalled();
    }
  );

  it('rejects a non-PDF upload before storage changes', async () => {
    const awaitedResult5 = await send('PUT', multipart('text/plain'));
    expect(awaitedResult5.status).toBe(400);
    expect(storage.uploadFile).not.toHaveBeenCalled();
    expect(storage.deleteFile).not.toHaveBeenCalled();
  });

  it('retains the 10 MiB PDF upload limit', async () => {
    const awaitedResult6 = await send(
      'PUT',
      multipart('application/pdf', Buffer.alloc(10 * 1024 * 1024 + 1))
    );
    expect(awaitedResult6.status).toBe(400);
    expect(storage.uploadFile).not.toHaveBeenCalled();
    expect(storage.deleteFile).not.toHaveBeenCalled();
  });
});
