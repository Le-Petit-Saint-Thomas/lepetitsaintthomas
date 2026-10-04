#!/usr/bin/env bash
set -euo pipefail
[[ $# == 2 && $1 == /* && $2 =~ ^age1[0-9a-z]{58}$ ]] || { echo 'Invalid backup invocation' >&2; exit 2; }
source "$(dirname "$0")/common.sh"
# Caller holds the same lock when taking a pre-update snapshot.
if [[ ${LPST_MONITORING_LOCK_HELD:-0} != 1 ]]; then lock; fi
destination=$1; recipient=$2
[[ ! -L $destination && -f $root/data/kuma.db && ! -L $root/data/kuma.db ]] || fail
mkdir -p "$destination"
[[ $(realpath "$destination") == "$destination" ]] || fail
work=$(mktemp -d "$root/state/snapshot.XXXXXX")
partial=$(mktemp "$destination/.snapshot.XXXXXX")
trap 'rm -rf "$work"; rm -f "$partial"' EXIT
trap 'exit 1' HUP INT TERM
mkdir -p "$work/data" "$work/runtime" "$work/state"
# SQLite backup includes committed WAL contents without copying a changing WAL.
python3 - "$root/data/kuma.db" "$work/data/kuma.db" <<'PY'
import sqlite3,sys
source=sqlite3.connect('file:'+sys.argv[1]+'?mode=ro',uri=True,timeout=20)
target=sqlite3.connect(sys.argv[2]);source.backup(target);target.close();source.close()
with sqlite3.connect(sys.argv[2]) as db:
 if db.execute('pragma integrity_check').fetchone()[0]!='ok': raise RuntimeError('snapshot integrity failed')
PY
# Keep auxiliary files; exclude live SQLite/WAL/SHM and never include an identity.
find "$root/data" -mindepth 1 -maxdepth 1 ! -name 'kuma.db' ! -name 'kuma.db-wal' ! -name 'kuma.db-shm' -exec cp -a -- {} "$work/data/" \;
cp -a "$root/runtime/." "$work/runtime/"
cp "$root/compose.yaml" "$work/compose.yaml"
for name in managed.json owner-ready.json installation-id; do
  if [[ -f $root/state/$name && ! -L $root/state/$name ]]; then cp "$root/state/$name" "$work/state/$name"; fi
done
tar -C "$work" -cf - . | age -r "$recipient" > "$partial" 2>"$root/state/backup.stderr" || fail
[[ -s $partial ]] || fail
snapshot="$destination/kuma-$(date -u +%Y%m%dT%H%M%SZ)-$(basename "$partial" | cut -d. -f3).tar.age"
mv -T "$partial" "$snapshot"
printf '%s\n' "$snapshot"
