// Operational fixture: uses an isolated local Pulumi backend and real Command provider.
import assert from 'node:assert/strict';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import {
  mkdtempSync,
  writeFileSync,
  readFileSync,
  mkdirSync,
  symlinkSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { docker } from './runtime-fixture.mjs';
import { toolsImage } from './protocol-fixture.mjs';
test(
  'real Pulumi Command rejects a mismatched host key before executing an update',
  { timeout: 240000 },
  () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuma-transport-'));
    const name = 'lpst-ssh-test-' + randomUUID();
    const env = {
      ...process.env,
      PULUMI_HOME: join(dir, 'home'),
      PULUMI_BACKEND_URL: 'file://' + join(dir, 'backend'),
      PULUMI_CONFIG_PASSPHRASE: 'isolated-fixture-only',
    };
    for (const key of Object.keys(env))
      if (/^(AWS_|HCLOUD_|CLOUDFLARE_|PULUMI_ACCESS_TOKEN)/.test(key))
        delete env[key];
    const run = (command, args) =>
      spawnSync(command, args, {
        cwd: dir,
        env,
        encoding: 'utf8',
        timeout: 180000,
        maxBuffer: 4 * 1024 * 1024,
      });
    const cli = (args) =>
      run('pulumi', ['--non-interactive', '--color', 'never', ...args]);
    try {
      mkdirSync(env.PULUMI_HOME, { mode: 0o700 });
      mkdirSync(join(dir, 'backend'), { mode: 0o700 });
      for (const file of ['client', 'wrong'])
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
          0,
        );
      docker(
        'run',
        '-d',
        '--name',
        name,
        '-p',
        '127.0.0.1::22',
        '-v',
        join(dir, 'client.pub') + ':/client.pub:ro',
        toolsImage,
        'bash',
        '-ec',
        'mkdir -p /run/sshd /root/.ssh; chmod 700 /root/.ssh; cp /client.pub /root/.ssh/authorized_keys; chmod 600 /root/.ssh/authorized_keys; ssh-keygen -A >/dev/null; exec /usr/sbin/sshd -D -e -o PasswordAuthentication=no -o PermitRootLogin=prohibit-password',
      );
      const port = JSON.parse(docker('inspect', name))[0].NetworkSettings.Ports[
        '22/tcp'
      ][0].HostPort;
      const key = docker(
        'exec',
        name,
        'cat',
        '/etc/ssh/ssh_host_ed25519_key.pub',
      )
        .split(' ')
        .slice(0, 2)
        .join(' ');
      writeFileSync(join(dir, 'trusted-key'), key);
      writeFileSync(
        join(dir, 'Pulumi.yaml'),
        'name: lpst-monitoring-transport-test\nruntime: nodejs\n',
      );
      writeFileSync(
        join(dir, 'package.json'),
        '{"type":"module","main":"index.js"}',
      );
      symlinkSync(
        new URL('../../../infra/node_modules', import.meta.url).pathname,
        join(dir, 'node_modules'),
      );
      writeFileSync(
        join(dir, 'index.js'),
        `import * as p from '@pulumi/pulumi';import * as c from '@pulumi/command';import {readFileSync} from 'node:fs';new c.remote.Command('record',{connection:{host:'127.0.0.1',port:${port},user:'root',privateKey:p.secret(readFileSync('client','utf8')),hostKey:readFileSync('trusted-key','utf8'),dialErrorLimit:1,perDialTimeout:5},create:'echo executed >> /tmp/record',update:'echo executed >> /tmp/record',logging:'none',addPreviousOutputInEnv:false},{additionalSecretOutputs:['stdout','stderr'],customTimeouts:{create:'30s',update:'30s'}});`,
      );
      assert.equal(
        cli(['plugin', 'install', 'resource', 'command', '1.2.1']).status,
        0,
        'Command plugin installation failed',
      );
      assert.equal(cli(['stack', 'init', 'test']).status, 0);
      const good = cli(['up', '--yes', '--skip-preview']);
      assert.equal(
        good.status,
        0,
        'Trusted SSH fixture must execute successfully',
      );
      assert.equal(docker('exec', name, 'cat', '/tmp/record'), 'executed');
      writeFileSync(
        join(dir, 'trusted-key'),
        readFileSync(join(dir, 'wrong.pub'), 'utf8')
          .split(' ')
          .slice(0, 2)
          .join(' '),
      );
      const bad = cli(['up', '--yes', '--skip-preview']);
      assert.notEqual(bad.status, 0);
      assert.match(bad.stdout + bad.stderr, /host key|hostkey/i);
      assert.equal(docker('exec', name, 'cat', '/tmp/record'), 'executed');
      assert.doesNotMatch(bad.stdout + bad.stderr, /BEGIN OPENSSH PRIVATE KEY/);
    } finally {
      docker('rm', '-f', name);
      rmSync(dir, { recursive: true, force: true });
    }
  },
);
