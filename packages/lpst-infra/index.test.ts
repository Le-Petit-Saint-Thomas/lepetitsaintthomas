import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

import { describe, test } from 'vitest';
import { parse } from 'yaml';

import { publicKey, baseConfig, run, runStack as stack } from './test-support/stack.js';
import type {
  FixtureConfiguration,
  ResourceOfType,
  ResourceType,
  StackResult,
} from './test-support/stack.js';

interface BootstrapUser {
  name: string;
  ssh_authorized_keys: string[];
  lock_passwd: boolean;
  sudo: string | null;
  groups: string[];
}

interface BootstrapFile {
  content: string;
  owner: string;
  path: string;
  permissions: string;
}

const ofType = <Type extends ResourceType>(result: StackResult, type: Type) =>
  result.resources.filter((resource): resource is ResourceOfType<Type> => resource.type === type);

const one = <Type extends ResourceType>(result: StackResult, type: Type) => {
  const resources = ofType(result, type);
  assert.equal(resources.length, 1, `must register exactly one ${type}`);

  return resources[0];
};

test('provisions the agreed server and retained IPv4', () => {
  const result = stack();
  const server = one(result, 'hcloud:index/server:Server');
  const ip = one(result, 'hcloud:index/primaryIp:PrimaryIp');
  assert.equal(server.inputs.serverType, 'cpx22');
  assert.equal(server.inputs.location, 'nbg1');
  assert.equal(server.inputs.image, 'ubuntu-24.04');
  assert.equal(server.inputs.backups, true);
  assert.equal(server.inputs.deleteProtection, true);
  assert.equal(server.inputs.rebuildProtection, true);
  assert.equal(result.options[server.name].protect, true);
  assert.deepEqual(result.options[server.name].ignoreChanges?.toSorted(), ['sshKeys', 'userData']);
  assert.equal(ip.inputs.type, 'ipv4');
  assert.equal(ip.inputs.location, 'nbg1');
  assert.equal(ip.inputs.autoDelete, false);
  assert.equal(ip.inputs.deleteProtection, true);
  assert.equal(result.options[ip.name].protect, true);
  assert.deepEqual(server.inputs.publicNets, [
    { ipv4: 101, ipv4Enabled: true, ipv6Enabled: false },
  ]);
  const ssh = one(result, 'hcloud:index/sshKey:SshKey');
  assert.equal(result.options[ssh.name].protect, true);
  assert.equal(ssh.inputs.publicKey, publicKey());
  assert.deepEqual(server.inputs.sshKeys, ['201']);
  const firewall = one(result, 'hcloud:index/firewall:Firewall');
  assert.equal(result.options[firewall.name].protect, true);
  assert.deepEqual(server.inputs.firewallIds, [201]);
  assert.deepEqual(
    firewall.inputs.rules.map((rule) => [rule.direction, rule.protocol, rule.port]).toSorted(),
    [
      ['in', 'tcp', '22'],
      ['in', 'tcp', '443'],
      ['in', 'tcp', '80'],
    ]
  );

  for (const rule of firewall.inputs.rules) {
    assert.deepEqual(rule.sourceIps, ['0.0.0.0/0', '::/0']);
  }

  assert.equal(result.outputs.publicIpv4, '203.0.113.10');
  assert.equal(result.outputs.serverId, '201');
  assert.equal(result.outputs.sshUsername, 'deploy');
});

test('protects both private EU Standard buckets without public domains or browser CORS', () => {
  const result = stack();
  const buckets = ofType(result, 'cloudflare:index/r2Bucket:R2Bucket');
  assert.deepEqual(buckets.map((bucket) => bucket.inputs.name).toSorted(), [
    'lpst-db-backups',
    'lpst-menus',
  ]);

  for (const bucket of buckets) {
    assert.equal(bucket.inputs.accountId, 'a'.repeat(32));
    assert.equal(bucket.inputs.jurisdiction, 'eu');
    assert.equal(bucket.inputs.storageClass, 'Standard');
    assert.equal(result.options[bucket.name].protect, true);
  }

  const managed = ofType(result, 'cloudflare:index/r2ManagedDomain:R2ManagedDomain');
  assert.equal(managed.length, 2);

  for (const domain of managed) {
    assert.equal(domain.inputs.enabled, false);
    assert.equal(domain.inputs.jurisdiction, 'eu');
  }

  assert.equal(ofType(result, 'cloudflare:index/r2CustomDomain:R2CustomDomain').length, 0);
  assert.equal(ofType(result, 'cloudflare:index/r2BucketCors:R2BucketCors').length, 0);
  const lifecycle = one(result, 'cloudflare:index/r2BucketLifecycle:R2BucketLifecycle');
  assert.equal(lifecycle.inputs.bucketName, 'lpst-db-backups');
  assert.equal(lifecycle.inputs.jurisdiction, 'eu');
  assert.equal(lifecycle.inputs.rules[0].enabled, true);
  assert.deepEqual(lifecycle.inputs.rules[0].conditions, { prefix: '' });
  assert.deepEqual(lifecycle.inputs.rules[0].deleteObjectsTransition.condition, {
    maxAge: 2_592_000,
    type: 'Age',
  });
  assert.equal(result.outputs.menusBucketName, 'lpst-menus');
  assert.equal(result.outputs.backupsBucketName, 'lpst-db-backups');
  assert.equal(
    result.outputs.r2Endpoint,
    'https://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.eu.r2.cloudflarestorage.com'
  );
  assert.equal(result.outputs.menusPublicBaseUrl, 'https://assets.lepetitsaintthomas.com');
});

test('registers no Cloudflare zones or DNS records with OVH-owned DNS', () => {
  const result = stack();
  assert.equal(ofType(result, 'cloudflare:index/zone:Zone').length, 0);
  assert.equal(ofType(result, 'cloudflare:index/dnsRecord:DnsRecord').length, 0);
  assert.equal(result.outputs.menusPublicBaseUrl, 'https://assets.lepetitsaintthomas.com');
});

test('adopts registered SSH fingerprints when importing a purchased server', () => {
  const result = stack(
    { ...baseConfig, primaryIpImportId: '601', serverImportId: '501', sshKeyImportIds: ['901'] },
    {
      existingSshKeys: { [publicKey()]: '901' },
    }
  );

  const key = one(result, 'hcloud:index/sshKey:SshKey');
  assert.equal(result.options[key.name].import, '901');
  assert.deepEqual(result.options[key.name].ignoreChanges?.toSorted(), ['labels', 'name']);
  assert.deepEqual(one(result, 'hcloud:index/server:Server').inputs.sshKeys, ['901']);
});

test('adopts a registered public-key file with its terminal newline without changing key text', () => {
  for (const ending of ['\n', '\r\n']) {
    const registered = publicKey() + ending;

    const result = stack(
      {
        ...baseConfig,
        primaryIpImportId: '601',
        serverImportId: '501',
        sshKeyImportIds: ['901'],
        sshPublicKeys: [registered],
      },
      { existingSshKeys: { [registered]: '901' } }
    );

    const key = one(result, 'hcloud:index/sshKey:SshKey');
    assert.equal(key.inputs.publicKey, registered);
    assert.equal(result.options[key.name].import, '901');
  }
});

test('imports a purchased server and its Primary IP without allocating a second pair', () => {
  const result = stack({ ...baseConfig, primaryIpImportId: '601', serverImportId: '501' });
  const server = one(result, 'hcloud:index/server:Server');
  const ip = one(result, 'hcloud:index/primaryIp:PrimaryIp');
  assert.equal(result.options[server.name].import, '501');
  assert.equal(result.options[ip.name].import, '601');
  assert.equal(server.inputs.publicNets[0].ipv4, 601);
  assert.equal(result.outputs.serverId, '501');
  // Provider imports can omit publicNets from inputs even when the address is
  // already assigned. Adoption must not run a network update on that server.
  assert.deepEqual(result.options[server.name].ignoreChanges?.toSorted(), [
    'publicNets',
    'sshKeys',
    'userData',
  ]);
});

test('renders key-only access, swap, persistent paths and executable bootstrap without secrets', () => {
  const result = stack();
  const { userData } = one(result, 'hcloud:index/server:Server').inputs;
  assert.ok(userData.startsWith('#cloud-config\n'));
  assert.ok(Buffer.byteLength(userData) < 32 * 1024);
  assert.doesNotMatch(userData, /PRIVATE KEY|test-hcloud-secret|test-cloudflare-secret/u);
  const config = parse(userData);
  assert.equal(config.ssh_pwauth, false);
  assert.equal(config.disable_root, false);
  const deploy = config.users.find((user: BootstrapUser) => user.name === 'deploy');
  const root = config.users.find((user: BootstrapUser) => user.name === 'root');
  assert.deepEqual(deploy.ssh_authorized_keys, [publicKey()]);
  assert.deepEqual(root.ssh_authorized_keys, [publicKey()]);
  assert.equal(deploy.lock_passwd, true);
  assert.equal(deploy.sudo, null);
  assert.ok(deploy.groups.includes('docker'));
  assert.equal(config.swap.size, 2_147_483_648);

  const docker = config.write_files.find(
    (file: BootstrapFile) => file.path === '/etc/docker/daemon.json'
  );

  assert.deepEqual(JSON.parse(docker.content), {
    'log-driver': 'json-file',
    'log-opts': { 'max-file': '3', 'max-size': '10m' },
  });

  const ssh = config.write_files.find(
    (file: BootstrapFile) => file.path === '/etc/ssh/sshd_config.d/00-lpst.conf'
  );

  assert.match(ssh.content, /PasswordAuthentication no/u);
  assert.match(ssh.content, /KbdInteractiveAuthentication no/u);

  const script = config.write_files.find(
    (file: BootstrapFile) => file.path === '/usr/local/sbin/lpst-bootstrap'
  );

  assert.equal(script.owner, 'root:root');
  assert.equal(script.permissions, '0755');
  assert.equal(spawnSync('bash', ['-n'], { encoding: 'utf-8', input: script.content }).status, 0);
  assert.match(script.content, /docker-compose-plugin/u);
  assert.match(script.content, /caddy/u);
  assert.ok(config.packages.includes('age'));
  assert.match(script.content, /awscli\.amazonaws\.com\/awscli-exe-linux-x86_64\.zip/u);

  for (const path of [
    '/opt/lpst/env',
    '/opt/lpst/data/postgres',
    '/opt/lpst/state',
    '/opt/lpst/staging',
  ]) {
    assert.ok(script.content.includes(path), `missing persistent path ${path}`);
  }

  assert.doesNotMatch(script.content, /docker compose (?:up|down)|sudoers|PRIVATE KEY/u);
});

describe('rejects incomplete, malformed and unsafe stack input before registering provider resources', () => {
  const cases: [string, FixtureConfiguration, RegExp][] = [
    ['missing account', { ...baseConfig, cloudflareAccountId: undefined }, /cloudflareAccountId/u],
    [
      'retired restaurant zone',
      { ...baseConfig, restaurantZoneId: 'b'.repeat(32) },
      /restaurantZoneId/u,
    ],
    ['retired housing zone', { ...baseConfig, housingZoneId: 'c'.repeat(32) }, /housingZoneId/u],
    ['retired DNS phase', { ...baseConfig, dnsPhase: 'cutover' }, /dnsPhase/u],
    [
      'retired adoption flag',
      { ...baseConfig, importExistingWebRecords: false },
      /importExistingWebRecords/u,
    ],
    ['retired record ownership', { ...baseConfig, webRecords: [] }, /webRecords/u],
    ['wrong server size', { ...baseConfig, serverType: 'cpx32' }, /serverType/u],
    ['wrong placement', { ...baseConfig, location: 'fsn1' }, /location/u],
    ['wrong OS', { ...baseConfig, image: 'ubuntu-22.04' }, /image/u],
    [
      'private key',
      { ...baseConfig, sshPublicKeys: ['-----BEGIN OPENSSH PRIVATE KEY-----'] },
      /sshPublicKeys/u,
    ],
    [
      'malformed public key',
      { ...baseConfig, sshPublicKeys: ['ssh-ed25519 AAAA'] },
      /sshPublicKeys/u,
    ],
    [
      'key injection',
      { ...baseConfig, sshPublicKeys: [`${publicKey()}\n  sudo: ALL`] },
      /sshPublicKeys/u,
    ],
    ['no SSH keys', { ...baseConfig, sshPublicKeys: [] }, /sshPublicKeys/u],
    ['partial SSH imports', { ...baseConfig, sshKeyImportIds: [] }, /sshKeyImportIds/u],
    ['invalid SSH import', { ...baseConfig, sshKeyImportIds: ['not-an-id'] }, /sshKeyImportIds/u],
    ['partial server import', { ...baseConfig, serverImportId: '501' }, /ImportId/u],
    [
      'invalid server import',
      { ...baseConfig, primaryIpImportId: '601', serverImportId: 'server-501' },
      /serverImportId/u,
    ],
    [
      'oversized bootstrap',
      { ...baseConfig, sshPublicKeys: Array.from({ length: 300 }, (_, i) => publicKey(i)) },
      /32 KiB/u,
    ],
  ];

  for (const [name, config, expected] of cases) {
    test(`${name}`, () => {
      const result = run(config);
      assert.notEqual(result.status, 0, `${name} must fail before provider registration`);
      assert.match(result.stderr, expected);
    });
  }
});
