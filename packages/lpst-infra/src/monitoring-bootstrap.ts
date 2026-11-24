import { readFileSync } from 'node:fs';

import { parse, stringify } from 'yaml';

import { validateSshPublicKeys } from './config.js';

export const renderMonitoringBootstrap = (sshPublicKey: string): string => {
  const keys = validateSshPublicKeys([sshPublicKey]);

  const config = parse(
    readFileSync(new URL('../monitoring-cloud-init.yaml', import.meta.url), 'utf-8')
  );

  for (const user of config.users) {
    user.ssh_authorized_keys = keys;
  }

  const text = `#cloud-config\n${stringify(config, { lineWidth: 0 })}`;

  if (Buffer.byteLength(text) >= 32_768) {
    throw new Error('Invalid monitoring bootstrap: 32 KiB limit');
  }

  return text;
};
