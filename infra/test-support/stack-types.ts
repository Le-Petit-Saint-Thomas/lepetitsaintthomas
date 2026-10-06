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
  'pulumi:providers:gcp': { project: string };
  'gcp:projects/service:Service': {
    project: string;
    service: string;
    disableOnDestroy: boolean;
    disableDependentServices: boolean;
  };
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
  'cloudflare:index/workersScript:WorkersScript': {
    accountId: string;
    scriptName: string;
    content: string;
    contentSha256: string;
    mainModule: string;
    bindings: SecretValue<{ name: string; type: string; text?: string | SecretValue<string> }[]>;
    logpush: boolean;
    observability: object;
  };
  'cloudflare:index/workersScriptSubdomain:WorkersScriptSubdomain': {
    accountId: string;
    scriptName: string;
    enabled: boolean;
    previewsEnabled: boolean;
  };
  'cloudflare:index/zone:Zone': object;
  'cloudflare:index/dnsRecord:DnsRecord': object;
  'command:remote:Command': CommandInputs;
  'command:local:Command': Omit<CommandInputs, 'connection'>;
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
  mercurialScreening?: { workerName: string; screeningUrl: string };
  mercurialGoogle?: {
    audience: string;
    clientConfigured: boolean;
    organizationId: string;
    projectId: string;
    projectNumber: string;
    requiredRedirectUris: string[];
  };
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
  googleProject?: { projectId: string; number: string; orgId: string };
  existingDns?: string[];
  existingSshKeys?: Record<string, string>;
  previous?: StackResult;
}
