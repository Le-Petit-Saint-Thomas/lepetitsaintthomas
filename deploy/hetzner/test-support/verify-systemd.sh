#!/usr/bin/env bash
set -euo pipefail
umask 077
runtime=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
# The system manager never starts. Compile against a disposable root containing
# the distro targets and a harmless Docker dependency, without live host paths.
verification_root=$(mktemp -d)
trap 'rm -rf -- "$verification_root"' EXIT
mkdir -p "$verification_root/etc/systemd/system" "$verification_root/usr/lib/systemd/system" \
  "$verification_root/opt/lpst/scripts" "$verification_root/bin" "$verification_root/usr/bin"
mkdir -p "$verification_root/opt/lpst-codex/runtime"
cp -a /lib/systemd/system/. "$verification_root/usr/lib/systemd/system/"
cp "$runtime"/systemd/lpst-db-backup.* "$verification_root/etc/systemd/system/"
cp "$runtime"/systemd/lpst-mercurial-mailboxes.* "$verification_root/etc/systemd/system/"
cp "$runtime/systemd/lpst-mercurial-codex-runner.service" "$verification_root/etc/systemd/system/"
cp "$runtime"/systemd/lpst-mercurial-mailboxes-codex.* "$verification_root/etc/systemd/system/"
install -m 0755 "$runtime/scripts/run-mercurial-codex.sh" "$verification_root/opt/lpst-codex/runtime/run-mercurial-codex.sh"
cp "$runtime/scripts/backup-db.sh" "$verification_root/opt/lpst/scripts/"
cp "$runtime/scripts/sync-mercurial-mailboxes.py" "$verification_root/opt/lpst/scripts/"
cp /bin/true "$verification_root/bin/true"
cp /usr/bin/flock "$verification_root/usr/bin/flock"
cp /usr/bin/python3 "$verification_root/usr/bin/python3"
cat > "$verification_root/etc/systemd/system/docker.service" <<'UNIT'
[Service]
ExecStart=/bin/true
UNIT
systemd-analyze --root="$verification_root" verify --man=no \
  lpst-db-backup.service lpst-db-backup.timer \
  lpst-mercurial-mailboxes.service lpst-mercurial-mailboxes.timer \
  lpst-mercurial-codex-runner.service \
  lpst-mercurial-mailboxes-codex.service lpst-mercurial-mailboxes-codex.timer
