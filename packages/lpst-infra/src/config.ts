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

  const seen = new Set<string>();

  for (const key of value) {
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

const readEdgeRecord = (value: ConfigurationValue | undefined, index: number): EdgeRecord => {
  const field = `edge.records[${index}]`;

  if (!isConfigurationObject(value)) {
    return invalid(field);
  }

  const record: ConfigurationObject = value;
  const { zone, name, type, content, priority, ...unknown } = record;

  if (
    Object.keys(unknown).length > 0 ||
    !isString(zone) ||
    !RECORD_ZONES.has(zone) ||
    !isString(type) ||
    !RECORD_TYPES.has(type) ||
    !isString(name) ||
    !hostname(name.replace(/^(?:\*\.|_)/u, '').replaceAll('._', '.')) ||
    !isString(content) ||
    content.length === 0 ||
    content.length > 2048 ||
    /[\r\n]/u.test(content) ||
    (priority !== undefined &&
      (typeof priority !== 'number' ||
        !Number.isInteger(priority) ||
        priority < 0 ||
        priority > 65_535)) ||
    (type === 'MX' && priority === undefined)
  ) {
    return invalid(field);
  }

  return {
    content,
    name,
    ...(typeof priority === 'number' ? { priority } : {}),
    // SAFETY: both were just checked against the allowed sets above.
    type: type as EdgeRecord['type'],
    zone: zone as EdgeRecord['zone'],
  };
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
    !directZones.every((zone) => isString(zone) && RECORD_ZONES.has(zone)) ||
    // The web ports cannot close while a site is still served from them.
    (closePublicWeb === true && directZones.length > 0)
  ) {
    return invalid('edge');
  }

  if (!enabled) {
    // The public ports can only close behind a tunnel that exists.
    return closePublicWeb ? invalid('edge.closePublicWeb: requires edge.enabled') : undefined;
  }

  return {
    access,
    closePublicWeb,
    directZones: directZones as EdgeRecord['zone'][],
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

  const sshKeyImportIds =
    config.getObject<unknown>('sshKeyImportIds') ?? sshPublicKeys.map(() => null);

  if (!Array.isArray(sshKeyImportIds) || sshKeyImportIds.length !== sshPublicKeys.length) {
    invalid('sshKeyImportIds');
  }

  const importedKeys = new Set<string>();

  for (const id of sshKeyImportIds) {
    if (id === null) {
      continue;
    }

    if (!isString(id) || !/^[1-9]\d*$/u.test(id) || importedKeys.has(id)) {
      invalid('sshKeyImportIds');
    }

    importedKeys.add(id);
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

  return {
    cloudflareAccountId,
    ...(edge ? { edge } : {}),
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
};
