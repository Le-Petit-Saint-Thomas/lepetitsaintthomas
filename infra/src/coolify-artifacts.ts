import { readFileSync, lstatSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const sources = ['upstream/compose.yaml', 'upstream/compose.prod.yaml', 'upstream/env.example'];
const repositories: Record<string, string> = {
  coolify: 'docker.io/coollabsio/coolify', postgres: 'docker.io/library/postgres',
  redis: 'docker.io/library/redis', soketi: 'docker.io/coollabsio/coolify-realtime',
};
const sha256 = (text: string) => createHash('sha256').update(text).digest('hex');

/** Verify immutable public sources before handing a deterministic payload to SSH. */
export function readCoolifyArtifacts(root = fileURLToPath(new URL('../../deploy/hetzner/coolify/', import.meta.url))): {
  release: string; payloadSha256: string; files: Record<string, string>;
} {
  function read(relative: string): string {
    const file = path.join(root, relative);
    for (let current = file; current !== path.dirname(root); current = path.dirname(current)) {
      if (lstatSync(current).isSymbolicLink()) throw new Error('Coolify artifacts must not contain symlinks');
      if (current === root) break;
    }
    const info = lstatSync(file);
    if (!info.isFile() || info.size > 1024 * 1024) throw new Error('Invalid Coolify artifact file');
    return readFileSync(file, 'utf8');
  }
  const files: Record<string, string> = { 'release-lock.json': read('release-lock.json') };
  const lock = JSON.parse(files['release-lock.json']);
  if (lock.release !== 'v4.3.23' || lock.commit !== 'e2e2d4010bcd590084b66d6f748f3eec8e2bbee9') {
    throw new Error('Unexpected Coolify release');
  }
  for (const relative of sources) {
    files[relative] = read(relative);
    if (sha256(files[relative]) !== lock.upstreamSha256?.[relative]) throw new Error('Coolify upstream hash mismatch');
  }
  if (Object.keys(lock.images ?? {}).sort().join(',') !== 'coolify,postgres,redis,soketi') throw new Error('Missing Coolify image digest');
  for (const [name, repository] of Object.entries(repositories)) {
    const value = lock.images[name];
    if (typeof value !== 'string' || !value.startsWith(`${repository}@sha256:`) ||
        !/^[a-f0-9]{64}$/.test(value.slice(`${repository}@sha256:`.length))) throw new Error('Invalid Coolify image digest');
  }
  files['compose.override.yaml'] = read('compose.override.yaml');
  return { release: lock.release, files, payloadSha256: sha256(JSON.stringify(files)) };
}
