import * as cloudflare from '@pulumi/cloudflare';
import * as pulumi from '@pulumi/pulumi';

import type { InfrastructureConfig } from './config.js';

export interface StorageOutputs {
  menusBucketName: pulumi.Output<string>;
  menusPublicBaseUrl: pulumi.Output<string>;
}

/**
 * Provisions the protected private EU R2 bucket holding uploaded menu PDFs
 * (bound natively into the `LpstApi` Cloudflare Worker via `Cloudflare.R2.Bucket.lookup`).
 */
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

  new cloudflare.R2ManagedDomain('lpst-menus-r2-dev', {
    accountId,
    bucketName: menus.name,
    enabled: false,
    jurisdiction,
  });

  return {
    menusBucketName: menus.name,
    menusPublicBaseUrl: pulumi.output('https://assets.lepetitsaintthomas.com'),
  };
};
