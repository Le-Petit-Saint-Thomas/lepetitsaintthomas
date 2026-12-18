import { createHash } from 'node:crypto';

import * as command from '@pulumi/command';
import * as pulumi from '@pulumi/pulumi';

import { readMonitoringArtifacts } from './monitoring-artifacts.js';
import type { MonitoringConfig } from './monitoring-config.js';
import type { MonitoringHost } from './monitoring.js';

const canonicalSha = (files: Record<string, string>): string =>
  createHash('sha256')
    .update(
      Object.keys(files)
        .toSorted()
        .map((name) => `${name}\0${createHash('sha256').update(files[name]).digest('hex')}\n`)
        .join('')
    )
    .digest('hex');

/** Bootstrap contains only reviewed code and digests; all data comes from secret stdin. */
const entrypoint = (
  base: string,
  files: Record<string, string>,
  sha: string,
  execute: string
): string => {
  const names = Object.keys(files).toSorted();

  return `set -eu\numask 077\nwork=$(mktemp -d ${base}/state/pulumi.XXXXXX)\ntrap 'rm -rf "$work"' EXIT\ncat > "$work/bundle.json"\npython3 - "$work/bundle.json" "$work" <<'LPST_STAGE'\nimport json,sys,hashlib,os\nfrom pathlib import Path\nbundle=json.loads(Path(sys.argv[1]).read_text()); files=bundle['files']; root=Path(sys.argv[2])/'payload'\nif sorted(files)!=${JSON.stringify(names)}: raise RuntimeError('unexpected artifact names')\nrows=''.join(name+'\\0'+hashlib.sha256(files[name].encode()).hexdigest()+'\\n' for name in sorted(files))\nif hashlib.sha256(rows.encode()).hexdigest()!='${sha}': raise RuntimeError('artifact digest mismatch')\nfor name,value in files.items():\n p=root/name; p.parent.mkdir(parents=True,exist_ok=True,mode=0o700);p.write_text(value);os.chmod(p,0o600)\nLPST_STAGE\n${execute}\n`;
};

const hasPushUrl = (value: unknown): value is { readonly pushUrl: string } =>
  typeof value === 'object' &&
  value !== null &&
  'pushUrl' in value &&
  typeof value.pushUrl === 'string';

const parsePushUrl = (stdout: string): string => {
  const parsed: unknown = JSON.parse(stdout);

  if (hasPushUrl(parsed)) {
    return parsed.pushUrl;
  }

  throw new Error('Monitoring runtime stdout did not include a pushUrl');
};

export const createMonitoringRuntime = (
  config: MonitoringConfig,
  host: MonitoringHost,
  productionHost: MonitoringHost
): void => {
  const { runtime } = config;

  if (!runtime) {
    return;
  }

  const artifacts = readMonitoringArtifacts();
  const mode = runtime.published ? 'published' : 'private';
  const generation = `# LPST reconciliation generation ${runtime.reconcileGeneration}\n`;

  const operation =
    generation +
    entrypoint(
      '/opt/lpst-monitoring',
      artifacts.files,
      artifacts.payloadSha256,
      `timeout --signal=TERM --kill-after=10 600 bash "$work/payload/scripts/reconcile.sh" ${artifacts.payloadSha256} ${mode} < "$work/bundle.json"`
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
          ageRecipient: runtime.ageRecipient,
          credentials: {
            password,
            productionIpv4,
            telegram: botToken ? { botToken, chatId } : undefined,
            totp: totp || undefined,
            username: 'maxime',
          },
          files: artifacts.files,
        })
      )
  );

  const opts: pulumi.CustomResourceOptions = {
    additionalSecretOutputs: ['stdout', 'stderr'],
    customTimeouts: { create: '12m', update: '12m' },
    // Command 1.2.1 replaces on triggers[*]. Keep legacy trigger state stable;
    // reviewed bytes, mode and generation instead change the update command.
    ignoreChanges: ['triggers'],
    protect: true,
    retainOnDelete: true,
  };

  const result = new command.remote.Command(
    'lpst-kuma-runtime',
    {
      addPreviousOutputInEnv: false,
      connection: {
        dialErrorLimit: 2,
        host: host.publicIpv4,
        hostKey: runtime.sshHostKey.split(' ').slice(0, 2).join(' '),
        perDialTimeout: 15,
        privateKey: runtime.monitoringSshPrivateKey,
        user: 'root',
      },
      create: operation,
      logging: 'none',
      stdin,
      triggers: [artifacts.payloadSha256, runtime.reconcileGeneration],
      update: operation,
    },
    opts
  );

  const files = Object.fromEntries(
    Object.entries(artifacts.files)
      .filter(([name]) => name.startsWith('production/'))
      .map(([name, value]) => [name.slice('production/'.length), value])
  );

  // The heartbeat payload has its own canonical digest, independent of secrets.
  const productionSha = canonicalSha(files);

  const pulseOperation =
    generation +
    entrypoint(
      '/opt/lpst',
      files,
      productionSha,
      `python3 - "$work/bundle.json" "$work/push.json" <<'LPST_PUSH'\nimport json,sys,os\nfrom pathlib import Path\nbundle=json.loads(Path(sys.argv[1]).read_text());Path(sys.argv[2]).write_text(json.dumps({'pushUrl':bundle['pushUrl']}));os.chmod(sys.argv[2],0o600)\nLPST_PUSH\ntimeout --signal=TERM --kill-after=10 120 bash "$work/payload/install.sh" "$work/payload" "$work/push.json" ${runtime.published ? 'active' : 'inactive'} </dev/null`
    );

  new command.remote.Command(
    'lpst-kuma-production-pulse',
    {
      addPreviousOutputInEnv: false,
      connection: {
        dialErrorLimit: 2,
        host: productionHost.publicIpv4,
        hostKey: runtime.productionSshHostKey.split(' ').slice(0, 2).join(' '),
        perDialTimeout: 15,
        privateKey: runtime.productionMonitoringSshPrivateKey,
        user: 'root',
      },
      create: pulseOperation,
      logging: 'none',
      stdin: pulumi.secret(
        result.stdout.apply((stdout) => JSON.stringify({ files, pushUrl: parsePushUrl(stdout) }))
      ),
      triggers: [productionSha, runtime.reconcileGeneration, runtime.published],
      update: pulseOperation,
    },
    {
      ...opts,
      customTimeouts: { create: '3m', update: '3m' },
      dependsOn: [result],
    }
  );
};
