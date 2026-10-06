import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import nodePath from 'node:path';
import { fileURLToPath } from 'node:url';

export const mercurialRuntimeFiles = [
  'compose.yaml',
  'Caddyfile',
  'scripts/deploy-service.sh',
  'scripts/apply-config.sh',
  'scripts/check-service.sh',
  'scripts/backup-db.sh',
  'scripts/restore-db.sh',
  'scripts/check-mercurial-env.py',
  'scripts/install-mercurial-runtime.sh',
] as const;

interface MercurialArtifacts {
  files: Record<string, string>;
  payloadSha256: string;
}

export const readHetznerArtifacts = (names: readonly string[]): MercurialArtifacts => {
  const root = fileURLToPath(new URL('../../deploy/hetzner/', import.meta.url));
  const files: Record<string, string> = {};
  let rows = '';
  for (const name of [...names].toSorted()) {
    const path = nodePath.join(root, name);
    if (!lstatSync(path).isFile() || realpathSync(path) !== path) {
      throw new Error(`Unsafe Mercurial runtime artifact: ${name}`);
    }
    const value = readFileSync(path, 'utf-8');
    files[name] = value;
    rows += `${name}\0${createHash('sha256').update(value).digest('hex')}\n`;
  }
  return { files, payloadSha256: createHash('sha256').update(rows).digest('hex') };
};

export const readMercurialArtifacts = (): MercurialArtifacts =>
  readHetznerArtifacts(mercurialRuntimeFiles);
