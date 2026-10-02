import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, writeFile, readFile, rm, copyFile, symlink, chmod } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const runtime = fileURLToPath(new URL('../', import.meta.url));
const repositories = {
  backend: 'lepetitsaintthomas/backend', restaurant: 'lepetitsaintthomas/web-restaurant',
  admin: 'lepetitsaintthomas/web-admin', housing: 'lepetitsaintthomas/web-housing',
};
const image = (service, digit) => `${repositories[service]}@sha256:${digit.repeat(64)}`;
const previous = { BACKEND_IMAGE: image('backend', '1'), RESTAURANT_IMAGE: image('restaurant', '2'), ADMIN_IMAGE: image('admin', '3'), HOUSING_IMAGE: image('housing', '4') };
const refsText = refs => Object.entries(refs).map(([key, value]) => `${key}=${value}\n`).join('');
const parseRefs = text => Object.fromEntries(text.trim().split('\n').filter(line => line && !line.startsWith('#')).map(line => line.split('=')));

// Only external commands are faked. The scripts, flock, filesystem transactions,
// child processes and concurrent writers are real Linux behavior.
const fakeSource = `
import { appendFileSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
const args = process.argv.slice(2);
const root = process.env.LPST_ROOT;
const record = { command: COMMAND, args };
const valueAfter = flag => args[args.indexOf(flag) + 1];
const readRefs = filename => Object.fromEntries(readFileSync(filename, 'utf8').trim().split('\\n').filter(line => line && !line.startsWith('#')).map(line => line.split('=')));
const pause = async value => { if (value) await new Promise(resolve => setTimeout(resolve, Number(value))); };
if (COMMAND === 'docker') {
  if (args[0] !== 'compose' || !args.includes('-p') || valueAfter('-p') !== 'lpst') process.exit(99);
  const refs = readRefs(valueAfter('--env-file'));
  const service = args.at(-1);
  if (args.includes('pull') || args.includes('up')) record.image = refs[service.toUpperCase() + '_IMAGE'];
  appendFileSync(process.env.FAKE_CALLS, JSON.stringify(record) + '\\n');
  if (args.includes('config')) {
    if (!args.includes('--quiet')) process.exit(98);
    if (readFileSync(valueAfter('-f'), 'utf8').includes('INVALID_COMPOSE')) process.exit(1);
  } else if (args.includes('pull')) {
    await pause(process.env.FAKE_PULL_DELAY);
    if (record.image === process.env.FAKE_PULL_FAILURE) process.exit(1);
  } else if (args.includes('up')) {
    writeFileSync(path.join(root, 'state', 'active-' + service), record.image);
    await pause(process.env.FAKE_UP_DELAY);
    if (record.image === process.env.FAKE_UP_FAILURE) process.exit(1);
  } else process.exit(97);
} else if (COMMAND === 'curl') {
  appendFileSync(process.env.FAKE_CALLS, JSON.stringify(record) + '\\n');
  const services = { 'http://127.0.0.1:4000/health': 'backend', 'http://127.0.0.1:3000/': 'restaurant', 'http://127.0.0.1:3001/': 'admin', 'http://127.0.0.1:3002/': 'housing' };
  const service = services[args.at(-1)];
  if (!service) process.exit(96);
  const filename = path.join(root, 'state', 'active-' + service);
  const active = existsSync(filename) ? readFileSync(filename, 'utf8') : '';
  process.stdout.write(process.env.FAKE_ALL_UNHEALTHY || active === process.env.FAKE_UNHEALTHY_IMAGE ? '503' : (process.env.FAKE_HTTP_STATUS || '200'));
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

async function fixture(t) {
  assert.equal(process.platform, 'linux', 'run deployment tests on Linux with real flock (see test-deploy.sh)');
  const root = await mkdtemp(path.join(tmpdir(), 'lpst-deploy-test-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await chmod(root, 0o755);
  await writeFile(`${root}/calls.jsonl`, '', { mode: 0o666 });
  await chmod(`${root}/calls.jsonl`, 0o666);
  for (const name of ['env', 'scripts', 'state', 'staging', 'bin', 'data/postgres']) await mkdir(path.join(root, name), { recursive: true });
  for (const service of ['backend', 'postgres', 'restaurant', 'admin', 'housing']) await writeFile(path.join(root, 'env', `${service}.env`), 'FIXTURE_ONLY=not-a-secret\n');
  await writeFile(path.join(root, 'data/postgres', 'sentinel'), 'database must survive');
  await writeFile(path.join(root, 'image-refs.env'), refsText(previous));
  await writeFile(path.join(root, 'compose.yaml'), 'old compose\n');
  await writeFile(path.join(root, 'Caddyfile'), 'old Caddy\n');
  await writeFile(path.join(root, 'host-Caddyfile'), 'old Caddy\n');
  for (const name of ['deploy-service.sh', 'apply-config.sh', 'check-service.sh']) {
    const source = path.join(runtime, 'scripts', name);
    assert.ok(existsSync(source), `${name} is required to implement the deployment contract`);
    await copyFile(source, path.join(root, 'scripts', name));
  }
  for (const command of ['docker', 'curl', 'caddy', 'systemctl', 'cp']) {
    await writeFile(path.join(root, 'bin', command), '#!/usr/bin/env node\n' + fakeSource.replaceAll('COMMAND', JSON.stringify(command)), { mode: 0o755 });
  }
  const env = { ...process.env, PATH: `${root}/bin:${process.env.PATH}`, LPST_ROOT: root, LPST_CADDY_CONFIG: `${root}/host-Caddyfile`, LPST_CONFIG_HISTORY: `${root}/config-history`, LPST_HEALTH_TIMEOUT_SECONDS: '1', FAKE_CALLS: `${root}/calls.jsonl` };
  for (const key of Object.keys(env)) if (key.startsWith('FAKE_') && key !== 'FAKE_CALLS') delete env[key];
  const start = (name, args = [], overrides = {}) => {
    const child = spawn('bash', [path.join(root, 'scripts', name), ...args], { env: { ...env, ...overrides }, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '', stderr = '';
    child.stdout.on('data', data => stdout += data);
    child.stderr.on('data', data => stderr += data);
    const result = new Promise((resolve, reject) => {
      child.on('error', reject);
      child.on('close', (code, signal) => resolve({ code, signal, stdout, stderr }));
    });
    return { child, result };
  };
  const calls = async () => existsSync(env.FAKE_CALLS) ? (await readFile(env.FAKE_CALLS, 'utf8')).trim().split('\n').filter(Boolean).map(line => JSON.parse(line)) : [];
  return { root, env, start, run: (name, args, overrides) => start(name, args, overrides).result, calls, refs: async () => parseRefs(await readFile(`${root}/image-refs.env`, 'utf8')) };
}

async function stage(f, { refs = false, compose = 'new compose\n', caddy = 'new Caddy\n' } = {}) {
  const directory = await mkdtemp(`${f.root}/staging/config.`);
  await mkdir(`${directory}/scripts`);
  await writeFile(`${directory}/compose.yaml`, compose);
  await writeFile(`${directory}/Caddyfile`, caddy);
  for (const name of ['deploy-service.sh', 'apply-config.sh', 'check-service.sh']) await copyFile(`${f.root}/scripts/${name}`, `${directory}/scripts/${name}`);
  if (refs) await writeFile(`${directory}/image-refs.env`, refsText(previous));
  return directory;
}

const upCalls = calls => calls.filter(call => call.command === 'docker' && call.args.includes('up'));
function assertTargeted(calls, service) {
  assert.ok(calls.filter(call => call.command === 'docker').every(call => !call.args.includes('down') && !call.args.includes('--renew-anon-volumes')));
  assert.ok(upCalls(calls).every(call => call.args.includes('--no-deps') && call.args.at(-1) === service));
}

test('an admin rollout changes exactly its image and never recreates PostgreSQL', async t => {
  const f = await fixture(t), candidate = image('admin', 'a');
  const result = await f.run('deploy-service.sh', ['admin', candidate], { ADMIN_IMAGE: image('admin', 'f') });
  assert.equal(result.code, 0, result.stderr);
  assert.deepEqual(await f.refs(), { ...previous, ADMIN_IMAGE: candidate });
  const calls = await f.calls();
  assert.equal(upCalls(calls).length, 1);
  assert.equal(upCalls(calls)[0].image, candidate, 'inherited environment cannot override saved image state');
  assertTargeted(calls, 'admin');
  assert.equal(await readFile(`${f.root}/data/postgres/sentinel`, 'utf8'), 'database must survive');
});

test('rejects unsupported services, foreign repositories, tags and malformed digests before touching Docker or refs', async t => {
  const f = await fixture(t);
  for (const args of [ ['postgres', image('backend', 'a')], ['admin', image('housing', 'a')], ['admin', 'lepetitsaintthomas/web-admin:latest'], ['admin', image('admin', 'A')], ['admin', image('admin', 'a') + ';touch /tmp/unwanted'], ['admin'], ['admin', image('admin', 'a'), 'extra'] ]) {
    assert.notEqual((await f.run('deploy-service.sh', args)).code, 0, args.join(' '));
  }
  assert.deepEqual(await f.refs(), previous);
  assert.deepEqual(await f.calls(), []);
});

test('image state is validated as data and never sourced as shell code', async t => {
  const f = await fixture(t);
  const sentinel = `${f.root}/executed`;
  for (const malformed of [refsText(previous) + `EXTRA=$(touch ${sentinel})\n`, refsText(previous) + `ADMIN_IMAGE=${image('admin', 'a')}\n`, refsText({ ...previous, BACKEND_IMAGE: image('admin', 'a') })]) {
    await writeFile(`${f.root}/image-refs.env`, malformed);
    assert.notEqual((await f.run('deploy-service.sh', ['admin', image('admin', 'a')])).code, 0);
    assert.equal(await readFile(`${f.root}/image-refs.env`, 'utf8'), malformed);
  }
  assert.equal(existsSync(sentinel), false);
  assert.deepEqual(await f.calls(), []);
});

test('two concurrent service deployments preserve both references and serialize the whole rollout', async t => {
  const f = await fixture(t);
  const results = await Promise.all([
    f.run('deploy-service.sh', ['admin', image('admin', 'a')], { FAKE_PULL_DELAY: '250' }),
    f.run('deploy-service.sh', ['housing', image('housing', 'b')], { FAKE_PULL_DELAY: '250' }),
  ]);
  assert.ok(results.every(result => result.code === 0), JSON.stringify(results));
  assert.deepEqual(await f.refs(), { ...previous, ADMIN_IMAGE: image('admin', 'a'), HOUSING_IMAGE: image('housing', 'b') });
  const operations = (await f.calls()).filter(call => call.command === 'docker' && (call.args.includes('pull') || call.args.includes('up')));
  assert.equal(operations.length, 4);
  assert.equal(operations[0].args.at(-1), operations[1].args.at(-1));
  assert.equal(operations[2].args.at(-1), operations[3].args.at(-1));
  assert.notEqual(operations[0].args.at(-1), operations[2].args.at(-1));
});

test('failed housing rollout restores its previous image and preserves other refs while reporting failure', async t => {
  const f = await fixture(t), candidate = image('housing', 'b');
  const result = await f.run('deploy-service.sh', ['housing', candidate], { FAKE_UNHEALTHY_IMAGE: candidate });
  assert.notEqual(result.code, 0);
  assert.deepEqual(await f.refs(), previous);
  const calls = await f.calls();
  assert.deepEqual(upCalls(calls).map(call => call.image), [candidate, previous.HOUSING_IMAGE]);
  assertTargeted(calls, 'housing');
  assert.equal(await readFile(`${f.root}/state/active-housing`, 'utf8'), previous.HOUSING_IMAGE);
});

test('Compose startup failure also restores the old image; pull failure changes no running service', async t => {
  const f = await fixture(t), candidate = image('restaurant', 'a');
  assert.notEqual((await f.run('deploy-service.sh', ['restaurant', candidate], { FAKE_PULL_FAILURE: candidate })).code, 0);
  assert.deepEqual(await f.refs(), previous);
  assert.equal(upCalls(await f.calls()).length, 0);
  assert.notEqual((await f.run('deploy-service.sh', ['restaurant', candidate], { FAKE_UP_FAILURE: candidate })).code, 0);
  assert.deepEqual(await f.refs(), previous);
  assert.deepEqual(upCalls(await f.calls()).map(call => call.image), [candidate, previous.RESTAURANT_IMAGE]);
});

test('rollback health failure preserves old refs and reports that recovery needs attention', async t => {
  const f = await fixture(t);
  const result = await f.run('deploy-service.sh', ['backend', image('backend', 'a')], { FAKE_ALL_UNHEALTHY: '1' });
  assert.notEqual(result.code, 0);
  assert.deepEqual(await f.refs(), previous);
  assert.match(result.stderr, /rollback.*(failed|unhealthy|attention)/i);
});

test('loopback health checks use the four correct URLs and accept redirects without following them', async t => {
  const f = await fixture(t);
  for (const service of ['backend', 'restaurant', 'admin', 'housing']) assert.equal((await f.run('check-service.sh', [service], { FAKE_HTTP_STATUS: '307' })).code, 0);
  const calls = await f.calls();
  assert.deepEqual(calls.map(call => call.args.at(-1)), ['http://127.0.0.1:4000/health', 'http://127.0.0.1:3000/', 'http://127.0.0.1:3001/', 'http://127.0.0.1:3002/']);
  assert.ok(calls.every(call => !call.args.includes('-L') && !call.args.includes('--location')));
  const before = performance.now();
  assert.notEqual((await f.run('check-service.sh', ['admin'], { FAKE_ALL_UNHEALTHY: '1' })).code, 0);
  assert.ok(performance.now() - before < 3000, 'one-second timeout must bound an unhealthy check');
  assert.notEqual((await f.run('check-service.sh', ['admin'], { LPST_HEALTH_TIMEOUT_SECONDS: '121' })).code, 0);
});

test('Caddy or Compose validation failure preserves all installed config and database files', async t => {
  const f = await fixture(t);
  for (const options of [{ caddy: 'INVALID_CADDY\n' }, { compose: 'INVALID_COMPOSE\n' }]) {
    assert.notEqual((await f.run('apply-config.sh', [await stage(f, options)])).code, 0);
    assert.equal(await readFile(`${f.root}/compose.yaml`, 'utf8'), 'old compose\n');
    assert.equal(await readFile(`${f.root}/Caddyfile`, 'utf8'), 'old Caddy\n');
    assert.equal(await readFile(`${f.root}/host-Caddyfile`, 'utf8'), 'old Caddy\n');
    assert.deepEqual(await f.refs(), previous);
    assert.equal(await readFile(`${f.root}/data/postgres/sentinel`, 'utf8'), 'database must survive');
  }
  assert.equal(upCalls(await f.calls()).length, 0);
  assert.ok((await f.calls()).every(call => call.command !== 'systemctl'));
});

test('config installation preserves live image refs, reloads Caddy and never starts containers', async t => {
  const f = await fixture(t), directory = await stage(f);
  const result = await f.run('apply-config.sh', [directory]);
  assert.equal(result.code, 0, result.stderr);
  assert.equal(await readFile(`${f.root}/compose.yaml`, 'utf8'), 'new compose\n');
  assert.equal(await readFile(`${f.root}/host-Caddyfile`, 'utf8'), 'new Caddy\n');
  assert.deepEqual(await f.refs(), previous);
  assert.equal(upCalls(await f.calls()).length, 0);
  assert.equal((await f.calls()).filter(call => call.command === 'systemctl').length, 1);
  assert.equal((await f.run('apply-config.sh', [directory])).code, 0);
  assert.equal((await f.calls()).filter(call => call.command === 'systemctl').length, 1, 'unchanged Caddy config needs no reload');
});

test('Caddy reload failure restores previous files and reloads the previous Caddy config', async t => {
  const f = await fixture(t);
  const result = await f.run('apply-config.sh', [await stage(f)], { FAKE_RELOAD_FAILURE: '1' });
  assert.notEqual(result.code, 0);
  assert.equal(await readFile(`${f.root}/compose.yaml`, 'utf8'), 'old compose\n');
  assert.equal(await readFile(`${f.root}/host-Caddyfile`, 'utf8'), 'old Caddy\n');
  assert.equal((await f.calls()).filter(call => call.command === 'systemctl').length, 2);
  assert.deepEqual(await f.refs(), previous);
});

test('failed rollback copying cannot replace a complete config with a partial file', async t => {
  const f = await fixture(t);
  const result = await f.run('apply-config.sh', [await stage(f)], { FAKE_RELOAD_FAILURE: '1', FAKE_ROLLBACK_COPY_FAILURE: '1' });
  assert.notEqual(result.code, 0);
  assert.equal(await readFile(`${f.root}/compose.yaml`, 'utf8'), 'new compose\n', 'keep the complete installed file when recovery copying fails');
  assert.match(result.stderr, /Configuration rollback failed/i);
});

test('real Caddy validation cannot write to a protected file before the installer transaction', async t => {
  const f = await fixture(t);
  assert.ok(existsSync('/usr/bin/caddy'), 'real Caddy is required; run test-deploy.sh');
  await writeFile(`${f.root}/bin/caddy`, '#!/bin/bash\nexec /usr/bin/caddy "$@"\n', { mode: 0o755 });
  await mkdir(`${f.root}/protected`, { mode: 0o700 });
  const sentinel = `${f.root}/protected/live`;
  await writeFile(sentinel, 'protected configuration\n', { mode: 0o600 });
  const caddy = `{\n log default {\n  output file ${sentinel}\n }\n}\nhttp://localhost {\n respond "ok"\n}\n`;
  const result = await f.run('apply-config.sh', [await stage(f, { caddy })]);
  assert.notEqual(result.code, 0, 'filesystem logging must be rejected before provisioning');
  assert.equal(await readFile(sentinel, 'utf8'), 'protected configuration\n');
  assert.equal(await readFile(`${f.root}/compose.yaml`, 'utf8'), 'old compose\n');
  assert.equal(await readFile(`${f.root}/host-Caddyfile`, 'utf8'), 'old Caddy\n');
});

test('configuration validation rejects external Caddy imports', async t => {
  const f = await fixture(t);
  await writeFile(`${f.root}/bin/caddy`, '#!/bin/bash\nexec /usr/bin/caddy "$@"\n', { mode: 0o755 });
  await writeFile(`${f.root}/external-snippet`, 'respond "external"\n');
  const caddy = `http://localhost {\n import ${f.root}/external-snippet\n}\n`;
  assert.notEqual((await f.run('apply-config.sh', [await stage(f, { caddy })])).code, 0);
  assert.equal(await readFile(`${f.root}/host-Caddyfile`, 'utf8'), 'old Caddy\n');
});

test('real shared Caddy configuration validates and installs with restricted privileges', async t => {
  const f = await fixture(t);
  const uids = `${f.root}/validation-uids`;
  await chmod(f.root, 0o755);
  await writeFile(uids, '', { mode: 0o666 });
  await chmod(uids, 0o666);
  await writeFile(`${f.root}/bin/caddy`, '#!/bin/bash\nid -u >> "$FAKE_CADDY_UIDS"\nexec /usr/bin/caddy "$@"\n', { mode: 0o755 });
  const directory = await stage(f, { caddy: await readFile(`${runtime}/Caddyfile`, 'utf8') });
  const result = await f.run('apply-config.sh', [directory], { FAKE_CADDY_UIDS: uids });
  assert.equal(result.code, 0, result.stderr);
  assert.equal(await readFile(`${f.root}/host-Caddyfile`, 'utf8'), await readFile(`${runtime}/Caddyfile`, 'utf8'));
  const recorded = (await readFile(uids, 'utf8')).trim().split('\n');
  assert.ok(recorded.length > 0 && recorded.every(uid => uid !== '0'), 'Caddy configuration must never be provisioned as root');
});

test('first installation accepts bootstrap refs and leaves PostgreSQL-only startup to the operator', async t => {
  const f = await fixture(t);
  for (const filename of ['compose.yaml', 'Caddyfile', 'image-refs.env']) await rm(`${f.root}/${filename}`);
  const result = await f.run('apply-config.sh', [await stage(f, { refs: true })]);
  assert.equal(result.code, 0, result.stderr);
  assert.deepEqual(await f.refs(), previous);
  assert.equal(upCalls(await f.calls()).length, 0, 'no backend before data restore');
});

test('rejects unsafe staging paths, symlinked content, unknown files and bootstrap refs on an existing stack', async t => {
  const f = await fixture(t);
  const outside = await mkdtemp(path.join(tmpdir(), 'lpst-outside-'));
  t.after(() => rm(outside, { recursive: true, force: true }));
  assert.notEqual((await f.run('apply-config.sh', [outside])).code, 0);
  const linked = `${f.root}/staging/config.linked`;
  await symlink(await stage(f), linked);
  assert.notEqual((await f.run('apply-config.sh', [linked])).code, 0);
  const linkedFile = await stage(f);
  await rm(`${linkedFile}/Caddyfile`);
  await symlink(`${f.root}/host-Caddyfile`, `${linkedFile}/Caddyfile`);
  assert.notEqual((await f.run('apply-config.sh', [linkedFile])).code, 0);
  const unexpected = await stage(f);
  await writeFile(`${unexpected}/scripts/run-as-root.sh`, '#!/bin/bash\ntouch /tmp/unwanted\n');
  assert.notEqual((await f.run('apply-config.sh', [unexpected])).code, 0);
  assert.notEqual((await f.run('apply-config.sh', [await stage(f, { refs: true })])).code, 0);
  assert.deepEqual(await f.calls(), []);
  assert.deepEqual(await f.refs(), previous);
});

test('configuration installation and service deployment share one lock', async t => {
  const f = await fixture(t), directory = await stage(f);
  const apply = f.start('apply-config.sh', [directory], { FAKE_CADDY_DELAY: '300' });
  // Begin the rollout while configuration validation holds the lock.
  for (let attempt = 0; attempt < 100 && !(await f.calls()).some(call => call.command === 'caddy'); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
  const deploy = f.start('deploy-service.sh', ['admin', image('admin', 'a')]);
  const results = await Promise.all([apply.result, deploy.result]);
  assert.ok(results.every(result => result.code === 0), JSON.stringify(results));
  const calls = await f.calls();
  assert.ok(calls.findIndex(call => call.command === 'systemctl') < calls.findIndex(call => call.command === 'docker' && call.args.includes('pull')));
  assert.deepEqual(await f.refs(), { ...previous, ADMIN_IMAGE: image('admin', 'a') });
});
