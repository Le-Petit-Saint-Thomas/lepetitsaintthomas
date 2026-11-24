# Hetzner migration operator runbook

> **EC2 retirement, 2026-10-04:** The user explicitly brought retirement forward after Task 10 acceptance. All four London instances and their 98 GiB disks are deleted. The seven-day retention and source-host rollback steps below describe the original migration procedure; they are no longer an available live recovery path. Reprovision replacement infrastructure and recover current target data/files before any reverse cutover. Both source/test S3 buckets and remaining AWS service resources were also retired at the user's request on 2026-10-05; reverse recovery requires replacement object storage. Encrypted off-server recovery materials remain retained. See the [retirement evidence](hetzner-migration-execution.md#task-11-ec2-retirement--2026-10-04). [Remaining AWS cleanup evidence](hetzner-migration-execution.md#remaining-aws-service-retirement--2026-10-05) records the broader inventory, deletions and scan limitations.

This procedure moves the four applications to the agreed **CPX22, nbg1, Ubuntu 24.04, amd64** and menus to EU R2. It consumes the [design](../superpowers/specs/2026-10-02-aws-to-hetzner-r2-migration-design.md), [plan](../superpowers/plans/2026-10-02-aws-to-hetzner-r2-migration.md), [runtime contract](../../deploy/hetzner/README.md) and [workflow gates](../../README.md#production-hetzner-workflows). Record actual outcomes in [the sanitized execution log](hetzner-migration-execution.md).

**Task 8 creates and tests this procedure only.** Task 9 authorizes provisioning and rehearsal while EC2 remains public. Task 10 requires its own request, successful rehearsal and an agreed maintenance window before changing traffic/writers. Task 11 separately reviews retirement. Never run a later phase just because its commands are present here.

## 1. Private operator workspace and current discovery

Use Bash, Node 24/pnpm 11.8.0, AWS CLI v2, GitHub CLI, Pulumi 3.267.0, OpenSSH, age, dig, Python 3 and rclone on the operator workstation. Record the tool versions. Use a reviewed/merged candidate commit containing Tasks 1–8 and the approved Task 9 PDF-delivery revision. Older backend images do not contain that route. Shell blocks are labeled **workstation**, **source host**, **target deploy**, or **target root**; keep those sessions distinct. Start every session with `set -euo pipefail` and `umask 077`. Do not enable shell tracing or terminal session recording.

**Workstation:**

```bash
set -euo pipefail
umask 077
OPERATOR_DIR=$(mktemp -d "${TMPDIR:-/tmp}/lpst-operator.XXXXXXXX")
REPOSITORY=$(git rev-parse --show-toplevel)
CANDIDATE=$(git rev-parse HEAD)
SSH_CONFIG="$OPERATOR_DIR/ssh-config"
# Fill these from current discovery, never the planning chat's addresses.
SOURCE_SSH=lpst-source-backend
TARGET_SSH=lpst-target-deploy
TARGET_ROOT_SSH=lpst-target-root
OPERATOR_STACK=prod

source_aws() {
  env -u AWS_ACCESS_KEY_ID -u AWS_SECRET_ACCESS_KEY -u AWS_SESSION_TOKEN \
    -u AWS_SECURITY_TOKEN -u AWS_PROFILE -u AWS_DEFAULT_PROFILE \
    -u AWS_ENDPOINT_URL -u AWS_ENDPOINT_URL_S3 \
    aws --profile lepetitsaintthomas --region eu-west-2 "$@"
}
source_aws sts get-caller-identity --query '{Account:Account,Arn:Arn}'
source_aws ec2 describe-instances --filters Name=instance-state-name,Values=running,stopped \
  --query 'Reservations[].Instances[].{Id:InstanceId,State:State.Name,IP:PublicIpAddress,Type:InstanceType,Volumes:BlockDeviceMappings[].Ebs.VolumeId}' \
  > "$OPERATOR_DIR/london-instances.json"
source_aws s3api get-bucket-location --bucket lpst-menus
source_aws s3api list-objects-v2 --bucket lpst-menus \
  --endpoint-url https://s3.eu-west-2.amazonaws.com > "$OPERATOR_DIR/source-objects.json"
python3 - "$OPERATOR_DIR/source-objects.json" <<'PY'
import json, sys
objects = json.load(open(sys.argv[1])).get('Contents', [])
print({'objects': len(objects), 'bytes': sum(o['Size'] for o in objects)})
PY
```

Verify the AWS account/profile and all four London hosts against DNS and their actual containers. If inventory is paginated, include every page before counting. Ireland/test/CDK resources and other buckets are separate retirement scope. Inspect source Docker image IDs/digests, Compose/Caddy paths, PostgreSQL major, database/role names, restart policies, writer processes and security-group rules. Recheck the historical admin 502; if it persists, diagnose it before recording target acceptance. A healthy current response does not establish its historical cause.

Create a private SSH config containing the source backend, each source website, target `deploy`, and target root aliases. Verify **each host key out of band** (existing trusted source key, instance console/Hetzner console); retain that key in a private known_hosts file. Use `IdentitiesOnly yes`, `BatchMode yes`, `StrictHostKeyChecking yes`, the explicit identity/known_hosts paths and bounded timeouts. `ssh-keyscan` alone does not establish trust. Verify the target root key path or use the Hetzner console for initial privileged installation.

Capture private recovery material without displaying it:

```bash
scp -F "$SSH_CONFIG" "$SOURCE_SSH:/home/ubuntu/backend/.env.production" \
  "$OPERATOR_DIR/source-backend.env"
# Use the independently verified housing alias; the file is server-only.
scp -F "$SSH_CONFIG" lpst-source-housing:/home/ubuntu/app/.env.production \
  "$OPERATOR_DIR/source-housing.env"
chmod 600 "$OPERATOR_DIR/"*.env
```

Also capture actual Compose/Caddy files and encrypted role/configuration recovery material. Encrypt the private workspace into off-server recovery storage before removing local plaintext environment files. Keep the age private identity in a separate secret store; the host normally receives only the public recipient. Do not print populated Compose config, `.env`, customer rows, sessions, auth cookies, SMTP transcripts, dump contents, provider tokens or private identities.

## 2. Task 9: OVH DNS and protected prepare stack

Export both active OVH DNS zones as BIND files using the registrar's DNS-zone export, including every MX/TXT/SPF/DKIM/DMARC/CAA/verification record. Save the current registrar NS/DS state and authoritative DNS answers. The Task 9 user decision keeps authoritative DNS and DNSSEC at OVH. Preserve all EC2 web targets and mail/verification records; do not create Cloudflare zones or change NS/DS. Preserve the retired `restaurant-petit-st-thomas.com` zone at its current provider.

**Approved menu delivery:** OVH's assets record points to Hetzner; Caddy exposes only GET/HEAD/OPTIONS under `/menus/` through the backend's read-only streaming route. Menus and encrypted backups remain in separate private EU R2 buckets. No R2 custom domain or bucket CORS resource is needed. R2 custom domains with external DNS need Cloudflare's paid partial CNAME setup; an OVH CNAME alone does not enable one. [R2 custom-domain requirements](https://developers.cloudflare.com/r2/buckets/public-buckets/#add-your-domain-to-cloudflare), [partial setup availability](https://developers.cloudflare.com/dns/zone-setups/partial-setup/).

Use the existing one-operator local Pulumi backend and passphrase secrets provider. Load `PULUMI_BACKEND_URL` (a private `file://` location), `PULUMI_CONFIG_PASSPHRASE_FILE` (mode 0600) and provider tokens privately from the recovery store. No Pulumi Cloud access token is needed. Verify workstation disk encryption and retain an age-encrypted full-state/configuration snapshot after successful operations; Pulumi itself encrypts secret values rather than all checkpoint metadata. Keep the passphrase and age identity separate from archives. Do not initialize a new backend when recovering the existing stack. Fill `infra/Pulumi.prod.yaml.example` into the gitignored stack YAML with the current R2 account ID, verified public SSH keys and actual Hetzner import IDs/names. Supply existing SSH key fingerprint IDs even for a new server; import both an existing matching server and its Primary IP if present. Remove retired DNS fields: the program rejects them and owns no DNS resources. The provider token needs R2 Admin Read & Write (Workers R2 Storage Write) for this account; Object Read & Write credentials cover files only. Keep separate bucket-scoped runtime keys for menus and backups. Do not modify unrelated DNS records or silently buy a different server size/location.

```bash
cd "$REPOSITORY/infra"
[[ ${PULUMI_BACKEND_URL:-} == file://* ]]
test -r "$PULUMI_CONFIG_PASSPHRASE_FILE"
pulumi login "$PULUMI_BACKEND_URL"
# For a genuinely new backend only: pulumi stack init "$OPERATOR_STACK" --secrets-provider passphrase
pulumi stack select "$OPERATOR_STACK"
if [[ ! -f Pulumi.prod.yaml ]]; then cp Pulumi.prod.yaml.example Pulumi.prod.yaml; fi
# Edit the non-secret template privately; verify no REPLACE/example IP remains.
pulumi preview --diff --stack "$OPERATOR_STACK" --save-plan "$OPERATOR_DIR/prepare-plan.json"
# Task 9 operator reviews this concrete preview before the apply.
pulumi up --stack "$OPERATOR_STACK" --plan "$OPERATOR_DIR/prepare-plan.json"
pulumi preview --diff --stack "$OPERATOR_STACK"
TARGET_IPV4=$(pulumi stack output publicIpv4 --stack "$OPERATOR_STACK")
R2_ENDPOINT=$(pulumi stack output r2Endpoint --stack "$OPERATOR_STACK")
cd "$REPOSITORY"
```

Preview must contain no DNS/zone/custom-domain resources, allocate only the agreed resources, and neither delete nor replace protected server/IP/firewall/ keys/buckets. Inspect the backup policy, EU jurisdiction, disabled public bucket access and 30-day backup lifecycle. Verify the following preview is unchanged and encrypt a fresh recovery snapshot. Keep repository `PULUMI_STACK` unset: IaC runs locally with this backend.

For imported servers, confirm the Primary IP's actual assignee and the server's public-net IPv4 match the verified IDs before and after apply. Preserve the program's imported `publicNets` ignore rule: hcloud's import can omit this input, and adopting it as an update can detach the protected IP and power off the server. Treat any remaining network update as a no-go; deliberate reassignment is a separate operator action, not an automatic adoption step.

Once the PDF route and public API maintenance guard are installed and verified, review OVH's existing CAA policy and add only the previously unused `assets.lepetitsaintthomas.com` A record to the verified target IPv4. Retain EC2 application records and NS/DS. Verify authoritative/recursive asset DNS, trusted TLS, PDF GET/HEAD/Range/CORS and rejected writes before treating the asset hostname as ready. This new hostname does not switch production writers.

Verify cloud-init completion `/var/lib/lpst/bootstrap-complete`, amd64, 2 GiB swap, key-only SSH, daily Hetzner backups, firewall 22/80/443, paths, Docker/Caddy, age/AWS CLI and disk/memory. PostgreSQL must have no published target port. Create the protected `infrastructure` GitHub environment and the exact secrets listed in README for configuration/health; copy the verified host/known_hosts/key to app environments. Provider credentials and local-state recovery keys stay on the operator workstation. Leave repository `PULUMI_STACK` unset and keep `DEPLOY_TARGET=ec2` (absence also means EC2).

## 3. Task 9: trusted bootstrap and environment capture

Privately adapt runtime env examples. Preserve session/Google keys, canonical URLs and callback `https://api.lepetitsaintthomas.com/auth/google/callback`. Make `DATABASE_URL` use `postgres:5432` with the target role/database/password; percent-encode its password in the URL. Keep `AWS_S3_BUCKET=lpst-menus` for legacy URL recognition. Supply complete EU `STORAGE_*` menu credentials and `MAIL_PORT=587`, `MAIL_SECURE=false`, `MAIL_REQUIRE_TLS=true`. Housing runtime remains user `node`, port 3000. Frontend API URL is a **build-time** production URL. Keep the five env files and separate `backup.env` mode 0600, owned by deploy.

Choose four tested amd64 Docker Hub digest refs in `image-refs.env`; record them and the PostgreSQL source/target `15.3-alpine` digest. Do not substitute `latest` in target state. Verify public pull access or login privately using password stdin as deploy; do not place the password in history or race shared logins.

**Workstation:** send the reviewed installer and timer units through the operator root channel, separately from user staging:

```bash
scp -F "$SSH_CONFIG" packages/lpst-infra/deploy/hetzner/scripts/apply-config.sh \
  packages/lpst-infra/deploy/hetzner/systemd/lpst-db-backup.service packages/lpst-infra/deploy/hetzner/systemd/lpst-db-backup.timer \
  "$TARGET_ROOT_SSH:/root/"
```

**Target root** (or equivalent commands in the trusted console):

```bash
set -euo pipefail
umask 077
install -o root -g root -m 0755 /root/apply-config.sh /usr/local/sbin/lpst-apply-config
cat > /etc/sudoers.d/lpst-config <<'SUDOERS'
Defaults:deploy env_reset
Defaults:deploy env_delete += "LPST_* BASH_ENV ENV SHELLOPTS BASHOPTS"
deploy ALL=(root) NOPASSWD: NOSETENV: /usr/local/sbin/lpst-apply-config
SUDOERS
chmod 0440 /etc/sudoers.d/lpst-config
visudo -cf /etc/sudoers.d/lpst-config
install -o root -g root -m 0644 /root/lpst-db-backup.service /root/lpst-db-backup.timer /etc/systemd/system/
systemctl daemon-reload
# Do not enable the timer until backup/recovery succeeds against restored data.
```

Compare the installed helper's SHA-256 with the reviewed repository file. Check the resulting sudo policy grants this one root-owned entrypoint, no arbitrary shell, `SETENV`, or writable privileged executable. Normal sudo must not preserve test path overrides or shell startup variables.

**Workstation:** privately copy filled env files into `/opt/lpst/env/`, then upload exactly the configuration installer's allowed payload (SQL/health are separate):

```bash
CONFIG_STAGE=$(ssh -F "$SSH_CONFIG" "$TARGET_SSH" 'mktemp -d /opt/lpst/staging/config.XXXXXXXX')
ssh -F "$SSH_CONFIG" "$TARGET_SSH" "mkdir '$CONFIG_STAGE/scripts'"
scp -F "$SSH_CONFIG" packages/lpst-infra/deploy/hetzner/compose.yaml packages/lpst-infra/deploy/hetzner/Caddyfile \
  "$OPERATOR_DIR/image-refs.env" "$TARGET_SSH:$CONFIG_STAGE/"
scp -F "$SSH_CONFIG" packages/lpst-infra/deploy/hetzner/scripts/{deploy-service,apply-config,check-service,backup-db,restore-db}.sh \
  "$TARGET_SSH:$CONFIG_STAGE/scripts/"
ssh -F "$SSH_CONFIG" "$TARGET_SSH" "sudo -n /usr/local/sbin/lpst-apply-config '$CONFIG_STAGE'"
```

Only a fresh stack accepts initial refs. Subsequent config uploads **omit** them; use the main-only config workflow after bootstrap. It starts no containers. Install private env permissions and start PostgreSQL alone:

**Target deploy:**

```bash
chmod 600 /opt/lpst/env/{backend,postgres,restaurant,admin,housing,backup}.env
docker compose -p lpst -f /opt/lpst/compose.yaml --env-file /opt/lpst/image-refs.env \
  up -d --no-deps postgres
```

Confirm readiness, source/target PostgreSQL major 15 and intended persistent mount. Never copy the live PostgreSQL data directory across hosts or run Compose `down`, `down -v`, volume removal or a bulk `up` to restore a database.

## 4. Task 9/10: explicit file transfer, metadata and verification

Use separate bucket-scoped credentials for AWS menus, R2 menus and R2 backups. Privately configure `$OPERATOR_DIR/object-remotes.conf` with these two remotes and mode 0600. Both use `type=s3`, `env_auth=false`, explicit access key/secret, and `force_path_style=true`. `aws_menus` uses provider `AWS`, region `eu-west-2`, endpoint `https://s3.eu-west-2.amazonaws.com`; `r2_menus` uses provider `Cloudflare`, region `auto`, the verified **EU** endpoint `https://ACCOUNT_ID.eu.r2.cloudflarestorage.com`. An expiring AWS credential also needs its session token. Do not reuse a default profile, role, backup credential or non-EU endpoint. Verify each remote's identity and exact bucket permissions.

**Workstation:** empty the ambient environment for object operations so neither AWS nor `RCLONE_CONFIG_*` overrides can redirect a transfer:

```bash
objects() {
  env -i PATH="$PATH" rclone --config "$OPERATOR_DIR/object-remotes.conf" "$@"
}
objects size aws_menus:lpst-menus --json > "$OPERATOR_DIR/aws-menu-size.json"
objects copy aws_menus:lpst-menus r2_menus:lpst-menus \
  --metadata --ignore-times --dry-run 2> "$OPERATOR_DIR/files-dry-run.log"
objects copy aws_menus:lpst-menus r2_menus:lpst-menus \
  --metadata --ignore-times 2> "$OPERATOR_DIR/files-copy.log"
objects check aws_menus:lpst-menus r2_menus:lpst-menus --one-way --download \
  2> "$OPERATOR_DIR/files-check.log"
objects lsjson aws_menus:lpst-menus --recursive --files-only --metadata \
  > "$OPERATOR_DIR/aws-menu-metadata.json"
objects lsjson r2_menus:lpst-menus --recursive --files-only --metadata \
  > "$OPERATOR_DIR/r2-menu-metadata.json"
python3 - "$OPERATOR_DIR/aws-menu-metadata.json" "$OPERATOR_DIR/r2-menu-metadata.json" <<'PY'
import json, sys
source = {o['Path']: o for o in json.load(open(sys.argv[1]))}
target = {o['Path']: o for o in json.load(open(sys.argv[2]))}
headers = {'content-type', 'cache-control', 'content-disposition', 'content-encoding', 'content-language'}
for key, original in source.items():
    assert key in target, 'Missing object; inspect private inventories'
    copied = target[key]
    assert original['Size'] == copied['Size'], 'Object size differs'
    for field, value in original.get('Metadata', {}).items():
        if field in headers or field not in {'btime', 'mtime', 'tier'}:
            assert copied.get('Metadata', {}).get(field) == value, 'Required object metadata differs'
print({'verified_objects': len(source), 'source_bytes': sum(o['Size'] for o in source.values()),
       'extra_target_objects': len(target.keys() - source.keys())})
PY
```

Copy keeps keys and the source bucket intact; re-copying every small menu object also propagates replacements and metadata-only changes. `--metadata` includes content type/cache/disposition/encoding/language and user metadata; compare the private inventories' source keys, sizes and those fields. Creation time/ETag or provider-added fields can differ. Require source count/byte equality for its keys, a successful byte comparison and matching required metadata. Extra target objects from rehearsal require review; do not erase source objects implicitly. Use [rclone S3 metadata](https://rclone.org/s3/#metadata), [copy](https://rclone.org/commands/rclone_copy/) and [download comparison](https://rclone.org/commands/rclone_check/) with recorded tool versions. Live S3/R2 compatibility must pass in Task 9.

Privately enumerate actual `Menu.pdfUrl` origins from the source. Approve each full legacy prefix with a trailing `/` (regional/global/path-style variants may coexist). Copy objects **before** rewriting each matching prefix. Rewriting preserves the suffix exactly, including percent-encoded keys, and rejects overlapping prefixes. It does not normalize unrelated URLs.

## 5. Host database sessions, maintenance role and writer freeze

**Source host:** current discovery must confirm this directory, Compose file and `postgres` container name. The source's existing published DB port is a sharp edge: close external 5432 ingress and enumerate every external/background writer before freezing; no target DB port is introduced.

```bash
set -euo pipefail
umask 077
cd /home/ubuntu/backend
# Use the source's installed Compose command; do not upgrade Docker at cutover.
if docker compose version > /dev/null 2>&1; then
  source_compose() { docker compose -f docker-compose.yml "$@"; }
else
  source_compose() { docker-compose -f docker-compose.yml "$@"; }
fi
source_admin() {
  docker exec -i postgres sh -c 'export PGPASSWORD="$POSTGRES_PASSWORD";
    exec psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d postgres -w "$@"' sh "$@"
}
# Display only database and role identifiers; set SOURCE_DB/SOURCE_ROLE from these.
docker exec postgres sh -c 'printf "%s\n%s\n" "$POSTGRES_DB" "$POSTGRES_USER"'
SOURCE_DB=REPLACE_DISCOVERED_DATABASE
SOURCE_ROLE=REPLACE_DISCOVERED_ROLE
[[ $SOURCE_DB =~ ^[a-zA-Z_][a-zA-Z0-9_]{0,62}$ && $SOURCE_ROLE =~ ^[a-zA-Z_][a-zA-Z0-9_]{0,62}$ ]]
```

**Target deploy:**

```bash
set -euo pipefail
umask 077
target_compose() {
  docker compose -p lpst -f /opt/lpst/compose.yaml --project-directory /opt/lpst \
    --env-file /opt/lpst/image-refs.env "$@"
}
target_admin() {
  target_compose exec -T postgres sh -c 'export PGPASSWORD="$POSTGRES_PASSWORD";
    exec psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d postgres -w "$@"' sh "$@"
}
target_compose exec -T postgres sh -c 'printf "%s\n%s\n" "$POSTGRES_DB" "$POSTGRES_USER"'
TARGET_DB=REPLACE_DISCOVERED_DATABASE
TARGET_ROLE=REPLACE_DISCOVERED_ROLE
[[ $TARGET_DB =~ ^[a-zA-Z_][a-zA-Z0-9_]{0,62}$ && $TARGET_ROLE =~ ^[a-zA-Z_][a-zA-Z0-9_]{0,62}$ ]]
```

Set each session's discovered database/role variables; validate identifiers against `^[a-zA-Z_][a-zA-Z0-9_]{0,62}$`. Verify the configured role owns the app objects and is the **only application writer**; inspect all other login roles, connections and scheduled jobs. If other writers exist, enumerate/freeze them too and record the role/grant mapping before continuing. Preserve a separately encrypted `pg_dumpall --roles-only` and config recovery kit. Do not dump hashes or credentials to the execution log.

On **each host**, once only, use its `*_admin` function to create a temporary local maintenance role, then verify socket authentication succeeds before disabling the application role:

```sql
CREATE ROLE lpst_migration_operator LOGIN SUPERUSER;
```

The role has no password, uses the container's already-verified local Unix-socket authentication, and receives no network access. If local authentication requires a password, provision a separate temporary operator credential privately and verify it first. On resumed phases verify the existing role came from this setup; do not blindly adopt an unrelated privileged role. Retain it until recovery is accepted, then drop it after all restored objects are owned by the app role.

Define **source host** `source_ops` and **target deploy** `target_ops` (these functions survive the writer's NOLOGIN and never read credentials into SQL):

```bash
# Source session only:
source_ops() {
  docker exec -i postgres psql -X -v ON_ERROR_STOP=1 \
    -U lpst_migration_operator -w "$@"
}
# Target session only:
target_ops() {
  target_compose exec -T postgres psql -X -v ON_ERROR_STOP=1 \
    -U lpst_migration_operator -w "$@"
}
```

Before a **final** source snapshot: disable/drain all app/config/infra deployment workflows, stop source backend and background writers, and freeze DB login. `ALTER ROLE NOLOGIN` alone does not kill already-connected clients; terminate their connections too. The target writer uses the same freeze before restoring. Inventory cluster-wide `pg_subscription` and scheduled/background writers first; enabled subscriptions must be stopped as well. `pg_stat_activity` includes server processes, not only client connections. PostgreSQL's normal internal `logical replication launcher` has a NULL database name and may run under the application superuser; killing it only makes it respawn. Exclude only that exact type/NULL-database pair. Every other connection under the writer role must end, and the subscription check must pass. Use fresh transactions for rechecks. On target, stop the hourly timer as root and drain/hold the shared lock while mutating data. During initial rehearsal the source remains live; freeze only the target, and do not claim its early snapshot has zero RPO.

**Source host, Task 10 final freeze:**

```bash
docker stop backend
docker update --restart=no backend > /dev/null
source_ops -d postgres -v writer_role="$SOURCE_ROLE" <<'SQL'
ALTER ROLE :"writer_role" NOLOGIN;
SELECT coalesce(bool_and(pg_terminate_backend(pid, 5000)), true) AS connections_terminated
FROM pg_stat_activity
WHERE usename = :'writer_role' AND pid <> pg_backend_pid()
  AND (backend_type IS DISTINCT FROM 'logical replication launcher' OR datname IS NOT NULL);
SELECT NOT EXISTS (
  SELECT FROM pg_stat_activity WHERE usename = :'writer_role'
    AND (backend_type IS DISTINCT FROM 'logical replication launcher' OR datname IS NOT NULL)
) AND NOT EXISTS (SELECT FROM pg_subscription WHERE subenabled) AS writer_freeze_verified;
SQL
```

Require `connections_terminated=true`, `writer_freeze_verified=true`, and failed app-role login. The backend stays stopped with restart disabled even if the source reboots. Apply that SQL to every other identified writer as well. Serve 503 maintenance for **all** old API requests (including direct old IP and the `/health` path) until cached clients can use the selected new writer. A source root operator backs up its Caddyfile, replaces just the API site with `respond "Maintenance" 503`, validates and reloads; preserve unrelated sites. Explicitly name both `http://api.lepetitsaintthomas.com` and `https://api.lepetitsaintthomas.com` in the maintenance block: a generic `:80` catch-all alone loses to Caddy's automatic canonical HTTP redirect. Validate and reload with `--adapter caddyfile`, including when the staged filename does not start with `Caddyfile` or end with `.caddyfile`. Verify POSTs to old canonical/IP routes fail and the stopped backend is unreachable. Use maintenance rather than a second database or an untested proxy path.

**Target root** stops the timer:

```bash
systemctl stop lpst-db-backup.timer lpst-db-backup.service
```

**Target deploy** freezes and acquires the runtime lock:

```bash
target_compose stop backend
exec 9>/opt/lpst/deploy.lock
flock -x 9
target_ops -d postgres -v writer_role="$TARGET_ROLE" <<'SQL'
ALTER ROLE :"writer_role" NOLOGIN;
SELECT coalesce(bool_and(pg_terminate_backend(pid, 5000)), true) AS connections_terminated
FROM pg_stat_activity
WHERE usename = :'writer_role' AND pid <> pg_backend_pid()
  AND (backend_type IS DISTINCT FROM 'logical replication launcher' OR datname IS NOT NULL);
SELECT NOT EXISTS (
  SELECT FROM pg_stat_activity WHERE usename = :'writer_role'
    AND (backend_type IS DISTINCT FROM 'logical replication launcher' OR datname IS NOT NULL)
) AND NOT EXISTS (SELECT FROM pg_subscription WHERE subenabled) AS writer_freeze_verified;
SQL
```

Keep this lock through target rename/restore/rewrite/count verification. Do not call `deploy-service.sh` or backup/restore helper from inside it: they acquire the same lock. Release it explicitly before a service deployment.

## 6. Task 9 rehearsal / Task 10 final snapshot and stopped-target restore

An initial snapshot may use the source's configured role before final freeze; after freeze use `lpst_migration_operator`. The following uses the already prepared maintenance role. **Workstation:** stream a full custom-format dump straight into age; an incomplete pipeline is a failure and must not be restored.

```bash
SNAPSHOT="$OPERATOR_DIR/source-final.dump.age" # use source-initial during rehearsal
AGE_RECIPIENT=REPLACE_VERIFIED_PUBLIC_AGE_RECIPIENT
ssh -F "$SSH_CONFIG" "$SOURCE_SSH" 'docker exec postgres sh -c '\''
  exec pg_dump -U lpst_migration_operator -d "$POSTGRES_DB" -Fc -w
'\''' 2> "$OPERATOR_DIR/source-dump.err" \
  | age --recipient "$AGE_RECIPIENT" > "$SNAPSHOT"
test -s "$SNAPSHOT"
TARGET_STAGE=$(ssh -F "$SSH_CONFIG" "$TARGET_SSH" 'mktemp -d /opt/lpst/staging/migration.XXXXXXXX')
scp -F "$SSH_CONFIG" "$SNAPSHOT" packages/lpst-infra/deploy/hetzner/scripts/{verify-database,rewrite-menu-urls}.sql \
  "$TARGET_SSH:$TARGET_STAGE/"
# Transfer the separate private recovery identity through the secure channel
# to TARGET_STAGE/identity (0600, deploy-owned); never include it in Git/staging config.
```

Save the **frozen source** count report through `docker compose exec -T postgres psql` using `verify-database.sql`, once for each approved legacy prefix. SQL stays on stdin/private staging, outside `apply-config.sh`'s allowlist. Initial source counts while writes continue are provisional; only final frozen counts can be compared exactly. Never dump just Prisma tables or omit `session`, other schemas, sequences, large objects or `_prisma_migrations`.

For concrete source verification, privately transfer the SQL files to a unique mode-0700 source staging directory and set `SOURCE_MIGRATION_DIR` to that path. **Source host** (same command with the configured role before maintenance setup):

```bash
source_ops -d "$SOURCE_DB" -v old_base="$OLD_MENU_BASE" \
  -f - < "$SOURCE_MIGRATION_DIR/verify-database.sql" > "$SOURCE_MIGRATION_DIR/frozen-counts.jsonl"
```

**Target deploy**, with backend/login frozen and fd 9 locked, set `MIGRATION_DIR` to the verified `TARGET_STAGE`, `SNAPSHOT_FILE` to its uploaded archive, and `OLD_MENU_BASE`/`NEW_MENU_BASE` to approved prefixes. Retain the previous database by renaming it; use a fresh unique `RETAINED_DB`, not a name that already exists:

```bash
RETAINED_DB=lpst_before_restore_REPLACE_UNIQUE_SUFFIX
target_ops -d postgres -v live_db="$TARGET_DB" -v retained_db="$RETAINED_DB" \
  -v writer_role="$TARGET_ROLE" <<'SQL'
ALTER DATABASE :"live_db" RENAME TO :"retained_db";
CREATE DATABASE :"live_db" OWNER :"writer_role" TEMPLATE template0;
SQL
restore_started=$(date -u +%s)
age --decrypt --identity "$MIGRATION_DIR/identity" "$SNAPSHOT_FILE" \
  | target_compose exec -T postgres pg_restore -U lpst_migration_operator \
      -d "$TARGET_DB" --role="$TARGET_ROLE" --no-owner --no-acl \
      --exit-on-error --single-transaction -w \
      > "$MIGRATION_DIR/restore.out" 2> "$MIGRATION_DIR/restore.err"
restore_seconds=$(( $(date -u +%s) - restore_started ))
target_ops -d "$TARGET_DB" -v old_base="$OLD_MENU_BASE" \
  -f - < "$MIGRATION_DIR/verify-database.sql" > "$MIGRATION_DIR/before-rewrite.jsonl"
target_ops -d "$TARGET_DB" -v old_base="$OLD_MENU_BASE" -v new_base="$NEW_MENU_BASE" \
  -f - < "$MIGRATION_DIR/rewrite-menu-urls.sql"
target_ops -d "$TARGET_DB" -v old_base="$OLD_MENU_BASE" \
  -f - < "$MIGRATION_DIR/verify-database.sql" > "$MIGRATION_DIR/after-rewrite.jsonl"
# Repeat for every other discovered/approved legacy prefix. Then rerun each
# rewrite and require changed_rows=0 before opening the application role.
```

`pg_restore --role` makes objects owned by the **target application role** despite its NOLOGIN. `--no-owner --no-acl` removes obsolete source role ownership/grants; if discovery found extra roles/grants, explicitly map/reapply their reviewed privileges before acceptance. Keep those encrypted role exports for recovery. This is the [stopped-target operator restore](https://www.postgresql.org/docs/15/app-pgrestore.html), not `restore-db.sh`, which intentionally refuses the configured live database. No `--clean`/`--create`, data-directory replacement or source DB mutation occurs. On any failure keep both backends frozen, retain the old database, inspect only private diagnostics and retry into another freshly retained/created target. Never start an empty/partial restore or rename the retained stale DB back after new writes have been accepted.

Compare actual counts for **every** user table/schema, session coverage/count, migration applied/unfinished/rolled-back counts and relevant schema/view/sequence inventory. Require zero unfinished migrations, matching known rolled-back history, and zero remaining rows for each legacy prefix after rewrite. Null and unrelated origins remain unchanged and need deliberate validation, not a broad replacement. A second rewrite must return `{"changed_rows":0}`. Never use PostgreSQL estimated statistics as acceptance evidence. Prefix inspection via the verification script is read-only; review approved prefixes/counts before the transactional update.

Copy the **final S3 delta** using section 4 after the final source freeze and before opening the target writer. Require byte/metadata verification and verify every referenced object is available. Source table/object counts must stay unchanged while frozen; otherwise stop and rediscover an unaccounted writer.

## 7. Task 9: rehearsal and genuine backup recovery

Source production stays live. Keep the target backend stopped and its app role NOLOGIN after restore/object verification. Finish shared configuration **before** installing the rehearsal maintenance route: the config workflow always installs the repository Caddyfile and would remove that route. Keep this workflow disabled and drained throughout rehearsal. App workflows only roll out services and preserve the installed Caddyfile.

**Target deploy:** release the section 6 lock so the config helper can acquire it; do not open the app role yet:

```bash
flock -u 9
exec 9>&-
```

**Workstation:** verify main is the accepted candidate, dispatch configuration, identify that exact run, wait for success, then disable and drain other config runs before installing maintenance. Resolve every queued/waiting/in-progress run; disabling does not cancel one already dispatched.

```bash
[[ $(git ls-remote origin refs/heads/main | cut -f1) == "$CANDIDATE" ]]
gh workflow run deploy-hetzner-config.yml --ref main
gh run list --workflow deploy-hetzner-config.yml --branch main --event workflow_dispatch \
  --json databaseId,headSha,status,createdAt
CONFIG_RUN_ID=REPLACE_EXACT_DISPATCHED_RUN_ID
[[ $(gh run view "$CONFIG_RUN_ID" --json headSha --jq .headSha) == "$CANDIDATE" ]]
gh run watch "$CONFIG_RUN_ID" --exit-status
[[ $(gh run view "$CONFIG_RUN_ID" --json conclusion --jq .conclusion) == success ]]
gh workflow disable deploy-hetzner-config.yml
gh run list --workflow deploy-hetzner-config.yml --limit 100 --json databaseId,status \
  --jq '.[] | select(.status != "completed")'
# Require no outstanding config runs before continuing.
```

Create the allowed payload with a temporary API maintenance route. It serves HTTP 503 for every API path on the target, with no API reverse proxy or automatic API HTTPS redirect/certificate request. HTTPS for this hostname still belongs to EC2 during prepare; target production TLS is a Task 10 check. The other sites keep their reviewed routes. The generator fails if the reviewed API template changed.

**Workstation:**

```bash
REHEARSAL_PAYLOAD="$OPERATOR_DIR/rehearsal-config"
mkdir -m 700 -p "$REHEARSAL_PAYLOAD/scripts"
cp packages/lpst-infra/deploy/hetzner/compose.yaml "$REHEARSAL_PAYLOAD/"
cp packages/lpst-infra/deploy/hetzner/scripts/{deploy-service,apply-config,check-service,backup-db,restore-db}.sh \
  "$REHEARSAL_PAYLOAD/scripts/"
node --input-type=module - packages/lpst-infra/deploy/hetzner/Caddyfile "$REHEARSAL_PAYLOAD/Caddyfile" <<'JS_REHEARSAL'
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
const source = readFileSync(process.argv[2], 'utf8');
const api = /^api\.lepetitsaintthomas\.com \{/gm;
const backend = /^\s*reverse_proxy 127\.0\.0\.1:4000\s*$/gm;
assert.equal([...source.matchAll(api)].length, 1, 'Review changed API route');
assert.equal([...source.matchAll(backend)].length, 1, 'Review changed API upstream');
writeFileSync(process.argv[3], source
  .replace(api, 'http://api.lepetitsaintthomas.com {')
  .replace(backend, '\trespond "Maintenance" 503'), { mode: 0o600 });
JS_REHEARSAL
CONFIG_STAGE=$(ssh -F "$SSH_CONFIG" "$TARGET_SSH" 'mktemp -d /opt/lpst/staging/config.XXXXXXXX')
[[ $CONFIG_STAGE =~ ^/opt/lpst/staging/config\.[a-zA-Z0-9]{8}$ ]]
tar -C "$REHEARSAL_PAYLOAD" -cf - compose.yaml Caddyfile \
  scripts/deploy-service.sh scripts/apply-config.sh scripts/check-service.sh \
  scripts/backup-db.sh scripts/restore-db.sh \
  | ssh -F "$SSH_CONFIG" "$TARGET_SSH" "tar -xf - -C '$CONFIG_STAGE'"
ssh -F "$SSH_CONFIG" "$TARGET_SSH" "sudo -n /usr/local/sbin/lpst-apply-config '$CONFIG_STAGE'"
ssh -F "$SSH_CONFIG" "$TARGET_SSH" "rm -rf -- '$CONFIG_STAGE'"
maintenance_status=$(curl --silent --show-error --output /dev/null --write-out '%{http_code}' \
  --resolve "api.lepetitsaintthomas.com:80:$TARGET_IPV4" --request POST \
  http://api.lepetitsaintthomas.com/booking)
[[ $maintenance_status == 503 ]]
```

Only after this public guard passes, **target deploy:** open the application role:

```bash
target_ops -d postgres -v writer_role="$TARGET_ROLE" <<'SQL'
ALTER ROLE :"writer_role" LOGIN;
SQL
```

**Workstation:** dispatch the four app workflows, with no config dispatch:

```bash
gh workflow run deploy-backend.yml --ref main -f target=hetzner
gh workflow run deploy-website-restaurant.yml --ref main -f target=hetzner
gh workflow run deploy-website-admin.yml --ref main -f target=hetzner
gh workflow run deploy-website-housing.yml --ref main -f target=hetzner
```

Dispatch builds/deploys current main. Verify main equals the accepted candidate and wait for/record each exact app run and produced digest/result. Repeat the public POST check after they finish: it must still return 503 while SSH loopback health/database reads succeed. Use the installed service command with an explicit previously reviewed digest for manual recovery. For any configuration revision, stop/freeze the target writer, finish/drain config, reinstall/check maintenance, then reopen it in that order. Never run config while the rehearsal writer is open.

Loopback testing uses disposable records and authorized staff/test email recipients; use a private route/tunnel for browser rehearsal. Never replay customer notifications or modify actual customer records in either database. Browser calls to a still-EC2 canonical API are not target evidence. Validate local health and database reads, controlled menu upload/replace/delete and STARTTLS delivery to the authorized recipient. OAuth and production hostname TLS remain pending until DNS points at the target. Remove disposable rehearsal records and objects; restore clean candidate data before declaring readiness. Keep target maintenance and the drained config workflow in place at the Task 9 stop.

**Target deploy:** generate an actual encrypted R2 backup:

```bash
/opt/lpst/scripts/backup-db.sh
```

Privately add `r2_backups` to the operator remotes file with `env_auth=false`, the explicit EU endpoint/region and **separate backup-bucket credentials**. Download the precise uploaded `postgres/...dump.age` key from `lpst-db-backups` into mode-0700 temporary staging. Match the key/upload time to the backup run and marker; do not infer success from a guessed latest filename.

**Workstation:**

```bash
objects lsf r2_backups:lpst-db-backups/postgres --recursive --files-only \
  > "$OPERATOR_DIR/backup-object-keys.txt"
BACKUP_OBJECT_KEY=REPLACE_EXACT_VERIFIED_POSTGRES_KEY
[[ $BACKUP_OBJECT_KEY == postgres/*.dump.age ]]
objects copyto "r2_backups:lpst-db-backups/$BACKUP_OBJECT_KEY" \
  "$OPERATOR_DIR/verified-backup.dump.age" 2> "$OPERATOR_DIR/backup-download.err"
scp -F "$SSH_CONFIG" "$OPERATOR_DIR/verified-backup.dump.age" "$TARGET_SSH:$TARGET_STAGE/"
if objects lsf r2_menus:lpst-db-backups > /dev/null 2> "$OPERATOR_DIR/menu-backup-denial.err"; then
  echo 'Menu credentials have backup access; stop and correct permissions' >&2
  exit 1
fi
unauth_status=$(curl --silent --show-error --output /dev/null --write-out '%{http_code}' \
  "$R2_ENDPOINT/lpst-db-backups/$BACKUP_OBJECT_KEY")
[[ $unauth_status == 403 || $unauth_status == 404 ]]
```

Also verify no backup custom domain or `r2.dev` access exists. **Target deploy:** supply the identity temporarily and run the isolated recovery helper:

```bash
AGE_BACKUP_IDENTITY_FILE="$MIGRATION_DIR/identity" \
  /opt/lpst/scripts/restore-db.sh "$MIGRATION_DIR/verified-backup.dump.age" recovery_check
target_ops -d recovery_check -v old_base="$OLD_MENU_BASE" \
  -f - < "$MIGRATION_DIR/verify-database.sql" > "$MIGRATION_DIR/recovery-counts.jsonl"
# Only after comparing counts/schema and representative application reads:
target_compose exec -T postgres dropdb -U lpst_migration_operator -w recovery_check
rm -- "$MIGRATION_DIR/identity"
```

Measure download/decrypt/restore/verification duration separately from the small offline fixture's runtime. Verify schema objects, sessions, migrations, actual counts and sequence continuation. Save only aggregate evidence off-host; delete the isolated DB and temporary identity after success. Back up private runtime env/roles/config material separately, encrypted off-server.

**Target root**, after a first genuine backup/recovery:

```bash
systemctl enable --now lpst-db-backup.timer
systemctl list-timers lpst-db-backup.timer --no-pager
```

Observe an actual subsequent hourly run and marker advance. **Workstation:**

```bash
ssh -F "$SSH_CONFIG" "$TARGET_SSH" bash -s < packages/lpst-infra/deploy/hetzner/scripts/check-host.sh
gh workflow run production-health.yml --ref main
```

Record DB-backed read, marker age <=90 minutes, disk <85%, available memory/swap, OOM count, actual restore time, health latency, Actions minutes and observed operator failure-notification latency. Verify real R2 object upload/read/delete, PDF GET/Range/CORS/metadata and private backup permissions. All unresolved checks are **no-go**. Stop Task 9 with prepare DNS/EC2 target intact.

## 8. Task 10: coordinated activation

Before freezing writers, record the current TTL of every application A/AAAA/CNAME record at both OVH and the retired domain's provider. To keep cached clients' maintenance period short, first lower reviewed web-record TTLs above 300 seconds to 300 while preserving shorter TTLs and source targets. Verify authoritative answers, refresh the private zone exports, and wait at least the largest previous TTL before the writer freeze. Lowering TTL at cutover does not expire answers already cached with the old TTL. If this preparation is skipped, the maintenance window must account for those old cached answers. Retain original TTLs for recovery.

Agree the maintenance window and ready candidate/recovery kit. Pause and drain all deployment/config/infra workflows before the freeze; keep health/manual diagnostics available. **Workstation:**

```bash
repository=$(gh repo view --json nameWithOwner --jq .nameWithOwner)
# Save original workflow states privately on the first attempt; do not replace
# that record when continuing an interrupted freeze.
for workflow in deploy-backend.yml deploy-website-restaurant.yml deploy-website-admin.yml \
  deploy-website-housing.yml deploy-hetzner-config.yml infra.yml; do
  state=$(gh api "repos/$repository/actions/workflows/$workflow" --jq .state)
  case "$state" in
    active) gh workflow disable "$workflow" ;;
    disabled_manually) ;; # Already held: gh disable would otherwise fail.
    *) echo "Unexpected workflow state for $workflow: $state" >&2; exit 1 ;;
  esac
done
gh run list --status in_progress
gh run list --status queued
```

Wait for/cancel any older deployment run and reconcile it; disabling a workflow does not stop an already running job. Drain timer/service on target, freeze both backends/logins/connections per section 5, take the final full source snapshot, restore/rewrite/verify target per section 6, and copy/check the final object delta. Keep old API maintenance and target API maintenance through these checks. Ensure candidate schema is compatible with retained EC2 code for reverse recovery.

Record `writer_opened_at` before enabling the target role/backend: startup migrations and session creation are writes too. Until then rollback may use the frozen source; afterward use section 10 even if no booking is known to exist. Under the drained target lock, enable only the target app role. Release fd 9, run the reviewed backend digest through `deploy-service.sh` (fresh backup gate), check a database-backed read, and start/recheck the three website services. When ready to accept traffic, use the section 7 allowed-payload installation with the original reviewed `packages/lpst-infra/deploy/hetzner/Caddyfile` in place of its temporary file. Keep the config workflow disabled/drained until activation checks pass. This restores the API reverse proxy and automatic HTTPS; source remains frozen and serves maintenance throughout propagation.

Review a concrete OVH web-record change list against the exported source zones **while app workflows are still disabled**. Apply only the web records in the table below at OVH and the retired domain's current provider. Change canonical A targets to the verified IPv4, preserve valid aliases or update their targets, and remove every stale application AAAA. Keep mail/verification records and NS/DS intact. Verify authoritative answers against that list before switching automatic deployment. **Workstation:**

```bash
gh variable set DEPLOY_TARGET --body hetzner
```

Save the approved record change list and actual before/after exports privately. Compare RDATA and stored TTLs with record order ignored and SOA serial changes accounted for, then inspect effective authoritative RRset TTLs as well. OVH text imports can normalize a mixed-TTL TXT RRset; correct any unplanned caching change with narrow record edits, preserving every mail/verification value. Pulumi cannot change or roll back these records. Review any missing alias before the DNS update, including www aliases for admin/API if they exist.

| Host | Cutover routing / rollback source |
| --- | --- |
| `lepetitsaintthomas.com` | target restaurant / discovered restaurant EC2 |
| `www.lepetitsaintthomas.com` | target redirect / original A or CNAME |
| `admin.lepetitsaintthomas.com` | target admin / discovered admin EC2 |
| `api.lepetitsaintthomas.com` | target API / discovered backend EC2 |
| `leclosdupetitsaintthomas.com` | target housing / discovered housing EC2 |
| `www.leclosdupetitsaintthomas.com` | target redirect / original A or CNAME |
| `restaurant-petit-st-thomas.com` and `www` | target redirect / original records at retained DNS provider |
| `assets.lepetitsaintthomas.com` | Hetzner read-only PDF route; preserve while retained/new URLs need it |

Keep old hosts and source API maintenance through DNS/cache propagation. Cached clients either get maintenance or reach the target; they never resume a second writer. After authoritative/recursive DNS points at target, verify Caddy's new certificates on all eight app/alias hostnames. TLS issuance/CAA errors are a cutover failure; do not bypass certificate validation. Validate target directly with `curl --resolve HOST:443:TARGET_IPV4` and normally through public resolvers. Only then re-enable workflows, start the backup timer and manually run health:

```bash
for workflow in deploy-backend.yml deploy-website-restaurant.yml deploy-website-admin.yml \
  deploy-website-housing.yml deploy-hetzner-config.yml infra.yml; do
  gh workflow enable "$workflow"
done
gh workflow run production-health.yml --ref main
```

**Target root:** resume the already-enabled timer and verify the next calendar run:

```bash
systemctl start lpst-db-backup.timer
systemctl is-enabled lpst-db-backup.timer
systemctl is-active lpst-db-backup.timer
systemctl show lpst-db-backup.timer -p NextElapseUSecRealtime -p LastTriggerUSec
```

`PULUMI_STACK` remains unset for the adopted local passphrase-encrypted stack; reenabling the workflow does not authorize a new state backend or apply.

Confirm resumed automatic deployments resolve to Hetzner and do not restart AWS. If acceptance fails, choose rollback by the recorded writer-open state, not by guessing whether someone submitted a form.

Live menu acceptance deletes/replaces by menu type, so an unused type alone does not prevent a concurrent staff edit from becoming a test target. Hold/drain config updates and the backup timer, guard every public menu mutation case-insensitively while retaining authentication, then stop/drain the backend to end requests that predate the guard. Restart the exact accepted image through the fresh-backup gate before testing. Use owned fixtures and exact cleanup checks; do not mutate source S3 or original menu rows. Restore the canonical Caddy hash, remove temporary guards/nonces and resume config/timer after cleanup. Record that PostgreSQL's container ID/start time did not change. The guard must cover mixed-case routes because Express route matching is case-insensitive.

## 8a. Preserve asset reads while the target writer stays frozen

Both rollback paths stop the application backend and keep its database role NOLOGIN. Caddy's asset route still needs a process on loopback port 4000. The reviewed backend image includes `dist/assets-server.js`: an asset-only entrypoint that initializes storage/logging, serves the same GET/HEAD/Range/CORS route, and returns 503 for application paths. It never initializes the application container, database sessions, OAuth, SMTP or Prisma migrations. Before cutover, rehearse this exact image command and retain its digest as a rollback prerequisite.

After the appropriate rollback freeze and current-data capture, run on the **target host**, with workflows/timer still disabled and drained:

```bash
# Use section 6's target_compose function and the installed pinned image/env.
exec 9>/opt/lpst/deploy.lock
flock -x 9
target_compose stop backend
target_compose run --rm --no-deps -T backend node -e \
  'require.resolve("./dist/assets-server.js")'
# If this name already exists, inspect it and resolve the previous attempt;
# do not blindly delete or start another process on the same port.
target_compose run --detach --no-deps --name lpst-assets-rollback \
  --publish 127.0.0.1:4000:4000 backend node dist/assets-server.js
docker update --restart unless-stopped lpst-assets-rollback
curl --fail --silent http://127.0.0.1:4000/health \
  | jq -e '.mode == "assets-only" and .status == "ok"'
flock -u 9
exec 9>&-
```

Keep backend storage configured with the menu-only R2 credential. Verify the target application role remains NOLOGIN with zero connected writer sessions and that the normal backend stays stopped. Keep target API maintenance active. Verify anonymous asset GET/HEAD, Range 206/Content-Range, origin-specific CORS and OPTIONS, plus rejection of asset POST/PUT/PATCH/DELETE and 503 for cached target application requests. Record these checks before restoring source traffic. Retain R2 objects and the asset A record/certificate while cached/bookmarked URLs need them; the source application can use its canonical S3 links independently.

This one-off container is outside normal app deployment. When a separately authorized return to Hetzner is ready, freeze/drain writers and workflows again, stop/remove `lpst-assets-rollback` without volume removal under the shared lock, then follow the full single-writer activation procedure. Never run the normal backend beside it or re-enable Hetzner automation during rollback.

## 9. Rollback before target writes

Only use this path if target application LOGIN/backend was **never opened** since the final snapshot. Keep target stopped/NOLOGIN, source stopped/NOLOGIN and workflows drained. Source DB/S3 are the frozen authoritative state. Restore source canonical AWS env and the recorded compatible source image/Compose/Caddy; verify role/object/session/migration state before enabling source LOGIN/backend. Restore the exact exported source A/CNAME/AAAA records at OVH and the retired-domain provider; verify authoritative answers. Keep NS/DS and mail records unchanged. Start and verify section 8a's asset-only process before restoring source traffic; retaining Caddy alone cannot serve those URLs. Set `DEPLOY_TARGET=ec2` while workflows remain disabled. Restore source's recorded restart policy and start **only** the source backend; keep target API maintenance. Verify source DB/TLS/auth/mail/functions, then re-enable workflows. Cached target clients must receive maintenance, never a target database writer. Retain target data/config and R2 for investigation; no resource is destroyed here.

## 10. Rollback after target writes (also if uncertain)

**Never redirect DNS to the stale source database.** Disable/drain workflows and stop the target timer. Put target API into maintenance, stop target backend, freeze all target writer logins and terminate their connected sessions. Leave source frozen. Dump the **current target** using its maintenance role, encrypt the full custom-format stream and save current count/schema/migration reports. The writer exercise in `migration.test.mjs` proves post-switch rows/sessions and sequence state survive this reverse snapshot; live transfer remains a Task 9/10 acceptance gate.

**Workstation**, using the target's installed Compose interface:

```bash
ssh -F "$SSH_CONFIG" "$TARGET_SSH" 'docker compose -p lpst -f /opt/lpst/compose.yaml \
  --env-file /opt/lpst/image-refs.env exec -T postgres sh -c '\''
    exec pg_dump -U lpst_migration_operator -d "$POSTGRES_DB" -Fc -w
  '\''' 2> "$OPERATOR_DIR/reverse-dump.err" \
  | age --recipient "$AGE_RECIPIENT" > "$OPERATOR_DIR/current-target.dump.age"
objects copy r2_menus:lpst-menus aws_menus:lpst-menus \
  --metadata --ignore-times --dry-run 2> "$OPERATOR_DIR/reverse-files-dry-run.log"
objects copy r2_menus:lpst-menus aws_menus:lpst-menus \
  --metadata --ignore-times 2> "$OPERATOR_DIR/reverse-files-copy.log"
objects check r2_menus:lpst-menus aws_menus:lpst-menus --one-way --download \
  2> "$OPERATOR_DIR/reverse-files-check.log"
```

Verify metadata/keys/sizes again, including newly uploaded/replaced PDFs. Copy retains old S3 objects; objects deleted on R2 may remain as unreferenced recovery material in S3, never revive deleted `Menu` rows. Record that surplus and defer its deletion until the rollback window closes. Start and verify section 8a's asset-only process after the frozen current-target capture; keep the application writer frozen while the asset route remains available.

Securely transfer the current encrypted snapshot, two SQL files and temporary identity to a private directory on the **source host**. With source backend and login still frozen, use the same **rename/create/restore procedure from section 6**, substituting `source_ops`, `source_compose`, `SOURCE_DB`, `SOURCE_ROLE` and a fresh retained source name. Restore the current target archive with `--role="$SOURCE_ROLE" --no-owner --no-acl --exit-on-error --single-transaction`. This retains the stale source DB for investigation, creates a new source-live DB and makes objects owned by the source app role. Use known code compatible with the restored schema; an older image cannot undo migrations. If the current schema cannot run on AWS, keep maintenance and fix forward; do not resume stale data merely to shorten downtime.

Reverse only the R2 prefix into the approved canonical S3 prefix:

```bash
# Source host, after successful reverse restore and verified R2 -> S3 transfer:
source_ops -d "$SOURCE_DB" -v old_base="$NEW_MENU_BASE" -v new_base="$OLD_MENU_BASE" \
  -f - < "$SOURCE_MIGRATION_DIR/rewrite-menu-urls.sql"
source_ops -d "$SOURCE_DB" -v old_base="$NEW_MENU_BASE" \
  -f - < "$SOURCE_MIGRATION_DIR/verify-database.sql" > "$SOURCE_MIGRATION_DIR/reverse-counts.jsonl"
```

Require actual counts/session/migration/schema/sequence agreement with the frozen current-target snapshot, zero R2-prefixed menu rows, and all referenced S3 objects available. Restore source canonical AWS storage env, session/OAuth secrets, compatible image and routing. Only after these pass switch DNS/deploy target back (commands below), enable **source** LOGIN/backend and leave target frozen/ maintenance. Recheck TLS/auth/mail/functions and cached target clients, then re-enable workflows. Remove temporary identities and later the maintenance role.

For either rollback path, review/apply the exact exported original active A/CNAME/AAAA records at OVH and the retired-domain provider. Preserve NS/DS, mail/verification records and the verified asset-only route. Verify authoritative and recursive answers. Pulumi remains unchanged. **Workstation**, after the reviewed DNS update:

```bash
gh variable set DEPLOY_TARGET --body ec2
```

Record the actual restored record IDs/values/TTLs; DNS providers may assign new IDs when recreating AAAAs. Leave protected infrastructure intact. For source activation use quoted psql `ALTER ROLE :"writer_role" LOGIN`, restore the recorded restart policy (the original backend was `always`), and `source_compose up -d --no-deps backend` only after all reverse acceptance checks. Never activate both writers.

## 11. Acceptance checklist and retained recovery

Record stage, UTC time, candidate digest, result and aggregate counts for each item in the execution log. Targeted synthetic records use staff-controlled addresses and an authorized test recipient; record cleanup. Keep response bodies, cookie jars, DB records and SMTP output private. Pending is not passing.

| Evidence | Pass condition |
| --- | --- |
| Four sites / all aliases | Expected HTTPS status on target and public DNS; valid TLS; `www`/retired redirects preserve path/query; admin noindex and existing headers |
| Admin redirect/auth | Restaurant `/admin?...` preserves path/query; existing Google callback works; staff login/logout; session key retained; secure, HttpOnly, SameSite=Lax cookies; pre-existing staff session continuity |
| API CORS | Each allowed canonical/www/retired origin gets its own allow-origin plus credentials; foreign origin is denied; no wildcard relaxation |
| PDF read/storage | Public GET and Range returns correct PDF bytes/content type/range headers; permitted menu CORS; controlled upload, replacement and both-origin deletion work; percent-encoded key survives |
| Business functions | Disposable booking/contact/newsletter/gift-card reads/writes, announcements/blocked dates and admin views; actual row changes verified, customer notifications never replayed |
| SMTP | Gmail 587 with required STARTTLS delivers to the authorized recipient; no plaintext fallback; no transcript retained in Git/chat |
| Database | Actual table counts including every user schema, session and migrations; zero unfinished migrations; schema/views/sequences checked; matching frozen snapshot; zero old-prefix rows after approved rewrites |
| Recovery | Genuine R2 ciphertext download/decrypt/isolated restore, private bucket authorization, matching counts/application reads and measured full recovery duration |
| Scheduling/health | Actual hourly backup and marker advance; age <=90 minutes; all local/public services and DB-backed read pass; disk <85%; memory/swap/OOM recorded; six-hour external checks active |
| Automatic delivery | Each app completes a real automatic Hetzner deployment after CI; strict SSH verified; independent service update; failure rollback evidence retained |
| Cost/notification | Actual IPv4/backups price, billed Actions minutes/health latency and observed operator notification timing; headroom fits CPX22 |

Example **workstation** reads discard bodies; use a public test PDF URL rather than extracting customer data:

```bash
curl --fail --silent --show-error --resolve "api.lepetitsaintthomas.com:443:$TARGET_IPV4" \
  https://api.lepetitsaintthomas.com/health --output /dev/null
curl --fail --silent --show-error --dump-header "$OPERATOR_DIR/pdf-range.headers" \
  -H 'Range: bytes=0-31' "$AUTHORIZED_TEST_PDF_URL" --output /dev/null
curl --silent --show-error --dump-header "$OPERATOR_DIR/cors.headers" --output /dev/null \
  -H 'Origin: https://admin.lepetitsaintthomas.com' \
  'https://api.lepetitsaintthomas.com/blocked-dates?from=2000-01-01&to=2000-01-01'
```

Expand these across all listed hosts/origins and validate the expected headers, statuses and controlled functions. A 2xx `/health` alone is insufficient.

Retain source instances/disks/S3/config/digests for at least seven healthy days, one automatic deployment per app, functional acceptance and a real restore. Keep retained DBs until recovery is accepted; clean them only by exact reviewed names after a backup, never by deleting the PostgreSQL directory. SIGKILL/power loss leaves both writers frozen: inspect role login, running containers, current DB names, image refs/config history and backup markers before resuming. Use the current mutable writer's fresh snapshot for recovery, not a stale retained DB. Task 11 re-discovers ownership/billing and seeks the separately scoped retirement authorization; stopping EC2 does not retire EBS charges.
