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

export interface MercurialArtifacts {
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

export const readCodexArtifacts = (): MercurialArtifacts => {
  const result = readHetznerArtifacts([
    'scripts/install-mercurial-codex.sh',
    'scripts/run-mercurial-codex.sh',
    'scripts/verify-mercurial-codex-idle.sh',
    'systemd/lpst-mercurial-codex-runner.service',
    'compose.yaml',
  ]);
  const runnerPath = fileURLToPath(
    new URL('../../services/mercurial/codex-runner/runner.py', import.meta.url)
  );
  if (!lstatSync(runnerPath).isFile() || realpathSync(runnerPath) !== runnerPath) {
    throw new Error('Unsafe Codex runner artifact');
  }
  // The external source has one fixed flat destination; no traversal enters staging.
  result.files = {
    'compose.yaml': result.files['compose.yaml'],
    'install-mercurial-codex.sh': result.files['scripts/install-mercurial-codex.sh'],
    'lpst-mercurial-codex-runner.service':
      result.files['systemd/lpst-mercurial-codex-runner.service'],
    'run-mercurial-codex.sh': result.files['scripts/run-mercurial-codex.sh'],
    'runner.py': readFileSync(runnerPath, 'utf-8'),
    'verify-mercurial-codex-idle.sh': result.files['scripts/verify-mercurial-codex-idle.sh'],
  };
  result.payloadSha256 = createHash('sha256')
    .update(
      Object.keys(result.files)
        .toSorted()
        .map(
          (name) => `${name}\0${createHash('sha256').update(result.files[name]).digest('hex')}\n`
        )
        .join('')
    )
    .digest('hex');
  return result;
};
