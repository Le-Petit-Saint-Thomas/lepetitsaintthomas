import { readFileSync } from 'node:fs';

import { parse, stringify } from 'yaml';

import { validateSshPublicKeys } from './config.js';

interface CloudInitUser {
  name?: string;
  ssh_authorized_keys?: string[];
}

interface CloudInitConfig {
  users: CloudInitUser[];
}

const isCloudInitUser = (value: unknown): value is CloudInitUser =>
  typeof value === 'object' && value !== null;

const isCloudInitConfig = (value: unknown): value is CloudInitConfig =>
  typeof value === 'object' &&
  value !== null &&
  'users' in value &&
  Array.isArray(value.users) &&
  value.users.every(isCloudInitUser);

export const renderBootstrap = (sshPublicKeys: string[]): string => {
  const keys = validateSshPublicKeys(sshPublicKeys);

  const config: unknown = parse(
    readFileSync(new URL('../cloud-init.yaml', import.meta.url), 'utf-8')
  );

  if (!isCloudInitConfig(config)) {
    throw new Error('Invalid cloud-init.yaml: missing users list');
  }

  for (const user of config.users) {
    if (user.name === 'deploy' || user.name === 'root') {
      user.ssh_authorized_keys = keys;
    }
  }

  const result = `#cloud-config\n${stringify(config, { lineWidth: 0 })}`;

  if (Buffer.byteLength(result, 'utf-8') >= 32 * 1024) {
    throw new Error('Rendered bootstrap must be smaller than the Hetzner 32 KiB user-data limit');
  }

  return result;
};
