#!/usr/bin/env bash
# Execute only as trusted root over verified SSH. Never install a privileged
# executable from staging; require the separately reviewed helper's exact bytes.
set -euo pipefail
umask 077
fail() { echo "$1" >&2; exit 2; }
[[ $EUID == 0 && $# == 2 ]] || fail 'Usage as trusted root: install-mercurial-runtime.sh <verified-payload-directory> <private-env-file>'
root=$(realpath -e -- "${LPST_ROOT:-/opt/lpst}")
export LPST_ROOT=$root
payload=$1
environment=$2
helper=${LPST_CONFIG_HELPER:-/usr/local/sbin/lpst-apply-config}
[[ $payload == /* && $(realpath -e -- "$payload") == "$payload" && ! -L $payload && -d $payload ]] || fail 'Unsafe Mercurial payload directory'
[[ $environment == /* && $(realpath -e -- "$environment") == "$environment" && -f $environment && ! -L $environment ]] || fail 'Unsafe Mercurial environment input'
[[ $(stat -c %u -- "$environment") == 0 && $(stat -c %a -- "$environment") == 600 ]] || fail 'Mercurial environment input must be root-owned mode 0600'
[[ $helper == /* && $(realpath -e -- "$helper") == "$helper" && -f $helper && ! -L $helper && -x $helper ]] || fail 'Missing trusted configuration helper'
[[ $(stat -c %u -- "$helper") == 0 && $(stat -c %a -- "$helper") == 755 ]] || fail 'Configuration helper must be root-owned mode 0755'
files=(compose.yaml Caddyfile scripts/deploy-service.sh scripts/apply-config.sh scripts/check-service.sh scripts/backup-db.sh scripts/restore-db.sh scripts/check-mercurial-env.py)
for relative in "${files[@]}"; do
  file=$payload/$relative
  [[ -f $file && ! -L $file && $(realpath -e -- "$file") == "$file" && $(stat -c %u -- "$file") == 0 ]] || fail 'Unsafe Mercurial runtime artifact'
  mode=$(stat -c %a -- "$file")
  (( (8#$mode & 0022) == 0 )) || fail 'Mercurial runtime artifact is writable by another user'
done
[[ $(sha256sum -- "$helper" | cut -d ' ' -f1) == "$(sha256sum -- "$payload/scripts/apply-config.sh" | cut -d ' ' -f1)" ]] || fail 'Trusted configuration helper is outdated; update it through the reviewed root procedure first'
for directory in env scripts state staging; do
  [[ -d $root/$directory && ! -L $root/$directory && $(realpath -e -- "$root/$directory") == "$root/$directory" ]] || fail 'Unsafe runtime directory'
done
[[ -f $root/image-refs.env && ! -L $root/image-refs.env && ! -L $root/deploy.lock ]] || fail 'Existing shared stack is required'
[[ ! -L $root/env/mercurial.env ]] || fail 'Mercurial environment destination must be regular'
[[ ! -e $root/env/mercurial.env || -f $root/env/mercurial.env ]] || fail 'Mercurial environment destination must be regular'
python3 "$payload/scripts/check-mercurial-env.py" "$environment"
exec 9>"$root/deploy.lock"
flock -x 9
protected=${LPST_CODEX_ROOT:-/opt/lpst-codex}
if [[ -d $protected/control ]]; then
  [[ ! -L $protected/control && ! -L $protected/control/import.lock ]] || fail 'Unsafe Codex runtime lock'
  systemctl stop lpst-mercurial-mailboxes.service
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
[[ $(sha256sum -- "$helper" | cut -d ' ' -f1) == "$(sha256sum -- "$payload/scripts/apply-config.sh" | cut -d ' ' -f1)" ]] || fail 'Trusted configuration helper changed while waiting for the runtime lock'
work=$(mktemp -d "$root/state/mercurial-runtime.XXXXXXXX")
staging=$(mktemp -d "$root/staging/config.XXXXXXXX")
changed=0
existed=0
finish() {
  result=$?
  trap - EXIT INT TERM HUP
  if (( changed )); then
    set +e
    if (( existed )); then
      cp -p -- "$work/previous.env" "$work/restore.env" && mv -f -- "$work/restore.env" "$root/env/mercurial.env" || echo 'Mercurial environment recovery failed; operator attention required' >&2
    else
      rm -f -- "$root/env/mercurial.env" || echo 'Mercurial environment recovery failed; operator attention required' >&2
    fi
    (( result != 0 )) || result=1
  fi
  rm -rf -- "$work" "$staging"
  exit "$result"
}
trap finish EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
trap 'exit 129' HUP
mkdir "$staging/scripts"
for relative in "${files[@]}"; do install -m 0600 -- "$payload/$relative" "$staging/$relative"; done
if [[ -f $root/env/mercurial.env ]]; then
  existed=1
  cp -p -- "$root/env/mercurial.env" "$work/previous.env"
fi
owner=$(stat -c %u -- "$root/image-refs.env")
group=$(stat -c %g -- "$root/image-refs.env")
if ! cmp -s -- "$environment" "$root/env/mercurial.env" || [[ $(stat -c '%a:%u:%g' -- "$root/env/mercurial.env" 2>/dev/null || true) != "600:$owner:$group" ]]; then
  install -m 0600 -o "$owner" -g "$group" -- "$environment" "$work/candidate.env"
  changed=1
  mv -f -- "$work/candidate.env" "$root/env/mercurial.env"
fi
# The helper verifies descriptor identity and takes a reentrant flock. It keeps
# secrets and live refs out of configuration history and never starts a service.
"$helper" --lock-held "$staging" </dev/null
changed=0
echo 'Mercurial runtime configuration installed; digest rollout remains explicit'
