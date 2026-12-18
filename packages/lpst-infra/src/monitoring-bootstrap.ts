import { readFileSync } from 'node:fs';

import { parse, stringify } from 'yaml';

import { validateSshPublicKeys } from './config.js';

interface MonitoringCloudInitUser {
  ssh_authorized_keys?: string[];
}

interface MonitoringCloudInitConfig {
  users: MonitoringCloudInitUser[];
}

const isMonitoringCloudInitUser = (value: unknown): value is MonitoringCloudInitUser =>
  typeof value === 'object' && value !== null;

const isMonitoringCloudInitConfig = (value: unknown): value is MonitoringCloudInitConfig =>
  typeof value === 'object' &&
  value !== null &&
  'users' in value &&
  Array.isArray(value.users) &&
  value.users.every(isMonitoringCloudInitUser);

export const renderMonitoringBootstrap = (sshPublicKey: string): string => {
  const keys = validateSshPublicKeys([sshPublicKey]);

  const config: unknown = parse(
    readFileSync(new URL('../monitoring-cloud-init.yaml', import.meta.url), 'utf-8')
  );

  if (!isMonitoringCloudInitConfig(config)) {
    throw new Error('Invalid monitoring-cloud-init.yaml: missing users list');
  }

  for (const user of config.users) {
    user.ssh_authorized_keys = keys;
  }

  const text = `#cloud-config\n${stringify(config, { lineWidth: 0 })}`;

  if (Buffer.byteLength(text) >= 32_768) {
    throw new Error('Invalid monitoring bootstrap: 32 KiB limit');
  }

  return text;
};
