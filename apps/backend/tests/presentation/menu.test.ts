import express, { ErrorRequestHandler, Router } from 'express';
import { request, Server } from 'http';
import { AddressInfo } from 'net';
import { IMenuRepository, IStorageService } from '@application/interfaces';
import { Menu as MenuEntity } from '@domain/entities';
import { Dependencies } from '@presentation/container';
import { Menu } from '@presentation/http/routes/menu';

const originalEnv = { ...process.env };
const oldMenu: MenuEntity = {
  id: 'menu-id',
  type: 'menu',
  name: 'Menu',
  isActive: true,
  pdfUrl: 'https://assets.lepetitsaintthomas.com/menus/menu%20%C3%A9t%C3%A9%2520.pdf',
  createdAt: new Date('2026-01-01'),
  updatedAt: new Date('2026-01-01'),
};

describe('menu storage routes (real HTTP and multipart)', () => {
  let server: Server;
  let repository: jest.Mocked<IMenuRepository>;
  let storage: jest.Mocked<IStorageService>;

  beforeEach(async () => {
    process.env = {
      ...originalEnv,
      STORAGE_PUBLIC_BASE_URL: 'https://assets.lepetitsaintthomas.com/',
      STORAGE_BUCKET: 'lpst-menus',
    };
    delete process.env.AWS_S3_BUCKET;
    repository = {
      findAll: jest.fn(),
      findById: jest.fn(),
      findByType: jest.fn().mockResolvedValue(oldMenu),
      create: jest.fn(),
      update: jest
        .fn()
        .mockResolvedValue({ ...oldMenu, pdfUrl: 'https://assets.lepetitsaintthomas.com/new.pdf' }),
      delete: jest.fn().mockResolvedValue(undefined),
    };
    storage = {
      uploadFile: jest.fn().mockResolvedValue('https://assets.lepetitsaintthomas.com/new.pdf'),
      deleteFile: jest.fn().mockResolvedValue(undefined),
      getSignedUrl: jest.fn(),
      getFile: jest.fn(),
    };
    const app = express();
    app.use((req, _res, next) => {
      req.isAuthenticated = (() =>
        req.headers.authorization === 'Bearer test-admin') as typeof req.isAuthenticated;
      next();
    });
    const dependencies = {
      menuRepository: repository,
      storageService: storage,
      logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
    } as unknown as Dependencies;
    app.use('/menus', Menu({ dependencies, router: Router() }));
    const errors: ErrorRequestHandler = (error, _req, res, _next) => {
      res.status(400).json({ error: error.message });
    };
    app.use(errors);
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', resolve);
    });
  });

  afterEach(async () => {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
    process.env = { ...originalEnv };
  });

  const send = (method: string, body?: Buffer, authenticated = true) =>
    new Promise<{ status: number; json: unknown }>((resolve, reject) => {
      const req = request(
        {
          hostname: '127.0.0.1',
          port: (server.address() as AddressInfo).port,
          path: '/menus/menu',
          method,
          headers: {
            ...(authenticated ? { Authorization: 'Bearer test-admin' } : {}),
            ...(body
              ? {
                  'Content-Type': 'multipart/form-data; boundary=menu-test',
                  'Content-Length': body.length,
                }
              : {}),
            Connection: 'close',
          },
        },
        (res) => {
          const chunks: Buffer[] = [];
          res.on('data', (chunk) => chunks.push(chunk));
          res.on('end', () =>
            resolve({
              status: res.statusCode!,
              json: JSON.parse(Buffer.concat(chunks).toString()),
            }),
          );
        },
      );
      req.on('error', reject);
      req.end(body);
    });

  const multipart = (contentType = 'application/pdf', buffer = Buffer.from('%PDF-test')) =>
    Buffer.concat([
      Buffer.from(
        `--menu-test\r\nContent-Disposition: form-data; name="pdf"; filename="menu.pdf"\r\nContent-Type: ${contentType}\r\n\r\n`,
      ),
      buffer,
      Buffer.from('\r\n--menu-test--\r\n'),
    ]);

  it('replacement upload removes the old R2 object with its key decoded once', async () => {
    const response = await send('PUT', multipart());
    expect(response.status).toBe(200);
    expect(storage.deleteFile).toHaveBeenCalledWith('menus/menu été%20.pdf');
    expect(storage.uploadFile).toHaveBeenCalledWith(
      expect.stringMatching(/^menus\/menu\/\d+\.pdf$/),
      Buffer.from('%PDF-test'),
      'application/pdf',
    );
    expect(repository.update).toHaveBeenCalledWith('menu-id', {
      pdfUrl: 'https://assets.lepetitsaintthomas.com/new.pdf',
    });
  });

  it('menu deletion removes the R2 object and its database record', async () => {
    expect((await send('DELETE')).json).toEqual({ success: true });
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
      expect((await send(method, method === 'PUT' ? multipart() : undefined)).status).toBe(200);
      expect(storage.deleteFile).toHaveBeenCalledWith('menus/menu été.pdf');
    },
  );

  it.each(['PUT', 'DELETE'])(
    '%s never deletes an object inferred from a foreign origin',
    async (method) => {
      repository.findByType.mockResolvedValue({
        ...oldMenu,
        pdfUrl: 'https://other.example.amazonaws.com/menus/foreign.pdf',
      });
      expect((await send(method, method === 'PUT' ? multipart() : undefined)).status).toBe(200);
      expect(storage.deleteFile).not.toHaveBeenCalled();
    },
  );

  it.each(['PUT', 'DELETE'])(
    '%s still rejects an unauthenticated request before storage changes',
    async (method) => {
      expect((await send(method, method === 'PUT' ? multipart() : undefined, false)).status).toBe(
        401,
      );
      expect(storage.uploadFile).not.toHaveBeenCalled();
      expect(storage.deleteFile).not.toHaveBeenCalled();
      expect(repository.findByType).not.toHaveBeenCalled();
    },
  );

  it('rejects a non-PDF upload before storage changes', async () => {
    expect((await send('PUT', multipart('text/plain'))).status).toBe(400);
    expect(storage.uploadFile).not.toHaveBeenCalled();
    expect(storage.deleteFile).not.toHaveBeenCalled();
  });

  it('retains the 10 MiB PDF upload limit', async () => {
    expect(
      (await send('PUT', multipart('application/pdf', Buffer.alloc(10 * 1024 * 1024 + 1)))).status,
    ).toBe(400);
    expect(storage.uploadFile).not.toHaveBeenCalled();
    expect(storage.deleteFile).not.toHaveBeenCalled();
  });
});
