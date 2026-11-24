import * as hcloud from '@pulumi/hcloud';

import { renderBootstrap } from './bootstrap.js';
import type { InfrastructureConfig } from './config.js';

export const createHetzner = (config: InfrastructureConfig) => {
  // Validate/size-check before registering any provider resource.
  const userData = renderBootstrap(config.sshPublicKeys);
  const labels = { environment: 'prod', project: 'lepetitsaintthomas' };

  const keys = config.sshPublicKeys.map(
    (publicKey, index) =>
      new hcloud.SshKey(
        `lpst-deploy-${index + 1}`,
        {
          labels,
          name: `lpst-deploy-${index + 1}`,
          publicKey,
        },
        {
          // Registered fingerprints cannot be created twice. Preserve an adopted
          // key's existing metadata, which may also be used by other servers.
          ignoreChanges: config.sshKeyImportIds[index] ? ['name', 'labels'] : undefined,
          import: config.sshKeyImportIds[index] ?? undefined,
          protect: true,
        }
      )
  );

  const ip = new hcloud.PrimaryIp(
    'lpst-ipv4',
    {
      assigneeType: 'server',
      autoDelete: false,
      deleteProtection: true,
      labels,
      location: config.location,
      name: config.primaryIpName,
      type: 'ipv4',
    },
    { import: config.primaryIpImportId, protect: true }
  );

  const firewall = new hcloud.Firewall(
    'lpst-firewall',
    {
      labels,
      name: 'lpst-prod',
      // Behind the tunnel, the web ports close: Cloudflare reaches the server
      // from the inside, and only SSH stays open.
      rules: ['22', ...(config.edge?.closePublicWeb ? [] : ['80', '443'])].map((port) => ({
        direction: 'in',
        port,
        protocol: 'tcp',
        sourceIps: ['0.0.0.0/0', '::/0'],
      })),
    },
    { protect: true }
  );

  const server = new hcloud.Server(
    'lpst-server',
    {
      backups: true,
      deleteProtection: true,
      firewallIds: [firewall.id.apply(Number)],
      image: config.image,
      labels,
      location: config.location,
      name: config.serverName,
      publicNets: [{ ipv4: ip.id.apply(Number), ipv4Enabled: true, ipv6Enabled: false }],
      rebuildProtection: true,
      serverType: config.serverType,
      sshKeys: keys.map((key) => key.id),
      userData,
    },
    {
      // Rotate access/configure a running host separately. Imported server inputs
      // can omit publicNets despite an existing assigned Primary IP. The pinned
      // provider treats adding that block as a network migration: it detaches the
      // retained IP and tries to delete it before reassignment. Preserve imported
      // networking and verify the actual assignment out of band before/after apply.
      ignoreChanges: ['sshKeys', 'userData', ...(config.serverImportId ? ['publicNets'] : [])],
      import: config.serverImportId,
      protect: true,
    }
  );

  return { publicIpv4: ip.ipAddress, serverId: server.id };
};
