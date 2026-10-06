#!/usr/bin/env bash
# Operator installation only. Enabling the controller is a separate qualified step.
set -euo pipefail
[[ $(id -u) == 0 && $(uname -s) == Linux ]] || { echo 'Linux root is required' >&2; exit 2; }
[[ $# == 1 ]] || { echo 'Usage: install.sh PRIVATE_CONFIG_FILE' >&2; exit 2; }
source_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
exec 9>/run/lock/lpst-runners-install.lock
flock -w 60 9

# Check root-owned reviewed code and private configuration before any installation.
python3 -B - "$source_dir" "$1" <<'LPST_VALIDATE'
import os,stat,sys
from pathlib import Path
root=Path(sys.argv[1])
if root.resolve(strict=True)!=root:
    raise SystemExit('Installer source directory cannot contain symlinks')
for index,directory in enumerate([root,*root.parents]):
    info=directory.lstat()
    unsafe_write=info.st_mode & 0o022 and (index==0 or not info.st_mode & stat.S_ISVTX)
    if not stat.S_ISDIR(info.st_mode) or info.st_uid!=0 or unsafe_write:
        raise SystemExit('Installer directory ancestry must be root-owned and not replaceable')
for name in ['install.sh','config.py','api.py','controller.py','worker.py','runner-lock.json','lpst-runner-controller.service']:
    path=root/name
    info=path.lstat()
    if path.resolve()!=path or not stat.S_ISREG(info.st_mode) or info.st_uid!=0 or info.st_mode & 0o022:
        raise SystemExit('Installer sources must be regular, root-owned and not writable by others')
sys.path.insert(0,str(root))
from config import load_config,read_private
config=load_config(sys.argv[2])
for key in ['githubTokenFile','hcloudTokenFile']:
    token=read_private(config[key])
    if len(token)<20 or len(token)>512 or any(ch.isspace() for ch in token):
        raise SystemExit('Invalid private token format')
for path in ['/usr/local/lib/lpst-runners','/etc/lpst-runners','/var/lib/lpst-runners','/etc/systemd/system/lpst-runner-controller.service']:
    p=Path(path)
    if p.is_symlink() or p.resolve()!=p:
        raise SystemExit('Unsafe installer destination')
LPST_VALIDATE

account=lpst-runner-controller
if ! id "$account" >/dev/null 2>&1; then
  useradd --system --user-group --home-dir /var/lib/lpst-runners --shell /usr/sbin/nologin "$account"
fi
[[ $(id -u "$account") != 0 && $(id -Gn "$account") == "$account" ]] || { echo 'Unexpected controller account privileges' >&2; exit 2; }
[[ $(getent passwd "$account" | cut -d: -f7) == /usr/sbin/nologin ]] || { echo 'Controller account must not allow login' >&2; exit 2; }
install -d -o root -g root -m 0755 /usr/local/lib/lpst-runners
install -d -o root -g "$account" -m 0750 /etc/lpst-runners
if [[ ! -d /var/lib/lpst-runners ]]; then
  install -d -o "$account" -g "$account" -m 0700 /var/lib/lpst-runners
fi
[[ $(stat -c %U /var/lib/lpst-runners) == "$account" && $(stat -c %a /var/lib/lpst-runners) == 700 ]] || { echo 'Unexpected private state ownership/mode' >&2; exit 2; }
for name in config.py api.py controller.py worker.py runner-lock.json; do
  [[ ! -L /usr/local/lib/lpst-runners/$name ]] || exit 2
  install -o root -g root -m 0644 "$source_dir/$name" "/usr/local/lib/lpst-runners/$name"
done

python3 -B - "$source_dir" "$1" <<'LPST_CONFIG'
import json,os,pwd,sys,tempfile
from pathlib import Path
sys.path.insert(0,sys.argv[1])
from config import load_config,read_private
config=load_config(sys.argv[2]); user=pwd.getpwnam('lpst-runner-controller'); root=Path('/etc/lpst-runners')
def publish(name,text):
    target=root/name
    if target.is_symlink(): raise SystemExit('Unsafe credential destination')
    fd,tmp=tempfile.mkstemp(dir=root)
    try:
        os.fchown(fd,user.pw_uid,user.pw_gid); os.fchmod(fd,0o400)
        with os.fdopen(fd,'w') as out:
            out.write(text);out.flush();os.fsync(out.fileno())
        os.replace(tmp,target)
    finally:
        if os.path.exists(tmp): os.unlink(tmp)
for key,name in [('githubTokenFile','github-token'),('hcloudTokenFile','hcloud-token')]:
    publish(name,read_private(config[key]));config[key]=str(root/name)
config['stateDirectory']='/var/lib/lpst-runners'
publish('config.json',json.dumps(config))
LPST_CONFIG
install -o root -g root -m 0644 "$source_dir/lpst-runner-controller.service" /etc/systemd/system/lpst-runner-controller.service
systemd-analyze verify /etc/systemd/system/lpst-runner-controller.service
systemctl daemon-reload
echo 'Controller installed; preflight and explicit activation are required.'
