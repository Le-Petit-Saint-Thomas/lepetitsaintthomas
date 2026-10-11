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
  mercurial) repository=lepetitsaintthomas/mercurial; image_key=MERCURIAL_IMAGE ;;
  *) fail 'Unknown service' ;;
esac
[[ $2 == "$repository"@sha256:* && ${2#*@sha256:} =~ ^[0-9a-f]{64}$ ]] || fail 'Image must be the service repository and a sha256 digest'
candidate=$2
root=$(realpath -e -- "${LPST_ROOT:-/opt/lpst}")
export LPST_ROOT=$root
[[ -d $root/state && -f $root/compose.yaml && ! -L $root/deploy.lock ]] || fail 'Runtime is not installed safely'
# Compose shell variables take precedence over --env-file. Saved refs are authoritative.
unset BACKEND_IMAGE RESTAURANT_IMAGE ADMIN_IMAGE HOUSING_IMAGE MERCURIAL_IMAGE
unset COMPOSE_FILE COMPOSE_PROJECT_NAME COMPOSE_PROFILES COMPOSE_ENV_FILES

exec 9>"$root/deploy.lock"
flock -x 9
if [[ $service == mercurial && -d ${LPST_CODEX_ROOT:-/opt/lpst-codex}/control ]]; then
  protected=${LPST_CODEX_ROOT:-/opt/lpst-codex}
  [[ ! -L $protected/control && ! -L $protected/control/import.lock ]] || fail 'Unsafe Codex deployment lock'
  # Holding the deployment lock cannot block the active job's cleanup: it owns
  # only import.lock. Drain it first, then keep new work out of this rollout.
  systemctl stop lpst-mercurial-mailboxes.service
  exec 8>"$protected/control/import.lock"
  flock --timeout 120 -x 8
  [[ ! -e $protected/control/drain-required && ! -L $protected/control/drain-required ]] || fail 'Unverified Codex worker drain'
  [[ -f $protected/runtime/verify-mercurial-codex-idle.sh && ! -L $protected/runtime/verify-mercurial-codex-idle.sh ]] || fail 'Codex drain verifier missing'
  python3 - "$protected/runtime/verify-mercurial-codex-idle.sh" <<'PYVERIFY'
import stat,sys
from pathlib import Path
p=Path(sys.argv[1])
for target in [p,*p.parents]:
    st=target.lstat()
    if stat.S_ISLNK(st.st_mode) or st.st_uid!=0 or st.st_mode&0o022: sys.exit('Unsafe Codex drain verifier')
PYVERIFY
  LPST_CODEX_ROOT=$protected bash "$protected/runtime/verify-mercurial-codex-idle.sh"
fi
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
    MERCURIAL_IMAGE) expected=lepetitsaintthomas/mercurial ;;
    *) fail 'Unknown image state key' ;;
  esac
  [[ ! -v refs[$key] && $value == "$expected"@sha256:* && ${value#*@sha256:} =~ ^[0-9a-f]{64}$ ]] || fail 'Invalid or duplicate image state'
  refs[$key]=$value
done < "$root/image-refs.env"
for key in BACKEND_IMAGE RESTAURANT_IMAGE ADMIN_IMAGE HOUSING_IMAGE; do
  [[ -v refs[$key] ]] || fail 'All four original image references are required'
done
[[ ${#refs[@]} == 4 || ${#refs[@]} == 5 ]] || fail 'Expected four original references and optional Mercurial reference'

first_mercurial=0
if [[ $service == mercurial ]]; then
  [[ -f $root/env/mercurial.env && ! -L $root/env/mercurial.env ]] || fail 'Mercurial environment is not installed'
  [[ $(stat -c %a -- "$root/env/mercurial.env") == 600 ]] || fail 'Mercurial environment must have mode 0600'
  python3 "$root/scripts/check-mercurial-env.py" "$root/env/mercurial.env"
  [[ -v refs[MERCURIAL_IMAGE] ]] || first_mercurial=1
  meminfo=${LPST_MEMINFO:-/proc/meminfo}
  available=$(awk '$1 == "MemAvailable:" { print $2 }' "$meminfo") || fail 'Unable to read host memory capacity'
  [[ $available =~ ^[0-9]+$ ]] || fail 'Unable to read host memory capacity'
  reserve_kib=262144
  (( first_mercurial == 0 )) || reserve_kib=$((reserve_kib + 2097152))
  (( available >= reserve_kib )) || fail 'Insufficient available host memory for Mercurial; measure capacity before deployment'
fi

transaction=$(mktemp -d "$root/state/deploy.XXXXXXXX")
cp -- "$root/image-refs.env" "$transaction/previous.env"
rollout_pending=0
compose() {
  profile=()
  [[ $service != mercurial ]] || profile=(--profile mercurial)
  docker compose -p lpst -f "$root/compose.yaml" --project-directory "$root" --env-file "$1" "${profile[@]}" "${@:2}"
}
finish() {
  result=$?
  trap - EXIT INT TERM HUP
  if (( rollout_pending )); then
    # Restore saved state even if Docker or recovery health subsequently fails.
    set +e
    cp -- "$transaction/previous.env" "$transaction/restore.env" && mv -f -- "$transaction/restore.env" "$root/image-refs.env"
    restored=$?
    if (( first_mercurial )); then
      # There is no previous Mercurial image. Never attempt the fallback image
      # or recreate any original service: remove only this failed container.
      if (( restored != 0 )) || ! compose "$root/image-refs.env" rm -s -f mercurial; then
        echo 'Mercurial first rollout recovery failed; operator attention required' >&2
      else
        echo 'Mercurial failed first container removed; original image state restored' >&2
      fi
    elif (( restored != 0 )) || ! compose "$root/image-refs.env" up -d --no-deps --no-build --pull never "$service" || ! bash "$root/scripts/check-service.sh" "$service"; then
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
for key in BACKEND_IMAGE RESTAURANT_IMAGE ADMIN_IMAGE HOUSING_IMAGE MERCURIAL_IMAGE; do
  [[ -v refs[$key] ]] || continue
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
