import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const infrastructureRoot = fileURLToPath(new URL('../', import.meta.url));
function publicKey(index = 0): string {
  const type = Buffer.from('ssh-ed25519');
  const key = Buffer.alloc(32, 1);
  key.writeUInt32BE(index);
  const wire = Buffer.alloc(4 + type.length + 4 + key.length);
  wire.writeUInt32BE(type.length);
  type.copy(wire, 4);
  wire.writeUInt32BE(key.length, 4 + type.length);
  key.copy(wire, 8 + type.length);
  return `ssh-ed25519 ${wire.toString('base64')} fixture-${index}`;
}

const webRecords = [
  { name: 'lepetitsaintthomas.com', type: 'A', content: '192.0.2.10', ttl: 300, importId: '11'.repeat(16) },
  { name: 'www.lepetitsaintthomas.com', type: 'CNAME', content: 'lepetitsaintthomas.com', ttl: 600, importId: '12'.repeat(16) },
  { name: 'admin.lepetitsaintthomas.com', type: 'A', content: '192.0.2.11', ttl: 300, importId: '13'.repeat(16) },
  { name: 'api.lepetitsaintthomas.com', type: 'A', content: '192.0.2.12', ttl: 300, importId: '14'.repeat(16) },
  { name: 'leclosdupetitsaintthomas.com', type: 'A', content: '192.0.2.13', ttl: 300, importId: '15'.repeat(16) },
  { name: 'www.leclosdupetitsaintthomas.com', type: 'CNAME', content: 'leclosdupetitsaintthomas.com', ttl: 1, importId: '16'.repeat(16) },
  { name: 'api.lepetitsaintthomas.com', type: 'AAAA', content: '2001:db8::10', ttl: 300, importId: '17'.repeat(16) },
];
const baseConfig = {
  cloudflareAccountId: 'a'.repeat(32),
  restaurantZoneId: 'b'.repeat(32),
  housingZoneId: 'c'.repeat(32),
  sshPublicKeys: [publicKey()],
  webRecords,
};
type RegisteredResource = { type: string; name: string; id?: string; inputs: Record<string, any> };
type StackResult = {
  resources: RegisteredResource[];
  options: Record<string, { protect?: boolean; ignoreChanges?: string[]; import?: string }>;
  outputs: Record<string, unknown>;
  providerIds: Record<string, string>;
};
type ProviderFixture = { previous?: StackResult; existingDns?: string[]; existingSshKeys?: Record<string, string> };
function run(config: Record<string, unknown> = baseConfig, fixture: ProviderFixture = {}) {
  const env = { ...process.env, LPST_TEST_CONFIG: JSON.stringify(config), LPST_PROVIDER_FIXTURE: JSON.stringify(fixture) };
  for (const key of Object.keys(env)) {
    if (/^(PULUMI_|HCLOUD_|CLOUDFLARE_|AWS_)/.test(key)) delete (env as NodeJS.ProcessEnv)[key];
  }
  // Sentinels detect accidental credential interpolation into user data/outputs.
  Object.assign(env, { HCLOUD_TOKEN: 'test-hcloud-secret', CLOUDFLARE_API_TOKEN: 'test-cloudflare-secret' });
  return spawnSync(process.execPath, ['--import', 'tsx', 'tests/fixtures/run-stack.ts'], {
    cwd: infrastructureRoot, env, encoding: 'utf8', timeout: 30_000, maxBuffer: 4 * 1024 * 1024,
  });
}
function stack(config: Record<string, unknown> = baseConfig, fixture: ProviderFixture = {}): StackResult {
  const result = run(config, fixture);
  assert.equal(result.status, 0, result.stderr || String(result.error));
  const line = result.stdout.split('\n').find(line => line.startsWith('LPST_MOCK_RESULT='));
  assert.ok(line, 'mocked entrypoint must return its registered resources and outputs');
  return JSON.parse(line.slice('LPST_MOCK_RESULT='.length));
}
function ofType(result: StackResult, type: string) {
  return result.resources.filter(resource => resource.type === type);
}
function one(result: StackResult, type: string) {
  const resources = ofType(result, type);
  assert.equal(resources.length, 1, `must register exactly one ${type}`);
  return resources[0];
}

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
  assert.deepEqual(result.options[server.name].ignoreChanges?.sort(), ['sshKeys', 'userData']);
  assert.equal(ip.inputs.type, 'ipv4');
  assert.equal(ip.inputs.location, 'nbg1');
  assert.equal(ip.inputs.autoDelete, false);
  assert.equal(ip.inputs.deleteProtection, true);
  assert.equal(result.options[ip.name].protect, true);
  assert.deepEqual(server.inputs.publicNets, [{ ipv4: 101, ipv4Enabled: true, ipv6Enabled: false }]);
  const ssh = one(result, 'hcloud:index/sshKey:SshKey');
  assert.equal(ssh.inputs.publicKey, publicKey());
  assert.deepEqual(server.inputs.sshKeys, ['201']);
  const firewall = one(result, 'hcloud:index/firewall:Firewall');
  assert.deepEqual(server.inputs.firewallIds, [201]);
  assert.deepEqual(firewall.inputs.rules.map((rule: any) => [rule.direction, rule.protocol, rule.port]).sort(), [
    ['in', 'tcp', '22'], ['in', 'tcp', '443'], ['in', 'tcp', '80'],
  ]);
  for (const rule of firewall.inputs.rules) assert.deepEqual(rule.sourceIps, ['0.0.0.0/0', '::/0']);
  assert.equal(result.outputs.publicIpv4, '203.0.113.10');
  assert.equal(result.outputs.serverId, '201');
  assert.equal(result.outputs.sshUsername, 'deploy');
});

test('protects EU Standard buckets and publishes only menus with read-only PDF CORS', () => {
  const result = stack();
  const buckets = ofType(result, 'cloudflare:index/r2Bucket:R2Bucket');
  assert.deepEqual(buckets.map(bucket => bucket.inputs.name).sort(), ['lpst-db-backups', 'lpst-menus']);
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
  const custom = one(result, 'cloudflare:index/r2CustomDomain:R2CustomDomain');
  assert.equal(custom.inputs.bucketName, 'lpst-menus');
  assert.equal(custom.inputs.domain, 'assets.lepetitsaintthomas.com');
  assert.equal(custom.inputs.zoneId, 'b'.repeat(32));
  assert.equal(custom.inputs.enabled, true);
  assert.equal(custom.inputs.minTls, '1.2');
  assert.equal(custom.inputs.jurisdiction, 'eu');
  const cors = one(result, 'cloudflare:index/r2BucketCors:R2BucketCors');
  assert.equal(cors.inputs.bucketName, 'lpst-menus');
  assert.equal(cors.inputs.jurisdiction, 'eu');
  assert.deepEqual(cors.inputs.rules[0].allowed.methods, ['GET', 'HEAD']);
  assert.deepEqual(cors.inputs.rules[0].allowed.origins.slice().sort(), [
    'https://admin.lepetitsaintthomas.com', 'https://leclosdupetitsaintthomas.com',
    'https://lepetitsaintthomas.com', 'https://www.admin.lepetitsaintthomas.com',
    'https://www.leclosdupetitsaintthomas.com', 'https://www.lepetitsaintthomas.com',
  ]);
  assert.ok(cors.inputs.rules[0].allowed.headers.includes('Range'));
  assert.ok(cors.inputs.rules[0].exposeHeaders.includes('Content-Range'));
  assert.ok(cors.inputs.rules[0].exposeHeaders.includes('Accept-Ranges'));
  const lifecycle = one(result, 'cloudflare:index/r2BucketLifecycle:R2BucketLifecycle');
  assert.equal(lifecycle.inputs.bucketName, 'lpst-db-backups');
  assert.equal(lifecycle.inputs.jurisdiction, 'eu');
  assert.equal(lifecycle.inputs.rules[0].enabled, true);
  assert.deepEqual(lifecycle.inputs.rules[0].conditions, { prefix: '' });
  assert.deepEqual(lifecycle.inputs.rules[0].deleteObjectsTransition.condition, { type: 'Age', maxAge: 2592000 });
  assert.equal(result.outputs.menusBucketName, 'lpst-menus');
  assert.equal(result.outputs.backupsBucketName, 'lpst-db-backups');
  assert.equal(result.outputs.r2Endpoint, 'https://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.eu.r2.cloudflarestorage.com');
  assert.equal(result.outputs.menusPublicBaseUrl, 'https://assets.lepetitsaintthomas.com');
});

test('default prepare imports web records and retains source types, targets and TTLs', () => {
  const result = stack();
  const records = ofType(result, 'cloudflare:index/dnsRecord:DnsRecord');
  assert.equal(records.length, 7);
  for (const expected of webRecords) {
    const record = records.find(record => record.inputs.name === expected.name && record.inputs.type === expected.type);
    assert.ok(record, `missing source record ${expected.name}/${expected.type}`);
    const zone = expected.name.endsWith('leclosdupetitsaintthomas.com') ? 'c'.repeat(32) : 'b'.repeat(32);
    assert.equal(record.inputs.zoneId, zone);
    assert.equal(record.inputs.content, expected.content);
    assert.equal(record.inputs.ttl, expected.ttl);
    assert.equal(record.inputs.proxied, false);
    assert.equal(result.options[record.name].import, `${zone}/${expected.importId}`);
  }
  assert.equal(ofType(result, 'cloudflare:index/zone:Zone').length, 0);
  assert.ok(records.every(record => ['A', 'AAAA', 'CNAME'].includes(record.inputs.type)));
});

test('cutover moves all web targets to the retained IP and removes stale AAAA records', () => {
  const result = stack({ ...baseConfig, dnsPhase: 'cutover', importExistingWebRecords: false });
  const records = ofType(result, 'cloudflare:index/dnsRecord:DnsRecord');
  assert.equal(records.length, 6);
  assert.deepEqual(records.map(record => record.inputs.name).sort(), webRecords.filter(record => record.type !== 'AAAA').map(record => record.name).sort());
  for (const record of records) {
    assert.equal(record.inputs.type, 'A');
    assert.equal(record.inputs.content, '203.0.113.10');
    assert.equal(record.inputs.proxied, false);
  }
});

test('DNS rollback recreates deleted AAAAs after one-time adoption without stale imports', () => {
  const originalDnsIds = webRecords.map(record => `${record.name.endsWith('leclosdupetitsaintthomas.com') ? 'c'.repeat(32) : 'b'.repeat(32)}/${record.importId}`);
  const prepare = stack(baseConfig, { existingDns: originalDnsIds });
  const cutover = stack({ ...baseConfig, dnsPhase: 'cutover', importExistingWebRecords: false }, {
    previous: prepare, existingDns: originalDnsIds,
  });
  const remainingIds = ofType(cutover, 'cloudflare:index/dnsRecord:DnsRecord').map(record => cutover.providerIds[record.name]);
  const rollback = stack({ ...baseConfig, dnsPhase: 'prepare', importExistingWebRecords: false }, {
    previous: cutover, existingDns: remainingIds,
  });
  const restored = ofType(rollback, 'cloudflare:index/dnsRecord:DnsRecord');
  assert.equal(restored.length, 7);
  for (const expected of webRecords) {
    const record = restored.find(record => record.inputs.name === expected.name && record.inputs.type === expected.type);
    assert.ok(record);
    assert.equal(record.inputs.content, expected.content);
    assert.equal(rollback.options[record.name].import, undefined);
    if (expected.type === 'AAAA') assert.notEqual(rollback.providerIds[record.name], prepare.providerIds[record.name]);
    else assert.equal(rollback.providerIds[record.name], prepare.providerIds[record.name]);
  }
});

test('adopts registered SSH fingerprints when importing a purchased server', () => {
  const result = stack({ ...baseConfig, serverImportId: '501', primaryIpImportId: '601', sshKeyImportIds: ['901'] }, {
    existingSshKeys: { [publicKey()]: '901' },
  });
  const key = one(result, 'hcloud:index/sshKey:SshKey');
  assert.equal(result.options[key.name].import, '901');
  assert.deepEqual(result.options[key.name].ignoreChanges?.sort(), ['labels', 'name']);
  assert.deepEqual(one(result, 'hcloud:index/server:Server').inputs.sshKeys, ['901']);
});

test('imports a purchased server and its Primary IP without allocating a second pair', () => {
  const result = stack({ ...baseConfig, serverImportId: '501', primaryIpImportId: '601' });
  const server = one(result, 'hcloud:index/server:Server');
  const ip = one(result, 'hcloud:index/primaryIp:PrimaryIp');
  assert.equal(result.options[server.name].import, '501');
  assert.equal(result.options[ip.name].import, '601');
  assert.equal(server.inputs.publicNets[0].ipv4, 601);
  assert.equal(result.outputs.serverId, '501');
});

test('renders key-only access, swap, persistent paths and executable bootstrap without secrets', () => {
  const result = stack();
  const userData = one(result, 'hcloud:index/server:Server').inputs.userData as string;
  assert.ok(userData.startsWith('#cloud-config\n'));
  assert.ok(Buffer.byteLength(userData) < 32 * 1024);
  assert.doesNotMatch(userData, /PRIVATE KEY|test-hcloud-secret|test-cloudflare-secret/);
  const config = parse(userData);
  assert.equal(config.ssh_pwauth, false);
  assert.equal(config.disable_root, false);
  const deploy = config.users.find((user: any) => user.name === 'deploy');
  const root = config.users.find((user: any) => user.name === 'root');
  assert.deepEqual(deploy.ssh_authorized_keys, [publicKey()]);
  assert.deepEqual(root.ssh_authorized_keys, [publicKey()]);
  assert.equal(deploy.lock_passwd, true);
  assert.equal(deploy.sudo, null);
  assert.ok(deploy.groups.includes('docker'));
  assert.equal(config.swap.size, 2147483648);
  const docker = config.write_files.find((file: any) => file.path === '/etc/docker/daemon.json');
  assert.deepEqual(JSON.parse(docker.content), { 'log-driver': 'json-file', 'log-opts': { 'max-size': '10m', 'max-file': '3' } });
  const ssh = config.write_files.find((file: any) => file.path === '/etc/ssh/sshd_config.d/00-lpst.conf');
  assert.match(ssh.content, /PasswordAuthentication no/);
  assert.match(ssh.content, /KbdInteractiveAuthentication no/);
  const script = config.write_files.find((file: any) => file.path === '/usr/local/sbin/lpst-bootstrap');
  assert.equal(script.owner, 'root:root');
  assert.equal(script.permissions, '0755');
  assert.equal(spawnSync('bash', ['-n'], { input: script.content, encoding: 'utf8' }).status, 0);
  assert.match(script.content, /docker-compose-plugin/);
  assert.match(script.content, /caddy/);
  assert.ok(config.packages.includes('age'));
  assert.match(script.content, /awscli\.amazonaws\.com\/awscli-exe-linux-x86_64\.zip/);
  for (const path of ['/opt/lpst/env', '/opt/lpst/data/postgres', '/opt/lpst/state', '/opt/lpst/staging']) {
    assert.ok(script.content.includes(path), `missing persistent path ${path}`);
  }
  assert.doesNotMatch(script.content, /docker compose (?:up|down)|sudoers|PRIVATE KEY/);
});

test('rejects incomplete, malformed and unsafe stack input before registering provider resources', async t => {
  const withoutImport = webRecords.map((record, index) => index ? record : { ...record, importId: undefined });
  const cases: [string, Record<string, unknown>, RegExp][] = [
    ['missing account', { ...baseConfig, cloudflareAccountId: undefined }, /cloudflareAccountId/],
    ['malformed zone', { ...baseConfig, restaurantZoneId: 'bad' }, /restaurantZoneId/],
    ['same zones', { ...baseConfig, housingZoneId: baseConfig.restaurantZoneId }, /zone/i],
    ['unknown phase', { ...baseConfig, dnsPhase: 'production' }, /dnsPhase/],
    ['cutover during adoption', { ...baseConfig, dnsPhase: 'cutover', importExistingWebRecords: true }, /importExistingWebRecords/],
    ['malformed adoption flag', { ...baseConfig, importExistingWebRecords: 'sometimes' }, /importExistingWebRecords/],
    ['wrong server size', { ...baseConfig, serverType: 'cpx32' }, /serverType/],
    ['wrong placement', { ...baseConfig, location: 'fsn1' }, /location/],
    ['wrong OS', { ...baseConfig, image: 'ubuntu-22.04' }, /image/],
    ['private key', { ...baseConfig, sshPublicKeys: ['-----BEGIN OPENSSH PRIVATE KEY-----'] }, /sshPublicKeys/],
    ['malformed public key', { ...baseConfig, sshPublicKeys: ['ssh-ed25519 AAAA'] }, /sshPublicKeys/],
    ['key injection', { ...baseConfig, sshPublicKeys: [publicKey() + '\n  sudo: ALL'] }, /sshPublicKeys/],
    ['no SSH keys', { ...baseConfig, sshPublicKeys: [] }, /sshPublicKeys/],
    ['partial SSH imports', { ...baseConfig, sshKeyImportIds: [] }, /sshKeyImportIds/],
    ['invalid SSH import', { ...baseConfig, sshKeyImportIds: ['not-an-id'] }, /sshKeyImportIds/],
    ['missing records', { ...baseConfig, webRecords: [] }, /webRecords/],
    ['partial records', { ...baseConfig, webRecords: webRecords.slice(1) }, /webRecords/],
    ['missing DNS import', { ...baseConfig, webRecords: withoutImport }, /importId/],
    ['foreign record', { ...baseConfig, webRecords: [...webRecords, { ...webRecords[0], name: 'mail.lepetitsaintthomas.com' }] }, /webRecords/],
    ['bad source IP', { ...baseConfig, webRecords: [{ ...webRecords[0], content: '999.1.1.1' }, ...webRecords.slice(1)] }, /content/],
    ['bad TTL', { ...baseConfig, webRecords: [{ ...webRecords[0], ttl: 0 }, ...webRecords.slice(1)] }, /ttl/],
    ['duplicate records', { ...baseConfig, webRecords: [...webRecords, webRecords[0]] }, /webRecords/],
    ['partial server import', { ...baseConfig, serverImportId: '501' }, /ImportId/],
    ['invalid server import', { ...baseConfig, serverImportId: 'server-501', primaryIpImportId: '601' }, /serverImportId/],
    ['oversized bootstrap', { ...baseConfig, sshPublicKeys: Array.from({ length: 300 }, (_, i) => publicKey(i)) }, /32 KiB/],
  ];
  for (const [name, config, expected] of cases) await t.test(name, () => {
    const result = run(config);
    assert.notEqual(result.status, 0, `${name} must fail before provider registration`);
    assert.match(result.stderr, expected);
  });
});
