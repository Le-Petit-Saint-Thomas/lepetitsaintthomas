import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import {
  mkdtemp,
  mkdir,
  writeFile,
  readFile,
  rm,
  copyFile,
  chmod,
  chown,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const runtime = fileURLToPath(new URL('../', import.meta.url));
const repositories = {
  admin: 'lepetitsaintthomas/web-admin',
  backend: 'lepetitsaintthomas/backend',
  housing: 'lepetitsaintthomas/web-housing',
  mercurial: 'lepetitsaintthomas/mercurial',
  restaurant: 'lepetitsaintthomas/web-restaurant',
};
const image = (service, digit) =>
  `${repositories[service]}@sha256:${digit.repeat(64)}`;
const previous = {
  ADMIN_IMAGE: image('admin', '3'),
  BACKEND_IMAGE: image('backend', '1'),
  HOUSING_IMAGE: image('housing', '4'),
  RESTAURANT_IMAGE: image('restaurant', '2'),
};
const refsText = (refs) =>
  Object.entries(refs)
    .map(([key, value]) => `${key}=${value}\n`)
    .join('');
const parseRefs = (text) =>
  Object.fromEntries(
    text
      .trim()
      .split('\n')
      .filter((line) => line && !line.startsWith('#'))
      .map((line) => line.split('='))
  );

// Only external commands are faked. The scripts, flock, filesystem transactions,
// child processes and concurrent writers are real Linux behavior.
const fakeSource = `
import { appendFileSync, readFileSync, writeFileSync, copyFileSync, existsSync, rmSync } from 'node:fs';
import path from 'node:path';
const args = process.argv.slice(2);
const root = process.env.LPST_ROOT;
const record = { command: COMMAND, args };
const valueAfter = flag => args[args.indexOf(flag) + 1];
const readRefs = filename => Object.fromEntries(readFileSync(filename, 'utf8').trim().split('\\n').filter(line => line && !line.startsWith('#')).map(line => line.split('=')));
const pause = async value => { if (value) await new Promise(resolve => setTimeout(resolve, Number(value))); };
if (COMMAND === 'docker') {
  if (args[0] === 'image') {
    appendFileSync(process.env.FAKE_CALLS, JSON.stringify(record) + '\\n');
    const filename = path.join(root, 'docker-images.json');
    const images = JSON.parse(readFileSync(filename, 'utf8'));
    const save = () => writeFileSync(filename, JSON.stringify(images));
    if (args[1] === 'inspect') {
      const ref = args.at(-1);
      if (!images[ref] || process.env.FAKE_IMAGE_INSPECT_FAILURE === ref) process.exit(1);
      process.stdout.write(images[ref] + '\\n');
    } else if (args[1] === 'tag') {
      if (process.env.FAKE_IMAGE_TAG_FAILURE || !images[args.at(-2)]) process.exit(1);
      images[args.at(-1)] = images[args.at(-2)]; save();
    } else if (args[1] === 'ls') {
      if (process.env.FAKE_IMAGE_LIST_FAILURE) process.exit(1);
      const repository = args.at(-1);
      for (const [ref, id] of Object.entries(images)) {
        const repo = ref.split('@')[0].split(':')[0];
        if (repo !== repository) continue;
        const digest = ref.includes('@') ? ref.split('@')[1] : '<none>';
        const tag = ref.includes('@') ? '<none>' : ref.split(':')[1];
        process.stdout.write([repo, tag, digest, id].join(' ') + '\\n');
      }
    } else if (args[1] === 'rm') {
      if (args.includes('--force') || args.includes('-f')) process.exit(98);
      if (process.env.FAKE_IMAGE_RM_FAILURE === args.at(-1)) process.exit(1);
      if (!images[args.at(-1)]) process.exit(1);
      delete images[args.at(-1)]; save();
    } else process.exit(99);
    process.exit(0);
  }
  if (args[0] === 'container') {
    appendFileSync(process.env.FAKE_CALLS, JSON.stringify(record) + '\\n');
    if (args[1] === 'ls' && args.includes('--quiet')) {
      if (process.env.FAKE_CONTAINER_LIST_FAILURE) process.exit(1);
      for (const service of ['backend', 'restaurant', 'admin', 'housing', 'mercurial']) {
        if (service !== 'mercurial' || existsSync(path.join(root, 'state', 'active-mercurial'))) process.stdout.write('current-' + service + '\\n');
      }
      const extra = JSON.parse(process.env.FAKE_EXTRA_CONTAINER_IMAGES || '[]');
      extra.forEach((_, i) => process.stdout.write('stopped-' + i + '\\n'));
      process.exit(0);
    }
    if (args[1] === 'inspect') {
      if (process.env.FAKE_CONTAINER_INSPECT_FAILURE) process.exit(1);
      const images = JSON.parse(readFileSync(path.join(root, 'docker-images.json'), 'utf8'));
      const refs = readRefs(path.join(root, 'image-refs.env'));
      const extra = JSON.parse(process.env.FAKE_EXTRA_CONTAINER_IMAGES || '[]');
      for (const id of args.slice(args.indexOf('--format') + 2)) {
        if (id.startsWith('stopped-')) process.stdout.write(extra[Number(id.split('-')[1])] + '\\n');
        else {
          const service = id.slice('current-'.length);
          const active = path.join(root, 'state', 'active-' + service);
          const ref = existsSync(active) ? readFileSync(active, 'utf8') : refs[service.toUpperCase() + '_IMAGE'];
          process.stdout.write(images[ref] + '\\n');
        }
      }
      process.exit(0);
    }
    if (process.env.FAKE_CODEX_STATE === 'unknown') process.exit(1);
    if (process.env.FAKE_CODEX_STATE) process.stdout.write('lpst-mercurial-codex-daily ' + process.env.FAKE_CODEX_STATE + '\\n');
    process.exit(0);
  }
  if (args[0] !== 'compose' || !args.includes('-p') || valueAfter('-p') !== 'lpst') process.exit(99);
  const refs = readRefs(valueAfter('--env-file'));
  const service = args.at(-1);
  if (args.includes('pull') || args.includes('up')) record.image = refs[service.toUpperCase() + '_IMAGE'];
  if (args.includes('exec')) {
    const command = args.slice(args.indexOf('exec') + 3);
    record.operation = ['pg_dump', 'pg_restore', 'createdb', 'dropdb'].find(name => command.some(arg => arg.includes(name))) || 'live-db';
    if (record.operation === 'pg_dump' && process.env.FAKE_REQUIRE_PRIVATE_DOCKER_CONFIG) {
      const config = process.env.DOCKER_CONFIG;
      const { statSync, readdirSync } = await import('node:fs');
      record.privateDockerConfig = Boolean(config && config.startsWith(root + '/state/') && existsSync(config) &&
        (statSync(config).mode & 0o777) === 0o700 && readdirSync(config).length === 0);
      if (!record.privateDockerConfig) {
        appendFileSync(process.env.FAKE_CALLS, JSON.stringify(record) + '\\n');
        process.exit(1);
      }
    }
    appendFileSync(process.env.FAKE_CALLS, JSON.stringify(record) + '\\n');
    if (process.env.FAKE_PG_SOCKET) {
      const { spawnSync } = await import('node:child_process');
      const result = spawnSync(command[0], command.slice(1), { input: readFileSync(0), env: { ...process.env, PGHOST: process.env.FAKE_PG_SOCKET, PGUSER: 'postgres', POSTGRES_USER: 'postgres', POSTGRES_DB: 'live_fixture' } });
      process.stdout.write(result.stdout || ''); process.stderr.write(result.stderr || '');
      process.exit(result.status ?? 1);
    }
    if (record.operation === 'live-db') process.stdout.write('live_fixture\\n');
    if (record.operation === 'pg_dump') {
      await pause(process.env.FAKE_DUMP_DELAY);
      process.stdout.write('PGDMP-fixture-only');
      if (process.env.FAKE_DUMP_FAILURE) { process.stderr.write('fixture-customer-details'); process.exit(1); }
    }
    if (record.operation === 'createdb' && process.env.FAKE_CREATE_FAILURE) process.exit(1);
    if (record.operation === 'pg_restore') {
      readFileSync(0);
      if (process.env.FAKE_RESTORE_FAILURE) { process.stderr.write('fixture-customer-details'); process.exit(1); }
    }
    process.exit(0);
  }
  appendFileSync(process.env.FAKE_CALLS, JSON.stringify(record) + '\\n');
  if (args.includes('config')) {
    if (!args.includes('--quiet')) process.exit(98);
    if (readFileSync(valueAfter('-f'), 'utf8').includes('INVALID_COMPOSE')) process.exit(1);
  } else if (args.includes('pull')) {
    await pause(process.env.FAKE_PULL_DELAY);
    if (record.image === process.env.FAKE_PULL_FAILURE) process.exit(1);
    const filename = path.join(root, 'docker-images.json');
    const images = JSON.parse(readFileSync(filename, 'utf8'));
    for (const ref of Object.values(readRefs(path.join(root, 'image-refs.env')))) {
      images[ref] ??= ref.split('@')[1];
    }
    images[record.image] = record.image.split('@')[1];
    writeFileSync(filename, JSON.stringify(images));
  } else if (args.includes('up')) {
    writeFileSync(path.join(root, 'state', 'active-' + service), record.image);
    await pause(process.env.FAKE_UP_DELAY);
    if (record.image === process.env.FAKE_UP_FAILURE) process.exit(1);
  } else if (args.includes('rm')) {
    if (service !== 'mercurial' || !args.includes('-s') || !args.includes('-f')) process.exit(97);
    if (process.env.FAKE_RM_FAILURE) process.exit(1);
    rmSync(path.join(root, 'state', 'active-' + service), { force: true });
  } else process.exit(97);
} else if (COMMAND === 'age') {
  appendFileSync(process.env.FAKE_CALLS, JSON.stringify(record) + '\\n');
  const input = readFileSync(0);
  if (process.env.FAKE_AGE_FAILURE) { process.stderr.write('fixture-customer-details'); process.exit(1); }
  process.stdout.write('age-encryption.org/v1\\n' + input.toString('base64'));
} else if (COMMAND === 'aws') {
  record.backupCredentials = process.env.AWS_ACCESS_KEY_ID === 'backup-fixture-id' && process.env.AWS_SECRET_ACCESS_KEY === 'backup-fixture-secret';
  record.inheritedProfile = process.env.AWS_PROFILE || process.env.AWS_SESSION_TOKEN || '';
  appendFileSync(process.env.FAKE_CALLS, JSON.stringify(record) + '\\n');
  const at = args.indexOf('cp');
  if (at < 0) process.exit(93);
  await pause(process.env.FAKE_UPLOAD_DELAY);
  if (process.env.FAKE_UPLOAD_FAILURE) { process.stderr.write('fixture-customer-details'); process.exit(1); }
  copyFileSync(args[at + 1], path.join(root, 'uploaded.age'));
  appendFileSync(process.env.FAKE_CALLS, JSON.stringify({ command: 'upload-complete' }) + '\\n');
} else if (COMMAND === 'curl') {
  appendFileSync(process.env.FAKE_CALLS, JSON.stringify(record) + '\\n');
  const services = { 'http://127.0.0.1:4000/health': 'backend', 'http://127.0.0.1:3000/': 'restaurant', 'http://127.0.0.1:3001/': 'admin', 'http://127.0.0.1:3002/': 'housing', 'http://127.0.0.1:3003/api/auth/ok': 'mercurial', 'http://127.0.0.1:3003/api/mercurial/inventories': 'mercurial' };
  const service = services[args.at(-1)];
  if (!service) process.exit(96);
  const filename = path.join(root, 'state', 'active-' + service);
  const active = existsSync(filename) ? readFileSync(filename, 'utf8') : '';
  const status = args.at(-1).endsWith('/inventories') ? (process.env.FAKE_INVENTORY_STATUS || '401') : (process.env.FAKE_AUTH_HTTP_STATUS && service === 'mercurial' ? process.env.FAKE_AUTH_HTTP_STATUS : (process.env.FAKE_HTTP_STATUS || '200'));
  process.stdout.write(process.env.FAKE_ALL_UNHEALTHY || active === process.env.FAKE_UNHEALTHY_IMAGE ? '503' : status);
} else if (COMMAND === 'caddy') {
  appendFileSync(process.env.FAKE_CALLS, JSON.stringify(record) + '\\n');
  if (!['adapt', 'validate'].includes(args[0])) process.exit(95);
  if (args[0] === 'adapt' && valueAfter('--adapter') !== 'caddyfile') process.exit(95);
  await pause(process.env.FAKE_CADDY_DELAY);
  const source = readFileSync(valueAfter('--config') === '-' ? 0 : valueAfter('--config'), 'utf8');
  if (source.includes('INVALID_CADDY')) process.exit(1);
  if (args[0] === 'adapt') process.stdout.write(JSON.stringify({ fixture_source: source }));
} else if (COMMAND === 'systemctl') {
  appendFileSync(process.env.FAKE_CALLS, JSON.stringify(record) + '\\n');
  if (process.env.FAKE_CODEX_STOP && args.join(' ') === 'stop lpst-mercurial-mailboxes.service') {
    process.exit(process.env.FAKE_CODEX_STOP === 'fail' ? 1 : 0);
  }
  if (args.join(' ') !== 'reload caddy') process.exit(94);
  const marker = path.join(root, 'state', 'reload-failed');
  if (process.env.FAKE_RELOAD_FAILURE && !existsSync(marker)) { writeFileSync(marker, '1'); process.exit(1); }
} else if (COMMAND === 'cp') {
  if (process.env.FAKE_ROLLBACK_COPY_FAILURE && args.at(-2)?.endsWith('/previous/compose.yaml')) {
    writeFileSync(args.at(-1), 'PARTIAL');
    process.exit(1);
  }
  const { spawnSync } = await import('node:child_process');
  process.exit(spawnSync('/bin/cp', args, { stdio: 'inherit' }).status ?? 1);
}
`;

const fixture = async (t, { sourceDirectory = runtime } = {}) => {
  assert.equal(
    process.platform,
    'linux',
    'run deployment tests on Linux with real flock (see test-deploy.sh)'
  );
  const root = await mkdtemp(path.join(tmpdir(), 'lpst-deploy-test-'));
  const cleanup = [];
  t.onTestFinished(async () => {
    for (const cleanUpFixture of cleanup.toReversed()) {
      await cleanUpFixture();
    }
    await rm(root, { force: true, recursive: true });
  });
  await chmod(root, 0o755);
  await writeFile(`${root}/calls.jsonl`, '', { mode: 0o666 });
  await chmod(`${root}/calls.jsonl`, 0o666);
  for (const name of [
    'env',
    'scripts',
    'state',
    'staging',
    'bin',
    'data/postgres',
  ]) {
    await mkdir(path.join(root, name), { recursive: true });
  }
  for (const service of [
    'backend',
    'postgres',
    'restaurant',
    'admin',
    'housing',
  ]) {
    await writeFile(
      path.join(root, 'env', `${service}.env`),
      'FIXTURE_ONLY=not-a-secret\n'
    );
  }
  await writeFile(
    path.join(root, 'data/postgres', 'sentinel'),
    'database must survive'
  );
  await writeFile(path.join(root, 'image-refs.env'), refsText(previous));
  await writeFile(
    path.join(root, 'docker-images.json'),
    JSON.stringify(
      Object.fromEntries(
        Object.values(previous).map((ref) => [ref, ref.split('@')[1]])
      )
    )
  );
  await writeFile(path.join(root, 'meminfo'), 'MemAvailable: 4194304 kB\n');
  await writeFile(path.join(root, 'compose.yaml'), 'old compose\n');
  await writeFile(path.join(root, 'Caddyfile'), 'old Caddy\n');
  await writeFile(path.join(root, 'host-Caddyfile'), 'old Caddy\n');
  for (const name of [
    'deploy-service.sh',
    'apply-config.sh',
    'check-service.sh',
    'backup-db.sh',
    'restore-db.sh',
    'check-mercurial-env.py',
    'install-mercurial-runtime.sh',
  ]) {
    const source = path.join(sourceDirectory, 'scripts', name);
    assert.ok(
      existsSync(source),
      `${name} is required to implement the deployment contract`
    );
    const destination = path.join(root, 'scripts', name);
    await copyFile(source, destination);
    // Linux copyFile preserves the checkout's runner UID/GID. Model the trusted
    // root installer only on these disposable copies, never on the source tree.
    await chown(destination, 0, 0);
  }
  for (const command of [
    'docker',
    'curl',
    'caddy',
    'systemctl',
    'cp',
    'age',
    'aws',
  ]) {
    await writeFile(
      path.join(root, 'bin', command),
      `#!/usr/bin/env node\n${fakeSource.replaceAll('COMMAND', JSON.stringify(command))}`,
      { mode: 0o755 }
    );
  }
  await writeFile(
    `${root}/env/backup.env`,
    'BACKUP_ENDPOINT=https://0123456789abcdef0123456789abcdef.eu.r2.cloudflarestorage.com\nBACKUP_REGION=auto\nBACKUP_BUCKET=lpst-db-backups\nBACKUP_ACCESS_KEY_ID=backup-fixture-id\nBACKUP_SECRET_ACCESS_KEY=backup-fixture-secret\nAGE_BACKUP_RECIPIENT=age1fixture-only\n',
    { mode: 0o600 }
  );
  await writeFile(`${root}/identity`, 'fixture identity', { mode: 0o600 });
  const env = {
    ...Object.fromEntries(
      Object.entries(process.env).filter(
        ([key]) => !key.startsWith('FAKE_') || key === 'FAKE_CALLS'
      )
    ),
    FAKE_CALLS: `${root}/calls.jsonl`,
    LPST_CADDY_CONFIG: `${root}/host-Caddyfile`,
    LPST_CONFIG_HISTORY: `${root}/config-history`,
    // Two real Node curl shims must boot across the whole-second clock boundary,
    // including when the pinned amd64 fixture runs under emulation.
    LPST_HEALTH_TIMEOUT_SECONDS: '3',
    LPST_MEMINFO: `${root}/meminfo`,
    LPST_ROOT: root,
    PATH: `${root}/bin:${process.env.PATH}`,
  };
  // Child-process completion is a callback API; keep error and close events on this Promise bridge.
  const start = (name, args = [], overrides = {}) => {
    const child = spawn('bash', [path.join(root, 'scripts', name), ...args], {
      detached: true,
      env: { ...env, ...overrides },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stderr = '';
    let stdout = '';
    child.stdout.on('data', (data) => (stdout += data));
    child.stderr.on('data', (data) => (stderr += data));
    const result = new Promise((resolve, reject) => {
      child.on('error', reject);
      child.on('close', (code, signal) =>
        resolve({ code, signal, stderr, stdout })
      );
    });
    return { child, result };
  };
  const calls = async () => {
    if (!existsSync(env.FAKE_CALLS)) {
      return [];
    }
    const recorded = await readFile(env.FAKE_CALLS, 'utf-8');
    return recorded
      .trim()
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line));
  };
  return {
    beforeCleanup: (callback) => cleanup.push(callback),
    calls,
    env,
    refs: async () =>
      parseRefs(await readFile(`${root}/image-refs.env`, 'utf-8')),
    root,
    run: (name, args, overrides) => start(name, args, overrides).result,
    start,
  };
};

const stage = async (
  f,
  { refs = false, compose = 'new compose\n', caddy = 'new Caddy\n' } = {}
) => {
  const directory = await mkdtemp(`${f.root}/staging/config.`);
  await mkdir(`${directory}/scripts`);
  await writeFile(`${directory}/compose.yaml`, compose);
  await writeFile(`${directory}/Caddyfile`, caddy);
  for (const name of [
    'deploy-service.sh',
    'apply-config.sh',
    'check-service.sh',
    'backup-db.sh',
    'restore-db.sh',
    'check-mercurial-env.py',
  ]) {
    await copyFile(`${f.root}/scripts/${name}`, `${directory}/scripts/${name}`);
  }
  if (refs) {
    await writeFile(`${directory}/image-refs.env`, refsText(previous));
  }
  return directory;
};

export { runtime, image, previous, refsText, fixture, stage };
