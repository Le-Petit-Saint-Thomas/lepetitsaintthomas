import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { IStorageService } from '@application/interfaces';

export const buildStorageService = (): IStorageService => {
  const region = process.env.AWS_REGION || 'eu-west-3';

  // If running on EC2 with IAM role, credentials are automatic
  // If running locally, use env vars
  const s3Client = process.env.AWS_ACCESS_KEY_ID
    ? new S3Client({
        region,
        credentials: {
          accessKeyId: process.env.AWS_ACCESS_KEY_ID,
          secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
        },
      })
    : new S3Client({ region });

  const bucketName = process.env.AWS_S3_BUCKET || '';

  return {
    uploadFile: async (key: string, buffer: Buffer, contentType: string): Promise<string> => {
      const command = new PutObjectCommand({
        Bucket: bucketName,
        Key: key,
        Body: buffer,
        ContentType: contentType,
      });

      await s3Client.send(command);
      return `https://${bucketName}.s3.${region}.amazonaws.com/${key}`;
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
