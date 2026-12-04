#!/usr/bin/env bash
set -euo pipefail
repository=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../../../../.." && pwd)
cd "$repository"
# Privileged installer tests need root; every mutation stays in mkdtemp fixtures.
# On macOS or an unprivileged Linux runner, isolate them in a Linux container.
if [[ $(uname -s) == Linux && $(uname -m) == x86_64 && $(id -u) == 0 ]] && [[ -x /usr/bin/caddy && -x /usr/bin/age ]] \
    && command -v initdb >/dev/null && command -v systemd-analyze >/dev/null && id caddy >/dev/null 2>&1 && id postgres >/dev/null 2>&1; then
  bash packages/lpst-infra/deploy/hetzner/test-support/verify-systemd.sh
  exec bun test --isolate --randomize --parallel --timeout=60000 packages/lpst-infra/deploy/hetzner ./.github/workflows/deployment.test.mjs
fi
if [[ -n ${LPST_INFRA_TEST_IMAGE:-} ]]; then
  test_image=$LPST_INFRA_TEST_IMAGE
else
  test_image="lpst-infra-tests:$(printf '%s' "$repository" | cksum | cut -d ' ' -f1)"
  builder_options=()
  [[ -z ${LPST_TEST_BUILDER:-} ]] || builder_options=(--builder "$LPST_TEST_BUILDER")
  if [[ ${LPST_TEST_NETWORK:-default} == host ]]; then
    builder_options+=(--allow network.host --network host)
  elif [[ ${LPST_TEST_NETWORK:-default} != default ]]; then
    echo 'Invalid deployment test build network' >&2
    exit 2
  fi
  docker build ${builder_options[@]+"${builder_options[@]}"} --load --platform linux/amd64 --quiet -t "$test_image" -f "$repository/packages/lpst-infra/deploy/hetzner/test-support/Dockerfile" "$repository" >/dev/null
fi
exec docker run --platform linux/amd64 --rm --network none -v "$repository:/workspace:ro" -v /workspace/node_modules -w /workspace \
  "$test_image" bash -c 'bash packages/lpst-infra/deploy/hetzner/test-support/verify-systemd.sh && bun test --isolate --randomize --parallel --timeout=60000 packages/lpst-infra/deploy/hetzner ./.github/workflows/deployment.test.mjs'
