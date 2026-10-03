import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  GetObjectCommandOutput,
  S3ClientConfig,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Readable } from 'stream';
import { IStorageService } from '@application/interfaces';

const storageVariables = [
  'STORAGE_ENDPOINT',
  'STORAGE_REGION',
  'STORAGE_BUCKET',
  'STORAGE_ACCESS_KEY_ID',
  'STORAGE_SECRET_ACCESS_KEY',
  'STORAGE_PUBLIC_BASE_URL',
  'STORAGE_FORCE_PATH_STYLE',
];

const storageUrl = (name: string): string => {
  try {
    const url = new URL(process.env[name]!);
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
      throw new Error();
    }
    return url.href.replace(/\/+$/, '');
  } catch {
    throw new Error(
      `Invalid ${name}: expected an HTTPS URL without credentials, query or fragment`,
    );
  }
};

const readStorageConfig = (): {
  clientConfig: S3ClientConfig;
  bucketName: string;
  publicBaseUrl: string;
} => {
  if (storageVariables.some((name) => process.env[name] !== undefined)) {
    const required = storageVariables.filter((name) => name !== 'STORAGE_FORCE_PATH_STYLE');
    required.forEach((name) => {
      if (!process.env[name]?.trim()) throw new Error(`Missing or empty ${name}`);
    });
    const forcePathStyle = process.env.STORAGE_FORCE_PATH_STYLE;
    if (forcePathStyle !== undefined && forcePathStyle !== 'true' && forcePathStyle !== 'false') {
      throw new Error('Invalid STORAGE_FORCE_PATH_STYLE: expected true or false');
    }

    return {
      clientConfig: {
        endpoint: storageUrl('STORAGE_ENDPOINT'),
        region: process.env.STORAGE_REGION!,
        credentials: {
          accessKeyId: process.env.STORAGE_ACCESS_KEY_ID!,
          secretAccessKey: process.env.STORAGE_SECRET_ACCESS_KEY!,
        },
        forcePathStyle: forcePathStyle !== 'false',
      },
      bucketName: process.env.STORAGE_BUCKET!,
      publicBaseUrl: storageUrl('STORAGE_PUBLIC_BASE_URL'),
    };
  }

  const region = process.env.AWS_REGION || 'eu-west-3';
  const bucketName = process.env.AWS_S3_BUCKET || '';
  return {
    clientConfig: {
      region,
      // No explicit keys on EC2: retain the SDK's IAM-role credential chain.
      ...(process.env.AWS_ACCESS_KEY_ID && {
        credentials: {
          accessKeyId: process.env.AWS_ACCESS_KEY_ID,
          secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
        },
      }),
    },
    bucketName,
    publicBaseUrl: `https://${bucketName}.s3.${region}.amazonaws.com`,
  };
};

export const buildStorageService = (): IStorageService => {
  const { clientConfig, bucketName, publicBaseUrl } = readStorageConfig();
  const s3Client = new S3Client(clientConfig);

  return {
    getFile: async (key, options) => {
      const input = { Bucket: bucketName, Key: key };
      const result: GetObjectCommandOutput = options.head
        ? await s3Client.send(new HeadObjectCommand(input), { abortSignal: options.signal })
        : await s3Client.send(new GetObjectCommand({ ...input, Range: options.range }), {
            abortSignal: options.signal,
          });
      if (!options.head && !(result.Body instanceof Readable)) {
        throw new Error('Storage did not return a readable file');
      }
      return {
        body: result.Body as Readable | undefined,
        contentLength: result.ContentLength,
        contentRange: result.ContentRange,
        etag: result.ETag,
        lastModified: result.LastModified,
      };
    },

    uploadFile: async (key: string, buffer: Buffer, contentType: string): Promise<string> => {
      const command = new PutObjectCommand({
        Bucket: bucketName,
        Key: key,
        Body: buffer,
        ContentType: contentType,
      });

      await s3Client.send(command);
      return `${publicBaseUrl}/${key.split('/').map(encodeURIComponent).join('/')}`;
    },

    deleteFile: async (key: string): Promise<void> => {
      const command = new DeleteObjectCommand({
        Bucket: bucketName,
        Key: key,
      });
      await s3Client.send(command);
    },

    getSignedUrl: async (key: string, expiresIn = 3600): Promise<string> => {
      const command = new GetObjectCommand({
        Bucket: bucketName,
        Key: key,
      });
      return getSignedUrl(s3Client, command, { expiresIn });
    },
  };
};
