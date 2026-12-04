#!/usr/bin/env bash
set -euo pipefail
repo=$(cd "$(dirname "$0")/../../../../.." && pwd)
cd "$repo"
mode=${1:-all}
docker info >/dev/null 2>&1 || { echo 'Docker is required for real monitoring verification' >&2; exit 1; }

if [[ $mode != alerts ]]; then
  if [[ -n ${LPST_INFRA_TEST_IMAGE:-} ]]; then
    image=$LPST_INFRA_TEST_IMAGE
  else
    image="lpst-infra-tests:$(printf '%s' "$repo" | cksum | cut -d ' ' -f1)"
    docker build --quiet --load --platform linux/amd64 -f "$repo/packages/lpst-infra/deploy/hetzner/test-support/Dockerfile" -t "$image" "$repo" >/dev/null
  fi
  export LPST_MONITORING_TEST_IMAGE=$image
fi

run_linux_container() {
  docker run --platform linux/amd64 --rm --network none -e LPST_MONITORING_LINUX_FIXTURE=1 \
    -v "$repo:/workspace:ro" -v /workspace/node_modules -w /workspace \
    "$image" node /workspace/node_modules/vitest/vitest.mjs run --configLoader runner \
    --config packages/lpst-infra/deploy/monitoring/vitest.config.mts "$@"
}

run_linux_suite() {
  ./node_modules/.bin/vitest run --config packages/lpst-infra/deploy/monitoring/vitest.config.mts \
    packages/lpst-infra/deploy/monitoring/compose.test.mjs \
    packages/lpst-infra/deploy/monitoring/scripts/runtime.test.mjs

  # Each slow Linux test runs in its own isolated container so host paths never collide.
  local pids=()
  run_linux_container packages/lpst-infra/deploy/monitoring/production/push-host-health-thresholds.linux.test.mjs &
  pids+=($!)
  run_linux_container packages/lpst-infra/deploy/monitoring/scripts/deploy.linux.test.mjs &
  pids+=($!)
  run_linux_container packages/lpst-infra/deploy/monitoring/production/install.linux.test.mjs &
  pids+=($!)
  run_linux_container \
    packages/lpst-infra/deploy/monitoring/caddyfile.linux.test.mjs \
    packages/lpst-infra/deploy/monitoring/scripts/backup.linux.test.mjs \
    packages/lpst-infra/deploy/monitoring/scripts/check.linux.test.mjs \
    packages/lpst-infra/deploy/monitoring/scripts/import-managed.linux.test.mjs \
    packages/lpst-infra/deploy/monitoring/production/push-host-health.linux.test.mjs \
    packages/lpst-infra/monitoring-cloud-init.linux.test.mjs &
  pids+=($!)

  local failed=0
  for pid in "${pids[@]}"; do
    if ! wait "$pid"; then
      failed=1
    fi
  done
  return "$failed"
}

run_integration_fast() {
  local kuma_image
  kuma_image=$(bun -e 'console.log(JSON.parse(await Bun.file("packages/lpst-infra/deploy/monitoring/release-lock.json").text()).image)')
  docker pull --quiet --platform linux/amd64 "$kuma_image" >/dev/null
  ./node_modules/.bin/vitest run --config packages/lpst-infra/deploy/monitoring/vitest.config.mts \
    --fileParallelism --maxWorkers=4 \
    packages/lpst-infra/deploy/monitoring/scripts/configure.integration.test.mjs \
    packages/lpst-infra/deploy/monitoring/scripts/backup.integration.test.mjs \
    packages/lpst-infra/deploy/monitoring/scripts/configure-regression.integration.test.mjs \
    packages/lpst-infra/deploy/monitoring/scripts/import-managed.integration.test.mjs
}

run_integration_alerts() {
  ./node_modules/.bin/vitest run --config packages/lpst-infra/deploy/monitoring/vitest.config.mts \
    packages/lpst-infra/deploy/monitoring/scripts/configure-alerts.integration.test.mjs
}

case "$mode" in
  all)
    run_linux_suite
    run_integration_fast
    run_integration_alerts
    ;;
  linux)
    run_linux_suite
    ;;
  integration)
    run_integration_fast
    ;;
  alerts)
    run_integration_alerts
    ;;
  *)
    echo "Unknown monitoring test mode: $mode" >&2
    exit 2
    ;;
esac
