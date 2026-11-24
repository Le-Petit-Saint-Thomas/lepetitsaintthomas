#!/usr/bin/env bash
set -euo pipefail
umask 077
[[ $EUID == 0 && $# == 3 && $1 == /* && $2 == /* && ( $3 == inactive || $3 == active ) ]] || { echo 'Invalid heartbeat installation' >&2; exit 2; }
stage=$1;input=$2;mode=$3
# Explicit allowlist and ownership checks precede changes to production.
python3 - "$stage" "$input" <<'PY'
import json,sys,re,stat
from pathlib import Path
stage=Path(sys.argv[1]);source=Path(sys.argv[2])
for p in [stage,source]+[stage/n for n in ['push-host-health.sh','check-host.sh','lpst-monitoring-health.service','lpst-monitoring-health.timer']]:
 s=p.lstat()
 if p.is_symlink() or p.resolve()!=p or s.st_uid!=0 or s.st_mode&0o022: raise RuntimeError('unsafe installation input')
 if p!=stage and not stat.S_ISREG(s.st_mode): raise RuntimeError('nonregular installation input')
if source.stat().st_mode&0o077: raise RuntimeError('private input permissions')
url=json.loads(source.read_text()).get('pushUrl','')
if not re.fullmatch(r'https://monitoring\.lepetitsaintthomas\.com/api/push/[A-Za-z0-9_-]{20,128}',url): raise RuntimeError('invalid private push input')
PY
exec 9>/opt/lpst/deploy.lock
flock -w 30 9 || { echo 'Heartbeat installation lock unavailable' >&2; exit 1; }
install -d -m 0755 /usr/local/lib/lpst-monitoring
install -d -m 0700 /etc/lpst-monitoring
install -m 0755 -o root -g root "$stage/push-host-health.sh" /usr/local/lib/lpst-monitoring/push-host-health.sh
install -m 0755 -o root -g root "$stage/check-host.sh" /usr/local/lib/lpst-monitoring/check-host.sh
for unit in lpst-monitoring-health.service lpst-monitoring-health.timer; do install -m 0644 -o root -g root "$stage/$unit" "/etc/systemd/system/$unit"; done
# Safe characters were checked above; no private values are interpolated into shell code.
python3 - "$input" <<'PY'
import json,os,sys,tempfile
from pathlib import Path
url=json.loads(Path(sys.argv[1]).read_text())['pushUrl']
fd,temp=tempfile.mkstemp(prefix='.health.',dir='/etc/lpst-monitoring')
with os.fdopen(fd,'w') as f: f.write('LPST_MONITORING_PUSH_URL='+url+'\n')
os.chmod(temp,0o600);os.replace(temp,'/etc/lpst-monitoring/health.env')
PY
systemctl daemon-reload
if [[ $mode == active ]]; then
  systemctl start lpst-monitoring-health.service
  systemctl enable --now lpst-monitoring-health.timer
else
  systemctl disable --now lpst-monitoring-health.timer
fi
echo 'Heartbeat installation complete'
