#!/usr/bin/env bash
# Invoked only by the trusted pinned-root Pulumi reconciliation, never sudo staging.
set -euo pipefail
umask 077
fail() { echo "$1" >&2; exit 2; }
[[ $EUID == 0 && ( $# == 2 || $# == 3 ) && ( $2 == true || $2 == false ) ]] || fail 'Usage as trusted root: install-mercurial-mailboxes.sh <verified-payload-directory> <true|false> [http|codex]'
runner=${3:-http}
[[ $runner == http || $runner == codex ]] || fail 'Unsupported mailbox runner'
protected=${LPST_CODEX_ROOT:-/opt/lpst-codex}
root=$(realpath -e -- "${LPST_ROOT:-/opt/lpst}")
units=$(realpath -e -- "${LPST_SYSTEMD_DIR:-/etc/systemd/system}")
payload=$1
[[ $payload == /* && -d $payload && ! -L $payload && $(realpath -e -- "$payload") == "$payload" ]] || fail 'Unsafe mailbox payload directory'
[[ ! -L ${LPST_ROOT:-/opt/lpst} && ! -L ${LPST_SYSTEMD_DIR:-/etc/systemd/system} ]] || fail 'Unsafe mailbox installation directory'
for directory in scripts state env; do
  [[ -d $root/$directory && ! -L $root/$directory && $(realpath -e -- "$root/$directory") == "$root/$directory" ]] || fail 'Existing shared runtime is required'
done
[[ ! -L $root/deploy.lock && -f $root/env/mercurial.env && ! -L $root/env/mercurial.env ]] || fail 'Existing Mercurial runtime is required'
files=(scripts/sync-mercurial-mailboxes.py systemd/lpst-mercurial-mailboxes.service systemd/lpst-mercurial-mailboxes.timer)
destinations=("$root/scripts/sync-mercurial-mailboxes.py" "$units/lpst-mercurial-mailboxes.service" "$units/lpst-mercurial-mailboxes.timer")
for index in "${!files[@]}"; do
  file=$payload/${files[$index]}
  [[ -f $file && ! -L $file && $(realpath -e -- "$file") == "$file" && $(stat -c %u -- "$file") == 0 ]] || fail 'Unsafe mailbox artifact'
  mode=$(stat -c %a -- "$file")
  (( (8#$mode & 0022) == 0 )) || fail 'Mailbox artifact is writable by another user'
  target=${destinations[$index]}
  [[ ! -L $target && ( ! -e $target || -f $target ) ]] || fail 'Unsafe mailbox artifact destination'
done
systemd-analyze verify --man=no "$payload/systemd/lpst-mercurial-mailboxes.service" "$payload/systemd/lpst-mercurial-mailboxes.timer"
if [[ $runner == codex ]]; then
  [[ -f $units/lpst-mercurial-codex-runner.service && ! -L $units/lpst-mercurial-codex-runner.service && -f $protected/runtime/config.json && -f $protected/runtime/run-mercurial-codex.sh ]] || fail 'Installed Codex runner and worker launcher required'
  python3 - "$protected" <<'PY'
import stat,sys
from pathlib import Path
for target in [Path(sys.argv[1])/'runtime/config.json',Path(sys.argv[1])/'runtime/run-mercurial-codex.sh',Path(sys.argv[1])/'control']:
    for p in [target,*target.parents]:
        s=p.lstat()
        if stat.S_ISLNK(s.st_mode) or s.st_uid!=0 or s.st_mode&0o022: raise RuntimeError('unsafe Codex activation path')
PY
fi
exec 9>"$root/deploy.lock"
flock --timeout 120 -x 9
# Stop the old HTTP or Codex service while holding the short deployment lock.
# Codex releases its separate long-lived lock after graceful container cleanup.
[[ ! -f $units/lpst-mercurial-mailboxes.timer ]] || systemctl disable --now lpst-mercurial-mailboxes.timer
[[ ! -f $units/lpst-mercurial-mailboxes.service ]] || systemctl stop lpst-mercurial-mailboxes.service
if [[ -d $protected/control ]]; then
  [[ ! -L $protected/control/import.lock ]] || fail 'Unsafe Codex import lock'
  exec 8>"$protected/control/import.lock"
  flock --timeout 120 -x 8
  [[ ! -e $protected/control/drain-required && ! -L $protected/control/drain-required ]] || fail 'Unverified Codex worker drain'
  [[ -f $protected/runtime/verify-mercurial-codex-idle.sh && ! -L $protected/runtime/verify-mercurial-codex-idle.sh ]] || fail 'Codex drain verifier missing'
  python3 - "$protected/runtime/verify-mercurial-codex-idle.sh" <<'PYVERIFY'
import stat,sys
from pathlib import Path
p=Path(sys.argv[1])
for target in [p,*p.parents]:
    st=target.lstat()
    if stat.S_ISLNK(st.st_mode) or st.st_uid!=0 or st.st_mode&0o022: sys.exit('Unsafe Codex drain verifier')
PYVERIFY
  LPST_CODEX_ROOT=$protected bash "$protected/runtime/verify-mercurial-codex-idle.sh"
fi
temporary=
trap '[[ -z $temporary ]] || rm -f -- "$temporary"' EXIT
for index in "${!files[@]}"; do
  source=$payload/${files[$index]}
  target=${destinations[$index]}
  if cmp -s -- "$source" "$target" && [[ $(stat -c '%a:%u:%g' -- "$target") == 644:0:0 ]]; then continue; fi
  temporary=$(mktemp "${target}.new.XXXXXXXX")
  install -o root -g root -m 0644 -- "$source" "$temporary"
  mv -f -- "$temporary" "$target"
  temporary=
done
systemctl daemon-reload
if [[ -d $protected/status ]]; then
  marker=$(mktemp "$protected/control/schedule.XXXXXXXX")
  printf '%s\n' "$2" > "$marker"
  chmod 0644 "$marker"
  mv -f -- "$marker" "$protected/status/schedule-enabled"
fi
if [[ $2 == true ]]; then
  systemctl enable --now lpst-mercurial-mailboxes.timer
else
  systemctl disable --now lpst-mercurial-mailboxes.timer
  # The shared lock means any previous HTTP invocation has already finished.
  systemctl stop lpst-mercurial-mailboxes.service
fi
echo 'Mercurial mailbox schedule reconciled'
