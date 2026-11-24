import { readFileSync } from 'node:fs';

import { parse, stringify } from 'yaml';

import { validateSshPublicKeys } from './config.js';

export const renderBootstrap = (sshPublicKeys: string[]): string => {
  const keys = validateSshPublicKeys(sshPublicKeys);
  const config = parse(readFileSync(new URL('../cloud-init.yaml', import.meta.url), 'utf-8'));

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
