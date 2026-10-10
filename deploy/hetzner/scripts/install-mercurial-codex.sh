#!/usr/bin/env bash
# Trusted root reconciliation only. Never reachable through the deploy sudo helper.
set -euo pipefail
umask 077
fail() { echo "$1" >&2; exit 2; }
[[ $EUID == 0 && $# == 2 ]] || fail 'Usage as trusted root: install-mercurial-codex.sh <verified-payload> <protected-bindings>'
root=${LPST_ROOT:-/opt/lpst}
units=${LPST_SYSTEMD_DIR:-/etc/systemd/system}
protected=${LPST_CODEX_ROOT:-/opt/lpst-codex}
payload=$1
bindings=$2
safe_path() {
  local current=$1 mode
  [[ $current == /* && -e $current && $(realpath -e -- "$current") == "$current" ]] || fail 'Unsafe Codex path'
  while :; do
    [[ ! -L $current && $(stat -c %u -- "$current") == 0 ]] || fail 'Unsafe Codex path ownership'
    mode=$(stat -c %a -- "$current")
    (( (8#$mode & 0022) == 0 )) || fail 'Unsafe writable Codex ancestor'
    [[ $current != / ]] || break
    current=$(dirname -- "$current")
  done
}
for item in "$units" "$payload" "$bindings"; do safe_path "$item"; done
if [[ ! -e $protected ]]; then safe_path "$(dirname -- "$protected")"; install -d -o root -g root -m 0755 "$protected"; fi
safe_path "$protected"
[[ $root == /* && -d $root && ! -L $root && $(realpath -e -- "$root") == "$root" ]] || fail 'Unsafe shared runtime path'
[[ -d $payload && -f $bindings && ! -L $root/deploy.lock && -d $root/state && -d $root/env && -d $root/scripts ]] || fail 'Unsafe Codex runtime input'
for name in codex.tar.gz helper.tar.gz runner.py run-mercurial-codex.sh verify-mercurial-codex-idle.sh compose.yaml lpst-mercurial-codex-runner.service; do
  [[ -f $payload/$name ]] || fail 'Missing Codex artifact'
  safe_path "$payload/$name"
done
[[ $(sha256sum "$payload/codex.tar.gz" | cut -d ' ' -f1) == 306865417d4ee7a927785852910a527f41e1e159add390ac5ae3accb67d44a13 ]] || fail 'Codex main digest mismatch'
[[ $(sha256sum "$payload/helper.tar.gz" | cut -d ' ' -f1) == ac6cd6288f0e39f46a33eba1cfd37711651f14f33dbc73d6a1b82eb45e038cac ]] || fail 'Codex helper digest mismatch'
python3 - "$bindings" <<'PY'
import json,re,sys
from pathlib import Path
try:
    p=Path(sys.argv[1]); assert p.stat().st_size<=10000 and p.stat().st_mode & 0o027==0
    c=json.loads(p.read_text()); assert set(c)=={'connector','bindings'} and re.fullmatch('connector_[a-zA-Z0-9_]+',c['connector'])
    assert len(c['bindings'])==2 and {b['emailAddress'] for b in c['bindings']}=={'david.bourmaud@gmail.com','admin@lepetitsaintthomas.com'}
    for b in c['bindings']:
        assert set(b)=={'mailboxId','establishmentId','ownerUserId','googleAccountId','emailAddress','linkId'}
        assert all(isinstance(v,str) and 1<=len(v)<=200 and not any(ord(x)<32 for x in v) for v in b.values())
        assert re.fullmatch('link_[a-zA-Z0-9_]+',b['linkId'])
    assert len({b['mailboxId'] for b in c['bindings']})==2 and len({b['googleAccountId'] for b in c['bindings']})==2
    assert len({b['establishmentId'] for b in c['bindings']})==1 and len({b['ownerUserId'] for b in c['bindings']})==1
except (AssertionError,ValueError,KeyError,TypeError,OSError):
    print('Unsafe Codex binding input',file=sys.stderr);sys.exit(2)
PY
systemd-analyze verify --man=no "$payload/lpst-mercurial-codex-runner.service"
exec 9>"$root/deploy.lock"
flock --timeout 120 -x 9
# Drain daily work before stopping the bridge or waiting on its stable job lock.
if [[ -f $units/lpst-mercurial-mailboxes.service ]]; then
  systemctl stop lpst-mercurial-mailboxes.service
fi
[[ ! -L $protected/control ]] || fail 'Unsafe Codex control directory'
[[ ! -e $protected/control ]] || safe_path "$protected/control"
install -d -o root -g root -m 0700 "$protected/control"
[[ ! -L $protected/control/import.lock ]] || fail 'Unsafe Codex lock'
exec 8>"$protected/control/import.lock"
flock --timeout 120 -x 8
LPST_CODEX_ROOT=$protected bash "$payload/verify-mercurial-codex-idle.sh"
# Stop the bridge only after the independent Docker worker is attested idle.
# The existing timer is retained; this installer neither installs nor enables it.
if [[ -f $units/lpst-mercurial-codex-runner.service ]]; then
  systemctl stop lpst-mercurial-codex-runner.service
fi
account=lpst-codex-trial
home_directory=/var/lib/lpst-codex-trial
if ! id "$account" >/dev/null 2>&1; then
  useradd --system --create-home --home-dir "$home_directory" --shell /usr/sbin/nologin "$account"
  chmod 0700 "$home_directory"
fi
[[ $(getent passwd "$account" | cut -d : -f6) == "$home_directory" && $(id -u "$account") != 0 ]] || fail 'Unsafe existing Codex account'
[[ -d $home_directory && ! -L $home_directory && $(stat -c %u "$home_directory") == $(id -u "$account") && $(stat -c %a "$home_directory") == 700 ]] || fail 'Unsafe existing Codex home'
python3 - "$(id -u "$account")" <<'PY'
from pathlib import Path
import sys
for p in Path('/proc').glob('[0-9]*/status'):
    try:
        uid=next(line.split()[1] for line in p.read_text().splitlines() if line.startswith('Uid:'))
        if uid==sys.argv[1]:
            print('Codex account must be quiescent',file=sys.stderr);sys.exit(2)
    except (OSError,StopIteration): pass
PY
for forbidden in docker deploy; do
  ! id -Gn "$account" | tr ' ' '\n' | grep -qx "$forbidden" || fail 'Unsafe Codex account group'
done
bridge_group=lpst-codex-bridge
if getent group "$bridge_group" >/dev/null; then
  [[ $(getent group "$bridge_group" | cut -d : -f3) == 62866 ]] || fail 'Codex bridge group conflict'
else
  ! getent group 62866 >/dev/null || fail 'Codex bridge GID conflict'
  groupadd --gid 62866 "$bridge_group"
fi
usermod -a -G "$bridge_group" "$account"
for target in "$protected/runtime" "$protected/bridge" "$protected/bridge/spool"; do
  [[ ! -L $target && ( ! -e $target || -d $target ) ]] || fail 'Unsafe Codex destination'
done
[[ ! -L $units/lpst-mercurial-codex-runner.service && ( ! -e $units/lpst-mercurial-codex-runner.service || -f $units/lpst-mercurial-codex-runner.service ) ]] || fail 'Unsafe Codex unit destination'
[[ ! -d $protected/runtime ]] || safe_path "$protected/runtime"
install -d -o root -g "$bridge_group" -m 2770 "$protected/bridge" "$protected/bridge/spool"
[[ ! -L $protected/status ]] || fail 'Unsafe Codex status directory'
[[ ! -e $protected/status ]] || safe_path "$protected/status"
install -d -o root -g root -m 0755 "$protected/status"
install -d -o "$account" -g "$(id -g "$account")" -m 0700 "$home_directory/receipts"
staged=$(mktemp -d "$protected/control/codex-install.XXXXXXXX")
prior=false
prior_unit=false
installed=false
cleanup() {
  local result=$?
  if (( result != 0 )) && [[ $installed == true ]]; then
    rm -rf -- "$protected/runtime"
    [[ $prior != true ]] || mv -- "$staged/previous" "$protected/runtime"
    if [[ $prior_unit == true ]]; then cp -a -- "$staged/previous.service" "$units/lpst-mercurial-codex-runner.service"; else rm -f -- "$units/lpst-mercurial-codex-runner.service"; fi
    systemctl daemon-reload || true
    [[ $prior != true ]] || systemctl start lpst-mercurial-codex-runner.service || true
  fi
  rm -rf -- "$staged"
}
trap cleanup EXIT
mkdir -m 0755 "$staged/next" "$staged/next/bin"
[[ $(tar -tzf "$payload/codex.tar.gz") == codex-x86_64-unknown-linux-musl && $(tar -tzf "$payload/helper.tar.gz") == codex-code-mode-host-x86_64-unknown-linux-musl ]] || fail 'Unsafe Codex archive'
tar -xOzf "$payload/codex.tar.gz" codex-x86_64-unknown-linux-musl > "$staged/next/bin/codex"
tar -xOzf "$payload/helper.tar.gz" codex-code-mode-host-x86_64-unknown-linux-musl > "$staged/next/bin/codex-code-mode-host"
chmod 0755 "$staged/next/bin/"*
install -o root -g root -m 0644 "$payload/runner.py" "$staged/next/runner.py"
install -o root -g root -m 0755 "$payload/run-mercurial-codex.sh" "$staged/next/run-mercurial-codex.sh"
install -o root -g root -m 0755 "$payload/verify-mercurial-codex-idle.sh" "$staged/next/verify-mercurial-codex-idle.sh"
install -o root -g root -m 0644 "$payload/compose.yaml" "$staged/next/compose.yaml"
python3 - "$bindings" "$staged/next/config.json" "$protected" "$home_directory" <<'PY'
import json,sys
from pathlib import Path
c=json.loads(Path(sys.argv[1]).read_text());root=sys.argv[3];home=sys.argv[4]
c.update(binary=root+'/runtime/bin/codex',home=home,spool=root+'/bridge/spool',socket=root+'/bridge/runner.sock',receipts=home+'/receipts',allowedUids=[1000])
Path(sys.argv[2]).write_text(json.dumps(c))
PY
chown root:"$(id -g "$account")" "$staged/next/config.json"
chmod 0440 "$staged/next/config.json"
[[ ! -d $protected/runtime ]] || { mv "$protected/runtime" "$staged/previous"; prior=true; }
[[ ! -f $units/lpst-mercurial-codex-runner.service ]] || { cp -a "$units/lpst-mercurial-codex-runner.service" "$staged/previous.service"; prior_unit=true; }
installed=true
mv "$staged/next" "$protected/runtime"
install -o root -g root -m 0644 "$payload/lpst-mercurial-codex-runner.service" "$units/lpst-mercurial-codex-runner.service"
systemctl daemon-reload
systemctl start lpst-mercurial-codex-runner.service
echo 'Mercurial Codex runner installed; schedule unchanged'
