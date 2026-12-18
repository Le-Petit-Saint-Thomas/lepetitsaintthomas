import { createCloudflare } from './src/cloudflare.js';
import { readInfrastructureConfig } from './src/config.js';
import { createEdge } from './src/edge.js';

const config = readInfrastructureConfig();
const storage = createCloudflare(config);

export const { menusBucketName } = storage;
export const { menusPublicBaseUrl } = storage;

// The Cloudflare edge, once the stack enables it: the registrar's name
// servers per zone and Turnstile credentials for the public forms.
export const edge = config.edge ? createEdge(config, config.edge) : undefined;
