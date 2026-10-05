#!/usr/bin/env bash
set -euo pipefail

[[ $# == 1 ]] || { echo 'Usage: check-service.sh <backend|restaurant|admin|housing|mercurial>' >&2; exit 2; }
case "$1" in
  backend) url=http://127.0.0.1:4000/health ;;
  restaurant) url=http://127.0.0.1:3000/ ;;
  admin) url=http://127.0.0.1:3001/ ;;
  housing) url=http://127.0.0.1:3002/ ;;
  mercurial) url=http://127.0.0.1:3003/api/auth/ok ;;
  *) echo 'Unknown service' >&2; exit 2 ;;
esac

# A shorter bound is useful for operator diagnostics; never allow more than 120s.
timeout=${LPST_HEALTH_TIMEOUT_SECONDS:-120}
[[ $timeout =~ ^[1-9][0-9]{0,2}$ ]] && (( timeout <= 120 )) || { echo 'Health timeout must be 1–120 seconds' >&2; exit 2; }
deadline=$((SECONDS + timeout))
while (( SECONDS < deadline )); do
  remaining=$((deadline - SECONDS))
  request_timeout=$remaining
  (( request_timeout <= 5 )) || request_timeout=5
  # Do not follow a redirect to a public hostname: in rehearsal it still hits EC2.
  status=$(curl --silent --output /dev/null --write-out '%{http_code}' \
    --connect-timeout "$request_timeout" --max-time "$request_timeout" "$url") || status=000
  if [[ $1 == mercurial && $status == 200 ]]; then
    # A redirect or an anonymously accessible inventory is not auth readiness.
    remaining=$((deadline - SECONDS))
    (( remaining > 0 )) || break
    (( remaining <= 5 )) || remaining=5
    boundary=$(curl --silent --output /dev/null --write-out '%{http_code}' \
      --connect-timeout "$remaining" --max-time "$remaining" \
      http://127.0.0.1:3003/api/mercurial/inventories) || boundary=000
    [[ $boundary == 401 ]] && exit 0
  elif [[ $1 != mercurial && $status =~ ^[23][0-9]{2}$ ]]; then
    exit 0
  fi
  remaining=$((deadline - SECONDS))
  (( remaining > 0 )) || break
  (( remaining <= 2 )) || remaining=2
  sleep "$remaining"
done
echo "$1 loopback health check failed" >&2
exit 1
