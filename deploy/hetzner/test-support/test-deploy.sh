#!/usr/bin/env bash
set -euo pipefail
repository=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../../.." && pwd)
cd "$repository"
# Privileged installer tests need root; every mutation stays in mkdtemp fixtures.
# On macOS or an unprivileged Linux runner, isolate them in a Linux container.
if [[ $(uname -s) == Linux && $(id -u) == 0 ]] && [[ -x /usr/bin/caddy && -x /usr/bin/age ]] \
    && command -v initdb >/dev/null && command -v systemd-analyze >/dev/null && id caddy >/dev/null 2>&1 && id postgres >/dev/null 2>&1; then
  bash deploy/hetzner/test-support/verify-systemd.sh
  exec pnpm exec vitest run --config deploy/hetzner/vitest.config.mts
fi
test_image="lpst-deployment-tests:$(printf '%s' "$repository" | cksum | cut -d ' ' -f1)"
docker build --quiet -t "$test_image" -f "$repository/deploy/hetzner/test-support/Dockerfile" "$repository" >/dev/null
exec docker run --rm --network none -v "$repository:/workspace:ro" -v /workspace/node_modules -w /workspace \
  "$test_image" bash -c 'bash deploy/hetzner/test-support/verify-systemd.sh && node /workspace/node_modules/vitest/vitest.mjs run --config deploy/hetzner/vitest.config.mts'
