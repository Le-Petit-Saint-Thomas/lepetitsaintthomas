#!/usr/bin/env bash
# Task 9 installs a trusted copy as /usr/local/sbin/lpst-apply-config, root:root
# 0755. Never replace that privileged executable from user-supplied staging.
set -euo pipefail
umask 077

fail() { echo "$1" >&2; exit 2; }
[[ $EUID == 0 ]] || fail 'Configuration installation requires the root-owned sudo helper'
lock_held=0
if [[ ${1:-} == --lock-held ]]; then lock_held=1; shift; fi
[[ $# == 1 ]] || fail 'Usage: lpst-apply-config [--lock-held] <unique-staging-directory>'
root=$(realpath -e -- "${LPST_ROOT:-/opt/lpst}")
export LPST_ROOT=$root
staging=$1
[[ $staging == "$root"/staging/config.* && $(dirname -- "$staging") == "$root/staging" && ! -L $staging && -d $staging ]] || fail 'Stage must be a unique config.* directory directly under runtime staging'
[[ $(realpath -e -- "$staging") == "$staging" ]] || fail 'Stage path must be canonical without symlinks'
[[ ! -L $root/deploy.lock && ! -L $root/scripts ]] || fail 'Unsafe runtime paths'
caddy_config=${LPST_CADDY_CONFIG:-/etc/caddy/Caddyfile}
history=${LPST_CONFIG_HISTORY:-/var/lib/lpst/config-history}
[[ $caddy_config == /* && $history == /* && ! -L $caddy_config && ! -L $history ]] || fail 'Unsafe configuration destinations'
[[ $(realpath -e -- "$(dirname -- "$caddy_config")") == "$(dirname -- "$caddy_config")" ]] || fail 'Caddy directory must be canonical'
unset BACKEND_IMAGE RESTAURANT_IMAGE ADMIN_IMAGE HOUSING_IMAGE MERCURIAL_IMAGE
unset COMPOSE_FILE COMPOSE_PROJECT_NAME COMPOSE_PROFILES COMPOSE_ENV_FILES

if (( lock_held )); then
  # Only a root caller retaining the actual runtime descriptor can use this.
  # Reentrant flock on its inherited open-file description retains one lock.
  [[ -e /proc/self/fd/9 && $(stat -Lc '%d:%i' /proc/self/fd/9) == "$(stat -Lc '%d:%i' "$root/deploy.lock")" ]] || fail 'Missing inherited runtime lock descriptor'
else
  exec 9>"$root/deploy.lock"
fi
flock -x 9
install -d -m 0700 -o root -g root -- "$history"
[[ $(realpath -e -- "$history") == "$history" ]] || fail 'History directory must be canonical'
transaction=$(mktemp -d "$history/config.XXXXXXXX")
mkdir "$transaction/candidate" "$transaction/previous"
mutating=0; keep_history=0; caddy_changed=0; validation_directory=
files=(compose.yaml Caddyfile scripts/deploy-service.sh scripts/apply-config.sh scripts/check-service.sh scripts/backup-db.sh scripts/restore-db.sh scripts/check-mercurial-env.py)

atomic_copy() {
  local source=$1 destination=$2 mode=${3:-preserve} temporary
  [[ ! -L $destination ]] || return 1
  temporary=$(mktemp "${destination}.XXXXXXXX") || return 1
  if [[ $mode == preserve ]]; then
    cp -p -- "$source" "$temporary" || { rm -f -- "$temporary"; return 1; }
  else
    install -m "$mode" -o root -g root -- "$source" "$temporary" || { rm -f -- "$temporary"; return 1; }
  fi
  mv -f -- "$temporary" "$destination" || { rm -f -- "$temporary"; return 1; }
}
restore_file() {
  if [[ -f $1 ]]; then atomic_copy "$1" "$2"; else rm -f -- "$2"; fi
}
finish() {
  result=$?
  trap - EXIT INT TERM HUP
  if (( mutating )); then
    set +e
    recovery_failed=0
    for relative in "${files[@]}"; do
      restore_file "$transaction/previous/$relative" "$root/$relative" || recovery_failed=1
    done
    restore_file "$transaction/previous/host-Caddyfile" "$caddy_config" || recovery_failed=1
    if (( caddy_changed )) && [[ -f $transaction/previous/host-Caddyfile ]]; then
      systemctl reload caddy || recovery_failed=1
    fi
    (( recovery_failed == 0 )) || echo 'Configuration rollback failed; operator attention required' >&2
    (( result != 0 )) || result=1
  fi
  [[ -z $validation_directory ]] || rm -rf -- "$validation_directory"
  (( keep_history )) || rm -rf -- "$transaction"
  exit "$result"
}
trap finish EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
trap 'exit 129' HUP

# Snapshot untrusted staging without dereferencing links. Validate the private
# copy, then install that exact copy to avoid validation/installation races.
cp -a -- "$staging/." "$transaction/candidate/"
while IFS= read -r -d '' entry; do
  relative=${entry#"$transaction/candidate/"}
  if [[ -d $entry && ! -L $entry && $relative == scripts ]]; then continue; fi
  [[ -f $entry && ! -L $entry && $(stat -c %s -- "$entry") -le 1048576 ]] || fail 'Staging contains a link, special file or oversized file'
  case "$relative" in
    compose.yaml|Caddyfile|image-refs.env|scripts/deploy-service.sh|scripts/apply-config.sh|scripts/check-service.sh|scripts/backup-db.sh|scripts/restore-db.sh|scripts/check-mercurial-env.py) ;;
    *) fail 'Unexpected staging content' ;;
  esac
done < <(find "$transaction/candidate" -mindepth 1 -print0)
for relative in "${files[@]}"; do
  [[ -f $transaction/candidate/$relative ]] || fail 'Staging is missing a required configuration file'
done

if [[ -e $root/image-refs.env ]]; then
  [[ ! -e $transaction/candidate/image-refs.env ]] || fail 'Bootstrap refs cannot overwrite an installed stack'
  refs_file=$root/image-refs.env
else
  refs_file=$transaction/candidate/image-refs.env
  files+=(image-refs.env)
fi
[[ -f $refs_file && ! -L $refs_file ]] || fail 'Missing regular image references'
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
done < "$refs_file"
for key in BACKEND_IMAGE RESTAURANT_IMAGE ADMIN_IMAGE HOUSING_IMAGE; do
  [[ -v refs[$key] ]] || fail 'All four original image references are required'
done
[[ ${#refs[@]} == 4 || ${#refs[@]} == 5 ]] || fail 'Expected four original references and optional Mercurial reference'
for name in deploy-service.sh apply-config.sh check-service.sh backup-db.sh restore-db.sh; do bash -n "$transaction/candidate/scripts/$name"; done
if ! python3 - "$transaction/candidate/scripts/check-mercurial-env.py" <<'LPST_VALIDATOR_SYNTAX'
import ast,sys
from pathlib import Path
try:
    ast.parse(Path(sys.argv[1]).read_text(encoding='utf-8'))
except (OSError, UnicodeError, SyntaxError):
    sys.exit(1)
LPST_VALIDATOR_SYNTAX
then fail 'Mercurial environment validator syntax is invalid'; fi
docker compose -p lpst -f "$transaction/candidate/compose.yaml" --project-directory "$root" --env-file "$refs_file" config --quiet

# Caddy validation provisions modules (including log writers). Adapt as the
# unprivileged service user, inspect the resulting JSON before provisioning, and
# pass the exact private snapshot over stdin. No access to root-private staging
# or a caller's shell/environment substitutions is needed.
allowed_import='^[[:space:]]*import[[:space:]]+security_headers[[:space:]]*(#.*)?$'
while IFS= read -r line || [[ -n $line ]]; do
  [[ $line =~ ^[[:space:]]*# ]] && continue
  [[ $line != *'{$'* ]] || fail 'Caddy environment substitution is not supported by the installer'
  if [[ $line =~ (^|[^[:alnum:]_])import([^[:alnum:]_]|$) && ! $line =~ $allowed_import ]]; then
    fail 'Only the inline security_headers Caddy snippet may be imported'
  fi
done < "$transaction/candidate/Caddyfile"
caddy_uid=$(id -u caddy) || fail 'Missing Caddy service user'
(( caddy_uid != 0 )) || fail 'Caddy service user must be unprivileged'
caddy_cli=$(command -v caddy) || fail 'Missing Caddy executable'
validation_directory=$(mktemp -d)
chown caddy: -- "$validation_directory"
caddy_as_user() {
  runuser -u caddy -- env HOME="$validation_directory" XDG_CONFIG_HOME="$validation_directory/config" \
    XDG_DATA_HOME="$validation_directory/data" "$caddy_cli" "$@"
}
if ! caddy_as_user adapt --adapter caddyfile --config - < "$transaction/candidate/Caddyfile" \
    > "$transaction/caddy.json" 2> "$transaction/caddy-validation.log"; then
  fail 'Caddy adaptation failed; installed configuration is unchanged'
fi
# Standard Caddy file/network writers and explicit storage can cause writes or
# connections outside this transaction. This runtime uses console logging and
# daemon-managed TLS storage, with neither configured in the staged document.
if grep -Eq '"output"[[:space:]]*:[[:space:]]*"(file|net)"|"storage"[[:space:]]*:' "$transaction/caddy.json"; then
  fail 'Custom Caddy log outputs/storage are not supported by the installer'
fi
if ! caddy_as_user validate --config - < "$transaction/caddy.json" \
    >> "$transaction/caddy-validation.log" 2>&1; then
  fail 'Caddy validation failed; installed configuration is unchanged'
fi

# Validate every destination before writing any of them. Secrets/data are never
# part of this transaction, and installed scripts are never executed as root.
mkdir -p "$transaction/previous/scripts"
for relative in "${files[@]}"; do
  [[ ! -L $root/$relative ]] || fail 'Installed configuration must not contain symlinks'
  if [[ -e $root/$relative ]]; then
    [[ -f $root/$relative ]] || fail 'Installed configuration must be regular files'
    cp -p -- "$root/$relative" "$transaction/previous/$relative"
  fi
done
if [[ -f $caddy_config ]]; then cp -p -- "$caddy_config" "$transaction/previous/host-Caddyfile"; fi
cmp -s -- "$transaction/candidate/Caddyfile" "$caddy_config" || caddy_changed=1
mutating=1; keep_history=1
for relative in "${files[@]}"; do
  mode=0644
  [[ $relative != scripts/* ]] || mode=0755
  [[ $relative != image-refs.env ]] || mode=0600
  atomic_copy "$transaction/candidate/$relative" "$root/$relative" "$mode"
done
if [[ $refs_file != "$root/image-refs.env" ]]; then chown --reference="$root" "$root/image-refs.env"; fi
atomic_copy "$transaction/candidate/Caddyfile" "$caddy_config" 0644
(( caddy_changed == 0 )) || systemctl reload caddy
mutating=0
echo "Configuration installed; previous files retained in $transaction"
