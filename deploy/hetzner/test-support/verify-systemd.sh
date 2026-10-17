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
cp -a /lib/systemd/system/. "$verification_root/usr/lib/systemd/system/"
cp "$runtime"/systemd/lpst-db-backup.* "$verification_root/etc/systemd/system/"
cp "$runtime/scripts/backup-db.sh" "$verification_root/opt/lpst/scripts/"
cp /bin/true "$verification_root/bin/true"
cp /usr/bin/flock "$verification_root/usr/bin/flock"
cat > "$verification_root/etc/systemd/system/docker.service" <<'UNIT'
[Service]
ExecStart=/bin/true
UNIT
systemd-analyze --root="$verification_root" verify --man=no \
  lpst-db-backup.service lpst-db-backup.timer
