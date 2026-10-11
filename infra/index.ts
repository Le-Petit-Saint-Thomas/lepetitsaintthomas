import { createCloudflare } from './src/cloudflare.js';
import { readInfrastructureConfig } from './src/config.js';
import { createHetzner } from './src/hetzner.js';
import { createMercurialCodexRuntime, readMercurialCodexConfig } from './src/mercurial-codex.js';
import { createMercurialGoogle, readMercurialGoogleConfig } from './src/mercurial-google.js';
import {
  createMercurialMailboxSchedule,
  readMercurialMailboxScheduleConfig,
} from './src/mercurial-mailbox-schedule.js';
import { createMercurialRuntime, readMercurialRuntimeConfig } from './src/mercurial-runtime.js';
import {
  createMercurialScreening,
  readMercurialScreeningConfig,
} from './src/mercurial-screening.js';
import { readMonitoringConfig } from './src/monitoring-config.js';
import { createMonitoringRuntime } from './src/monitoring-runtime.js';
import { createMonitoringInfrastructure } from './src/monitoring.js';

const config = readInfrastructureConfig();
const monitoringConfig = readMonitoringConfig();
const mercurialRuntimeConfig = readMercurialRuntimeConfig();
const mercurialCodexConfig = readMercurialCodexConfig(mercurialRuntimeConfig);
const mercurialMailboxScheduleConfig = readMercurialMailboxScheduleConfig(
  mercurialRuntimeConfig,
  !!mercurialCodexConfig
);
const mercurialGoogleConfig = readMercurialGoogleConfig();
const mercurialScreeningConfig = readMercurialScreeningConfig();
const host = createHetzner(config);
const storage = createCloudflare(config);

export const { publicIpv4 } = host;
export const { serverId } = host;
export const sshUsername = 'deploy';
export const { menusBucketName } = storage;
export const { backupsBucketName } = storage;
export const { r2Endpoint } = storage;
export const { menusPublicBaseUrl } = storage;
export const mercurialScreening = mercurialScreeningConfig
  ? createMercurialScreening(mercurialScreeningConfig, config.cloudflareAccountId)
  : undefined;
const google = createMercurialGoogle(mercurialGoogleConfig, mercurialRuntimeConfig);
export const mercurialGoogle = google.outputs;
const mercurialRuntime = createMercurialRuntime(google.runtime, host, google.gmailApi);
const mercurialCodex = createMercurialCodexRuntime(mercurialCodexConfig, host, mercurialRuntime);
createMercurialMailboxSchedule(
  mercurialMailboxScheduleConfig,
  google.runtime,
  host,
  mercurialRuntime,
  mercurialCodex
);

const monitoringHost = monitoringConfig
  ? createMonitoringInfrastructure(monitoringConfig)
  : undefined;
export const monitoring = monitoringHost
  ? { ...monitoringHost, url: 'https://monitoring.lepetitsaintthomas.com' }
  : undefined;
if (monitoringConfig && monitoringHost) {
  createMonitoringRuntime(monitoringConfig, monitoringHost, host);
}
