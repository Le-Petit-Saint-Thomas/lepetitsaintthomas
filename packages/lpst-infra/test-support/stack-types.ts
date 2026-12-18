import type * as pulumi from '@pulumi/pulumi';
import type { specialSigKey } from '@pulumi/pulumi/runtime/rpc.js';

import type { ConfigurationValue } from '../src/config.js';

export interface FixtureConfiguration {
  [key: string]: ConfigurationValue | undefined;
}

interface FirewallRule {
  direction: string;
  port: string;
  protocol: string;
  sourceIps: string[];
}

interface RetentionCondition {
  maxAge: number;
  type: string;
}

interface RetentionRule {
  abortMultipartUploadsTransition: { condition: RetentionCondition };
  conditions: { prefix: string };
  deleteObjectsTransition: { condition: RetentionCondition };
  enabled: boolean;
  id: string;
}

interface SecretValue<Value> {
  [specialSigKey]: string;
  value: Value;
}

interface CommandInputs {
  addPreviousOutputInEnv: boolean;
  connection: SecretValue<{ host: string; hostKey: string; privateKey: string; user: string }>;
  create: string;
  delete?: string;
  logging: string;
  stdin: SecretValue<string>;
  triggers: (string | boolean)[];
  update: string;
}

interface ResourceInputs {
  'hcloud:index/server:Server': {
    backups: boolean;
    deleteProtection: boolean;
    firewallIds: number[];
    image: string;
    location: string;
    publicNets: { ipv4: number; ipv4Enabled: boolean; ipv6Enabled: boolean }[];
    rebuildProtection: boolean;
    serverType: string;
    sshKeys: string[];
    userData: string;
  };
  'hcloud:index/sshKey:SshKey': { publicKey: string };
  'hcloud:index/primaryIp:PrimaryIp': {
    autoDelete: boolean;
    deleteProtection: boolean;
    location: string;
    type: string;
  };
  'hcloud:index/firewall:Firewall': { rules: FirewallRule[] };
  'cloudflare:index/r2Bucket:R2Bucket': {
    accountId: string;
    jurisdiction: string;
    name: string;
    storageClass: string;
  };
  'cloudflare:index/r2ManagedDomain:R2ManagedDomain': { enabled: boolean; jurisdiction: string };
  'cloudflare:index/r2BucketLifecycle:R2BucketLifecycle': {
    bucketName: string;
    jurisdiction: string;
    rules: RetentionRule[];
  };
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
  'cloudflare:index/zeroTrustTunnelCloudflared:ZeroTrustTunnelCloudflared': { name: string };
  'cloudflare:index/zeroTrustTunnelCloudflaredConfig:ZeroTrustTunnelCloudflaredConfig': {
    config: {
      ingresses: {
        hostname?: string;
        originRequest?: { noTlsVerify?: boolean; originServerName: string };
        path?: string;
        service: string;
      }[];
    };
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
  'command:remote:Command': CommandInputs;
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
  backupsBucketName: string;
  menusBucketName: string;
  menusPublicBaseUrl: string;
  monitoring?: { publicIpv4: string; serverId: string; url: string };
  publicIpv4: string;
  r2Endpoint: string;
  serverId: string;
  sshUsername: string;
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
  existingSshKeys?: Record<string, string>;
  previous?: StackResult;
}
