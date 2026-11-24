import * as pulumi from '@pulumi/pulumi';

import { isBoolean, isConfigurationObject, isString, validateSshPublicKeys } from './config.js';
import type { ConfigurationObject, ConfigurationValue } from './config.js';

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

const invalid: (field: string) => never = (field) => {
  throw new Error(`Invalid monitoring configuration: ${field}`);
};

const key = (value: ConfigurationValue | undefined, field: string): string => {
  if (!isString(value)) {
    invalid(field);
  }

  try {
    return validateSshPublicKeys([value])[0];
  } catch {
    return invalid(field);
  }
};

const validateMonitoringSettings = (raw: ConfigurationObject) => {
  const fixed = {
    hostname: 'monitoring.lepetitsaintthomas.com',
    image: 'ubuntu-24.04',
    location: 'nbg1',
    primaryIpName: 'lpst-kuma-ipv4',
    serverName: 'lpst-kuma',
    serverType: 'cx23',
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

  for (const k of Object.keys(raw)) {
    if (!allowed.has(k)) {
      invalid(k);
    }
  }

  for (const [k, v] of Object.entries(fixed)) {
    if (raw[k] !== undefined && raw[k] !== v) {
      invalid(k);
    }
  }

  for (const k of ['runtimeEnabled', 'published']) {
    if (raw[k] !== undefined && !isBoolean(raw[k])) {
      invalid(k);
    }
  }

  for (const k of ['sshHostKey', 'productionSshHostKey']) {
    if (raw[k] !== undefined) {
      key(raw[k], k);
    }
  }
};

export const readMonitoringConfig = (): MonitoringConfig | undefined => {
  const config = new pulumi.Config();
  const raw = config.getObject<ConfigurationValue>('monitoring');

  if (raw === undefined) {
    return undefined;
  }

  if (!isConfigurationObject(raw) || !isBoolean(raw.enabled)) {
    invalid('enabled');
  }

  validateMonitoringSettings(raw);

  if (!raw.enabled) {
    if (raw.runtimeEnabled || raw.published) {
      invalid('disabled runtime');
    }

    return undefined;
  }

  const result: MonitoringConfig = {
    image: 'ubuntu-24.04',
    location: 'nbg1',
    primaryIpName: 'lpst-kuma-ipv4',
    serverName: 'lpst-kuma',
    serverType: 'cx23',
    sshPublicKey: key(raw.sshPublicKey, 'sshPublicKey'),
  };

  const token = config.getSecret('monitoringTelegramBotToken');
  const chat = config.getSecret('monitoringTelegramChatId');

  if (Boolean(token) !== Boolean(chat)) {
    invalid('telegram pair');
  }

  if (!raw.runtimeEnabled) {
    if (raw.published) {
      invalid('published without runtime');
    }

    return result;
  }

  const secret = (name: string): pulumi.Output<string> => {
    const v = config.getSecret(name);

    if (!v) {
      invalid(name);
    }

    return v;
  };

  if (!isString(raw.ageRecipient) || !/^age1[0-9a-z]{58}$/u.test(raw.ageRecipient)) {
    invalid('ageRecipient');
  }

  if (
    !isString(raw.reconcileGeneration) ||
    !/^[a-zA-Z0-9._-]{1,80}$/u.test(raw.reconcileGeneration)
  ) {
    invalid('reconcileGeneration');
  }

  result.runtime = {
    ageRecipient: raw.ageRecipient,
    monitoringAdminPassword: secret('monitoringAdminPassword'),
    monitoringAdminTotp: config.getSecret('monitoringAdminTotp'),
    monitoringSshPrivateKey: secret('monitoringSshPrivateKey'),
    productionMonitoringSshPrivateKey: secret('productionMonitoringSshPrivateKey'),
    productionSshHostKey: key(raw.productionSshHostKey, 'productionSshHostKey'),
    published: raw.published === true,
    reconcileGeneration: raw.reconcileGeneration,
    sshHostKey: key(raw.sshHostKey, 'sshHostKey'),
    telegram: token && chat ? { botToken: token, chatId: chat } : undefined,
  };

  return result;
};
