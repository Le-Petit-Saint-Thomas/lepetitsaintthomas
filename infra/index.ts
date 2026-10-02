import { readInfrastructureConfig } from './src/config.js';
import { createHetzner } from './src/hetzner.js';
import { createCloudflare } from './src/cloudflare.js';

const config = readInfrastructureConfig();
const host = createHetzner(config);
const storage = createCloudflare(config, host.publicIpv4);

export const publicIpv4 = host.publicIpv4;
export const serverId = host.serverId;
export const sshUsername = 'deploy';
export const menusBucketName = storage.menusBucketName;
export const backupsBucketName = storage.backupsBucketName;
export const r2Endpoint = storage.r2Endpoint;
export const menusPublicBaseUrl = storage.menusPublicBaseUrl;
