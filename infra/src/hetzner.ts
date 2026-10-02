import * as pulumi from '@pulumi/pulumi';
import * as hcloud from '@pulumi/hcloud';
import type { InfrastructureConfig } from './config.js';
import { renderBootstrap } from './bootstrap.js';

export function createHetzner(config: InfrastructureConfig): {
  publicIpv4: pulumi.Output<string>; serverId: pulumi.Output<string>;
} {
  // Validate/size-check before registering any provider resource.
  const userData = renderBootstrap(config.sshPublicKeys);
  const labels = { project: 'lepetitsaintthomas', environment: 'prod' };
  const keys = config.sshPublicKeys.map((publicKey, index) => new hcloud.SshKey(`lpst-deploy-${index + 1}`, {
    name: `lpst-deploy-${index + 1}`, publicKey, labels,
  }, {
    import: config.sshKeyImportIds[index] ?? undefined,
    // Registered fingerprints cannot be created twice. Preserve an adopted
    // key's existing metadata, which may also be used by other servers.
    ignoreChanges: config.sshKeyImportIds[index] ? ['name', 'labels'] : undefined,
  }));
  const ip = new hcloud.PrimaryIp('lpst-ipv4', {
    name: config.primaryIpName, type: 'ipv4', assigneeType: 'server',
    location: config.location, autoDelete: false, deleteProtection: true, labels,
  }, { protect: true, import: config.primaryIpImportId });
  const firewall = new hcloud.Firewall('lpst-firewall', {
    name: 'lpst-prod', labels,
    rules: ['22', '80', '443'].map(port => ({
      direction: 'in', protocol: 'tcp', port, sourceIps: ['0.0.0.0/0', '::/0'],
    })),
  });
  const server = new hcloud.Server('lpst-server', {
    name: config.serverName, serverType: config.serverType, location: config.location,
    image: config.image, backups: true, deleteProtection: true, rebuildProtection: true,
    publicNets: [{ ipv4: ip.id.apply(Number), ipv4Enabled: true, ipv6Enabled: false }],
    sshKeys: keys.map(key => key.id), firewallIds: [firewall.id.apply(Number)],
    userData, labels,
  }, {
    protect: true, import: config.serverImportId,
    // These are creation-only inputs. Rotate access/configure a running host
    // separately rather than attempting to replace its database-bearing disk.
    ignoreChanges: ['sshKeys', 'userData'],
  });
  return { publicIpv4: ip.ipAddress, serverId: server.id };
}
