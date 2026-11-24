#!/usr/bin/env bash
set -euo pipefail
umask 077

fail() { echo "$1" >&2; exit 2; }
[[ $# == 2 ]] || fail 'Usage: restore-db.sh <encrypted-archive-path> <new-isolated-database-name>'
archive=$1; target=$2
[[ $target =~ ^[a-z_][a-z0-9_]{0,62}$ && $target != postgres && $target != template0 && $target != template1 ]] || fail 'Restore requires a safe isolated database name'
[[ -f $archive && ! -L $archive && -s $archive ]] || fail 'Missing regular encrypted archive'
identity=${AGE_BACKUP_IDENTITY_FILE:-}
[[ -n $identity && -f $identity && ! -L $identity && $(stat -c %u -- "$identity") == "$EUID" ]] || fail 'Supply a separate private identity with AGE_BACKUP_IDENTITY_FILE'
[[ $(stat -c %a -- "$identity") == 600 || $(stat -c %a -- "$identity") == 400 ]] || fail 'Recovery identity must have mode 0600 or 0400'
root=$(realpath -e -- "${LPST_ROOT:-/opt/lpst}")
export LPST_ROOT=$root
[[ -d $root/state && ! -L $root/state && -f $root/compose.yaml && -f $root/image-refs.env && ! -L $root/deploy.lock ]] || fail 'Restore runtime is not installed safely'
unset BACKEND_IMAGE RESTAURANT_IMAGE ADMIN_IMAGE HOUSING_IMAGE
unset COMPOSE_FILE COMPOSE_PROJECT_NAME COMPOSE_PROFILES COMPOSE_ENV_FILES
exec 9>"$root/deploy.lock"
flock -x 9
transaction=$(mktemp -d "$root/state/restore.XXXXXXXX")
created=0
compose() { docker compose -p lpst -f "$root/compose.yaml" --project-directory "$root" --env-file "$root/image-refs.env" "$@"; }
finish() {
  result=$?
  trap - EXIT INT TERM HUP
  if (( created )); then
    if ! compose exec -T postgres sh -c 'export PGPASSWORD="$POSTGRES_PASSWORD"; exec dropdb --username="$POSTGRES_USER" --maintenance-db=postgres --no-password -- "$1"' sh "$target" \
        >"$transaction/cleanup-output" 2>"$transaction/cleanup-error"; then
      echo 'Failed isolated database cleanup; operator attention required' >&2
    fi
    (( result != 0 )) || result=1
  fi
  rm -rf -- "$transaction"
  exit "$result"
}
trap finish EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
trap 'exit 129' HUP

# Read the actual PostgreSQL container's configured live database, never a
# caller-supplied URL or a host shell interpretation of postgres.env.
if ! live=$(compose exec -T postgres sh -c 'printf "%s\n" "$POSTGRES_DB"' 2>"$transaction/config-error"); then
  fail 'Could not identify the configured live database'
fi
[[ $live =~ ^[a-zA-Z_][a-zA-Z0-9_]{0,62}$ && $target != "$live" ]] || fail 'Restoration into the configured live database is forbidden'
# No --clean/--create in pg_restore: a pre-existing target is never overwritten,
# and archive database metadata cannot reconnect the restore to the live DB.
if ! compose exec -T postgres sh -c 'export PGPASSWORD="$POSTGRES_PASSWORD"; exec createdb --username="$POSTGRES_USER" --maintenance-db=postgres --template=template0 --no-password -- "$1"' sh "$target" \
    >"$transaction/create-output" 2>"$transaction/create-error"; then
  fail 'Could not create a new isolated database; existing databases are preserved'
fi
created=1
if age --decrypt --identity "$identity" "$archive" 2>"$transaction/decryption-error" | \
    compose exec -T postgres sh -c 'export PGPASSWORD="$POSTGRES_PASSWORD"; exec pg_restore --username="$POSTGRES_USER" --dbname="$1" --exit-on-error --single-transaction --no-password' sh "$target" \
    >"$transaction/restore-output" 2>"$transaction/restore-error"; then
  :
else
  statuses=("${PIPESTATUS[@]}")
  (( statuses[0] == 0 )) || fail 'Archive decryption failed; isolated recovery failed'
  fail 'Database restore failed; isolated recovery failed'
fi
created=0
echo 'Encrypted archive restored into the new isolated database'
