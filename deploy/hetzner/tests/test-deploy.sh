#!/usr/bin/env bash
set -euo pipefail
repository=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../../.." && pwd)
cd "$repository"
# Privileged installer tests need root; every mutation stays in mkdtemp fixtures.
# On macOS or an unprivileged Linux runner, isolate them in a Linux container.
if [[ $(uname -s) == Linux && $(id -u) == 0 ]] && [[ -x /usr/bin/caddy && -x /usr/bin/age ]] \
    && command -v initdb >/dev/null && command -v systemd-analyze >/dev/null && id caddy >/dev/null 2>&1 && id postgres >/dev/null 2>&1; then
  bash deploy/hetzner/tests/verify-systemd.sh
  exec node --test deploy/hetzner/tests/*.test.mjs
fi
test_image="lpst-deployment-tests:$(printf '%s' "$repository" | cksum | cut -d ' ' -f1)"
docker build --quiet -t "$test_image" "$repository/deploy/hetzner/tests" >/dev/null
exec docker run --rm --network none -v "$repository:/workspace:ro" -w /workspace \
  "$test_image" bash -c 'bash deploy/hetzner/tests/verify-systemd.sh && node --test deploy/hetzner/tests/*.test.mjs'
