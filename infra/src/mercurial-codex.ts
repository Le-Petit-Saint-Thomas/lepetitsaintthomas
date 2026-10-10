import { createHash } from 'node:crypto';

import * as command from '@pulumi/command';
import * as pulumi from '@pulumi/pulumi';

import { isConfigurationObject, isString } from './config.js';
import type { ConfigurationValue } from './config.js';
import { readCodexArtifacts } from './mercurial-artifacts.js';
import type { MercurialRuntimeConfig } from './mercurial-config.js';
import type { MercurialHost } from './mercurial-runtime.js';
import { protectedMercurialStage } from './mercurial-staging.js';

interface CodexMailboxBinding {
  mailboxId: string;
  establishmentId: string;
  ownerUserId: string;
  googleAccountId: string;
  emailAddress: string;
  linkId: string;
}
export interface MercurialCodexConfig {
  value: pulumi.Output<{ reconcileGeneration: string; bindings: CodexMailboxBinding[] }>;
  runtimeConfig: MercurialRuntimeConfig;
}
const invalid = (): never => {
  throw new Error('Invalid Mercurial Codex configuration');
};
export const readMercurialCodexConfig = (
  runtimeConfig: MercurialRuntimeConfig | undefined
): MercurialCodexConfig | undefined => {
  const raw = new pulumi.Config().getSecretObject<ConfigurationValue>('mercurialCodex');
  if (!raw) {
    return undefined;
  }
  if (!runtimeConfig) {
    return invalid();
  }
  const value = raw.apply((settings) => {
    if (
      !isConfigurationObject(settings) ||
      Object.keys(settings).toSorted().join(',') !== 'bindings,reconcileGeneration' ||
      !isString(settings.reconcileGeneration) ||
      !/^[a-zA-Z0-9._-]{1,80}$/u.test(settings.reconcileGeneration) ||
      !Array.isArray(settings.bindings) ||
      settings.bindings.length !== 2
    ) {
      return invalid();
    }
    const bindings = settings.bindings.map((binding) => {
      if (
        !isConfigurationObject(binding) ||
        Object.keys(binding).toSorted().join(',') !==
          'emailAddress,establishmentId,googleAccountId,linkId,mailboxId,ownerUserId' ||
        !isString(binding.linkId) ||
        !/^link_[a-zA-Z0-9_]+$/u.test(binding.linkId)
      ) {
        return invalid();
      }
      const field = (name: string): string => {
        const item = binding[name];
        if (
          !isString(item) ||
          item.length < 1 ||
          item.length > 200 ||
          [...item].some((character) => (character.codePointAt(0) ?? 0) < 32)
        ) {
          return invalid();
        }
        return item;
      };
      return {
        emailAddress: field('emailAddress'),
        establishmentId: field('establishmentId'),
        googleAccountId: field('googleAccountId'),
        linkId: field('linkId'),
        mailboxId: field('mailboxId'),
        ownerUserId: field('ownerUserId'),
      };
    });
    const unique = (key: keyof CodexMailboxBinding) =>
      new Set(bindings.map((binding) => binding[key])).size;
    if (
      unique('mailboxId') !== 2 ||
      unique('googleAccountId') !== 2 ||
      unique('linkId') !== 2 ||
      unique('ownerUserId') !== 1 ||
      unique('establishmentId') !== 1 ||
      !['admin@lepetitsaintthomas.com', 'david.bourmaud@gmail.com'].every((email) =>
        bindings.some((binding) => binding.emailAddress === email)
      )
    ) {
      return invalid();
    }
    return { bindings, reconcileGeneration: settings.reconcileGeneration };
  });
  return { runtimeConfig, value };
};

export const createMercurialCodexRuntime = (
  config: MercurialCodexConfig | undefined,
  host: MercurialHost,
  runtime: pulumi.Resource | undefined
): command.remote.Command | undefined => {
  if (!config) {
    return undefined;
  }
  if (!runtime) {
    return invalid();
  }
  const artifacts = readCodexArtifacts();
  const names = Object.keys(artifacts.files).toSorted();
  const operation = pulumi.unsecret(
    config.value.apply(
      (
        settings
      ) => `# LPST Codex generation ${settings.reconcileGeneration}; bindings ${createHash('sha256').update(JSON.stringify(settings.bindings)).digest('hex')}
set -eu
umask 077
${protectedMercurialStage('pulumi-codex')}
trap 'rm -rf "$work"' EXIT
cat > "$work/bundle.json"
python3 - "$work/bundle.json" "$work" <<'LPST_CODEX_STAGE'
import json,sys,hashlib,os
from pathlib import Path
bundle=json.loads(Path(sys.argv[1]).read_text());files=bundle['files'];root=Path(sys.argv[2])/'payload'
if sorted(files)!=${JSON.stringify(names)}: raise RuntimeError('unexpected artifact names')
rows=''.join(name+'\\0'+hashlib.sha256(files[name].encode()).hexdigest()+'\\n' for name in sorted(files))
if hashlib.sha256(rows.encode()).hexdigest()!='${artifacts.payloadSha256}': raise RuntimeError('artifact digest mismatch')
root.mkdir(mode=0o700)
for name,value in files.items():
 p=root/name;p.write_text(value);os.chmod(p,0o600)
p=Path(sys.argv[2])/'bindings.json';p.write_text(json.dumps({'connector':'connector_2128aebfecb84f64a069897515042a44','bindings':bundle['bindings']}));os.chmod(p,0o600)
LPST_CODEX_STAGE
curl --fail --silent --show-error --location --proto '=https' --tlsv1.2 --connect-timeout 15 --max-time 180 --output "$work/payload/codex.tar.gz" https://github.com/openai/codex/releases/download/rust-v0.160.0/codex-x86_64-unknown-linux-musl.tar.gz
curl --fail --silent --show-error --location --proto '=https' --tlsv1.2 --connect-timeout 15 --max-time 180 --output "$work/payload/helper.tar.gz" https://github.com/openai/codex/releases/download/rust-v0.160.0/codex-code-mode-host-x86_64-unknown-linux-musl.tar.gz
printf '%s  %s\\n' 306865417d4ee7a927785852910a527f41e1e159add390ac5ae3accb67d44a13 "$work/payload/codex.tar.gz" ac6cd6288f0e39f46a33eba1cfd37711651f14f33dbc73d6a1b82eb45e038cac "$work/payload/helper.tar.gz" | sha256sum --check --status
timeout --signal=TERM --kill-after=30 600 bash "$work/payload/install-mercurial-codex.sh" "$work/payload" "$work/bindings.json" </dev/null
`
    )
  );
  return new command.remote.Command(
    'lpst-mercurial-codex-runtime',
    {
      addPreviousOutputInEnv: false,
      connection: {
        dialErrorLimit: 2,
        host: host.publicIpv4,
        hostKey: config.runtimeConfig.sshHostKey.split(' ').slice(0, 2).join(' '),
        perDialTimeout: 15,
        privateKey: config.runtimeConfig.sshPrivateKey,
        user: 'root',
      },
      create: operation,
      logging: 'none',
      stdin: config.value.apply((settings) =>
        JSON.stringify({ bindings: settings.bindings, files: artifacts.files })
      ),
      update: operation,
    },
    {
      additionalSecretOutputs: ['stdout', 'stderr'],
      customTimeouts: { create: '20m', update: '20m' },
      dependsOn: [runtime],
      ignoreChanges: ['triggers'],
      protect: true,
      retainOnDelete: true,
    }
  );
};
