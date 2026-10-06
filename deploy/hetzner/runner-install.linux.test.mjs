import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  chownSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import nodePath from 'node:path';

import { test } from 'vitest';

const { join } = nodePath;
const source = new URL('../github-runners/', import.meta.url);

const stagedFixture = () => {
  const root = mkdtempSync(join(tmpdir(), 'lpst-runner-install-'));
  const stage = join(root, 'stage');
  mkdirSync(stage, { mode: 0o700 });
  for (const name of [
    'install.sh',
    'config.py',
    'api.py',
    'controller.py',
    'worker.py',
    'runner-lock.json',
    'lpst-runner-controller.service',
  ]) {
    copyFileSync(new URL(name, source), join(stage, name));
    chownSync(join(stage, name), 0, 0);
    chmodSync(join(stage, name), 0o644);
  }
  const config = JSON.parse(
    readFileSync(new URL('config.example.json', source), 'utf-8')
  );
  config.githubTokenFile = join(root, 'github-token');
  config.hcloudTokenFile = join(root, 'hcloud-token');
  for (const file of [config.githubTokenFile, config.hcloudTokenFile]) {
    writeFileSync(file, 'test-credential-sentinel'.repeat(2), { mode: 0o600 });
  }
  const input = join(root, 'config.json');
  writeFileSync(input, JSON.stringify(config), { mode: 0o600 });
  const bin = join(root, 'bin');
  mkdirSync(bin);
  const record = join(root, 'systemctl.log');
  writeFileSync(
    join(bin, 'systemctl'),
    `#!/bin/bash\nprintf '%s\\n' "$*" >> '${record}'\n`,
    { mode: 0o755 }
  );
  const run = () =>
    spawnSync('bash', [join(stage, 'install.sh'), input], {
      encoding: 'utf-8',
      env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
      timeout: 30_000,
    });
  return { config, input, record, root, run, stage };
};

test('runner installation rejects unsafe inputs and preserves monitoring without enabling jobs', () => {
  const { config, input, record, root, run, stage } = stagedFixture();
  const monitor = '/opt/lpst-monitoring/runner-test-sentinel';
  mkdirSync('/opt/lpst-monitoring', { recursive: true });
  writeFileSync(monitor, 'preserve monitoring');
  try {
    chmodSync(input, 0o644);
    assert.notEqual(run().status, 0, 'public configuration must be refused');
    chmodSync(input, 0o600);
    chmodSync(config.githubTokenFile, 0o644);
    assert.notEqual(run().status, 0, 'public token must be refused');
    chmodSync(config.githubTokenFile, 0o600);
    const original = join(stage, 'worker.py');
    const bytes = readFileSync(original);
    rmSync(original);
    symlinkSync(new URL('worker.py', source).pathname, original);
    assert.notEqual(run().status, 0, 'symlink source must be refused');
    rmSync(original);
    writeFileSync(original, bytes, { mode: 0o664 });
    chmodSync(original, 0o664);
    assert.notEqual(run().status, 0, 'writable code must be refused');
    chmodSync(original, 0o644);
    const first = run();
    assert.equal(first.status, 0, first.stderr);
    assert.equal(
      statSync('/etc/lpst-runners/github-token').mode % 0o1000,
      0o400
    );
    assert.equal(
      readFileSync('/etc/lpst-runners/github-token', 'utf-8'),
      'test-credential-sentinel'.repeat(2)
    );
    const installed = JSON.parse(
      readFileSync('/etc/lpst-runners/config.json', 'utf-8')
    );
    assert.equal(installed.githubTokenFile, '/etc/lpst-runners/github-token');
    assert.equal(installed.stateDirectory, '/var/lib/lpst-runners');
    writeFileSync('/var/lib/lpst-runners/state-sentinel', 'preserve state');
    const second = run();
    assert.equal(second.status, 0, second.stderr);
    assert.equal(
      readFileSync('/var/lib/lpst-runners/state-sentinel', 'utf-8'),
      'preserve state'
    );
    assert.equal(readFileSync(monitor, 'utf-8'), 'preserve monitoring');
    assert.equal(
      readFileSync(record, 'utf-8').trim(),
      'daemon-reload\ndaemon-reload'
    );
    assert.ok(
      !`${first.stdout}${first.stderr}`.includes('test-credential-sentinel')
    );
  } finally {
    rmSync(root, { force: true, recursive: true });
    if (existsSync(monitor)) {
      rmSync(monitor);
    }
  }
});

test('runner installation refuses replaceable directory ancestry before importing code', () => {
  const { root, run } = stagedFixture();
  try {
    chmodSync(root, 0o777);
    assert.notEqual(
      run().status,
      0,
      'a writable staging ancestor must be refused'
    );
  } finally {
    chmodSync(root, 0o700);
    rmSync(root, { force: true, recursive: true });
  }
});

test('runner installation refuses a private credential reached through a symlinked parent', () => {
  const { config, input, root, run } = stagedFixture();
  try {
    const link = join(root, 'credential-parent');
    symlinkSync(root, link);
    config.githubTokenFile = join(link, 'github-token');
    writeFileSync(input, JSON.stringify(config));
    assert.notEqual(run().status, 0, 'parent symlinks must be refused');
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
});
