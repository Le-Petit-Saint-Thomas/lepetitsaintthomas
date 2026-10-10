#!/usr/bin/env bash
# Fixed root entrypoint; the worker receives business credentials, never Codex auth.
set -euo pipefail
umask 077
fail() { echo "$1" >&2; exit 2; }
[[ $EUID == 0 && $# == 0 ]] || fail 'Trusted root Codex worker launcher required'
root=${LPST_ROOT:-/opt/lpst}
protected=${LPST_CODEX_ROOT:-/opt/lpst-codex}
safe_path() {
  local current=$1 mode
  [[ $current == /* && -e $current && $(realpath -e -- "$current") == "$current" ]] || fail 'Unsafe protected worker path'
  while :; do
    [[ ! -L $current && $(stat -c %u -- "$current") == 0 ]] || fail 'Unsafe protected worker owner'
    mode=$(stat -c %a -- "$current"); (( (8#$mode & 0022) == 0 )) || fail 'Unsafe protected worker ancestor'
    [[ $current != / ]] || break
    current=$(dirname -- "$current")
  done
}
safe_path "$protected/runtime/config.json"
safe_path "$protected/runtime/compose.yaml"
safe_path "$protected/runtime/verify-mercurial-codex-idle.sh"
safe_path "$protected/control"
[[ ! -L $protected/control/import.lock ]] || fail 'Unsafe worker lock'
exec 8>"$protected/control/import.lock"
flock --timeout 120 -x 8
"$protected/runtime/verify-mercurial-codex-idle.sh"
# Only literal approved image references enter Compose; never source shell data.
metadata=$(python3 - "$protected/runtime/config.json" "$root/image-refs.env" <<'PY'
import json,re,sys
from pathlib import Path
try:
    bindings=json.loads(Path(sys.argv[1]).read_text())['bindings']
    assert len(bindings)==2
    assert len({b['ownerUserId'] for b in bindings})==len({b['establishmentId'] for b in bindings})==1
    owner=bindings[0]['ownerUserId'];tenant=bindings[0]['establishmentId']
    assert all(isinstance(v,str) and re.fullmatch(r'[^\x00-\x1f]{1,200}',v) for v in (owner,tenant))
    repositories={'BACKEND_IMAGE':'backend','RESTAURANT_IMAGE':'web-restaurant','ADMIN_IMAGE':'web-admin','HOUSING_IMAGE':'web-housing','MERCURIAL_IMAGE':'mercurial'}
    refs={}
    for line in Path(sys.argv[2]).read_text().splitlines():
        if not line or line.startswith('#'):continue
        key,value=line.split('=',1)
        assert key in repositories and key not in refs
        assert re.fullmatch('lepetitsaintthomas/'+repositories[key]+r'@sha256:[a-f0-9]{64}',value)
        refs[key]=value
    print(owner);print(tenant);print(refs['MERCURIAL_IMAGE'])
except (OSError,ValueError,KeyError,AssertionError,TypeError):
    print('Invalid installed worker configuration',file=sys.stderr);sys.exit(2)
PY
) || fail 'Invalid installed worker configuration'
mapfile -t values <<< "$metadata"
export LPST_ROOT=$root LPST_CODEX_ROOT=$protected MERCURIAL_IMAGE=${values[2]}
unset COMPOSE_FILE COMPOSE_PROJECT_NAME COMPOSE_PROFILES COMPOSE_ENV_FILES
job=
active=false
completed=false
cleanup() {
  local result=$?
  trap - EXIT INT TERM HUP
  if [[ -n $job ]]; then
    # Compose is only a client: kill its whole group before attesting Docker.
    kill -TERM -- "-$job" 2>/dev/null || true
    for ((waits=0; waits<20; waits++)); do
      kill -0 -- "-$job" 2>/dev/null || break
      sleep .1
    done
    kill -KILL -- "-$job" 2>/dev/null || true
    wait "$job" 2>/dev/null || true
  fi
  if [[ $active == true ]]; then
    stopped=false
    docker stop --time 180 lpst-mercurial-codex-daily >/dev/null 2>&1 && stopped=true
    verification=--require-stopped
    [[ $completed != true && $stopped != true ]] || verification=--completed
    if "$protected/runtime/verify-mercurial-codex-idle.sh" "$verification"; then
      rm -f -- "$protected/control/drain-required"
    else
      result=2
    fi
  fi
  marker=$(mktemp "$protected/control/status.XXXXXXXX")
  printf '{"completedAt":%s,"exitCode":%s}\n' "$(date -u +%s)" "$result" > "$marker"
  chmod 0644 "$marker"
  mv -f -- "$marker" "$protected/status/last-run.json"
  exit "$result"
}
trap cleanup EXIT
trap 'exit 143' TERM
trap 'exit 130' INT
trap 'exit 129' HUP
# FD8 stays in the launcher only. The long run holds no deployment lock.
printf 'Worker drain must be verified\n' > "$protected/control/drain-required"
active=true
setsid docker compose -p lpst -f "$protected/runtime/compose.yaml" --project-directory "$root" --env-file "$root/image-refs.env" --profile mercurial-codex \
  run --no-deps --rm --pull never --name lpst-mercurial-codex-daily mercurial-codex-worker \
  daily --user "${values[0]}" --establishment "${values[1]}" --downloads 50 --attempts 6 --seconds 7200 8>&- </dev/null &
job=$!
set +e
wait "$job"
result=$?
set -e
job=
[[ $result != 0 && $result != 2 && $result != 3 ]] || completed=true
exit "$result"
