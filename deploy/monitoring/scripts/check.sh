#!/usr/bin/env bash
set -euo pipefail
[[ $# == 0 || ( $# == 1 && $1 == --ready ) ]] || { echo 'Invalid health invocation' >&2; exit 2; }
source "$(dirname "$0")/common.sh"
curl -fsS --max-time 10 --output /dev/null http://127.0.0.1:3001/ || fail
if [[ ${1:-} == --ready ]]; then
  python3 - "$root" <<'PY'
import json,sys,hashlib,os,stat,re
from pathlib import Path
root=Path(sys.argv[1]);owner=root/'state/owner-ready.json';proof=root/'state/recovery-verified.json'
for p in [owner,proof]:
 s=p.lstat()
 if not stat.S_ISREG(s.st_mode) or s.st_uid!=0 or s.st_mode&0o022: raise RuntimeError('untrusted readiness')
o=json.loads(owner.read_text());r=json.loads(proof.read_text())
if o.get('ownerReady') is not True or r.get('ownerReady') is not True: raise RuntimeError('owner not verified')
if r.get('installationId')!= (root/'state/installation-id').read_text().strip(): raise RuntimeError('wrong installation')
if r.get('releaseSha256')!=hashlib.sha256((root/'runtime/release-lock.json').read_bytes()).hexdigest(): raise RuntimeError('wrong release')
if r.get('manifestSha256')!=hashlib.sha256((root/'state/managed.json').read_bytes()).hexdigest(): raise RuntimeError('wrong managed configuration')
manifest=json.loads((root/'state/managed.json').read_text())
if not re.fullmatch(r'[a-f0-9]{64}',manifest.get('configurationSha256','')): raise RuntimeError('unverified managed configuration')
runtime=root/'runtime';rows=[]
for p in sorted(runtime.rglob('*')):
 if p.is_symlink(): raise RuntimeError('unsafe runtime')
 if p.is_dir(): continue
 if not p.is_file(): raise RuntimeError('unsafe runtime')
 rows.append(p.relative_to(runtime).as_posix()+'\0'+hashlib.sha256(p.read_bytes()).hexdigest()+'\n')
if r.get('payloadSha256')!=hashlib.sha256(''.join(rows).encode()).hexdigest(): raise RuntimeError('wrong runtime payload')
if not r.get('snapshotSha256') or r.get('integrity')!='ok': raise RuntimeError('recovery not verified')
PY
fi
