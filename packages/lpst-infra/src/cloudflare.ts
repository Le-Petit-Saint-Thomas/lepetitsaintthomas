import * as cloudflare from '@pulumi/cloudflare';
import * as pulumi from '@pulumi/pulumi';

import type { InfrastructureConfig } from './config.js';

export interface StorageOutputs {
  menusBucketName: pulumi.Output<string>;
  backupsBucketName: pulumi.Output<string>;
  r2Endpoint: pulumi.Output<string>;
  menusPublicBaseUrl: pulumi.Output<string>;
}

export const createCloudflare = (config: InfrastructureConfig): StorageOutputs => {
  const accountId = config.cloudflareAccountId;
  const jurisdiction = 'eu';

  const menus = new cloudflare.R2Bucket(
    'lpst-menus',
    {
      accountId,
      jurisdiction,
      name: 'lpst-menus',
      storageClass: 'Standard',
    },
    { protect: true }
  );

  const backups = new cloudflare.R2Bucket(
    'lpst-db-backups',
    {
      accountId,
      jurisdiction,
      name: 'lpst-db-backups',
      storageClass: 'Standard',
    },
    { protect: true }
  );

  new cloudflare.R2ManagedDomain('lpst-menus-r2-dev', {
    accountId,
    bucketName: menus.name,
    enabled: false,
    jurisdiction,
  });
  new cloudflare.R2ManagedDomain('lpst-backups-r2-dev', {
    accountId,
    bucketName: backups.name,
    enabled: false,
    jurisdiction,
  });
  new cloudflare.R2BucketLifecycle('lpst-backups-retention', {
    accountId,
    bucketName: backups.name,
    jurisdiction,
    rules: [
      {
        abortMultipartUploadsTransition: { condition: { maxAge: 7 * 24 * 60 * 60, type: 'Age' } },
        conditions: { prefix: '' },
        deleteObjectsTransition: { condition: { maxAge: 30 * 24 * 60 * 60, type: 'Age' } },
        enabled: true,
        id: 'expire-encrypted-backups-after-30-days',
      },
    ],
  });

  return {
    backupsBucketName: backups.name,
    menusBucketName: menus.name,
    menusPublicBaseUrl: pulumi.output('https://assets.lepetitsaintthomas.com'),
    r2Endpoint: pulumi.output(`https://${accountId}.eu.r2.cloudflarestorage.com`),
  };
};
