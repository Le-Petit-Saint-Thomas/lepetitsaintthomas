import { createCloudflare } from './src/cloudflare.js';
import { readInfrastructureConfig } from './src/config.js';
import { createEdge } from './src/edge.js';
import { createHetzner } from './src/hetzner.js';
import { readMonitoringConfig } from './src/monitoring-config.js';
import { createMonitoringRuntime } from './src/monitoring-runtime.js';
import { createMonitoringInfrastructure } from './src/monitoring.js';

const config = readInfrastructureConfig();
const monitoringConfig = readMonitoringConfig();
const host = createHetzner(config);
const storage = createCloudflare(config);

export const { publicIpv4 } = host;
export const { serverId } = host;
export const sshUsername = 'deploy';
export const { menusBucketName } = storage;
export const { backupsBucketName } = storage;
export const { r2Endpoint } = storage;
export const { menusPublicBaseUrl } = storage;

// The Cloudflare edge, once the stack enables it: the registrar's name
// servers per zone, and the secret token the server's cloudflared runs with.
export const edge = config.edge ? createEdge(config, config.edge, host.publicIpv4) : undefined;

const monitoringHost = monitoringConfig
  ? createMonitoringInfrastructure(monitoringConfig)
  : undefined;

export const monitoring = monitoringHost
  ? { ...monitoringHost, url: 'https://monitoring.lepetitsaintthomas.com' }
  : undefined;

if (monitoringConfig && monitoringHost) {
  createMonitoringRuntime(monitoringConfig, monitoringHost, host);
}
