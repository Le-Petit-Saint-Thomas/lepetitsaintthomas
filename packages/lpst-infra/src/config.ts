import * as pulumi from '@pulumi/pulumi';

export type ConfigurationValue =
  | string
  | number
  | boolean
  | null
  | ConfigurationValue[]
  | ConfigurationObject;

export interface ConfigurationObject {
  [key: string]: ConfigurationValue | undefined;
}

export const isString = <Value>(value: Value): value is Value & string => typeof value === 'string';

export const isBoolean = <Value>(value: Value): value is Value & boolean =>
  typeof value === 'boolean';

const isNumber = <Value>(value: Value): value is Value & number => typeof value === 'number';

export const isConfigurationObject = <Value extends ConfigurationValue | undefined>(
  value: Value
): value is Value & ConfigurationObject =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

/** A record the zones keep beside the sites': mail and verifications. */
export interface EdgeRecord {
  zone: 'restaurant' | 'housing' | 'legacy';
  name: string;
  type: 'MX' | 'TXT' | 'CNAME' | 'A' | 'AAAA' | 'CAA' | 'SRV';
  content: string;
  priority?: number;
}

/** The Cloudflare edge (src/edge.ts), present once the stack enables it. */
export interface EdgeConfig {
  /** Cloudflare Access in front of the backoffice. */
  access: boolean;
  /**
   * Zones whose sites still answer from the server's address, unproxied, as
   * they did before Cloudflare: how a zone is while its name servers move and
   * until Cloudflare has issued its certificate. Then it leaves this list and
   * its sites go through the tunnel.
   */
  directZones: EdgeRecord['zone'][];
  /** Drop the server's public web ports: set after the tunnel serves the sites. */
  closePublicWeb: boolean;
  records: EdgeRecord[];
}

export interface InfrastructureConfig {
  edge?: EdgeConfig;
  serverType: 'cpx22';
  location: 'nbg1';
  image: 'ubuntu-24.04';
  serverName: string;
  primaryIpName: string;
  cloudflareAccountId: string;
  sshPublicKeys: string[];
  sshKeyImportIds: (string | null)[];
  serverImportId?: string;
  primaryIpImportId?: string;
}

const invalid: (field: string) => never = (field) => {
  // Report field names, never echo arbitrary input or possible credentials.
  throw new Error(`Invalid infrastructure configuration: ${field}`);
};

const cloudflareId = (value: string | undefined, field: string): string => {
  if (!isString(value) || !/^[a-f0-9]{32}$/u.test(value)) {
    invalid(field);
  }

  return value;
};

const hostname = (value: unknown): value is string =>
  typeof value === 'string' &&
  value.length <= 253 &&
  value
    .replace(/\.$/u, '')
    .split('.')
    .every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/iu.test(label));

/** Accept OpenSSH public keys only, including their encoded wire type. */
export const assertSshPublicKeys: <Value>(value: Value) => asserts value is Value & string[] = <
  Value,
>(
  value: Value
): asserts value is Value & string[] => {
  if (!Array.isArray(value) || value.length === 0) {
    invalid('sshPublicKeys');
  }

  const entries: readonly unknown[] = value;
  const seen = new Set<string>();

  for (const key of entries) {
    if (!isString(key)) {
      invalid('sshPublicKeys');
    }

    // Public-key files commonly end in one newline. Validate their single
    // line, while preserving exact provider text to avoid replacing imports.
    const line = key.replace(/\r?\n$/u, '');

    const parts =
      /^(?<type>ssh-ed25519|ssh-rsa|ecdsa-sha2-nistp(?:256|384|521)) (?<encoded>[A-Za-z0-9+/]+={0,2})(?: [^\r\n]*)?$/u.exec(
        line
      );

    if (!parts?.groups) {
      invalid('sshPublicKeys');
    }

    const { type, encoded } = parts.groups;
    const bytes = Buffer.from(encoded, 'base64');

    if (bytes.toString('base64') !== encoded || seen.has(encoded)) {
      invalid('sshPublicKeys');
    }

    let offset = 0;

    const field = (): Buffer => {
      if (offset + 4 > bytes.length) {
        invalid('sshPublicKeys');
      }

      const length = bytes.readUInt32BE(offset);
      offset += 4;

      if (length === 0 || offset + length > bytes.length) {
        invalid('sshPublicKeys');
      }

      const result = bytes.subarray(offset, offset + length);
      offset += length;

      return result;
    };

    if (field().toString() !== type) {
      invalid('sshPublicKeys');
    }

    if (type === 'ssh-ed25519') {
      if (field().length !== 32) {
        invalid('sshPublicKeys');
      }
    } else if (type === 'ssh-rsa') {
      // Exponent, then modulus.
      field();
      field();
    } else {
      if (field().toString() !== type.slice('ecdsa-sha2-'.length)) {
        invalid('sshPublicKeys');
      }

      // Encoded EC point.
      field();
    }

    if (offset !== bytes.length) {
      invalid('sshPublicKeys');
    }

    seen.add(encoded);
  }
};

export const validateSshPublicKeys = (value: string[]): string[] => {
  assertSshPublicKeys(value);

  return [...value];
};

const RECORD_TYPES = new Set(['MX', 'TXT', 'CNAME', 'A', 'AAAA', 'CAA', 'SRV']);
const RECORD_ZONES = new Set(['restaurant', 'housing', 'legacy']);

const isRecordType = <Value>(value: Value): value is Value & EdgeRecord['type'] =>
  isString(value) && RECORD_TYPES.has(value);

const isRecordZone = <Value>(value: Value): value is Value & EdgeRecord['zone'] =>
  isString(value) && RECORD_ZONES.has(value);

const isValidPriority = (value: ConfigurationValue | undefined): value is number | undefined =>
  value === undefined ||
  (isNumber(value) && Number.isInteger(value) && value >= 0 && value <= 65_535);

const isValidRecordContent = (value: ConfigurationValue | undefined): value is string =>
  isString(value) && value.length > 0 && value.length <= 2048 && !/[\r\n]/u.test(value);

const readEdgeRecord = (value: ConfigurationValue | undefined, index: number): EdgeRecord => {
  const field = `edge.records[${index}]`;

  if (!isConfigurationObject(value)) {
    return invalid(field);
  }

  const record: ConfigurationObject = value;
  const { zone, name, type, content, priority, ...unknown } = record;

  if (
    Object.keys(unknown).length > 0 ||
    !isRecordZone(zone) ||
    !isRecordType(type) ||
    !isString(name) ||
    !hostname(name.replace(/^(?:\*\.|_)/u, '').replaceAll('._', '.')) ||
    !isValidRecordContent(content) ||
    !isValidPriority(priority) ||
    (type === 'MX' && priority === undefined)
  ) {
    return invalid(field);
  }

  const parsed: EdgeRecord = {
    content,
    name,
    type,
    zone,
  };

  if (priority !== undefined) {
    parsed.priority = priority;
  }

  return parsed;
};

const readEdgeConfig = (value: ConfigurationValue | undefined): EdgeConfig | undefined => {
  if (value === undefined) {
    return undefined;
  }

  if (!isConfigurationObject(value)) {
    return invalid('edge');
  }

  const settings: ConfigurationObject = value;

  const {
    enabled,
    access = true,
    closePublicWeb = false,
    directZones = [],
    records = [],
    ...unknown
  } = settings;

  if (
    Object.keys(unknown).length > 0 ||
    !isBoolean(enabled) ||
    !isBoolean(access) ||
    !isBoolean(closePublicWeb) ||
    !Array.isArray(records) ||
    !Array.isArray(directZones) ||
    // The web ports cannot close while a site is still served from them.
    (closePublicWeb === true && directZones.length > 0)
  ) {
    return invalid('edge');
  }

  const parsedDirectZones: EdgeRecord['zone'][] = [];

  for (const zone of directZones) {
    if (!isRecordZone(zone)) {
      return invalid('edge');
    }

    parsedDirectZones.push(zone);
  }

  if (!enabled) {
    // The public ports can only close behind a tunnel that exists.
    return closePublicWeb ? invalid('edge.closePublicWeb: requires edge.enabled') : undefined;
  }

  return {
    access,
    closePublicWeb,
    directZones: parsedDirectZones,
    records: records.map((record, index) => readEdgeRecord(record, index)),
  };
};

export const readInfrastructureConfig = (): InfrastructureConfig => {
  const config = new pulumi.Config();

  const fixed = <T extends string>(key: string, expected: T): T => {
    const value = config.get(key) ?? expected;

    if (value !== expected) {
      invalid(key);
    }

    return expected;
  };

  const resourceName = (key: string, fallback: string): string => {
    const value = config.get(key) ?? fallback;

    if (!hostname(value) || value.length > 63 || value.endsWith('.')) {
      invalid(key);
    }

    return value;
  };

  const cloudflareAccountId = cloudflareId(
    config.get('cloudflareAccountId'),
    'cloudflareAccountId'
  );

  // Surface stale stacks instead of silently retaining an obsolete DNS contract.
  // No Cloudflare zones or records are managed while OVH owns authoritative DNS.
  for (const key of [
    'restaurantZoneId',
    'housingZoneId',
    'webRecords',
    'dnsPhase',
    'importExistingWebRecords',
  ]) {
    if (config.get(key) !== undefined) {
      invalid(`${key}: retired; DNS remains at OVH`);
    }
  }

  const sshPublicKeys = config.getObject<unknown>('sshPublicKeys');
  assertSshPublicKeys(sshPublicKeys);

  const rawImportIds =
    config.getObject<unknown>('sshKeyImportIds') ?? sshPublicKeys.map(() => null);

  if (!Array.isArray(rawImportIds) || rawImportIds.length !== sshPublicKeys.length) {
    invalid('sshKeyImportIds');
  }

  const rawImportEntries: readonly unknown[] = rawImportIds;
  const sshKeyImportIds: (string | null)[] = [];
  const importedKeys = new Set<string>();

  for (const id of rawImportEntries) {
    if (id === null) {
      sshKeyImportIds.push(null);
      continue;
    }

    if (!isString(id) || !/^[1-9]\d*$/u.test(id) || importedKeys.has(id)) {
      invalid('sshKeyImportIds');
    }

    importedKeys.add(id);
    sshKeyImportIds.push(id);
  }

  const edge = readEdgeConfig(config.getObject<ConfigurationValue>('edge'));

  const serverImportId = config.get('serverImportId');
  const primaryIpImportId = config.get('primaryIpImportId');

  if ((serverImportId === undefined) !== (primaryIpImportId === undefined)) {
    invalid('serverImportId/primaryIpImportId: import the existing server and IPv4 together');
  }

  for (const [key, value] of Object.entries({ primaryIpImportId, serverImportId })) {
    if (value !== undefined && !/^[1-9]\d*$/u.test(value)) {
      invalid(key);
    }
  }

  const infrastructure: InfrastructureConfig = {
    cloudflareAccountId,
    image: fixed('image', 'ubuntu-24.04'),
    location: fixed('location', 'nbg1'),
    primaryIpImportId,
    primaryIpName: resourceName('primaryIpName', 'lpst-prod-ipv4'),
    serverImportId,
    serverName: resourceName('serverName', 'lpst-prod'),
    serverType: fixed('serverType', 'cpx22'),
    sshKeyImportIds,
    sshPublicKeys,
  };

  if (edge !== undefined) {
    infrastructure.edge = edge;
  }

  return infrastructure;
};
