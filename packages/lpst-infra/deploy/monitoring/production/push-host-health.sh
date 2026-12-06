#!/usr/bin/env bash
set -euo pipefail
umask 077
failed() { echo 'Monitoring heartbeat delivery failed' >&2; exit 1; }
url=${LPST_MONITORING_PUSH_URL:-}
[[ $url =~ ^https://monitoring\.lepetitsaintthomas\.com/api/push/[A-Za-z0-9_-]{20,128}$ ]] || failed
checker=/usr/local/lib/lpst-monitoring/check-host.sh
# Fixture overrides can never redirect a root invocation to an untrusted helper.
if (( EUID != 0 )); then checker=${LPST_MONITORING_CHECKER:-$checker}; fi
status=up
if ! timeout --signal=TERM --kill-after=3 55 bash "$checker" >/dev/null 2>&1; then status=down; fi
# Secret request stays in stdin and inherited environment, never command arguments.
result=$(printf 'url = "%s?status=%s&msg=LPST%%20host%%20health"\n' "$url" "$status" | \
  curl --config - --fail --silent --connect-timeout 5 --max-time 10 2>/dev/null) || failed
if ! printf '%s' "$result" | python3 -c 'import json,sys;sys.exit(0 if json.load(sys.stdin).get("ok") is True else 1)' 2>/dev/null; then failed; fi
