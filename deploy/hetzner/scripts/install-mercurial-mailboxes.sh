#!/usr/bin/env bash
# Invoked only by the trusted pinned-root Pulumi reconciliation, never sudo staging.
set -euo pipefail
umask 077
fail() { echo "$1" >&2; exit 2; }
[[ $EUID == 0 && $# == 2 && ( $2 == true || $2 == false ) ]] || fail 'Usage as trusted root: install-mercurial-mailboxes.sh <verified-payload-directory> <true|false>'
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
exec 9>"$root/deploy.lock"
flock --timeout 120 -x 9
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
if [[ $2 == true ]]; then
  systemctl enable --now lpst-mercurial-mailboxes.timer
else
  systemctl disable --now lpst-mercurial-mailboxes.timer
  # The shared lock means any previous HTTP invocation has already finished.
  systemctl stop lpst-mercurial-mailboxes.service
fi
echo 'Mercurial mailbox schedule reconciled'
