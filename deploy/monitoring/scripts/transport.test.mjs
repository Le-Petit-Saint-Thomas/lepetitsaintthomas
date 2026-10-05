// Operational fixture: uses an isolated local Pulumi backend and real Command provider.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import {
  mkdtempSync,
  writeFileSync,
  readFileSync,
  mkdirSync,
  symlinkSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import nodePath from 'node:path';

import { test } from 'vitest';

import { toolsImage } from '../test-support/protocol-fixture.mjs';
import { docker } from '../test-support/runtime-fixture.mjs';

const { join } = nodePath;

test(
  'real protected Pulumi Command updates across generations and rejects a mismatched host key',
  { timeout: 240_000 },
  () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuma-transport-'));
    const name = `lpst-ssh-test-${randomUUID()}`;
    const env = {
      ...Object.fromEntries(
        Object.entries(process.env).filter(
          ([key]) =>
            !/^(?:AWS_|HCLOUD_|CLOUDFLARE_|PULUMI_ACCESS_TOKEN)/u.test(key)
        )
      ),
      PULUMI_BACKEND_URL: `file://${join(dir, 'backend')}`,
      PULUMI_CONFIG_PASSPHRASE: 'isolated-fixture-only',
      PULUMI_HOME: join(dir, 'home'),
    };
    const run = (command, args) =>
      spawnSync(command, args, {
        cwd: dir,
        encoding: 'utf-8',
        env,
        maxBuffer: 4 * 1024 * 1024,
        timeout: 180_000,
      });
    const cli = (args) =>
      run('pulumi', ['--non-interactive', '--color', 'never', ...args]);
    try {
      mkdirSync(env.PULUMI_HOME, { mode: 0o700 });
      mkdirSync(join(dir, 'backend'), { mode: 0o700 });
      for (const file of ['client', 'wrong']) {
        assert.equal(
          run('ssh-keygen', [
            '-q',
            '-t',
            'ed25519',
            '-N',
            '',
            '-f',
            join(dir, file),
          ]).status,
          0
        );
      }
      docker(
        'run',
        '-d',
        '--name',
        name,
        '-p',
        '127.0.0.1::22',
        '-v',
        `${join(dir, 'client.pub')}:/client.pub:ro`,
        toolsImage,
        'bash',
        '-ec',
        'mkdir -p /run/sshd /root/.ssh; chmod 700 /root/.ssh; cp /client.pub /root/.ssh/authorized_keys; chmod 600 /root/.ssh/authorized_keys; ssh-keygen -A >/dev/null; exec /usr/sbin/sshd -D -e -o PasswordAuthentication=no -o PermitRootLogin=prohibit-password'
      );
      const port = JSON.parse(docker('inspect', name))[0].NetworkSettings.Ports[
        '22/tcp'
      ][0].HostPort;
      const key = docker(
        'exec',
        name,
        'cat',
        '/etc/ssh/ssh_host_ed25519_key.pub'
      )
        .split(' ')
        .slice(0, 2)
        .join(' ');
      writeFileSync(join(dir, 'trusted-key'), key);
      writeFileSync(
        join(dir, 'Pulumi.yaml'),
        'name: lpst-monitoring-transport-test\nruntime: nodejs\n'
      );
      writeFileSync(
        join(dir, 'package.json'),
        '{"type":"module","main":"index.js"}'
      );
      symlinkSync(
        new URL('../../../infra/node_modules', import.meta.url).pathname,
        join(dir, 'node_modules')
      );
      const optionsResult = spawnSync(
        process.execPath,
        [
          '--import',
          'tsx',
          '--input-type=module',
          '-e',
          `
        import { runStack, baseConfig, publicKey } from './test-support/stack.ts';
        const stack = runStack({ ...baseConfig, monitoring: { enabled: true, sshPublicKey: publicKey(2), runtimeEnabled: true, sshHostKey: publicKey(4), productionSshHostKey: publicKey(5), ageRecipient: 'age1' + 'q'.repeat(58), published: false, reconcileGeneration: 'initial' }, monitoringSshPrivateKey: 'fixture', productionMonitoringSshPrivateKey: 'fixture', monitoringAdminPassword: 'fixture' });
        console.log(JSON.stringify(stack.options['lpst-kuma-runtime']));
      `,
        ],
        {
          cwd: new URL('../../../infra/', import.meta.url).pathname,
          encoding: 'utf-8',
          env,
          timeout: 30_000,
        }
      );
      assert.equal(optionsResult.status, 0, 'Actual runtime options must load');
      writeFileSync(
        join(dir, 'runtime-options.json'),
        optionsResult.stdout.trim()
      );
      writeFileSync(join(dir, 'generation'), 'initial');
      writeFileSync(
        join(dir, 'index.js'),
        `import * as p from '@pulumi/pulumi';import * as c from '@pulumi/command';import {readFileSync} from 'node:fs';const generation=readFileSync('generation','utf8');const operation='# LPST generation '+generation+String.fromCharCode(10)+'echo executed >> /tmp/record';new c.remote.Command('record',{connection:{host:'127.0.0.1',port:${port},user:'root',privateKey:p.secret(readFileSync('client','utf8')),hostKey:readFileSync('trusted-key','utf8'),dialErrorLimit:1,perDialTimeout:5},create:operation,update:operation,triggers:[generation],logging:'none',addPreviousOutputInEnv:false},{...JSON.parse(readFileSync('runtime-options.json','utf8')),customTimeouts:{create:'30s',update:'30s'}});`
      );
      assert.equal(
        cli(['plugin', 'install', 'resource', 'command', '1.2.1']).status,
        0,
        'Command plugin installation failed'
      );
      assert.equal(cli(['stack', 'init', 'test']).status, 0);
      const good = cli(['up', '--yes', '--skip-preview']);
      assert.equal(
        good.status,
        0,
        'Trusted SSH fixture must execute successfully'
      );
      assert.equal(docker('exec', name, 'cat', '/tmp/record'), 'executed');
      writeFileSync(join(dir, 'generation'), 'published');
      const update = cli(['up', '--yes']);
      assert.equal(
        update.status,
        0,
        'Protected generation change must update without replacement'
      );
      assert.equal(
        docker('exec', name, 'cat', '/tmp/record'),
        'executed\nexecuted'
      );
      writeFileSync(
        join(dir, 'trusted-key'),
        readFileSync(join(dir, 'wrong.pub'), 'utf-8')
          .split(' ')
          .slice(0, 2)
          .join(' ')
      );
      const bad = cli(['up', '--yes', '--skip-preview']);
      assert.notEqual(bad.status, 0);
      assert.match(bad.stdout + bad.stderr, /host key|hostkey/iu);
      assert.equal(
        docker('exec', name, 'cat', '/tmp/record'),
        'executed\nexecuted'
      );
      assert.doesNotMatch(
        bad.stdout + bad.stderr,
        /BEGIN OPENSSH PRIVATE KEY/u
      );
    } finally {
      docker('rm', '-f', name);
      rmSync(dir, { force: true, recursive: true });
    }
  }
);
