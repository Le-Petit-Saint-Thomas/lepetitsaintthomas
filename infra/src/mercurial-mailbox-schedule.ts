import { createHash } from 'node:crypto';

import * as command from '@pulumi/command';
import * as pulumi from '@pulumi/pulumi';

import { isBoolean, isConfigurationObject, isString } from './config.js';
import type { ConfigurationValue } from './config.js';
import { readHetznerArtifacts } from './mercurial-artifacts.js';
import type { MercurialRuntimeConfig } from './mercurial-config.js';
import type { MercurialHost } from './mercurial-runtime.js';

interface MailboxScheduleConfig {
  enabled: boolean;
  reconcileGeneration: string;
  runner: 'http' | 'codex';
}

const invalid: (field: string) => never = (field) => {
  throw new Error(`Invalid Mercurial mailbox schedule configuration: ${field}`);
};

export const readMercurialMailboxScheduleConfig = (
  runtime: MercurialRuntimeConfig | undefined,
  hasCodex = false
): MailboxScheduleConfig | undefined => {
  const raw = new pulumi.Config().getObject<ConfigurationValue>('mercurialMailboxSchedule');
  if (raw === undefined) {
    return undefined;
  }
  if (!isConfigurationObject(raw) || !isBoolean(raw.enabled)) {
    invalid('enabled');
  }
  for (const key of Object.keys(raw)) {
    if (!['enabled', 'reconcileGeneration', 'runner'].includes(key)) {
      invalid(key);
    }
  }
  if (
    !isString(raw.reconcileGeneration) ||
    !/^[a-zA-Z0-9._-]{1,80}$/u.test(raw.reconcileGeneration)
  ) {
    invalid('reconcileGeneration');
  }
  if (!runtime) {
    invalid('requires enabled mercurialRuntime');
  }
  const runner = raw.runner ?? 'http';
  if (
    (runner !== 'http' && runner !== 'codex') ||
    raw.runner === null ||
    (runner === 'codex' && !hasCodex)
  ) {
    invalid('runner');
  }
  return {
    enabled: raw.enabled,
    reconcileGeneration: raw.reconcileGeneration,
    runner,
  };
};

export const createMercurialMailboxSchedule = (
  config: MailboxScheduleConfig | undefined,
  runtimeConfig: MercurialRuntimeConfig | undefined,
  host: MercurialHost,
  runtime: pulumi.Resource | undefined,
  codex?: pulumi.Resource
): command.remote.Command | undefined => {
  if (!config || !runtimeConfig || !runtime) {
    return undefined;
  }
  const artifacts = readHetznerArtifacts([
    'scripts/install-mercurial-mailboxes.sh',
    'scripts/sync-mercurial-mailboxes.py',
    `systemd/lpst-mercurial-mailboxes${config.runner === 'codex' ? '-codex' : ''}.service`,
    `systemd/lpst-mercurial-mailboxes${config.runner === 'codex' ? '-codex' : ''}.timer`,
  ]);
  if (config.runner === 'codex') {
    if (!codex) {
      invalid('requires installed Codex runtime');
    }
    artifacts.files = Object.fromEntries(
      Object.entries(artifacts.files).map(([name, value]) => [
        name.replace('mailboxes-codex', 'mailboxes'),
        value,
      ])
    );
    artifacts.payloadSha256 = createHash('sha256')
      .update(
        Object.keys(artifacts.files)
          .toSorted()
          .map(
            (name) =>
              `${name}\0${createHash('sha256').update(artifacts.files[name]).digest('hex')}\n`
          )
          .join('')
      )
      .digest('hex');
  }
  const names = Object.keys(artifacts.files).toSorted();
  const operation = `# LPST Mercurial mailbox reconciliation generation ${config.reconcileGeneration}
set -eu
umask 077
work=$(python3 - <<'LPST_MAILBOX_STAGE_ROOT'
import stat,tempfile
from pathlib import Path
base=Path('/var/lib/lpst')
for ancestor in [*reversed(base.parents),base]:
 try: metadata=ancestor.lstat()
 except OSError: raise RuntimeError('unsafe staging ancestor') from None
 if not stat.S_ISDIR(metadata.st_mode) or metadata.st_uid!=0 or metadata.st_mode&0o022:
  raise RuntimeError('unsafe staging ancestor')
print(tempfile.mkdtemp(prefix='pulumi-mailboxes.',dir=base))
LPST_MAILBOX_STAGE_ROOT
)
trap 'rm -rf "$work"' EXIT
cat > "$work/bundle.json"
python3 - "$work/bundle.json" "$work" <<'LPST_MAILBOX_STAGE'
import json,sys,hashlib,os
from pathlib import Path
files=json.loads(Path(sys.argv[1]).read_text())['files']; root=Path(sys.argv[2])/'payload'
if sorted(files)!=${JSON.stringify(names)}: raise RuntimeError('unexpected artifact names')
rows=''.join(name+'\\0'+hashlib.sha256(files[name].encode()).hexdigest()+'\\n' for name in sorted(files))
if hashlib.sha256(rows.encode()).hexdigest()!='${artifacts.payloadSha256}': raise RuntimeError('artifact digest mismatch')
for name,value in files.items():
 p=root/name; p.parent.mkdir(parents=True,exist_ok=True,mode=0o700);p.write_text(value);os.chmod(p,0o600)
LPST_MAILBOX_STAGE
timeout --signal=TERM --kill-after=30 600 bash "$work/payload/scripts/install-mercurial-mailboxes.sh" "$work/payload" ${config.enabled ? 'true' : 'false'} ${config.runner} </dev/null
`;
  return new command.remote.Command(
    'lpst-mercurial-mailbox-schedule',
    {
      addPreviousOutputInEnv: false,
      connection: {
        dialErrorLimit: 2,
        host: host.publicIpv4,
        hostKey: runtimeConfig.sshHostKey.split(' ').slice(0, 2).join(' '),
        perDialTimeout: 15,
        privateKey: runtimeConfig.sshPrivateKey,
        user: 'root',
      },
      create: operation,
      logging: 'none',
      stdin: pulumi.secret(JSON.stringify({ files: artifacts.files })),
      triggers: [artifacts.payloadSha256, config.reconcileGeneration, config.enabled],
      update: operation,
    },
    {
      additionalSecretOutputs: ['stdout', 'stderr'],
      customTimeouts: { create: '15m', update: '15m' },
      dependsOn: codex ? [runtime, codex] : [runtime],
      // Command 1.2.1 replaces trigger changes; command bytes drive safe updates.
      ignoreChanges: ['triggers'],
      protect: true,
      retainOnDelete: true,
    }
  );
};
