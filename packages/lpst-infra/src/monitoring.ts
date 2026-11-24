import * as hcloud from '@pulumi/hcloud';
import type * as pulumi from '@pulumi/pulumi';

import { renderMonitoringBootstrap } from './monitoring-bootstrap.js';
import type { MonitoringConfig } from './monitoring-config.js';

export interface MonitoringHost {
  publicIpv4: pulumi.Output<string>;
  serverId: pulumi.Output<string>;
}

export const createMonitoringInfrastructure = (config: MonitoringConfig): MonitoringHost => {
  const userData = renderMonitoringBootstrap(config.sshPublicKey);

  const labels = {
    environment: 'prod',
    project: 'lepetitsaintthomas',
    role: 'monitoring',
  };

  const ssh = new hcloud.SshKey(
    'lpst-kuma-ssh',
    { labels, name: 'lpst-kuma-ssh', publicKey: config.sshPublicKey },
    { protect: true }
  );

  const ip = new hcloud.PrimaryIp(
    'lpst-kuma-ipv4',
    {
      assigneeType: 'server',
      autoDelete: false,
      deleteProtection: true,
      labels,
      location: config.location,
      name: config.primaryIpName,
      type: 'ipv4',
    },
    { protect: true }
  );

  const firewall = new hcloud.Firewall(
    'lpst-kuma-firewall',
    {
      labels,
      name: 'lpst-kuma',
      rules: ['22', '80', '443'].map((port) => ({
        direction: 'in',
        port,
        protocol: 'tcp',
        sourceIps: ['0.0.0.0/0', '::/0'],
      })),
    },
    { protect: true }
  );

  const server = new hcloud.Server(
    'lpst-kuma-server',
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
      sshKeys: [ssh.id],
      userData,
    },
    { ignoreChanges: ['sshKeys', 'userData'], protect: true }
  );

  return { publicIpv4: ip.ipAddress, serverId: server.id };
};
