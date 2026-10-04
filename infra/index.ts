import { createMonitoringRuntime } from './src/monitoring-runtime.js';
import { readMonitoringConfig } from './src/monitoring-config.js';
import { createMonitoringInfrastructure } from './src/monitoring.js';
import { readInfrastructureConfig } from './src/config.js';
import { createHetzner } from './src/hetzner.js';
import { createCloudflare } from './src/cloudflare.js';

const config = readInfrastructureConfig();
const monitoringConfig = readMonitoringConfig();
const host = createHetzner(config);
const storage = createCloudflare(config);

export const publicIpv4 = host.publicIpv4;
export const serverId = host.serverId;
export const sshUsername = 'deploy';
export const menusBucketName = storage.menusBucketName;
export const backupsBucketName = storage.backupsBucketName;
export const r2Endpoint = storage.r2Endpoint;
export const menusPublicBaseUrl = storage.menusPublicBaseUrl;

const monitoringHost = monitoringConfig ? createMonitoringInfrastructure(monitoringConfig) : undefined;
export const monitoring = monitoringHost ? { ...monitoringHost, url: 'https://monitoring.lepetitsaintthomas.com' } : undefined;
if (monitoringConfig && monitoringHost) createMonitoringRuntime(monitoringConfig, monitoringHost, host);
