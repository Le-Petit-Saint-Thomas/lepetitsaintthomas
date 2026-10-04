import * as pulumi from '@pulumi/pulumi';
import * as command from '@pulumi/command';
import type { MonitoringConfig } from './monitoring-config.js';
import type { MonitoringHost } from './monitoring.js';
import { readMonitoringArtifacts } from './monitoring-artifacts.js';
/** Bootstrap contains only reviewed code and digests; all data comes from secret stdin. */
function entrypoint(
  base: string,
  files: Record<string, string>,
  sha: string,
  execute: string,
): string {
  const names = Object.keys(files).sort();
  return `set -eu\numask 077\nwork=$(mktemp -d ${base}/state/pulumi.XXXXXX)\ntrap 'rm -rf "$work"' EXIT\ncat > "$work/bundle.json"\npython3 - "$work/bundle.json" "$work" <<'LPST_STAGE'\nimport json,sys,hashlib,os\nfrom pathlib import Path\nbundle=json.loads(Path(sys.argv[1]).read_text()); files=bundle['files']; root=Path(sys.argv[2])/'payload'\nif sorted(files)!=${JSON.stringify(names)}: raise RuntimeError('unexpected artifact names')\nrows=''.join(name+'\\0'+hashlib.sha256(files[name].encode()).hexdigest()+'\\n' for name in sorted(files))\nif hashlib.sha256(rows.encode()).hexdigest()!='${sha}': raise RuntimeError('artifact digest mismatch')\nfor name,value in files.items():\n p=root/name; p.parent.mkdir(parents=True,exist_ok=True,mode=0o700);p.write_text(value);os.chmod(p,0o600)\nLPST_STAGE\n${execute}\n`;
}
export function createMonitoringRuntime(
  config: MonitoringConfig,
  host: MonitoringHost,
  productionHost: MonitoringHost,
): void {
  const runtime = config.runtime;
  if (!runtime) return;
  const artifacts = readMonitoringArtifacts();
  const mode = runtime.published ? 'published' : 'private';
  const generation = `# LPST reconciliation generation ${runtime.reconcileGeneration}\n`;
  const operation = generation + entrypoint(
    '/opt/lpst-monitoring',
    artifacts.files,
    artifacts.payloadSha256,
    `timeout --signal=TERM --kill-after=10 600 bash "$work/payload/scripts/reconcile.sh" ${artifacts.payloadSha256} ${mode} < "$work/bundle.json"`,
  );
  const stdin = pulumi.secret(
    pulumi
      .all([
        runtime.monitoringAdminPassword,
        productionHost.publicIpv4,
        runtime.telegram?.botToken ?? pulumi.output(''),
        runtime.telegram?.chatId ?? pulumi.output(''),
        runtime.monitoringAdminTotp ?? pulumi.output(''),
      ])
      .apply(([password, productionIpv4, botToken, chatId, totp]) =>
        JSON.stringify({
          files: artifacts.files,
          ageRecipient: runtime.ageRecipient,
          credentials: {
            username: 'maxime',
            password,
            productionIpv4,
            ...(botToken ? { telegram: { botToken, chatId } } : {}),
            ...(totp ? { totp } : {}),
          },
        }),
      ),
  );
  const opts: pulumi.CustomResourceOptions = {
    protect: true,
    retainOnDelete: true,
    // Command 1.2.1 replaces on triggers[*]. Keep legacy trigger state stable;
    // reviewed bytes, mode and generation instead change the update command.
    ignoreChanges: ['triggers'],
    additionalSecretOutputs: ['stdout', 'stderr'],
    customTimeouts: { create: '12m', update: '12m' },
  };
  const result = new command.remote.Command(
    'lpst-kuma-runtime',
    {
      connection: {
        host: host.publicIpv4,
        user: 'root',
        privateKey: runtime.monitoringSshPrivateKey,
        hostKey: runtime.sshHostKey.split(' ').slice(0, 2).join(' '),
        dialErrorLimit: 2,
        perDialTimeout: 15,
      },
      create: operation,
      update: operation,
      stdin,
      logging: 'none',
      addPreviousOutputInEnv: false,
      triggers: [artifacts.payloadSha256, runtime.reconcileGeneration],
    },
    opts,
  );
  const files = Object.fromEntries(
    Object.entries(artifacts.files)
      .filter(([name]) => name.startsWith('production/'))
      .map(([name, value]) => [name.slice('production/'.length), value]),
  );
  // The heartbeat payload has its own canonical digest, independent of secrets.
  const productionSha = canonicalSha(files);
  const pulseOperation = generation + entrypoint(
    '/opt/lpst',
    files,
    productionSha,
    `python3 - "$work/bundle.json" "$work/push.json" <<'LPST_PUSH'\nimport json,sys,os\nfrom pathlib import Path\nbundle=json.loads(Path(sys.argv[1]).read_text());Path(sys.argv[2]).write_text(json.dumps({'pushUrl':bundle['pushUrl']}));os.chmod(sys.argv[2],0o600)\nLPST_PUSH\ntimeout --signal=TERM --kill-after=10 120 bash "$work/payload/install.sh" "$work/payload" "$work/push.json" ${runtime.published ? 'active' : 'inactive'} </dev/null`,
  );
  new command.remote.Command(
    'lpst-kuma-production-pulse',
    {
      connection: {
        host: productionHost.publicIpv4,
        user: 'root',
        privateKey: runtime.productionMonitoringSshPrivateKey,
        hostKey: runtime.productionSshHostKey.split(' ').slice(0, 2).join(' '),
        dialErrorLimit: 2,
        perDialTimeout: 15,
      },
      create: pulseOperation,
      update: pulseOperation,
      stdin: pulumi.secret(
        result.stdout.apply((stdout) =>
          JSON.stringify({ files, pushUrl: JSON.parse(stdout).pushUrl }),
        ),
      ),
      logging: 'none',
      addPreviousOutputInEnv: false,
      triggers: [productionSha, runtime.reconcileGeneration, runtime.published],
    },
    {
      ...opts,
      dependsOn: [result],
      customTimeouts: { create: '3m', update: '3m' },
    },
  );
}
import { createHash } from 'node:crypto';
function canonicalSha(files: Record<string, string>): string {
  return createHash('sha256')
    .update(
      Object.keys(files)
        .sort()
        .map(
          (name) =>
            name +
            '\0' +
            createHash('sha256').update(files[name]).digest('hex') +
            '\n',
        )
        .join(''),
    )
    .digest('hex');
}
