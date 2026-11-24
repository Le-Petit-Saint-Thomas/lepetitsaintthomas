#!/usr/bin/env bash
set -euo pipefail
[[ $# == 3 && $1 == /* && $2 =~ ^[0-9a-f]{64}$ && ( $3 == private || $3 == published ) ]] || { echo 'Invalid deployment invocation' >&2; exit 2; }
payload=$1;digest=$2;mode=$3
# This validator is part of the trusted entrypoint, not executed from the payload.
python3 - "$payload" "$digest" <<'PY'
import hashlib,sys,stat
from pathlib import Path
p=Path(sys.argv[1]);rows=[]
if p.is_symlink() or p.resolve()!=p: raise RuntimeError('unsafe payload')
for f in sorted(p.rglob('*')):
 if f.is_symlink(): raise RuntimeError('symlink payload')
 if f.is_dir(): continue
 if not stat.S_ISREG(f.stat().st_mode): raise RuntimeError('nonregular payload')
 name=f.relative_to(p).as_posix()
 if not name or any(c not in 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/._-' for c in name): raise RuntimeError('unsafe name')
 rows.append(name+'\0'+hashlib.sha256(f.read_bytes()).hexdigest()+'\n')
if hashlib.sha256(''.join(rows).encode()).hexdigest()!=sys.argv[2]: raise RuntimeError('payload digest mismatch')
PY
source "$(dirname "$0")/common.sh"
if [[ ${LPST_MONITORING_LOCK_HELD:-0} != 1 ]]; then lock; fi
if [[ -f $root/data/kuma.db ]]; then
  [[ -f $root/state/age-recipient ]] || fail
  LPST_MONITORING_LOCK_HELD=1 bash "$root/runtime/scripts/backup.sh" "$root/backups" "$(cat "$root/state/age-recipient")" > "$root/state/pre-update-snapshot" || fail
fi
stage=$(mktemp -d "$root/state/runtime.XXXXXX")
trap 'rm -rf "$stage"' EXIT
cp -a "$payload/." "$stage/"
if [[ ! -f $root/state/installation-id ]]; then cat /proc/sys/kernel/random/uuid > "$root/state/installation-id"; fi
# Validation/pull occurs before installing the candidate. Failed starts preserve data.
docker compose --project-name lpst-monitoring --project-directory "$root" -f "$stage/compose.yaml" config --quiet > "$root/state/deploy.stdout" 2>"$root/state/deploy.stderr" || fail
docker compose --project-name lpst-monitoring --project-directory "$root" -f "$stage/compose.yaml" pull >> "$root/state/deploy.stdout" 2>>"$root/state/deploy.stderr" || fail
# Preserve old configuration for manual recovery, never automatically downgrade DB.
if [[ -d $root/runtime ]]; then rm -rf "$root/runtime-previous"; mv "$root/runtime" "$root/runtime-previous"; fi
mv "$stage" "$root/runtime"
cp "$root/runtime/compose.yaml" "$root/compose.yaml"
compose up -d --no-deps kuma >> "$root/state/deploy.stdout" 2>>"$root/state/deploy.stderr" || fail
healthy=0
for attempt in $(seq 1 60); do
  if bash "$root/runtime/scripts/check.sh" >/dev/null 2>>"$root/state/deploy.stderr"; then healthy=1; break; fi
  sleep 2
done
[[ $healthy == 1 ]] || fail
if [[ ${LPST_MONITORING_DEFER_ROUTE:-0} != 1 ]]; then
  LPST_MONITORING_LOCK_HELD=1 bash "$root/runtime/scripts/route.sh" "$mode"
fi
