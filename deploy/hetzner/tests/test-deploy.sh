#!/usr/bin/env bash
set -euo pipefail
repository=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../../.." && pwd)
cd "$repository"
# Privileged installer tests need root; every mutation stays in mkdtemp fixtures.
# On macOS or an unprivileged Linux runner, isolate them in a Linux container.
if [[ $(uname -s) == Linux && $(id -u) == 0 ]]; then
  exec node --test deploy/hetzner/tests/deployment.test.mjs
fi
exec docker run --rm --network none -v "$repository:/workspace:ro" -w /workspace \
  node:24.14.1-slim node --test deploy/hetzner/tests/deployment.test.mjs
