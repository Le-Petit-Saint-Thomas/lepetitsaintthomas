import * as pulumi from '@pulumi/pulumi';
import * as cloudflare from '@pulumi/cloudflare';
import type { InfrastructureConfig } from './config.js';

export interface StorageOutputs {
  menusBucketName: pulumi.Output<string>;
  backupsBucketName: pulumi.Output<string>;
  r2Endpoint: pulumi.Output<string>;
  menusPublicBaseUrl: pulumi.Output<string>;
}

export function createCloudflare(config: InfrastructureConfig, publicIpv4: pulumi.Output<string>): StorageOutputs {
  const accountId = config.cloudflareAccountId;
  const jurisdiction = 'eu';
  const menus = new cloudflare.R2Bucket('lpst-menus', {
    accountId, jurisdiction, name: 'lpst-menus', storageClass: 'Standard',
  }, { protect: true });
  const backups = new cloudflare.R2Bucket('lpst-db-backups', {
    accountId, jurisdiction, name: 'lpst-db-backups', storageClass: 'Standard',
  }, { protect: true });
  const menusManagedDomain = new cloudflare.R2ManagedDomain('lpst-menus-r2-dev', {
    accountId, jurisdiction, bucketName: menus.name, enabled: false,
  });
  new cloudflare.R2ManagedDomain('lpst-backups-r2-dev', {
    accountId, jurisdiction, bucketName: backups.name, enabled: false,
  });
  new cloudflare.R2CustomDomain('lpst-menus-domain', {
    accountId, jurisdiction, bucketName: menus.name, domain: 'assets.lepetitsaintthomas.com',
    zoneId: config.restaurantZoneId, enabled: true, minTls: '1.2',
  }, { dependsOn: [menusManagedDomain] });
  new cloudflare.R2BucketCors('lpst-menus-cors', {
    accountId, jurisdiction, bucketName: menus.name,
    rules: [{
      id: 'public-pdf-read',
      allowed: {
        methods: ['GET', 'HEAD'], headers: ['Range'],
        origins: [
          'https://lepetitsaintthomas.com', 'https://www.lepetitsaintthomas.com',
          'https://admin.lepetitsaintthomas.com', 'https://www.admin.lepetitsaintthomas.com',
          'https://leclosdupetitsaintthomas.com', 'https://www.leclosdupetitsaintthomas.com',
        ],
      },
      exposeHeaders: ['Accept-Ranges', 'Content-Range', 'Content-Length', 'ETag'],
      maxAgeSeconds: 3600,
    }],
  });
  new cloudflare.R2BucketLifecycle('lpst-backups-retention', {
    accountId, jurisdiction, bucketName: backups.name,
    rules: [{
      id: 'expire-encrypted-backups-after-30-days', enabled: true, conditions: { prefix: '' },
      deleteObjectsTransition: { condition: { type: 'Age', maxAge: 30 * 24 * 60 * 60 } },
      abortMultipartUploadsTransition: { condition: { type: 'Age', maxAge: 7 * 24 * 60 * 60 } },
    }],
  });

  for (const record of config.webRecords) {
    // No IPv6 is allocated: retaining an old AAAA at cutover would bypass the
    // new writer. Omitting the imported resource schedules its deletion.
    if (config.dnsPhase === 'cutover' && record.type === 'AAAA') continue;
    const zoneId = record.name.endsWith('leclosdupetitsaintthomas.com')
      ? config.housingZoneId : config.restaurantZoneId;
    const cutover = config.dnsPhase === 'cutover';
    new cloudflare.DnsRecord(`lpst-web-${record.name.replaceAll('.', '-')}-${record.type.toLowerCase()}`, {
      zoneId, name: record.name, type: cutover ? 'A' : record.type,
      content: cutover ? publicIpv4 : record.content, ttl: record.ttl, proxied: false,
    }, {
      // Import once, then manage through stack state. Rollback must create a
      // fresh AAAA after cutover deleted its original provider record ID.
      import: config.importExistingWebRecords ? `${zoneId}/${record.importId}` : undefined,
    });
  }
  return {
    menusBucketName: menus.name, backupsBucketName: backups.name,
    r2Endpoint: pulumi.output(`https://${accountId}.eu.r2.cloudflarestorage.com`),
    menusPublicBaseUrl: pulumi.output('https://assets.lepetitsaintthomas.com'),
  };
}
