import { DeleteObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { buildStorageService } from '@infrastructure/storage/s3';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

const storageEnv = {
  STORAGE_ACCESS_KEY_ID: 'test-r2-access',
  STORAGE_BUCKET: 'lpst-menus',
  STORAGE_ENDPOINT: 'https://test-account.eu.r2.cloudflarestorage.com',
  STORAGE_FORCE_PATH_STYLE: 'true',
  STORAGE_PUBLIC_BASE_URL: 'https://assets.lepetitsaintthomas.com',
  STORAGE_REGION: 'auto',
  STORAGE_SECRET_ACCESS_KEY: 'test-r2-secret',
};
const originalEnv = { ...process.env };

describe('buildStorageService', () => {
  let requests: { client: S3Client; command: Parameters<S3Client['send']>[0] }[];

  beforeEach(() => {
    process.env = { ...originalEnv };
    for (const name of Object.keys(process.env)) {
      if (name.startsWith('STORAGE_') || name.startsWith('AWS_')) {
        Reflect.deleteProperty(process.env, name);
      }
    }
    process.env.AWS_S3_BUCKET = 'lpst-menus';
    process.env.AWS_ACCESS_KEY_ID = 'test-aws-access';
    process.env.AWS_SECRET_ACCESS_KEY = 'test-aws-secret';
    requests = [];
    // Keep real clients, SDK commands and signing; intercept only the remote request.
    jest.spyOn(S3Client.prototype, 'send').mockImplementation(function captureStorageRequest(
      this: S3Client,
      command
    ) {
      if (!(command instanceof PutObjectCommand || command instanceof DeleteObjectCommand)) {
        throw new Error('Unexpected storage mutation command');
      }
      requests.push({ client: this, command });
      // SAFETY: uploads/deletions use the Promise overload; Jest infers the
      // final callback overload. Both checked commands need no response fields.
      return Promise.resolve({}) as never;
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    process.env = { ...originalEnv };
  });

  it('retains the AWS region and explicit credentials when STORAGE settings are absent', async () => {
    Object.assign(process.env, {
      AWS_ACCESS_KEY_ID: 'test-aws-access',
      AWS_REGION: 'eu-west-2',
      AWS_SECRET_ACCESS_KEY: 'test-aws-secret',
    });
    const url = await buildStorageService().uploadFile(
      'menus/menu.pdf',
      Buffer.from('pdf'),
      'application/pdf'
    );
    expect(url).toBe('https://lpst-menus.s3.eu-west-2.amazonaws.com/menus/menu.pdf');
    await expect(requests[0].client.config.region()).resolves.toBe('eu-west-2');
    await expect(requests[0].client.config.credentials()).resolves.toMatchObject({
      accessKeyId: 'test-aws-access',
      secretAccessKey: 'test-aws-secret',
    });
    expect(requests[0].client.config.endpoint).toBeUndefined();
  });

  it('keeps the default SDK credential chain when AWS keys are absent at construction', async () => {
    delete process.env.AWS_ACCESS_KEY_ID;
    delete process.env.AWS_SECRET_ACCESS_KEY;
    const storage = buildStorageService();
    // The chain can pick up an ambient provider after construction; no metadata HTTP call is needed.
    process.env.AWS_ACCESS_KEY_ID = 'test-chain-access';
    process.env.AWS_SECRET_ACCESS_KEY = 'test-chain-secret';
    await expect(
      storage.uploadFile('menu.pdf', Buffer.from('pdf'), 'application/pdf')
    ).resolves.toBe('https://lpst-menus.s3.eu-west-3.amazonaws.com/menu.pdf');
    await expect(requests[0].client.config.credentials()).resolves.toMatchObject({
      accessKeyId: 'test-chain-access',
    });
  });

  it('uses the R2 endpoint, region, bucket and credentials rather than inherited AWS settings', async () => {
    Object.assign(process.env, storageEnv, {
      AWS_ACCESS_KEY_ID: 'old-access',
      AWS_REGION: 'eu-west-2',
      AWS_S3_BUCKET: 'old-bucket',
      AWS_SECRET_ACCESS_KEY: 'old-secret',
    });
    const buffer = Buffer.from('%PDF-test');
    await expect(
      buildStorageService().uploadFile('menus/menu.pdf', buffer, 'application/pdf')
    ).resolves.toBe('https://assets.lepetitsaintthomas.com/menus/menu.pdf');
    const [{ client, command }] = requests;
    expect(command).toBeInstanceOf(PutObjectCommand);
    if (!(command instanceof PutObjectCommand)) {
      throw new Error('Upload fixture did not send PutObjectCommand');
    }
    expect(command.input).toStrictEqual({
      Body: buffer,
      Bucket: 'lpst-menus',
      ContentType: 'application/pdf',
      Key: 'menus/menu.pdf',
    });
    await expect(client.config.region()).resolves.toBe('auto');
    expect(client.config.forcePathStyle).toBe(true);
    await expect(client.config.credentials()).resolves.toMatchObject({
      accessKeyId: 'test-r2-access',
      secretAccessKey: 'test-r2-secret',
    });
    const { endpoint } = client.config;
    if (!endpoint) {
      throw new Error('R2 fixture has no configured endpoint');
    }
    const awaitedResult1 = await endpoint();
    expect(awaitedResult1.hostname).toBe('test-account.eu.r2.cloudflarestorage.com');
  });

  it.each([
    ['menus/menu été #1%.pdf', 'menus/menu%20%C3%A9t%C3%A9%20%231%25.pdf'],
    ['menus/literal%20name.pdf', 'menus/literal%2520name.pdf'],
  ])('encodes raw key %s once, preserving its upload key', async (key, encoded) => {
    Object.assign(process.env, storageEnv, {
      STORAGE_PUBLIC_BASE_URL: 'https://assets.lepetitsaintthomas.com/files/',
    });
    const url = await buildStorageService().uploadFile(key, Buffer.from('pdf'), 'application/pdf');
    expect(url).toBe(`https://assets.lepetitsaintthomas.com/files/${encoded}`);
    const [{ command }] = requests;
    if (!(command instanceof PutObjectCommand)) {
      throw new Error('Upload fixture did not send PutObjectCommand');
    }
    expect(command.input.Key).toBe(key);
  });

  it('encodes AWS public keys while preserving simple legacy URLs', async () => {
    process.env.AWS_REGION = 'eu-west-2';
    await expect(
      buildStorageService().uploadFile('menus/menu été.pdf', Buffer.from('pdf'), 'application/pdf')
    ).resolves.toBe('https://lpst-menus.s3.eu-west-2.amazonaws.com/menus/menu%20%C3%A9t%C3%A9.pdf');
  });

  it.each(Object.keys(storageEnv).filter((name) => name !== 'STORAGE_FORCE_PATH_STYLE'))(
    'rejects incomplete R2 configuration without %s instead of using AWS credentials',
    (name) => {
      Object.assign(process.env, storageEnv, {
        AWS_ACCESS_KEY_ID: 'old-access',
        AWS_SECRET_ACCESS_KEY: 'old-secret',
      });
      Reflect.deleteProperty(process.env, name);
      expect(() => buildStorageService()).toThrow(/STORAGE/u);
      expect(requests).toHaveLength(0);
    }
  );

  it.each(['STORAGE_BUCKET', 'STORAGE_ACCESS_KEY_ID', 'STORAGE_FORCE_PATH_STYLE'])(
    'rejects a lone %s setting',
    (name) => {
      const value = new Map(Object.entries(storageEnv)).get(name);
      if (!value) {
        throw new Error(`Unknown storage fixture variable ${name}`);
      }
      process.env[name] = value;
      expect(() => buildStorageService()).toThrow(/STORAGE/u);
    }
  );

  it.each([
    ['STORAGE_SECRET_ACCESS_KEY', ' '],
    ['STORAGE_BUCKET', ''],
    ['STORAGE_ENDPOINT', 'not a URL'],
    ['STORAGE_ENDPOINT', 'https://user:password@r2.example'],
    ['STORAGE_ENDPOINT', 'https://r2.example/?secret=value'],
    ['STORAGE_PUBLIC_BASE_URL', 'ftp://assets.example'],
    ['STORAGE_PUBLIC_BASE_URL', 'https://assets.example/?download=1'],
    ['STORAGE_PUBLIC_BASE_URL', 'https://assets.example/#file'],
    ['STORAGE_FORCE_PATH_STYLE', 'yes'],
  ])('rejects invalid %s without including its value in the error', (name, value) => {
    Object.assign(process.env, storageEnv, { [name]: value });
    expect(() => buildStorageService()).toThrow(/STORAGE/u);
  });

  it('deletes the exact raw key from the configured R2 bucket', async () => {
    Object.assign(process.env, storageEnv);
    await buildStorageService().deleteFile('menus/menu été%20.pdf');
    expect(requests[0].command).toBeInstanceOf(DeleteObjectCommand);
    const [{ command }] = requests;
    if (!(command instanceof DeleteObjectCommand)) {
      throw new Error('Deletion fixture did not send DeleteObjectCommand');
    }
    expect(command.input).toStrictEqual({
      Bucket: 'lpst-menus',
      Key: 'menus/menu été%20.pdf',
    });
  });

  it.each([undefined, 120])('signs through the R2 API with expiry %s', async (expiry) => {
    Object.assign(process.env, storageEnv);
    const url = new URL(await buildStorageService().getSignedUrl('menus/menu été.pdf', expiry));
    expect(url.origin).toBe('https://test-account.eu.r2.cloudflarestorage.com');
    expect(url.pathname).toBe('/lpst-menus/menus/menu%20%C3%A9t%C3%A9.pdf');
    expect(url.searchParams.get('X-Amz-Expires')).toBe(expiry === undefined ? '3600' : '120');
    expect(url.searchParams.get('X-Amz-Credential')).toMatch(
      /^test-r2-access\/\d{8}\/auto\/s3\/aws4_request$/u
    );
    expect(requests).toHaveLength(0);
  });

  it('honors an explicitly disabled path-style option', async () => {
    Object.assign(process.env, storageEnv, { STORAGE_FORCE_PATH_STYLE: 'false' });
    const url = new URL(await buildStorageService().getSignedUrl('menu.pdf'));
    expect(url.hostname).toBe('lpst-menus.test-account.eu.r2.cloudflarestorage.com');
    expect(url.pathname).toBe('/menu.pdf');
  });
});
