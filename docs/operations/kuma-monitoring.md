# Kuma monitoring operations

The approved monitoring host is a protected Hetzner CX23 in `nbg1`, named
`lpst-kuma`, with a retained IPv4, daily Hetzner backups and an inbound firewall
for TCP 22/80/443. Production stays on its existing CPX22. Authoritative DNS and
DNSSEC stay at OVH. No Coolify service is installed.

## Private operator storage

Reuse the authoritative Task 9 `prod` local backend, passphrase secrets provider
and separate recovery identity. Set `PULUMI_BACKEND_URL` to that private backend,
`PULUMI_CONFIG_PASSPHRASE_FILE` to the existing mode-0600 passphrase and an explicit
private `PULUMI_HOME`. Keep `PULUMI_STACK` unset. Select the `lpst` hcloud context
explicitly; never change the global Pulumi login or initialize a replacement stack.

Store the dedicated SSH private key, generated `maxime` password, Telegram JSON,
encrypted checkpoint/configuration exports and encrypted Kuma snapshots outside
Git in a mode-0700 operator directory. Files containing credentials use mode 0600.
Never print secret stack outputs or pass private values in command arguments.
Supply `pulumi config set --secret KEY` values through stdin/private file helpers.
The age private identity and authoritative state never reach either server.

Runtime secrets are `monitoringSshPrivateKey`, `monitoringAdminPassword` and
`productionMonitoringSshPrivateKey`. Telegram requires both
`monitoringTelegramBotToken` and `monitoringTelegramChatId`; their omission
preserves an existing notification and its associations. When the owner enables
MFA, supply a fresh `monitoringAdminTotp` secret for each runtime reconciliation.
A rejected password or missing MFA fails closed; it never resets the owner.

## Provision, initialize and publish

1. Export/encrypt the current local checkpoint and configuration. Record production
   IP, container IDs/start times, PostgreSQL identity, public health and fresh R2
   backup success. Verify current CX23/nbg1 capacity/pricing through the LPST API.
2. Set `monitoring.enabled: true`, its dedicated `sshPublicKey`,
   `runtimeEnabled: false` and `published: false` in the private stack YAML.
   Preview must add only four monitoring resources/provider bookkeeping, with no
   production or R2 changes. Apply the reviewed preview; verify cloud protection,
   backups, firewall and retained IP through the authenticated API.
   Use `preview --refresh` and `up --refresh` for the next stage: server creation assigns the IP
   after the IP resource's initial unassigned outputs were recorded. Refresh
   must remove that stale update in both operations; a preview does not persist
   the refresh. Never apply an unexpected IP assignment change.
3. Obtain the new SSH host key through the authenticated Hetzner console. Compare
   it with keyscan and then pin it; keyscan alone does not establish trust. Verify
   cloud-init completion and `/var/lib/lpst-monitoring/bootstrap-complete`.
   Ubuntu 24.04 socket activation can leave `/run/sshd` absent before the first
   SSH connection. The bootstrap explicitly prepares it, activates SSH and
   reloads Caddy's private route after package installation. If an initial run
   failed, establish host trust through the authenticated console before
   installing/rerunning the tested public bootstrap helper on this host only.
4. Set `sshHostKey`, the already verified `productionSshHostKey`, public
   `ageRecipient`, explicit `reconcileGeneration`, runtime secrets and
   `runtimeEnabled: true`. Keep `published: false` and Telegram initially absent.
   Preview may add only `lpst-kuma-runtime` and `lpst-kuma-production-pulse`.
   For every runtime change, save/apply an exact refreshed plan targeting
   `urn:pulumi:prod::lepetitsaintthomas::command:remote:Command::lpst-kuma-runtime`,
   then save/apply a full refreshed plan for the production pulse (initially inactive).
   Its secret endpoint exists only after initialization; a single saved plan
   can reject the later resolved stdin. Apply the target selection in both preview
   and up; never bypass that plan constraint. The Command 1.2.1 SDK replaces
   changes to its trigger array, so legacy triggers are ignored while reviewed
   artifact bytes, mode and generation change the bounded update command.
   Protected commands must update without replacement.
   Apply; owner configuration runs locally through trusted SSH, Kuma stays on
   loopback and the new production timer stays inactive.
5. Download the completed `.tar.age` snapshot and its private reconciliation
   metadata through verified SSH. Restore in an isolated local Docker volume,
   with Kuma on an internal network and no host/Docker mounts. Check SQLite
   integrity, authenticated owner access, seven exact monitor definitions,
   managed IDs, push token and notification identity when configured. Retain the
   encrypted archive, then destroy only the disposable recovery fixture.
6. Only after that actual restore, install root-owned mode-0600
   `/opt/lpst-monitoring/state/recovery-verified.json` with `ownerReady: true`,
   `integrity: "ok"`, and the source snapshot's `snapshotSha256`,
   `installationId`, `releaseSha256`, `manifestSha256` and `payloadSha256`. These values must be
   copied from the private source evidence, not invented. `check.sh --ready`
   binds publication to this installation, release, exact runtime bytes and managed
   configuration. The private manifest fingerprints the effective monitor and
   notification settings, so same-ID destination or threshold changes require
   another actual restore.
7. Add only `monitoring.lepetitsaintthomas.com`'s A record at OVH; preserve DNSSEC.
   Set `published: true` and reconcile. Caddy enables TLS and WebSocket proxying;
   the production command verifies a manual pulse before enabling its minute
   timer. If DNS/TLS is still propagating, leave the existing services intact and
   retry the failed pulse command after HTTPS works.
8. Require all seven checks UP for at least ten minutes, fresh host pulses and
   production identities/start times identical to baseline. Confirm public port
   3001 and Docker/DB ports remain closed. Setup must remain unavailable publicly.
9. Configure Telegram only after checks are healthy. Use the confirmed private
   chat. A notification or effective managed-configuration change needs another configured isolated restore
   and a refreshed attestation before publication reconciliation completes.
   Demonstrate DOWN after retries and recovery using one temporary owned
   monitoring-host service/check. Remove only those test resources. Telegram API
   acceptance and the operator's phone-delivery confirmation are separate facts.
10. Repeat preview/apply, verify stable cloud/monitor/notification/owner identity
    and no production restart. Retain fresh encrypted checkpoint/config and Kuma
    snapshots after every configuration change.

## Runtime and incident response

Runtime files live at `/opt/lpst-monitoring/runtime`; data at `data/kuma.db`;
private diagnostics and identity manifests at `state/`. The Compose project is
`lpst-monitoring`, using the exact image in `deploy/monitoring/release-lock.json`.
Port 3001 binds to `127.0.0.1`; Kuma receives no Docker socket. Docker logs retain
three 10 MB files. Caddy suppresses secret push paths in access logs and all
reverse-proxy error logging; root-private validation diagnostics remain available.

`deploy.sh PAYLOAD_DIRECTORY SHA256 private|published` verifies reviewed bytes
before changes and serializes on `monitoring.lock`. Initial owner setup is allowed
only when the pinned server reports an empty installation. Managed checks use
durable IDs, with exact reserved names supporting interrupted-add recovery;
ambiguous matches fail and unrelated checks survive. Reconciliation preserves
the previous route until authentication and the publication gate succeed.

The production service runs as `deploy`, with a root-owned mode-0600
`/etc/lpst-monitoring/health.env`, and invokes an unchanged copy of the existing
`deploy/hetzner/scripts/check-host.sh` installed at
`/usr/local/lib/lpst-monitoring/check-host.sh`. CI streams that same source; it
was never part of the production config installer's file allowlist.
The checker is bounded to 55 seconds; HTTP delivery to 10 seconds; the service to
75 seconds. A failed checker still sends DOWN. Missing delivery expires the
180-second push monitor with zero retries. Inspect timer status through verified
SSH; do not print the EnvironmentFile or push URL. Existing helpers, backup timer,
Compose services and shared deployment lock stay intact.

For a fresh snapshot, run the installed `backup.sh DESTINATION AGE_RECIPIENT`
through verified SSH. It snapshots SQLite's committed WAL contents, checks
integrity, includes reviewed runtime/auxiliary configuration and publishes only
a complete age-encrypted archive. Download and retain an operator copy. Decrypt
only in an isolated private recovery directory; validate archive members before
extracting, and start the pinned release with outbound access blocked.

Pinned upgrades require a fresh encrypted snapshot and a reviewed new digest.
A failed update preserves data; never automatically start an older image against
a migrated database. Recover a separate isolated instance first. Server rebuild,
replacement or destruction requires an explicit protected operator operation.
Never use production Compose `down` for monitoring incidents.

## Verification and live evidence

`pnpm nx run infra:test:monitoring --skipNxCache` runs pinned Kuma protocol,
encrypted recovery, real DOWN/recovery/lost-pulse and Linux/Caddy/systemd tests.
Docker is required. Fixture-only receivers cannot reach Telegram or production.
`pnpm --filter @lpst/infra test:transport` additionally requires Pulumi 3.267.0
and tests the real Command 1.2.1 provider against a disposable SSH recorder and
isolated local backend: a wrong host key causes zero remote mutations.

Live deployment on 2026-10-04 uses server `168645401` (`lpst-kuma`), CX23/nbg1,
IPv4 `2.31.13.10`, retained Primary IP `153360252` and firewall `11731933`.
The authenticated API verified delete/rebuild protection, retained IPv4 assignment,
no IPv6, only inbound TCP 22/80/443 and enabled daily provider backups. Current
account pricing was EUR 8.51 gross/month including IPv4 and backups, within the
approved amount. Existing production server `168428319` / `188.245.18.89` stayed
unchanged. The first Ubuntu socket-activated SSH/bootstrap attempt failed; the
reviewed Linux regression fix was installed byte-for-byte and rerun successfully
before any runtime credential was sent.

An authenticated Hetzner console independently matched the new host's fresh
public challenge and ed25519 fingerprint
`SHA256:7dW4Pkw6jfhMVbLocWiHyh192comLRZQUCT165VWPmI`; keyscan alone was never
accepted. OVH added only `monitoring.lepetitsaintthomas.com A 2.31.13.10` with TTL 60.
The parent DNSSEC DS stayed unchanged. Valid public HTTPS and WebSocket owner
login passed; anonymous monitor access and first-time setup were denied. Public
3001/2375/5432 and production port 5432 were inaccessible from the operator computer.

Managed IDs remain `restaurant=1, admin=2, housing=3, api=4, database=5, ssh=6,
host-health=7`; owner ID 1/`maxime` stayed intact. Live heartbeat history from
15:21:36 UTC proved all seven continuously UP for 632 seconds, with no pending/failed
samples and fresh checks/pulses younger than 100 seconds. The production minute
timer is enabled/active, its service runs as `deploy`, and its credential file is
root-owned with mode 0600. Five production container IDs/start times/images, PostgreSQL
system identifier and all existing privileged helper/backup-unit hashes matched
the pre-change baseline after activation.

The initial and Telegram-configured age-encrypted snapshots both genuinely
restored in isolated Docker volumes with Kuma outbound access blocked. SQLite
integrity, authenticated owner, exact seven definitions/IDs, stable push token,
reviewed runtime digest, effective settings and the configured bot/chat pair
passed. Temporary restore volumes were removed. The changed Telegram manifest
correctly refused the old recovery proof while retaining the prior HTTPS route;
a fresh root-owned mode-0600 proof then passed readiness. Telegram notification ID 1
is associated with all seven checks. Configuration sends no implicit test message.

Full frozen workspace build/test/lint passed for all seven projects, including
Prisma generation, Linux deployment/workflow contracts, native Kuma protocol,
recovery and real lost-pulse tests. Linux UID 1001 regressions also verify
private recovery-file ownership and trusted root-owned installer staging;
production permission guards continue to reject unsafe inputs. The separate
actual Command 1.2.1 transport
regression proved protected generation updates and rejection of a wrong SSH host
key before any remote mutation. The final full refreshed preview contains zero
changes. Existing dependency audit remediation remains separately user-deferred
(47 high/3 critical in the recorded current report).

Private credentials, authoritative encrypted checkpoint/configuration bundles,
snapshots, recovery proofs and raw live diagnostics remain outside Git under
`/Users/maximebourmaud/.local/share/lpst-migration/kuma-20261004/`. The age private
identity and Pulumi passphrase remain in their separate original recovery location.
The disposable HTTP service/check 8 produced UP → PENDING(retry 1) →
PENDING(retry 2) → DOWN(retry 3) → UP. The pinned native Telegram provider's two
awaited calls completed without error logs; this is server-side acceptance.
The operator separately confirmed receipt of both DOWN and recovery alerts on
their phone from the existing LPST bot.
Only check 8 and its temporary container were removed; authenticated public access
returned exactly IDs 1–7. The final fresh snapshot taken after cleanup also
restored successfully in isolation. Owner ID 1 and its password hash matched the
initial snapshot, proving no owner reset. Final production comparison again
matched all original container/database/helper/backup identities. Full exact-plan
reapply succeeded with zero changes. The current encrypted operator bundle is
`final-state-recovery.tar.age`; it includes authoritative state/configuration,
credentials, the snapshots, their genuinely verified recovery proofs and the
private `live-recovery.mjs`/`decrypt-recovery.py` rehearsal helpers.

For an operator recovery rehearsal on this computer, with Docker running:

```sh
umask 077
/Users/maximebourmaud/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node \
  /Users/maximebourmaud/.local/share/lpst-migration/kuma-20261004/live-recovery.mjs final
```

The private helper reads the corresponding source metadata/archive, validates
members/integrity/digests, boots the pinned image with Kuma egress blocked,
authenticates and checks all identities/settings, writes the bound proof and
removes only its disposable volume. It imports the reviewed fixture code from
this retained checkout. For a replacement computer/checkout, restore the encrypted
operator bundle into mode-0700 storage, retain the separate original age identity
and Pulumi passphrase, and point those private helper imports at the reviewed
checkout. Never restore over the live database or upload the private identity.
Use the staged refreshed preview/exact-plan procedure above for changes; a fresh
MFA code is required once the owner enables MFA.

Implementation CI passed for `27c19cabc8f340a2e2aa6ab7020aecf4bc1adce9`: [CI run](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/actions/runs/37217453465).
Consult [PR 23](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/pull/23)
for the final branch head and its CI result.
