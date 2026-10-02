import { isIP } from 'node:net';
import * as pulumi from '@pulumi/pulumi';

const WEB_HOSTS = [
  'lepetitsaintthomas.com', 'www.lepetitsaintthomas.com',
  'admin.lepetitsaintthomas.com', 'api.lepetitsaintthomas.com',
  'leclosdupetitsaintthomas.com', 'www.leclosdupetitsaintthomas.com',
] as const;
export type WebHostname = typeof WEB_HOSTS[number];
export interface WebRecord {
  name: WebHostname;
  type: 'A' | 'AAAA' | 'CNAME';
  content: string;
  ttl: number;
  /** Bare Cloudflare record ID; the zone is derived from the hostname. */
  importId: string;
}
export interface InfrastructureConfig {
  serverType: 'cpx22';
  location: 'nbg1';
  image: 'ubuntu-24.04';
  serverName: string;
  primaryIpName: string;
  cloudflareAccountId: string;
  restaurantZoneId: string;
  housingZoneId: string;
  sshPublicKeys: string[];
  sshKeyImportIds: (string | null)[];
  serverImportId?: string;
  primaryIpImportId?: string;
  webRecords: WebRecord[];
  dnsPhase: 'prepare' | 'cutover';
  importExistingWebRecords: boolean;
}

function invalid(field: string): never {
  // Report field names, never echo arbitrary input or possible credentials.
  throw new Error(`Invalid infrastructure configuration: ${field}`);
}
function cloudflareId(value: unknown, field: string): string {
  if (typeof value !== 'string' || !/^[a-f0-9]{32}$/.test(value)) invalid(field);
  return value;
}
function hostname(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 253 &&
    value.replace(/\.$/, '').split('.').every(label =>
      /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label));
}

/** Accept OpenSSH public keys only, including their encoded wire type. */
export function validateSshPublicKeys(value: unknown): string[] {
  if (!Array.isArray(value) || value.length === 0) invalid('sshPublicKeys');
  const seen = new Set<string>();
  return value.map(key => {
    if (typeof key !== 'string') invalid('sshPublicKeys');
    const parts = /^(ssh-ed25519|ssh-rsa|ecdsa-sha2-nistp(?:256|384|521)) ([A-Za-z0-9+/]+={0,2})(?: [^\r\n]*)?$/.exec(key);
    if (!parts) invalid('sshPublicKeys');
    const bytes = Buffer.from(parts[2], 'base64');
    if (bytes.toString('base64') !== parts[2] || seen.has(parts[2])) invalid('sshPublicKeys');
    let offset = 0;
    function field(): Buffer {
      if (offset + 4 > bytes.length) invalid('sshPublicKeys');
      const length = bytes.readUInt32BE(offset);
      offset += 4;
      if (length === 0 || offset + length > bytes.length) invalid('sshPublicKeys');
      const result = bytes.subarray(offset, offset + length);
      offset += length;
      return result;
    }
    if (field().toString() !== parts[1]) invalid('sshPublicKeys');
    if (parts[1] === 'ssh-ed25519') {
      if (field().length !== 32) invalid('sshPublicKeys');
    } else if (parts[1] === 'ssh-rsa') {
      field(); // exponent
      field(); // modulus
    } else {
      if (field().toString() !== parts[1].slice('ecdsa-sha2-'.length)) invalid('sshPublicKeys');
      field(); // encoded EC point
    }
    if (offset !== bytes.length) invalid('sshPublicKeys');
    seen.add(parts[2]);
    return key;
  });
}

function readWebRecords(value: unknown): WebRecord[] {
  if (!Array.isArray(value) || value.length === 0) invalid('webRecords');
  const records: WebRecord[] = [];
  const imports = new Set<string>();
  const identities = new Set<string>();
  for (const item of value) {
    if (!item || typeof item !== 'object') invalid('webRecords');
    const record = item as Record<string, unknown>;
    if (!WEB_HOSTS.includes(record.name as WebHostname)) invalid('webRecords.name');
    if (!['A', 'AAAA', 'CNAME'].includes(record.type as string)) invalid('webRecords.type');
    if (typeof record.content !== 'string' ||
      (record.type === 'A' && isIP(record.content) !== 4) ||
      (record.type === 'AAAA' && isIP(record.content) !== 6) ||
      (record.type === 'CNAME' && !hostname(record.content))) invalid('webRecords.content');
    if (typeof record.ttl !== 'number' || !Number.isInteger(record.ttl) ||
      (record.ttl !== 1 && (record.ttl < 60 || record.ttl > 86400))) invalid('webRecords.ttl');
    const importId = cloudflareId(record.importId, 'webRecords.importId');
    const identity = `${record.name}/${record.type}`;
    if (identities.has(identity) || imports.has(importId)) invalid('webRecords: duplicate record or importId');
    identities.add(identity);
    imports.add(importId);
    records.push({
      name: record.name as WebHostname, type: record.type as WebRecord['type'],
      content: record.content, ttl: record.ttl, importId,
    });
  }
  for (const name of WEB_HOSTS) {
    const matching = records.filter(record => record.name === name);
    if (matching.filter(record => record.type !== 'AAAA').length !== 1 ||
      (matching.some(record => record.type === 'CNAME') && matching.length !== 1)) {
      invalid('webRecords: supply exactly one A or CNAME per web hostname; CNAME cannot coexist with AAAA');
    }
  }
  return records;
}

export function readInfrastructureConfig(): InfrastructureConfig {
  const config = new pulumi.Config();
  function fixed<T extends string>(key: string, expected: T): T {
    const value = config.get(key) ?? expected;
    if (value !== expected) invalid(key);
    return expected;
  }
  function resourceName(key: string, fallback: string): string {
    const value = config.get(key) ?? fallback;
    if (!hostname(value) || value.length > 63 || value.endsWith('.')) invalid(key);
    return value;
  }
  const cloudflareAccountId = cloudflareId(config.get('cloudflareAccountId'), 'cloudflareAccountId');
  const restaurantZoneId = cloudflareId(config.get('restaurantZoneId'), 'restaurantZoneId');
  const housingZoneId = cloudflareId(config.get('housingZoneId'), 'housingZoneId');
  if (restaurantZoneId === housingZoneId) invalid('restaurantZoneId/housingZoneId: zones must differ');
  const dnsPhase = config.get('dnsPhase') ?? 'prepare';
  if (dnsPhase !== 'prepare' && dnsPhase !== 'cutover') invalid('dnsPhase');
  const adoption = config.get('importExistingWebRecords') ?? 'true';
  if (adoption !== 'true' && adoption !== 'false') invalid('importExistingWebRecords');
  const importExistingWebRecords = adoption === 'true';
  if (dnsPhase === 'cutover' && importExistingWebRecords) {
    invalid('importExistingWebRecords: finish initial adoption before cutover');
  }
  const sshPublicKeys = validateSshPublicKeys(config.getObject<unknown>('sshPublicKeys'));
  const sshKeyImportIds = config.getObject<unknown>('sshKeyImportIds') ?? sshPublicKeys.map(() => null);
  if (!Array.isArray(sshKeyImportIds) || sshKeyImportIds.length !== sshPublicKeys.length) {
    invalid('sshKeyImportIds');
  }
  const importedKeys = new Set<string>();
  for (const id of sshKeyImportIds) {
    if (id === null) continue;
    if (typeof id !== 'string' || !/^[1-9]\d*$/.test(id) || importedKeys.has(id)) invalid('sshKeyImportIds');
    importedKeys.add(id);
  }
  const serverImportId = config.get('serverImportId');
  const primaryIpImportId = config.get('primaryIpImportId');
  if ((serverImportId === undefined) !== (primaryIpImportId === undefined)) {
    invalid('serverImportId/primaryIpImportId: import the existing server and IPv4 together');
  }
  for (const [key, value] of Object.entries({ serverImportId, primaryIpImportId })) {
    if (value !== undefined && !/^[1-9]\d*$/.test(value)) invalid(key);
  }
  return {
    serverType: fixed('serverType', 'cpx22'),
    location: fixed('location', 'nbg1'),
    image: fixed('image', 'ubuntu-24.04'),
    serverName: resourceName('serverName', 'lpst-prod'),
    primaryIpName: resourceName('primaryIpName', 'lpst-prod-ipv4'),
    cloudflareAccountId, restaurantZoneId, housingZoneId, dnsPhase, importExistingWebRecords,
    sshPublicKeys, sshKeyImportIds,
    webRecords: readWebRecords(config.getObject<unknown>('webRecords')),
    serverImportId, primaryIpImportId,
  };
}
