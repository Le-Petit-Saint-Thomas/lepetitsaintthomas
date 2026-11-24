#!/usr/bin/env bash
set -euo pipefail
repo=$(cd "$(dirname "$0")/../../../../.." && pwd)
cd "$repo"
docker info >/dev/null 2>&1 || { echo 'Docker is required for real monitoring verification' >&2; exit 1; }
./node_modules/.bin/vitest run --config packages/lpst-infra/deploy/monitoring/vitest.config.mts packages/lpst-infra/deploy/monitoring/compose.test.mjs packages/lpst-infra/deploy/monitoring/scripts/runtime.test.mjs
image="lpst-monitoring-tests:$(printf '%s' "$repo" | cksum | cut -d ' ' -f1)"
docker build --quiet -f "$repo/packages/lpst-infra/deploy/hetzner/test-support/Dockerfile" -t "$image" "$repo" >/dev/null
export LPST_MONITORING_TEST_IMAGE=$image
./node_modules/.bin/vitest run --config packages/lpst-infra/deploy/monitoring/vitest.config.mts .integration.test.mjs
docker run --rm --network none -e LPST_MONITORING_LINUX_FIXTURE=1 -v "$repo:/workspace:ro" -v /workspace/node_modules -w /workspace "$image" node /workspace/node_modules/vitest/vitest.mjs run --configLoader runner --config packages/lpst-infra/deploy/monitoring/vitest.config.mts .linux.test.mjs
