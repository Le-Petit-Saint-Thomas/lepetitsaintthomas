#!/usr/bin/env bash
set -euo pipefail
repo=$(cd "$(dirname "$0")/../../.." && pwd)
cd "$repo"
docker info >/dev/null 2>&1 || { echo 'Docker is required for real monitoring verification' >&2; exit 1; }
node --test deploy/monitoring/tests/runtime.test.mjs
image="lpst-monitoring-tests:$(printf '%s' "$repo" | cksum | cut -d ' ' -f1)"
docker build --quiet -t "$image" deploy/hetzner/tests >/dev/null
export LPST_MONITORING_TEST_IMAGE=$image
shopt -s nullglob
integration=(deploy/monitoring/tests/*.integration.test.mjs)
if (( ${#integration[@]} )); then node --test "${integration[@]}"; fi
docker run --rm --network none -e LPST_MONITORING_LINUX_FIXTURE=1 -v "$repo:/workspace:ro" -w /workspace "$image" node --test deploy/monitoring/tests/*.linux.test.mjs
