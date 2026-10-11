#!/usr/bin/env bash
set -euo pipefail

# Read-only diagnostics run over verified SSH, including during rehearsal.
root=${LPST_ROOT:-/opt/lpst}
failed=0
problem() { echo "$1" >&2; failed=1; }
marker=$root/state/last-backup-success
now=$(date -u +%s)
if [[ ! -f $marker || -L $marker || ! -r $marker ]]; then
  problem 'Missing readable backup success marker'
else
  timestamp=$(cat -- "$marker")
  if [[ ! $timestamp =~ ^[1-9][0-9]{9}$ ]]; then
    problem 'Malformed backup success marker'
  elif (( timestamp > now )); then
    problem 'Backup success marker is in the future'
  else
    age=$((now - timestamp))
    echo "Last successful backup age: $age seconds (maximum 5400)"
    (( age <= 5400 )) || problem 'Backup is older than 90 minutes'
  fi
fi

usage=$(df --output=pcent "$root" | tail -n 1 | tr -d ' %') || usage=
if [[ ! $usage =~ ^[0-9]{1,3}$ ]]; then
  problem 'Unable to measure runtime filesystem usage'
else
  echo "Runtime filesystem usage: $usage% (must be below 85%)"
  (( usage < 85 )) || problem 'Runtime filesystem usage is at least 85%'
fi

echo 'Host memory and swap (MiB):'
free -m || problem 'Unable to read host memory and swap'
# Linux exposes the host-wide OOM kill count since boot without journal sudo.
if [[ -r /proc/vmstat ]]; then
  awk '$1 == "oom_kill" { print "Host OOM kills since boot: " $2 }' /proc/vmstat
fi
for service in backend restaurant admin housing; do
  if LPST_HEALTH_TIMEOUT_SECONDS=10 bash "$root/scripts/check-service.sh" "$service"; then
    echo "$service: healthy on target loopback"
  else
    problem "$service: unavailable on target loopback"
  fi
done
if [[ -f $root/image-refs.env ]] && grep -q '^MERCURIAL_IMAGE=' "$root/image-refs.env"; then
  if LPST_HEALTH_TIMEOUT_SECONDS=10 bash "$root/scripts/check-service.sh" mercurial; then
    echo 'mercurial: healthy on target loopback with anonymous access denied'
  else
    problem 'mercurial: unavailable or authentication boundary failed'
  fi
fi
codex_status=${LPST_CODEX_ROOT:-/opt/lpst-codex}/status
if [[ -f $codex_status/schedule-enabled ]] && [[ $(cat "$codex_status/schedule-enabled") == true ]]; then
  if python3 - "$codex_status/last-run.json" "$now" <<'PY'
import json,sys
from pathlib import Path
try:
    p=Path(sys.argv[1]);assert not p.is_symlink() and p.stat().st_size<=200
    receipt=json.loads(p.read_text());assert set(receipt)=={'completedAt','exitCode'}
    assert type(receipt['completedAt']) is int and type(receipt['exitCode']) is int
    assert 0<=int(sys.argv[2])-receipt['completedAt']<=90000
    assert receipt['exitCode']==0
except (OSError,ValueError,KeyError,AssertionError,TypeError):sys.exit(1)
PY
  then echo 'Mercurial Codex daily job: healthy'
  else problem 'Mercurial Codex daily job failed, suspended or stale; inspect the source issues and server login'
  fi
fi
# /health is liveness only. This public, single-day read reaches Prisma and
# PostgreSQL through the backend's configured connection. Discard its body and
# reject redirects: a reachable login/error page is not database readiness.
database_url='http://127.0.0.1:4000/blocked-dates?from=2000-01-01&to=2000-01-01'
database_status=$(curl --silent --output /dev/null --write-out '%{http_code}' \
  --connect-timeout 5 --max-time 10 "$database_url") || database_status=000
if [[ $database_status == 200 ]]; then
  echo 'Application database read: healthy'
else
  problem "Application database read failed (HTTP $database_status)"
fi
exit "$failed"
