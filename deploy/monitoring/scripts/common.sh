#!/usr/bin/env bash
set -euo pipefail
umask 077
root=${LPST_MONITORING_ROOT:-/opt/lpst-monitoring}
fail() { echo 'Monitoring operation failed; private diagnostics retained' >&2; exit 1; }
[[ $root == /* && $root != / && $root != /opt/lpst && ! -L $root ]] || fail
mkdir -p "$root/state" "$root/data" "$root/backups"
for path in "$root" "$root/state" "$root/data" "$root/backups"; do
  [[ ! -L $path && $(realpath "$path") == "$path" ]] || fail
done
compose() { docker compose --project-name lpst-monitoring --project-directory "$root" -f "$root/compose.yaml" "$@"; }
lock() { exec 9>"$root/monitoring.lock"; flock -w 30 9 || fail; }
