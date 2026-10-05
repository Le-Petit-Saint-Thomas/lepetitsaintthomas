import * as pulumi from '@pulumi/pulumi';

import { isBoolean, isConfigurationObject, isString, validateSshPublicKeys } from './config.js';
import type { ConfigurationValue } from './config.js';

export interface MercurialRuntimeConfig {
  sshHostKey: string;
  reconcileGeneration: string;
  sshPrivateKey: pulumi.Output<string>;
  environment: pulumi.Output<string>;
}

const invalid: (field: string) => never = (field) => {
  throw new Error(`Invalid Mercurial runtime configuration: ${field}`);
};

export const readMercurialRuntimeConfig = (): MercurialRuntimeConfig | undefined => {
  const config = new pulumi.Config();
  const raw = config.getObject<ConfigurationValue>('mercurialRuntime');
  if (raw === undefined) {
    return undefined;
  }
  if (!isConfigurationObject(raw) || !isBoolean(raw.enabled)) {
    invalid('enabled');
  }
  const allowed = new Set(['enabled', 'sshHostKey', 'reconcileGeneration']);
  for (const key of Object.keys(raw)) {
    if (!allowed.has(key)) {
      invalid(key);
    }
  }
  if (!raw.enabled) {
    return undefined;
  }
  if (!isString(raw.sshHostKey)) {
    invalid('sshHostKey');
  }
  let sshHostKey: string;
  try {
    [sshHostKey] = validateSshPublicKeys([raw.sshHostKey]);
  } catch {
    return invalid('sshHostKey');
  }
  if (
    !isString(raw.reconcileGeneration) ||
    !/^[a-zA-Z0-9._-]{1,80}$/u.test(raw.reconcileGeneration)
  ) {
    invalid('reconcileGeneration');
  }
  const secret = (name: string): pulumi.Output<string> => {
    const value = config.getSecret(name);
    if (!value) {
      invalid(name);
    }
    return value.apply((text) => {
      if (!text.trim() || text.includes('\0') || Buffer.byteLength(text, 'utf-8') > 131_072) {
        invalid(name);
      }
      return text;
    });
  };
  return {
    environment: secret('mercurialRuntimeEnv'),
    reconcileGeneration: raw.reconcileGeneration,
    sshHostKey,
    sshPrivateKey: secret('mercurialRuntimeSshPrivateKey'),
  };
};
