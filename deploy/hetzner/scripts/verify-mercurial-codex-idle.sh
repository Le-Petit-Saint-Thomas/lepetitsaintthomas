#!/usr/bin/env bash
# Root attestation under import.lock; Docker absence is not startup cancellation proof.
set -euo pipefail
fail() { echo 'Mercurial Codex worker drain is unverified' >&2; exit 2; }
[[ $EUID == 0 && $# -le 1 ]] || fail
mode=${1:-normal}
[[ $mode == normal || $mode == --completed || $mode == --require-stopped ]] || fail
protected=${LPST_CODEX_ROOT:-/opt/lpst-codex}
current=$protected/control
[[ $current == /* && -d $current && $(realpath -e -- "$current") == "$current" ]] || fail
while :; do
  [[ ! -L $current && $(stat -c %u -- "$current") == 0 ]] || fail
  permissions=$(stat -c %a -- "$current")
  (( (8#$permissions & 0022) == 0 )) || fail
  [[ $current != / ]] || break
  current=$(dirname -- "$current")
done
[[ $mode != normal || ! -e $protected/control/drain-required && ! -L $protected/control/drain-required ]] || fail
state=$(docker container ls --all --filter 'name=^/lpst-mercurial-codex-daily$' --format '{{.Names}} {{.State}}' 2>/dev/null) || fail
case "$state" in
  '') [[ $mode != --require-stopped ]] || fail ;;
  'lpst-mercurial-codex-daily created'|'lpst-mercurial-codex-daily exited'|'lpst-mercurial-codex-daily dead') ;;
  *) fail ;;
esac
