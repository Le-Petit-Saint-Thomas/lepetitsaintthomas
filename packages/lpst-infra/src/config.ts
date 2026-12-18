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

/** A non-proxied record the zones keep beside the Workers' custom domains: mail and verifications. */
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
  records: EdgeRecord[];
}

export interface InfrastructureConfig {
  cloudflareAccountId: string;
  edge?: EdgeConfig;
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

  const { enabled, access = true, records = [], ...unknown } = settings;

  if (
    Object.keys(unknown).length > 0 ||
    !isBoolean(enabled) ||
    !isBoolean(access) ||
    !Array.isArray(records)
  ) {
    return invalid('edge');
  }

  if (!enabled) {
    return undefined;
  }

  return {
    access,
    records: records.map((record, index) => readEdgeRecord(record, index)),
  };
};

const RETIRED_CONFIG_KEYS = [
  'restaurantZoneId',
  'housingZoneId',
  'webRecords',
  'dnsPhase',
  'importExistingWebRecords',
  'serverType',
  'location',
  'image',
  'serverName',
  'primaryIpName',
  'sshPublicKeys',
  'sshKeyImportIds',
  'serverImportId',
  'primaryIpImportId',
  'monitoring',
] as const;

export const readInfrastructureConfig = (): InfrastructureConfig => {
  const config = new pulumi.Config();

  const cloudflareAccountId = cloudflareId(
    config.get('cloudflareAccountId'),
    'cloudflareAccountId'
  );

  // Surface stale stacks instead of silently keeping retired Hetzner / legacy
  // DNS settings after cutting over completely to Cloudflare.
  for (const key of RETIRED_CONFIG_KEYS) {
    if (config.get(key) !== undefined) {
      invalid(`${key}: retired; infrastructure runs exclusively on Cloudflare`);
    }
  }

  const edge = readEdgeConfig(config.getObject<ConfigurationValue>('edge'));

  const infrastructure: InfrastructureConfig = {
    cloudflareAccountId,
  };

  if (edge !== undefined) {
    infrastructure.edge = edge;
  }

  return infrastructure;
};
