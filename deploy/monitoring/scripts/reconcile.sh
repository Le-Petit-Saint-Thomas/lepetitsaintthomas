#!/usr/bin/env bash
set -euo pipefail
[[ $# == 2 && $1 =~ ^[a-f0-9]{64}$ && ( $2 == private || $2 == published ) ]] || { echo 'Invalid reconciliation invocation' >&2; exit 2; }
sha=$1;mode=$2
source "$(dirname "$0")/common.sh"
lock
work=$(mktemp -d "$root/state/reconcile.XXXXXX")
trap 'rm -rf "$work"' EXIT
trap 'exit 1' HUP INT TERM
cat > "$work/bundle.json"
python3 - "$work/bundle.json" "$work/credentials.json" "$root/state/age-recipient" <<'PY'
import json,sys,re,os
from pathlib import Path
bundle=json.loads(Path(sys.argv[1]).read_text());credentials=bundle['credentials']
if not re.fullmatch(r'age1[0-9a-z]{58}',bundle['ageRecipient']): raise RuntimeError('invalid encryption recipient')
Path(sys.argv[2]).write_text(json.dumps(credentials));os.chmod(sys.argv[2],0o600)
Path(sys.argv[3]).write_text(bundle['ageRecipient']+'\n');os.chmod(sys.argv[3],0o600)
PY
payload=$(cd "$(dirname "$0")/.." && pwd)
# Preserve an existing route until authenticated reconciliation and readiness pass.
LPST_MONITORING_LOCK_HELD=1 LPST_MONITORING_DEFER_ROUTE=1 bash "$payload/scripts/deploy.sh" "$payload" "$sha" private > "$root/state/reconcile-deploy.stdout" 2>"$root/state/reconcile-deploy.stderr" || fail
container=$(compose ps -q kuma)
[[ -n $container ]] || fail
compose exec -T -u 0 kuma sh -c 'mkdir -p /app/data/.lpst-client; chmod 700 /app/data/.lpst-client' </dev/null > /dev/null 2>"$root/state/client.stderr" || fail
docker cp "$root/runtime/scripts/configure.mjs" "$container:/app/data/.lpst-client/configure.mjs" > /dev/null 2>>"$root/state/client.stderr" || fail
docker cp "$root/runtime/monitors.json" "$container:/app/data/.lpst-client/monitors.json" > /dev/null 2>>"$root/state/client.stderr" || fail
if ! compose exec -T -u 0 -w /app kuma node /app/data/.lpst-client/configure.mjs --url http://127.0.0.1:3001 --definitions /app/data/.lpst-client/monitors.json --manifest /app/data/.lpst-client/managed.json < "$work/credentials.json" > "$work/result.json" 2>>"$root/state/client.stderr"; then fail; fi
docker cp "$container:/app/data/.lpst-client/managed.json" "$root/state/managed.json" > /dev/null 2>>"$root/state/client.stderr" || fail
chmod 0600 "$root/state/managed.json"
python3 - "$work/result.json" "$root/state/owner-ready.json" <<'PY'
import json,sys,os
from pathlib import Path
r=json.loads(Path(sys.argv[1]).read_text())
if r.get('ownerReady') is not True: raise RuntimeError('owner not authenticated')
Path(sys.argv[2]).write_text(json.dumps({'ownerReady':True})+'\n');os.chmod(sys.argv[2],0o600)
PY
snapshot=$(LPST_MONITORING_LOCK_HELD=1 bash "$root/runtime/scripts/backup.sh" "$root/backups" "$(cat "$root/state/age-recipient")" 2>"$root/state/reconcile-backup.stderr") || fail
LPST_MONITORING_LOCK_HELD=1 bash "$root/runtime/scripts/route.sh" "$mode" > "$root/state/reconcile-route.stdout" 2>"$root/state/reconcile-route.stderr" || fail
python3 - "$work/result.json" "$snapshot" "$root" "$sha" <<'PY'
import json,sys,hashlib
from pathlib import Path
r=json.loads(Path(sys.argv[1]).read_text());root=Path(sys.argv[3]);r['snapshot']=sys.argv[2]
r['snapshotSha256']=hashlib.sha256(Path(sys.argv[2]).read_bytes()).hexdigest();r['installationId']=(root/'state/installation-id').read_text().strip()
r['releaseSha256']=hashlib.sha256((root/'runtime/release-lock.json').read_bytes()).hexdigest();r['manifestSha256']=hashlib.sha256((root/'state/managed.json').read_bytes()).hexdigest()
r['payloadSha256']=sys.argv[4]
print(json.dumps(r))
PY
