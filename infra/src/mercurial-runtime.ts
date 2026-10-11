import * as command from '@pulumi/command';
import * as pulumi from '@pulumi/pulumi';

import type { createHetzner } from './hetzner.js';
import { readMercurialArtifacts } from './mercurial-artifacts.js';
import type { MercurialRuntimeConfig } from './mercurial-config.js';
import { protectedMercurialStage } from './mercurial-staging.js';

export { readMercurialRuntimeConfig } from './mercurial-config.js';
export type { MercurialRuntimeConfig } from './mercurial-config.js';

export type MercurialHost = ReturnType<typeof createHetzner>;

/** Code/digests are public; the root SSH key and literal env stay secret inputs. */
export const createMercurialRuntime = (
  config: MercurialRuntimeConfig | undefined,
  host: MercurialHost,
  gmailApi?: pulumi.Resource
): command.remote.Command | undefined => {
  if (!config) {
    return;
  }
  const artifacts = readMercurialArtifacts();
  const names = Object.keys(artifacts.files).toSorted();
  const operation = `# LPST Mercurial reconciliation generation ${config.reconcileGeneration}
set -eu
umask 077
${protectedMercurialStage('pulumi-mercurial')}
trap 'rm -rf "$work"' EXIT
cat > "$work/bundle.json"
python3 - "$work/bundle.json" "$work" <<'LPST_MERCURIAL_STAGE'
import json,sys,hashlib,os
from pathlib import Path
bundle=json.loads(Path(sys.argv[1]).read_text()); files=bundle['files']; root=Path(sys.argv[2])/'payload'
if sorted(files)!=${JSON.stringify(names)}: raise RuntimeError('unexpected artifact names')
rows=''.join(name+'\\0'+hashlib.sha256(files[name].encode()).hexdigest()+'\\n' for name in sorted(files))
if hashlib.sha256(rows.encode()).hexdigest()!='${artifacts.payloadSha256}': raise RuntimeError('artifact digest mismatch')
for name,value in files.items():
 p=root/name; p.parent.mkdir(parents=True,exist_ok=True,mode=0o700);p.write_text(value);os.chmod(p,0o600)
environment=Path(sys.argv[2])/'mercurial.env';environment.write_text(bundle['environment']);os.chmod(environment,0o600)
LPST_MERCURIAL_STAGE
timeout --signal=TERM --kill-after=10 180 bash "$work/payload/scripts/install-mercurial-runtime.sh" "$work/payload" "$work/mercurial.env" </dev/null
`;
  return new command.remote.Command(
    'lpst-mercurial-runtime',
    {
      addPreviousOutputInEnv: false,
      connection: {
        dialErrorLimit: 2,
        host: host.publicIpv4,
        hostKey: config.sshHostKey.split(' ').slice(0, 2).join(' '),
        perDialTimeout: 15,
        privateKey: config.sshPrivateKey,
        user: 'root',
      },
      create: operation,
      logging: 'none',
      stdin: pulumi.secret(
        config.environment.apply((environment) =>
          JSON.stringify({ environment, files: artifacts.files })
        )
      ),
      triggers: [artifacts.payloadSha256, config.reconcileGeneration],
      update: operation,
    },
    {
      additionalSecretOutputs: ['stdout', 'stderr'],
      customTimeouts: { create: '5m', update: '5m' },
      dependsOn: gmailApi ? [gmailApi] : undefined,
      // Pinned Command 1.2.1 replaces trigger changes. Keep protected updates
      // driven by reviewed command bytes/generation and secret stdin instead.
      ignoreChanges: ['triggers'],
      protect: true,
      retainOnDelete: true,
    }
  );
};
