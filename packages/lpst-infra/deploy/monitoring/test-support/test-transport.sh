#!/usr/bin/env bash
set -euo pipefail
repo=$(cd "$(dirname "$0")/../../../../.." && pwd)
cd "$repo"
test_pulumi_version=$(pulumi version 2>/dev/null || true)
[[ $test_pulumi_version == v3.267.0 ]] || { echo 'Pulumi 3.267.0 is required for real monitoring transport verification' >&2; exit 1; }
docker info >/dev/null 2>&1 || { echo 'Docker is required for real monitoring transport verification' >&2; exit 1; }
if [[ -z ${LPST_MONITORING_TEST_IMAGE:-} ]]; then
  test_image="lpst-monitoring-tests:$(printf '%s' "$repo" | cksum | cut -d ' ' -f1)"
  docker build --quiet -f "$repo/packages/lpst-infra/deploy/hetzner/test-support/Dockerfile" -t "$test_image" "$repo" >/dev/null
  export LPST_MONITORING_TEST_IMAGE=$test_image
fi
exec ./node_modules/.bin/vitest run --config packages/lpst-infra/deploy/monitoring/vitest.config.mts packages/lpst-infra/deploy/monitoring/scripts/transport.test.mjs
