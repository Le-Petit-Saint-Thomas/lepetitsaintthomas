import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

import * as cloudflare from '@pulumi/cloudflare';
import * as pulumi from '@pulumi/pulumi';

import { validClefKey } from '../../services/mercurial/invoice-screening/index.mjs';
import { isBoolean, isConfigurationObject, isString } from './config.js';
import type { ConfigurationValue } from './config.js';

const workerName = 'lpst-mercurial-invoice-screening';
const subdomainPattern = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/u;

export interface MercurialScreeningConfig {
  workerName: typeof workerName;
  workersDevSubdomain: string;
  key: pulumi.Output<string>;
}
export interface MercurialScreeningOutputs {
  workerName: pulumi.Output<string>;
  screeningUrl: pulumi.Output<string>;
}
const invalid: (field: string) => never = (field) => {
  throw new Error(`Invalid Mercurial screening configuration: ${field}`);
};

export const readMercurialScreeningConfig = (): MercurialScreeningConfig | undefined => {
  const config = new pulumi.Config();
  let raw: ConfigurationValue | undefined;
  try {
    raw = config.getObject<ConfigurationValue>('mercurialScreening');
  } catch {
    invalid('settings');
  }
  if (raw === undefined) {
    return undefined;
  }
  if (!isConfigurationObject(raw)) {
    invalid('settings');
  }
  const settings = raw;
  if (
    Object.keys(settings).some(
      (name) => !['enabled', 'workerName', 'workersDevSubdomain'].includes(name)
    )
  ) {
    invalid('settings');
  }
  if (!isBoolean(settings.enabled)) {
    invalid('enabled');
  }
  if (settings.workerName !== undefined && settings.workerName !== workerName) {
    invalid('workerName');
  }
  if (
    settings.workersDevSubdomain !== undefined &&
    (!isString(settings.workersDevSubdomain) ||
      !subdomainPattern.test(settings.workersDevSubdomain))
  ) {
    invalid('workersDevSubdomain');
  }
  if (!settings.enabled) {
    return undefined;
  }
  if (!isString(settings.workersDevSubdomain)) {
    invalid('workersDevSubdomain');
  }
  const secret = config.getSecret('mercurialClefKey');
  if (!secret) {
    invalid('mercurialClefKey');
  }
  return {
    key: secret.apply((value) => {
      if (!validClefKey(value)) {
        invalid('mercurialClefKey');
      }
      return value;
    }),
    workerName,
    workersDevSubdomain: settings.workersDevSubdomain,
  };
};

/** Optional independent resources; never adopts or changes an account subdomain. */
export const createMercurialScreening = (
  config: MercurialScreeningConfig,
  accountId: string
): MercurialScreeningOutputs => {
  if (!/^[a-f0-9]{32}$/u.test(accountId)) {
    invalid('cloudflareAccountId');
  }
  if (config.workerName !== workerName || !subdomainPattern.test(config.workersDevSubdomain)) {
    invalid('settings');
  }
  const content = readFileSync(
    new URL('../../services/mercurial/invoice-screening/index.mjs', import.meta.url),
    'utf-8'
  );
  const worker = new cloudflare.WorkersScript(
    workerName,
    {
      accountId,
      bindings: [
        { name: 'AI', type: 'ai' },
        { name: 'MERCURIAL_CLEF_KEY', text: config.key, type: 'secret_text' },
      ],
      compatibilityDate: '2026-10-05',
      content,
      contentSha256: createHash('sha256').update(content).digest('hex'),
      logpush: false,
      mainModule: 'index.mjs',
      observability: {
        enabled: false,
        logs: { enabled: false, invocationLogs: false, persist: false },
        traces: { enabled: false },
      },
      scriptName: workerName,
    },
    { additionalSecretOutputs: ['bindings'], protect: true }
  );
  const endpoint = new cloudflare.WorkersScriptSubdomain(
    `${workerName}-endpoint`,
    {
      accountId,
      enabled: true,
      previewsEnabled: false,
      scriptName: worker.scriptName,
    },
    { protect: true }
  );
  return {
    screeningUrl: pulumi.interpolate`https://${endpoint.scriptName}.${config.workersDevSubdomain}.workers.dev/screen`,
    workerName: endpoint.scriptName,
  };
};
