#!/usr/bin/env bash
set -euo pipefail
[[ $# == 1 && ( $1 == private || $1 == published ) ]] || { echo 'Invalid routing invocation' >&2; exit 2; }
mode=$1
source "$(dirname "$0")/common.sh"
if [[ ${LPST_MONITORING_LOCK_HELD:-0} != 1 ]]; then lock; fi
if [[ $mode == published ]]; then
  bash "$root/runtime/scripts/check.sh" --ready > "$root/state/readiness.stdout" 2>"$root/state/readiness.stderr" || fail
  route='reverse_proxy 127.0.0.1:3001'
else
  route='respond "Monitoring is private" 503'
fi
caddyfile=$(mktemp "$root/state/Caddyfile.XXXXXX")
sed "s/@@ROUTE@@/$route/" "$root/runtime/Caddyfile.template" > "$caddyfile"
if ! caddy validate --adapter caddyfile --config "$caddyfile" > "$root/state/caddy.stdout" 2>"$root/state/caddy.stderr"; then rm -f "$caddyfile"; fail; fi
# `caddy reload` validates/adopts atomically; write persistent configuration only on success.
caddy reload --adapter caddyfile --config "$caddyfile" >> "$root/state/caddy.stdout" 2>>"$root/state/caddy.stderr" || { rm -f "$caddyfile"; fail; }
install -m 0644 "$caddyfile" /etc/caddy/Caddyfile
rm -f "$caddyfile"
