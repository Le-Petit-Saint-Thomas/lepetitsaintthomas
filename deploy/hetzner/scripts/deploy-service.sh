#!/usr/bin/env bash
set -euo pipefail
umask 077

fail() { echo "$1" >&2; exit 2; }
[[ $# == 2 ]] || fail 'Usage: deploy-service.sh <service> <repository@sha256:digest>'
service=$1
case "$service" in
  backend) repository=lepetitsaintthomas/backend; image_key=BACKEND_IMAGE ;;
  restaurant) repository=lepetitsaintthomas/web-restaurant; image_key=RESTAURANT_IMAGE ;;
  admin) repository=lepetitsaintthomas/web-admin; image_key=ADMIN_IMAGE ;;
  housing) repository=lepetitsaintthomas/web-housing; image_key=HOUSING_IMAGE ;;
  *) fail 'Unknown service' ;;
esac
[[ $2 == "$repository"@sha256:* && ${2#*@sha256:} =~ ^[0-9a-f]{64}$ ]] || fail 'Image must be the service repository and a sha256 digest'
candidate=$2
root=$(realpath -e -- "${LPST_ROOT:-/opt/lpst}")
export LPST_ROOT=$root
[[ -d $root/state && -f $root/compose.yaml && ! -L $root/deploy.lock ]] || fail 'Runtime is not installed safely'
# Compose shell variables take precedence over --env-file. Saved refs are authoritative.
unset BACKEND_IMAGE RESTAURANT_IMAGE ADMIN_IMAGE HOUSING_IMAGE
unset COMPOSE_FILE COMPOSE_PROJECT_NAME COMPOSE_PROFILES COMPOSE_ENV_FILES

exec 9>"$root/deploy.lock"
flock -x 9
[[ -f $root/image-refs.env && ! -L $root/image-refs.env ]] || fail 'Missing regular image-refs.env'
declare -A refs=()
while IFS= read -r line || [[ -n $line ]]; do
  [[ -z $line || $line == \#* ]] && continue
  key=${line%%=*}; value=${line#*=}
  case "$key" in
    BACKEND_IMAGE) expected=lepetitsaintthomas/backend ;;
    RESTAURANT_IMAGE) expected=lepetitsaintthomas/web-restaurant ;;
    ADMIN_IMAGE) expected=lepetitsaintthomas/web-admin ;;
    HOUSING_IMAGE) expected=lepetitsaintthomas/web-housing ;;
    *) fail 'Unknown image state key' ;;
  esac
  [[ ! -v refs[$key] && $value == "$expected"@sha256:* && ${value#*@sha256:} =~ ^[0-9a-f]{64}$ ]] || fail 'Invalid or duplicate image state'
  refs[$key]=$value
done < "$root/image-refs.env"
[[ ${#refs[@]} == 4 ]] || fail 'All four image references are required'

transaction=$(mktemp -d "$root/state/deploy.XXXXXXXX")
cp -- "$root/image-refs.env" "$transaction/previous.env"
rollout_pending=0
compose() { docker compose -p lpst -f "$root/compose.yaml" --project-directory "$root" --env-file "$1" "${@:2}"; }
finish() {
  result=$?
  trap - EXIT INT TERM HUP
  if (( rollout_pending )); then
    # Restore saved state even if Docker or recovery health subsequently fails.
    set +e
    cp -- "$transaction/previous.env" "$transaction/restore.env" && mv -f -- "$transaction/restore.env" "$root/image-refs.env"
    restored=$?
    if (( restored != 0 )) || ! compose "$root/image-refs.env" up -d --no-deps --no-build --pull never "$service" || ! bash "$root/scripts/check-service.sh" "$service"; then
      echo "$service rollback failed; operator attention required" >&2
    else
      echo "$service previous image restored" >&2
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

refs[$image_key]=$candidate
for key in BACKEND_IMAGE RESTAURANT_IMAGE ADMIN_IMAGE HOUSING_IMAGE; do
  printf '%s=%s\n' "$key" "${refs[$key]}"
done > "$transaction/candidate.env"
compose "$transaction/candidate.env" config --quiet
# Pull before committing state. A registry failure must leave the running image intact.
compose "$transaction/candidate.env" pull "$service"
# A fresh completed/uploaded backup is mandatory immediately before a backend
# image can run migrations. Share FD 9 instead of opening a nested lock.
if [[ $service == backend ]]; then bash "$root/scripts/backup-db.sh" --lock-held; fi
rollout_pending=1
mv -f -- "$transaction/candidate.env" "$root/image-refs.env"
compose "$root/image-refs.env" up -d --no-deps --no-build --pull never "$service"
bash "$root/scripts/check-service.sh" "$service"
rollout_pending=0
echo "$service deployed and healthy on loopback"
