import * as pulumi from '@pulumi/pulumi';
import { validateSshPublicKeys } from './config.js';
export interface MonitoringRuntimeConfig {
  sshHostKey: string;
  productionSshHostKey: string;
  published: boolean;
  reconcileGeneration: string;
  ageRecipient: string;
  monitoringSshPrivateKey: pulumi.Output<string>;
  monitoringAdminPassword: pulumi.Output<string>;
  monitoringAdminTotp?: pulumi.Output<string>;
  productionMonitoringSshPrivateKey: pulumi.Output<string>;
  telegram?: { botToken: pulumi.Output<string>; chatId: pulumi.Output<string> };
}
export interface MonitoringConfig {
  sshPublicKey: string;
  serverType: 'cx23';
  location: 'nbg1';
  image: 'ubuntu-24.04';
  serverName: 'lpst-kuma';
  primaryIpName: 'lpst-kuma-ipv4';
  runtime?: MonitoringRuntimeConfig;
}
function invalid(field: string): never {
  throw new Error(`Invalid monitoring configuration: ${field}`);
}
function key(value: unknown, field: string): string {
  try {
    return validateSshPublicKeys([value])[0];
  } catch {
    return invalid(field);
  }
}
export function readMonitoringConfig(): MonitoringConfig | undefined {
  const config = new pulumi.Config();
  const raw = config.getObject<Record<string, unknown>>('monitoring');
  if (raw === undefined) return undefined;
  if (
    !raw ||
    typeof raw !== 'object' ||
    Array.isArray(raw) ||
    typeof raw.enabled !== 'boolean'
  )
    invalid('enabled');
  const fixed = {
    serverType: 'cx23',
    location: 'nbg1',
    image: 'ubuntu-24.04',
    serverName: 'lpst-kuma',
    primaryIpName: 'lpst-kuma-ipv4',
    hostname: 'monitoring.lepetitsaintthomas.com',
  };
  const allowed = new Set([
    ...Object.keys(fixed),
    'enabled',
    'sshPublicKey',
    'runtimeEnabled',
    'sshHostKey',
    'productionSshHostKey',
    'published',
    'reconcileGeneration',
    'ageRecipient',
  ]);
  for (const k of Object.keys(raw)) if (!allowed.has(k)) invalid(k);
  for (const [k, v] of Object.entries(fixed))
    if (raw[k] !== undefined && raw[k] !== v) invalid(k);
  for (const k of ['runtimeEnabled', 'published'])
    if (raw[k] !== undefined && typeof raw[k] !== 'boolean') invalid(k);
  for (const k of ['sshHostKey', 'productionSshHostKey'])
    if (raw[k] !== undefined) key(raw[k], k);
  if (!raw.enabled) {
    if (raw.runtimeEnabled || raw.published) invalid('disabled runtime');
    return undefined;
  }
  const result: MonitoringConfig = {
    sshPublicKey: key(raw.sshPublicKey, 'sshPublicKey'),
    serverType: 'cx23',
    location: 'nbg1',
    image: 'ubuntu-24.04',
    serverName: 'lpst-kuma',
    primaryIpName: 'lpst-kuma-ipv4',
  };
  const token = config.getSecret('monitoringTelegramBotToken'),
    chat = config.getSecret('monitoringTelegramChatId');
  if (Boolean(token) !== Boolean(chat)) invalid('telegram pair');
  if (!raw.runtimeEnabled) {
    if (raw.published) invalid('published without runtime');
    return result;
  }
  function secret(name: string): pulumi.Output<string> {
    const v = config.getSecret(name);
    if (!v) invalid(name);
    return v;
  }
  if (
    typeof raw.ageRecipient !== 'string' ||
    !/^age1[0-9a-z]{58}$/.test(raw.ageRecipient)
  )
    invalid('ageRecipient');
  if (
    typeof raw.reconcileGeneration !== 'string' ||
    !/^[a-zA-Z0-9._-]{1,80}$/.test(raw.reconcileGeneration)
  )
    invalid('reconcileGeneration');
  result.runtime = {
    sshHostKey: key(raw.sshHostKey, 'sshHostKey'),
    productionSshHostKey: key(raw.productionSshHostKey, 'productionSshHostKey'),
    published: raw.published === true,
    reconcileGeneration: raw.reconcileGeneration,
    ageRecipient: raw.ageRecipient,
    monitoringSshPrivateKey: secret('monitoringSshPrivateKey'),
    monitoringAdminPassword: secret('monitoringAdminPassword'),
    monitoringAdminTotp: config.getSecret('monitoringAdminTotp'),
    productionMonitoringSshPrivateKey: secret(
      'productionMonitoringSshPrivateKey',
    ),
    telegram: token && chat ? { botToken: token, chatId: chat } : undefined,
  };
  return result;
}
