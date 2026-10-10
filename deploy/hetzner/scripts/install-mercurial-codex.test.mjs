import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import {
  chmodSync,
  chownSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

import { test } from 'vitest';

const runtime = path.resolve(import.meta.dirname, '..');
const installer = path.join(runtime, 'scripts/install-mercurial-codex.sh');
const fixture = (t) => {
  assert.equal(process.platform, 'linux');
  assert.equal(process.getuid(), 0);
  mkdirSync('/opt/lpst-codex-tests', { mode: 0o700, recursive: true });
  const root = mkdtempSync('/opt/lpst-codex-tests/install-');
  t.onTestFinished(() => rmSync(root, { force: true, recursive: true }));
  for (const dir of [
    'payload',
    'shared',
    'shared/scripts',
    'shared/env',
    'shared/state',
    'protected',
    'units',
    'bin',
  ]) {
    mkdirSync(path.join(root, dir), { mode: 0o700 });
  }
  const payload = path.join(root, 'payload');
  const codexRoot = path.join(root, 'protected');
  chmodSync(codexRoot, 0o755);
  chownSync(path.join(root, 'shared'), 1000, 1000);
  for (const name of ['codex.tar.gz', 'helper.tar.gz']) {
    copyFileSync(`/opt/codex-assets/${name}`, path.join(payload, name));
  }
  copyFileSync(
    path.resolve('services/mercurial/codex-runner/runner.py'),
    path.join(payload, 'runner.py')
  );
  copyFileSync(
    path.join(runtime, 'compose.yaml'),
    path.join(payload, 'compose.yaml')
  );
  copyFileSync(
    path.join(runtime, 'scripts/run-mercurial-codex.sh'),
    path.join(payload, 'run-mercurial-codex.sh')
  );
  copyFileSync(
    path.join(runtime, 'scripts/verify-mercurial-codex-idle.sh'),
    path.join(payload, 'verify-mercurial-codex-idle.sh')
  );
  copyFileSync(
    path.join(runtime, 'systemd/lpst-mercurial-codex-runner.service'),
    path.join(payload, 'lpst-mercurial-codex-runner.service')
  );
  const bindings = path.join(root, 'bindings.json');
  writeFileSync(
    bindings,
    JSON.stringify({
      bindings: [
        {
          emailAddress: 'admin@lepetitsaintthomas.com',
          establishmentId: 'tenant',
          googleAccountId: 'admin-google',
          linkId: 'link_admin',
          mailboxId: 'fixture-admin',
          ownerUserId: 'owner',
        },
        {
          emailAddress: 'david.bourmaud@gmail.com',
          establishmentId: 'tenant',
          googleAccountId: 'david-google',
          linkId: 'link_david',
          mailboxId: 'fixture-david',
          ownerUserId: 'owner',
        },
      ],
      connector: 'connector_fixture',
    }),
    { mode: 0o600 }
  );
  writeFileSync(
    path.join(root, 'shared/env/mercurial.env'),
    'DATABASE_URL=PRIVATE_SENTINEL\n',
    { mode: 0o600 }
  );
  for (const command of ['systemctl', 'systemd-analyze', 'docker']) {
    writeFileSync(
      path.join(root, 'bin', command),
      `#!/bin/bash\nprintf '%s %s\\n' '${command}' "$*" >> "$LPST_ROOT/calls"\nif [[ \${FAIL_COMMAND:-} == '${command}' ]]; then [[ '${command}' == systemctl && $1 != start ]]; fi\n`,
      { mode: 0o755 }
    );
  }
  const env = {
    ...process.env,
    LPST_CODEX_ROOT: codexRoot,
    LPST_ROOT: path.join(root, 'shared'),
    LPST_SYSTEMD_DIR: path.join(root, 'units'),
    PATH: `${root}/bin:${process.env.PATH}`,
  };
  const run = (extra = {}) =>
    spawnSync('bash', [installer, payload, bindings], {
      encoding: 'utf-8',
      env: { ...env, ...extra },
      timeout: 20_000,
    });
  return { bindings, codexRoot, payload, root, run };
};

test('isolated runner install preserves the existing login, is idempotent and activates no timer', (t) => {
  const f = fixture(t);
  const auth = '/var/lib/lpst-codex-trial/auth.json';
  const prior = readFileSync(auth);
  const before = statSync(auth);
  for (let n = 0; n < 2; n += 1) {
    const r = f.run();
    assert.equal(r.status, 0, r.stderr);
    assert.doesNotMatch(r.stdout + r.stderr, /PRIVATE_SENTINEL/u);
  }
  assert.deepEqual(readFileSync(auth), prior);
  assert.equal(statSync(auth).uid, before.uid);
  assert.equal(statSync(auth).mode, before.mode);
  const config = JSON.parse(
    readFileSync(path.join(f.codexRoot, 'runtime/config.json'), 'utf-8')
  );
  assert.equal(config.home, '/var/lib/lpst-codex-trial');
  assert.deepEqual(config.allowedUids, [1000]);
  assert.equal(
    statSync(path.join(f.codexRoot, 'runtime/config.json')).mode % 0o1000,
    0o440
  );
  assert.equal(statSync(path.join(f.codexRoot, 'bridge')).gid, 62_866);
  const calls = readFileSync(path.join(f.root, 'shared/calls'), 'utf-8');
  assert.doesNotMatch(calls, /enable|mailboxes|timer/u);
  const groups = spawnSync('id', ['-Gn', 'lpst-codex-trial'], {
    encoding: 'utf-8',
  })
    .stdout.trim()
    .split(' ');
  assert.ok(groups.includes('lpst-codex-bridge'));
  assert.ok(!groups.includes('docker') && !groups.includes('deploy'));
  const read = spawnSync('runuser', ['-u', 'node', '--', 'cat', auth], {
    encoding: 'utf-8',
  });
  assert.notEqual(read.status, 0);
  const version = spawnSync(
    path.join(f.codexRoot, 'runtime/bin/codex'),
    ['--version'],
    { encoding: 'utf-8' }
  );
  assert.equal(version.status, 0, version.stderr);
  assert.match(version.stdout, /0\.160\.0/u);
});

for (const [name, corrupt] of [
  ['writable staging ancestor', (f) => chmodSync(f.payload, 0o777)],
  [
    'linked staging ancestor',
    (f) => {
      const target = path.join(f.root, 'actual');
      renameSync(f.payload, target);
      symlinkSync(target, f.payload);
    },
  ],
  [
    'wrong main digest',
    (f) => writeFileSync(path.join(f.payload, 'codex.tar.gz'), 'bad'),
  ],
  [
    'wrong helper digest',
    (f) => writeFileSync(path.join(f.payload, 'helper.tar.gz'), 'bad'),
  ],
  [
    'foreign mailbox',
    (f) => {
      const config = JSON.parse(readFileSync(f.bindings, 'utf-8'));
      config.bindings[0].emailAddress = 'foreign@example.invalid';
      writeFileSync(f.bindings, JSON.stringify(config));
    },
  ],
]) {
  test(`${name} is rejected without installing a runner`, (t) => {
    const f = fixture(t);
    corrupt(f);
    const result = f.run();
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Unsafe|digest/u);
    assert.equal(
      existsSync(path.join(f.codexRoot, 'runtime/config.json')),
      false
    );
  });
}

test('failed service start rolls the prior installed runner back and keeps authentication', (t) => {
  const f = fixture(t);
  assert.equal(f.run().status, 0);
  const file = path.join(f.codexRoot, 'runtime/config.json');
  const prior = readFileSync(file);
  const changed = JSON.parse(readFileSync(f.bindings, 'utf-8'));
  changed.connector = 'connector_updated';
  writeFileSync(f.bindings, JSON.stringify(changed));
  const failed = f.run({ FAIL_COMMAND: 'systemctl' });
  assert.notEqual(failed.status, 0);
  assert.deepEqual(readFileSync(file), prior);
});

test('the real Linux bridge accepts only the worker peer and filters secrets in actual child processes', async (t) => {
  const f = fixture(t);
  assert.equal(f.run().status, 0);
  // Trusted fixture executable: test the production daemon and Unix peer boundary.
  writeFileSync(
    path.join(f.codexRoot, 'runtime/bin/codex'),
    `#!/usr/bin/python3
import json,os,pathlib,sys
args=sys.argv;sys.stdin.read()
pathlib.Path(args[args.index('-o')+1]).write_text(json.dumps({'uid':os.getuid(),'secrets':[os.environ.get(k) for k in ['DATABASE_URL','R2_SECRET_ACCESS_KEY','OPENAI_API_KEY']],'docker':os.path.exists('/var/run/docker.sock')}))
print(json.dumps({'type':'turn.completed'}),flush=True)
`,
    { mode: 0o755 }
  );
  chmodSync(f.root, 0o755);
  chmodSync('/opt/lpst-codex-tests', 0o755);
  const daemon = spawn(
    'runuser',
    [
      '-u',
      'lpst-codex-trial',
      '--',
      'python3',
      path.join(f.codexRoot, 'runtime/runner.py'),
      path.join(f.codexRoot, 'runtime/config.json'),
    ],
    {
      detached: true,
      env: {
        ...process.env,
        DATABASE_URL: 'PRIVATE_SENTINEL',
        OPENAI_API_KEY: 'PRIVATE_SENTINEL',
        R2_SECRET_ACCESS_KEY: 'PRIVATE_SENTINEL',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    }
  );
  const done = once(daemon, 'exit');
  t.onTestFinished(async () => {
    try {
      process.kill(-daemon.pid, 'SIGTERM');
    } catch {
      /* The daemon may have exited after a failed request. */
    }
    await done;
    daemon.stdout.destroy();
    daemon.stderr.destroy();
  });
  // Permit traversal to the fixture, retaining private app env and root payload.
  const socket = path.join(f.codexRoot, 'bridge/runner.sock');
  for (let n = 0; n < 100 && !existsSync(socket); n += 1) {
    await delay(50);
  }
  assert.ok(existsSync(socket), 'daemon did not establish the socket');
  assert.equal(statSync(socket).gid, 62_866);
  const source = `const fs=require('fs'),path=require('path'),crypto=require('crypto'),net=require('net');
const root=process.argv[1],id=crypto.randomUUID(),dir=path.join(root,'spool',id);fs.mkdirSync(dir,{mode:0o2770});
const save=(name,data)=>{fs.writeFileSync(path.join(dir,name),data,{mode:0o440});return{file:name,bytes:Buffer.byteLength(data),sha256:crypto.createHash('sha256').update(data).digest('hex')}};
const manifest={version:1,kind:'inference',deadline:Date.now()+10000,maxResultBytes:20000,stage:'financial',documentId:'fixture',sourceHash:'a'.repeat(64),prompt:save('prompt.txt','original'),schema:save('schema.json','{"type":"object"}'),images:[]};
const raw=JSON.stringify(manifest);fs.writeFileSync(path.join(dir,'manifest.json'),raw,{mode:0o440});fs.chmodSync(dir,0o2550);
const c=net.createConnection(path.join(root,'runner.sock'));let out='';c.on('connect',()=>c.write(JSON.stringify({version:1,jobId:id,requestHash:crypto.createHash('sha256').update(raw).digest('hex')})+'\\n'));c.on('data',x=>out+=x);c.on('end',()=>console.log(out.trim()));c.on('error',()=>process.exit(2));`;
  const worker = spawnSync(
    'runuser',
    [
      '-u',
      'node',
      '-g',
      'lpst-codex-bridge',
      '--',
      process.execPath,
      '-e',
      source,
      path.join(f.codexRoot, 'bridge'),
    ],
    { encoding: 'utf-8', timeout: 15_000 }
  );
  assert.equal(worker.status, 0, worker.stderr);
  const { result } = JSON.parse(worker.stdout);
  assert.deepEqual(result.secrets, [null, null, null]);
  assert.equal(result.docker, false);
  assert.notEqual(result.uid, 1000);
  const foreign = spawnSync(
    process.execPath,
    [
      '-e',
      `const c=require('net').createConnection(process.argv[1]);c.on('data',()=>process.exit(2));c.on('end',()=>process.exit(0));c.on('error',()=>process.exit(0));c.on('connect',()=>c.end('{}\\n'));`,
      socket,
    ],
    { encoding: 'utf-8', timeout: 5000 }
  );
  assert.equal(foreign.status, 0);
});
