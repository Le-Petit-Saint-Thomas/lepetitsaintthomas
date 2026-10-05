#!/usr/bin/env bash
set -euo pipefail
repo=$(cd "$(dirname "$0")/../../.." && pwd)
cd "$repo"
docker info >/dev/null 2>&1 || { echo 'Docker is required for real monitoring verification' >&2; exit 1; }
pnpm exec vitest run --config deploy/monitoring/vitest.config.mts deploy/monitoring/compose.test.mjs deploy/monitoring/scripts/runtime.test.mjs
image="lpst-monitoring-tests:$(printf '%s' "$repo" | cksum | cut -d ' ' -f1)"
docker build --quiet -f "$repo/deploy/hetzner/test-support/Dockerfile" -t "$image" "$repo" >/dev/null
export LPST_MONITORING_TEST_IMAGE=$image
pnpm exec vitest run --config deploy/monitoring/vitest.config.mts .integration.test.mjs
docker run --rm --network none -e LPST_MONITORING_LINUX_FIXTURE=1 -v "$repo:/workspace:ro" -v /workspace/node_modules -w /workspace "$image" node /workspace/node_modules/vitest/vitest.mjs run --config deploy/monitoring/vitest.config.mts .linux.test.mjs
