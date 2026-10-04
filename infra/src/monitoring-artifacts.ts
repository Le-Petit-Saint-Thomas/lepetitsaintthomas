import { readFileSync, lstatSync, realpathSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
export const monitoringFiles = [
  'Caddyfile.template',
  'compose.yaml',
  'release-lock.json',
  'monitors.json',
  'scripts/common.sh',
  'scripts/deploy.sh',
  'scripts/route.sh',
  'scripts/backup.sh',
  'scripts/check.sh',
  'scripts/configure.mjs',
  'scripts/reconcile.sh',
  'scripts/import-managed.py',
  'production/install.sh',
  'production/check-host.sh',
  'production/push-host-health.sh',
  'production/lpst-monitoring-health.service',
  'production/lpst-monitoring-health.timer',
] as const;
export function readMonitoringArtifacts(): {
  payloadSha256: string;
  files: Record<string, string>;
} {
  const root = fileURLToPath(
    new URL('../../deploy/monitoring/', import.meta.url),
  );
  const files: Record<string, string> = {};
  let rows = '';
  for (const name of [...monitoringFiles].sort()) {
    const path =
      name === 'production/check-host.sh'
        ? fileURLToPath(
            new URL(
              '../../deploy/hetzner/scripts/check-host.sh',
              import.meta.url,
            ),
          )
        : join(root, name);
    if (!lstatSync(path).isFile() || realpathSync(path) !== path)
      throw new Error('Unsafe monitoring artifact: ' + name);
    const value = readFileSync(path, 'utf8');
    files[name] = value;
    rows +=
      name + '\0' + createHash('sha256').update(value).digest('hex') + '\n';
  }
  const release = JSON.parse(files['release-lock.json']);
  if (
    release.image !==
    'louislam/uptime-kuma@sha256:22f93b4ee7d963be1222cbe198e024cf3eb8898b397bd0339e2ff4988797329e'
  )
    throw new Error('Unreviewed monitoring image');
  return {
    payloadSha256: createHash('sha256').update(rows).digest('hex'),
    files,
  };
}
