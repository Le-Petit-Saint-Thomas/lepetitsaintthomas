import * as pulumi from '@pulumi/pulumi';
import * as hcloud from '@pulumi/hcloud';
import type { MonitoringConfig } from './monitoring-config.js';
import { renderMonitoringBootstrap } from './monitoring-bootstrap.js';
export type MonitoringHost = {
  publicIpv4: pulumi.Output<string>;
  serverId: pulumi.Output<string>;
};
export function createMonitoringInfrastructure(
  config: MonitoringConfig,
): MonitoringHost {
  const userData = renderMonitoringBootstrap(config.sshPublicKey);
  const labels = {
    project: 'lepetitsaintthomas',
    environment: 'prod',
    role: 'monitoring',
  };
  const ssh = new hcloud.SshKey(
    'lpst-kuma-ssh',
    { name: 'lpst-kuma-ssh', publicKey: config.sshPublicKey, labels },
    { protect: true },
  );
  const ip = new hcloud.PrimaryIp(
    'lpst-kuma-ipv4',
    {
      name: config.primaryIpName,
      type: 'ipv4',
      assigneeType: 'server',
      location: config.location,
      autoDelete: false,
      deleteProtection: true,
      labels,
    },
    { protect: true },
  );
  const firewall = new hcloud.Firewall(
    'lpst-kuma-firewall',
    {
      name: 'lpst-kuma',
      labels,
      rules: ['22', '80', '443'].map((port) => ({
        direction: 'in',
        protocol: 'tcp',
        port,
        sourceIps: ['0.0.0.0/0', '::/0'],
      })),
    },
    { protect: true },
  );
  const server = new hcloud.Server(
    'lpst-kuma-server',
    {
      name: config.serverName,
      serverType: config.serverType,
      location: config.location,
      image: config.image,
      backups: true,
      deleteProtection: true,
      rebuildProtection: true,
      publicNets: [
        { ipv4: ip.id.apply(Number), ipv4Enabled: true, ipv6Enabled: false },
      ],
      sshKeys: [ssh.id],
      firewallIds: [firewall.id.apply(Number)],
      userData,
      labels,
    },
    { protect: true, ignoreChanges: ['sshKeys', 'userData'] },
  );
  return { publicIpv4: ip.ipAddress, serverId: server.id };
}
