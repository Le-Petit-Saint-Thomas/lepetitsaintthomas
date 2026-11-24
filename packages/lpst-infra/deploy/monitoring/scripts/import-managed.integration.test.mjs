import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

import { test } from 'vitest';

const repo = new URL('../../../../../', import.meta.url).pathname;

const { image } = JSON.parse(
  readFileSync(new URL('../release-lock.json', import.meta.url))
);

const manifest = `{"monitorIds":{"restaurant":1,"host":2},"notificationId":3,"configurationSha256":"${'a'.repeat(64)}"}`;

const docker = (args) =>
  spawnSync('docker', args, {
    encoding: 'utf-8',
    maxBuffer: 1_048_576,
    timeout: 30_000,
  });

// Exercise our real host importer with the archive Docker actually returns,
// including a source symlink; the isolated Linux runner has no daemon socket.
for (const [name, setup, pattern] of [
  [
    'ordinary file',
    'printf "%s" "$1" > /tmp/managed.json',
    '^ordinary container',
  ],
  [
    'source symlink',
    'printf "%s" "$1" > /tmp/target; ln -s /tmp/target /tmp/managed.json',
    '^container source symlink',
  ],
]) {
  test(`real Docker copy ${name} observes the host import boundary`, () => {
    const created = docker([
      'create',
      '--network',
      'none',
      '--entrypoint',
      'sh',
      image,
      '-c',
      setup,
      'fixture',
      manifest,
    ]);

    assert.equal(created.status, 0, created.stderr);
    const container = created.stdout.trim();

    try {
      const started = docker(['start', '--attach', container]);
      assert.equal(started.status, 0, started.stderr);

      const copied = spawnSync(
        'docker',
        ['cp', `${container}:/tmp/managed.json`, '-'],
        {
          maxBuffer: 131_072,
          timeout: 30_000,
        }
      );

      assert.equal(copied.status, 0, copied.stderr?.toString());

      const imported = docker([
        'run',
        '--rm',
        '--network',
        'none',
        '-e',
        `LPST_MANIFEST_TEST_ARCHIVE=${copied.stdout.toString('base64')}`,
        '-v',
        `${repo}:/workspace:ro`,
        '-v',
        '/workspace/node_modules',
        '-w',
        '/workspace',
        process.env.LPST_MONITORING_TEST_IMAGE ||
          'lpst-monitoring-import-tests',
        'node',
        '/workspace/node_modules/vitest/vitest.mjs',
        'run',
        '--configLoader',
        'runner',
        '--config',
        'packages/lpst-infra/deploy/monitoring/vitest.config.mts',
        '--testNamePattern',
        pattern,
        'packages/lpst-infra/deploy/monitoring/scripts/import-managed.linux.test.mjs',
      ]);

      assert.equal(imported.status, 0, imported.stdout + imported.stderr);
    } finally {
      const removed = docker(['rm', '-f', container]);
      assert.equal(removed.status, 0, removed.stderr);
    }
  });
}
