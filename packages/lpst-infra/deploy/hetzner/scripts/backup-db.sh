#!/usr/bin/env bash
set -euo pipefail
umask 077

fail() { echo "$1" >&2; exit 2; }
[[ $# == 0 || ( $# == 1 && $1 == --lock-held ) ]] || fail 'Usage: backup-db.sh [--lock-held (internal deployment use)]'
root=$(realpath -e -- "${LPST_ROOT:-/opt/lpst}")
export LPST_ROOT=$root
[[ -d $root/state && ! -L $root/state && ! -L $root/env && -f $root/compose.yaml && -f $root/image-refs.env && ! -L $root/deploy.lock ]] || fail 'Backup runtime is not installed safely'
unset BACKEND_IMAGE RESTAURANT_IMAGE ADMIN_IMAGE HOUSING_IMAGE
unset COMPOSE_FILE COMPOSE_PROJECT_NAME COMPOSE_PROFILES COMPOSE_ENV_FILES

if (( $# )); then
  # FD 9 must be the deployment's inherited open file description. flock on that
  # descriptor preserves its lock; opening the file again would deadlock.
  [[ -e /proc/self/fd/9 && /proc/self/fd/9 -ef $root/deploy.lock ]] || fail 'Missing inherited deployment lock'
else
  exec 9>"$root/deploy.lock"
fi
flock -x 9

config=$root/env/backup.env
[[ -f $config && ! -L $config && $(stat -c %u -- "$config") == "$EUID" ]] || fail 'Missing private backup configuration owned by the backup user'
[[ $(stat -c %a -- "$config") == 600 || $(stat -c %a -- "$config") == 400 ]] || fail 'Backup configuration must have mode 0600 or 0400'
# Parse the private file as literal data, never source it or evaluate secrets.
declare -A settings=()
while IFS= read -r line || [[ -n $line ]]; do
  [[ -z $line || $line == \#* ]] && continue
  [[ $line == *=* ]] || fail 'Invalid backup configuration'
  key=${line%%=*}; value=${line#*=}
  case "$key" in
    BACKUP_ENDPOINT|BACKUP_REGION|BACKUP_BUCKET|BACKUP_ACCESS_KEY_ID|BACKUP_SECRET_ACCESS_KEY|AGE_BACKUP_RECIPIENT) ;;
    *) fail 'Unknown backup configuration key' ;;
  esac
  [[ ! -v settings[$key] && -n $value ]] || fail 'Duplicate or empty backup configuration'
  settings[$key]=$value
done < "$config"
[[ ${#settings[@]} == 6 ]] || fail 'Incomplete backup configuration'
[[ ${settings[BACKUP_ENDPOINT]} =~ ^https://[a-f0-9]{32}\.eu\.r2\.cloudflarestorage\.com$ && ${settings[BACKUP_REGION]} == auto && ${settings[BACKUP_BUCKET]} == lpst-db-backups ]] || fail 'Backups require the private EU R2 bucket and region auto'
[[ ${settings[AGE_BACKUP_RECIPIENT]} == age1* ]] || fail 'Backup requires an age public recipient'

# Explicit bucket-scoped credentials must never fall back to the menu/AWS role,
# profile, session token or a developer's endpoint/configuration overrides.
unset AWS_PROFILE AWS_DEFAULT_PROFILE AWS_SESSION_TOKEN AWS_SECURITY_TOKEN
unset AWS_WEB_IDENTITY_TOKEN_FILE AWS_ROLE_ARN AWS_ROLE_SESSION_NAME AWS_ENDPOINT_URL AWS_ENDPOINT_URL_S3
export AWS_ACCESS_KEY_ID=${settings[BACKUP_ACCESS_KEY_ID]} AWS_SECRET_ACCESS_KEY=${settings[BACKUP_SECRET_ACCESS_KEY]}
export AWS_CONFIG_FILE=/dev/null AWS_SHARED_CREDENTIALS_FILE=/dev/null AWS_EC2_METADATA_DISABLED=true
export AWS_REGION=auto AWS_DEFAULT_REGION=auto AWS_CLI_AUTO_PROMPT=off AWS_MAX_ATTEMPTS=3
export AWS_REQUEST_CHECKSUM_CALCULATION=when_required AWS_RESPONSE_CHECKSUM_VALIDATION=when_required

[[ ! -L $root/state/last-backup-success && ( ! -e $root/state/last-backup-success || -f $root/state/last-backup-success ) ]] || fail 'Unsafe backup success marker'
transaction=$(mktemp -d "$root/state/backup.XXXXXXXX")
finish() {
  result=$?
  trap - EXIT INT TERM HUP
  rm -rf -- "$transaction"
  exit "$result"
}
trap finish EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
trap 'exit 129' HUP
# Docker exec needs no registry credentials. Keep CLI configuration inside the
# private transaction: the timer's ProtectHome hides ~/.docker from Compose.
export DOCKER_CONFIG="$transaction/docker-client"
mkdir -m 700 -- "$DOCKER_CONFIG"
compose() { docker compose -p lpst -f "$root/compose.yaml" --project-directory "$root" --env-file "$root/image-refs.env" "$@"; }

# Plaintext exists only in pipes. Finish the entire dump/encryption pipeline
# before uploading ciphertext, so an upstream failure cannot publish a partial
# archive even if an uploader would otherwise return success.
if compose exec -T postgres sh -c 'export PGPASSWORD="$POSTGRES_PASSWORD"; exec pg_dump --username="$POSTGRES_USER" --dbname="$POSTGRES_DB" --format=custom --no-password' \
    2>"$transaction/dump-error" | age --encrypt --recipient "${settings[AGE_BACKUP_RECIPIENT]}" \
    >"$transaction/archive.dump.age" 2>"$transaction/encryption-error"; then
  :
else
  statuses=("${PIPESTATUS[@]}")
  (( statuses[0] == 0 )) || fail 'Database dump failed; backup not published'
  fail 'Backup encryption failed; backup not published'
fi
[[ -s $transaction/archive.dump.age ]] || fail 'Encrypted archive is empty'
key="postgres/$(date -u +%F)/$(date -u +%Y%m%dT%H%M%SZ)-${transaction##*.}.dump.age"
if ! aws --endpoint-url "${settings[BACKUP_ENDPOINT]}" --region auto --no-cli-pager \
    --cli-connect-timeout 15 --cli-read-timeout 60 s3 cp "$transaction/archive.dump.age" \
    "s3://${settings[BACKUP_BUCKET]}/$key" --only-show-errors --no-progress \
    >"$transaction/upload-output" 2>"$transaction/upload-error"; then
  fail 'Encrypted backup upload failed; success marker unchanged'
fi
date -u +%s > "$transaction/success"
mv -f -- "$transaction/success" "$root/state/last-backup-success"
echo "Encrypted database backup uploaded: $key"
