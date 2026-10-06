import * as gcp from '@pulumi/gcp';
import * as pulumi from '@pulumi/pulumi';

import { isBoolean, isConfigurationObject, isString } from './config.js';
import type { ConfigurationValue } from './config.js';
import type { MercurialRuntimeConfig } from './mercurial-config.js';

const projectId = 'mercurial-510806';
const projectNumber = '961596795254';
const organizationId = '751760237350';
const applicationOrigin = 'https://mercurial.lepetitsaintthomas.com';
const requiredRedirectUris = [
  `${applicationOrigin}/api/auth/callback/google`,
  `${applicationOrigin}/api/mailboxes/google/callback`,
];

interface GoogleClient {
  clientId: string;
  clientSecret: string;
}
interface MercurialGoogleConfig {
  reconcileGeneration: string;
  client?: pulumi.Output<GoogleClient>;
}

const invalid: (field: string) => never = (field) => {
  throw new Error(`Invalid Mercurial Google configuration: ${field}`);
};
/** Google has no supported External client CRUD API; validate its one-time export. */
const readClient = (text: string): GoogleClient => {
  let raw: ConfigurationValue;
  try {
    raw = JSON.parse(text);
  } catch {
    return invalid('mercurialGoogleOAuthClient');
  }
  if (!isConfigurationObject(raw) || !isConfigurationObject(raw.web)) {
    return invalid('web');
  }
  const { web } = raw;
  if (web.project_id !== projectId) {
    invalid('project_id');
  }
  if (
    !isString(web.client_id) ||
    !/^961596795254-[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/u.test(web.client_id)
  ) {
    invalid('client_id');
  }
  if (!isString(web.client_secret) || !/^[a-zA-Z0-9_-]{1,1024}$/u.test(web.client_secret)) {
    invalid('client_secret');
  }
  const redirectUris = web.redirect_uris;
  if (
    !Array.isArray(redirectUris) ||
    redirectUris.length !== requiredRedirectUris.length ||
    new Set(redirectUris).size !== requiredRedirectUris.length ||
    !requiredRedirectUris.every((uri) => redirectUris.includes(uri))
  ) {
    invalid('redirect_uris');
  }
  if (
    web.javascript_origins !== undefined &&
    (!Array.isArray(web.javascript_origins) ||
      web.javascript_origins.length > 1 ||
      web.javascript_origins.some((origin) => origin !== applicationOrigin))
  ) {
    invalid('javascript_origins');
  }
  return { clientId: web.client_id, clientSecret: web.client_secret };
};

export const readMercurialGoogleConfig = (): MercurialGoogleConfig | undefined => {
  const config = new pulumi.Config();
  const raw = config.getObject<ConfigurationValue>('mercurialGoogle');
  if (raw === undefined) {
    return undefined;
  }
  if (!isConfigurationObject(raw) || !isBoolean(raw.enabled)) {
    invalid('enabled');
  }
  for (const key of Object.keys(raw)) {
    if (!['enabled', 'reconcileGeneration'].includes(key)) {
      invalid('settings');
    }
  }
  if (!raw.enabled) {
    return undefined;
  }
  if (
    !isString(raw.reconcileGeneration) ||
    !/^[a-zA-Z0-9._-]{1,80}$/u.test(raw.reconcileGeneration)
  ) {
    invalid('reconcileGeneration');
  }
  return {
    client: config.getSecret('mercurialGoogleOAuthClient')?.apply(readClient),
    reconcileGeneration: raw.reconcileGeneration,
  };
};

const withClient = (environment: string, client: GoogleClient): string => {
  // Match check-mercurial-env.py and Compose `format: raw`: quotes are literal,
  // and every non-comment row is one unique KEY=value, never multiline dotenv.
  if (environment.includes('\r') || environment.includes('\0')) {
    invalid('mercurialRuntimeEnv');
  }
  const values = new Map<string, string>();
  for (const line of environment.split('\n')) {
    if (!line || line.startsWith('#')) {
      continue;
    }
    const separator = line.indexOf('=');
    const key = line.slice(0, separator);
    if (separator < 1 || !/^[A-Z][A-Z0-9_]*$/u.test(key) || values.has(key)) {
      invalid('mercurialRuntimeEnv');
    }
    values.set(key, line.slice(separator + 1));
  }
  if (
    (values.get('AUTH_ALLOWED_DOMAIN') ?? 'lepetitsaintthomas.com') !== 'lepetitsaintthomas.com'
  ) {
    invalid('AUTH_ALLOWED_DOMAIN');
  }
  const retained = environment
    .split('\n')
    .filter((line) => !/^GOOGLE_(?:CLIENT_ID|CLIENT_SECRET)=/u.test(line))
    .join('\n');
  const merged = `${retained}${retained && !retained.endsWith('\n') ? '\n' : ''}GOOGLE_CLIENT_ID=${client.clientId}\nGOOGLE_CLIENT_SECRET=${client.clientSecret}\n`;
  if (Buffer.byteLength(merged, 'utf-8') > 131_072) {
    invalid('mercurialRuntimeEnv');
  }
  return merged;
};

export const createMercurialGoogle = (
  config: MercurialGoogleConfig | undefined,
  runtime: MercurialRuntimeConfig | undefined
) => {
  if (!config) {
    return { runtime };
  }
  if (config.client && !runtime) {
    invalid('mercurialRuntime');
  }
  const environment =
    config.client && runtime
      ? pulumi
          .all([runtime.environment, config.client])
          .apply(([source, client]) => withClient(source, client))
      : undefined;
  const provider = new gcp.Provider('lpst-mercurial-google', { project: projectId });
  const project = pulumi
    .all([
      gcp.organizations.getProjectOutput({ projectId }, { provider }),
      config.client ?? pulumi.output(null),
      environment ?? pulumi.output(null),
    ])
    .apply(([metadata]) => {
      if (
        metadata.projectId !== projectId ||
        metadata.number !== projectNumber ||
        metadata.orgId !== organizationId
      ) {
        invalid('organization project');
      }
      return projectId;
    });
  const gmailApi = new gcp.projects.Service(
    'lpst-mercurial-gmail-api',
    {
      disableDependentServices: false,
      disableOnDestroy: false,
      project,
      service: 'gmail.googleapis.com',
    },
    { protect: true, provider, retainOnDelete: true }
  );
  const configuredRuntime = runtime && environment ? { ...runtime, environment } : runtime;
  return {
    gmailApi,
    outputs: {
      audience: 'External',
      clientConfigured: Boolean(config.client),
      organizationId,
      projectId,
      projectNumber,
      requiredRedirectUris,
    },
    runtime: configuredRuntime,
  };
};
