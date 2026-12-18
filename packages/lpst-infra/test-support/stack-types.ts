import type * as pulumi from '@pulumi/pulumi';

import type { ConfigurationValue } from '../src/config.js';

export interface FixtureConfiguration {
  [key: string]: ConfigurationValue | undefined;
}

interface ResourceInputs {
  'cloudflare:index/r2Bucket:R2Bucket': {
    accountId: string;
    jurisdiction: string;
    name: string;
    storageClass: string;
  };
  'cloudflare:index/r2ManagedDomain:R2ManagedDomain': { enabled: boolean; jurisdiction: string };
  'cloudflare:index/r2CustomDomain:R2CustomDomain': object;
  'cloudflare:index/r2BucketCors:R2BucketCors': object;
  'cloudflare:index/zone:Zone': { account: { id: string }; name: string; type: string };
  'cloudflare:index/dnsRecord:DnsRecord': {
    content: string;
    name: string;
    priority?: number;
    proxied: boolean;
    type: string;
    zoneId: string;
  };
  'cloudflare:index/zoneSetting:ZoneSetting': { settingId: string; value: unknown; zoneId: string };
  'cloudflare:index/zoneDnssec:ZoneDnssec': { status: string };
  'cloudflare:index/ruleset:Ruleset': {
    phase: string;
    rules: {
      action: string;
      actionParameters?: { cache?: boolean; edgeTtl?: { mode: string }; phases?: string[] };
      expression: string;
      ratelimit?: { requestsPerPeriod: number };
    }[];
  };
  'cloudflare:index/tieredCache:TieredCache': { value: string; zoneId: string };
  'cloudflare:index/turnstileWidget:TurnstileWidget': {
    accountId: string;
    domains: string[];
    mode: string;
    name: string;
  };
  'cloudflare:index/webAnalyticsSite:WebAnalyticsSite': { autoInstall: boolean; zoneTag: string };
  'cloudflare:index/zeroTrustAccessApplication:ZeroTrustAccessApplication': {
    domain: string;
    type: string;
  };
  'cloudflare:index/zeroTrustAccessPolicy:ZeroTrustAccessPolicy': {
    decision: string;
    includes: { emailDomain?: { domain: string } }[];
  };
  'pulumi:pulumi:Stack': object;
}

export type ResourceType = keyof ResourceInputs;

export type RegisteredResource = {
  [Type in ResourceType]: {
    id?: string;
    inputs: ResourceInputs[Type];
    name: string;
    type: Type;
  };
}[ResourceType];

export type ResourceOfType<Type extends ResourceType> = Extract<RegisteredResource, { type: Type }>;

interface StackOutputs {
  edge?: {
    nameServers: Record<string, string[]>;
    turnstileSecretKey: string;
    turnstileSiteKey: string;
  };
  menusBucketName: string;
  menusPublicBaseUrl: string;
}

export interface StackResult {
  options: Record<
    string,
    Pick<
      pulumi.CustomResourceOptions,
      | 'additionalSecretOutputs'
      | 'customTimeouts'
      | 'ignoreChanges'
      | 'import'
      | 'protect'
      | 'retainOnDelete'
    >
  >;
  outputs: StackOutputs;
  providerIds: Record<string, string>;
  resources: RegisteredResource[];
}

export interface ProviderFixture {
  existingDns?: string[];
  previous?: StackResult;
}
