import { Readable } from 'node:stream';

import type { IStorageService } from '@application/interfaces/i-storage-service';
import type { S3ClientConfig } from '@aws-sdk/client-s3';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const storageVariables = [
  'STORAGE_ENDPOINT',
  'STORAGE_REGION',
  'STORAGE_BUCKET',
  'STORAGE_ACCESS_KEY_ID',
  'STORAGE_SECRET_ACCESS_KEY',
  'STORAGE_PUBLIC_BASE_URL',
  'STORAGE_FORCE_PATH_STYLE',
];

const requireStorageVariable = (name: string): string => {
  const value = process.env[name];
  if (!value?.trim()) {
    throw new Error(`Missing or empty ${name}`);
  }
  return value;
};

const storageUrl = (name: string): string => {
  const value = requireStorageVariable(name);
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
      throw new Error(`Invalid ${name}`);
    }
    return url.href.replace(/\/+$/u, '');
  } catch {
    throw new Error(
      `Invalid ${name}: expected an HTTPS URL without credentials, query or fragment`
    );
  }
};

interface StorageConfig {
  clientConfig: S3ClientConfig;
  bucketName: string;
  publicBaseUrl: string;
}

const readStorageConfig = (): StorageConfig => {
  if (storageVariables.some((name) => process.env[name] !== undefined)) {
    for (const name of storageVariables) {
      if (name !== 'STORAGE_FORCE_PATH_STYLE') {
        requireStorageVariable(name);
      }
    }
    const forcePathStyle = process.env.STORAGE_FORCE_PATH_STYLE;
    if (forcePathStyle !== undefined && forcePathStyle !== 'true' && forcePathStyle !== 'false') {
      throw new Error('Invalid STORAGE_FORCE_PATH_STYLE: expected true or false');
    }
    return {
      bucketName: requireStorageVariable('STORAGE_BUCKET'),
      clientConfig: {
        credentials: {
          accessKeyId: requireStorageVariable('STORAGE_ACCESS_KEY_ID'),
          secretAccessKey: requireStorageVariable('STORAGE_SECRET_ACCESS_KEY'),
        },
        endpoint: storageUrl('STORAGE_ENDPOINT'),
        forcePathStyle: forcePathStyle !== 'false',
        region: requireStorageVariable('STORAGE_REGION'),
      },
      publicBaseUrl: storageUrl('STORAGE_PUBLIC_BASE_URL'),
    };
  }
  const region = process.env.AWS_REGION || 'eu-west-3';
  const bucketName = process.env.AWS_S3_BUCKET || '';
  return {
    bucketName,
    clientConfig: {
      region,
      // Preserve the SDK's default credential chain for legacy installations.
      ...(process.env.AWS_ACCESS_KEY_ID && {
        credentials: {
          accessKeyId: process.env.AWS_ACCESS_KEY_ID,
          secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
        },
      }),
    },
    publicBaseUrl: `https://${bucketName}.s3.${region}.amazonaws.com`,
  };
};

export const buildStorageService = (): IStorageService => {
  const { clientConfig, bucketName, publicBaseUrl } = readStorageConfig();
  const s3Client = new S3Client(clientConfig);
  return {
    deleteFile: async (key) => {
      await s3Client.send(new DeleteObjectCommand({ Bucket: bucketName, Key: key }));
    },
    getFile: async (key, options) => {
      const input = { Bucket: bucketName, Key: key };
      const result = options.head
        ? await s3Client.send(new HeadObjectCommand(input), { abortSignal: options.signal })
        : await s3Client.send(new GetObjectCommand({ ...input, Range: options.range }), {
            abortSignal: options.signal,
          });
      const body = 'Body' in result && result.Body instanceof Readable ? result.Body : undefined;
      if (!options.head && !body) {
        throw new Error('Storage did not return a readable file');
      }
      return {
        body,
        contentLength: result.ContentLength,
        contentRange: result.ContentRange,
        etag: result.ETag,
        lastModified: result.LastModified,
      };
    },
    getSignedUrl: (key, expiresIn = 3600) =>
      getSignedUrl(s3Client, new GetObjectCommand({ Bucket: bucketName, Key: key }), { expiresIn }),
    uploadFile: async (key, buffer, contentType) => {
      await s3Client.send(
        new PutObjectCommand({
          Body: buffer,
          Bucket: bucketName,
          ContentType: contentType,
          Key: key,
        })
      );
      return `${publicBaseUrl}/${key.split('/').map(encodeURIComponent).join('/')}`;
    },
  };
};
