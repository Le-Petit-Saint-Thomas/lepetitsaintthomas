import * as pulumi from '@pulumi/pulumi';
import * as cloudflare from '@pulumi/cloudflare';
import type { InfrastructureConfig } from './config.js';

export interface StorageOutputs {
  menusBucketName: pulumi.Output<string>;
  backupsBucketName: pulumi.Output<string>;
  r2Endpoint: pulumi.Output<string>;
  menusPublicBaseUrl: pulumi.Output<string>;
}

export function createCloudflare(config: InfrastructureConfig): StorageOutputs {
  const accountId = config.cloudflareAccountId;
  const jurisdiction = 'eu';
  const menus = new cloudflare.R2Bucket('lpst-menus', {
    accountId, jurisdiction, name: 'lpst-menus', storageClass: 'Standard',
  }, { protect: true });
  const backups = new cloudflare.R2Bucket('lpst-db-backups', {
    accountId, jurisdiction, name: 'lpst-db-backups', storageClass: 'Standard',
  }, { protect: true });
  new cloudflare.R2ManagedDomain('lpst-menus-r2-dev', {
    accountId, jurisdiction, bucketName: menus.name, enabled: false,
  });
  new cloudflare.R2ManagedDomain('lpst-backups-r2-dev', {
    accountId, jurisdiction, bucketName: backups.name, enabled: false,
  });
  new cloudflare.R2BucketLifecycle('lpst-backups-retention', {
    accountId, jurisdiction, bucketName: backups.name,
    rules: [{
      id: 'expire-encrypted-backups-after-30-days', enabled: true, conditions: { prefix: '' },
      deleteObjectsTransition: { condition: { type: 'Age', maxAge: 30 * 24 * 60 * 60 } },
      abortMultipartUploadsTransition: { condition: { type: 'Age', maxAge: 7 * 24 * 60 * 60 } },
    }],
  });

  return {
    menusBucketName: menus.name, backupsBucketName: backups.name,
    r2Endpoint: pulumi.output(`https://${accountId}.eu.r2.cloudflarestorage.com`),
    menusPublicBaseUrl: pulumi.output('https://assets.lepetitsaintthomas.com'),
  };
}
