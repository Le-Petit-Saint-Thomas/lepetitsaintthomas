# Dedicated monitoring runtime

Kuma is pinned by `release-lock.json` and runs only in Compose project `lpst-monitoring`, with `/opt/lpst-monitoring/data` retained. Caddy initially responds 503. Publication requires verified ownership and an isolated encrypted recovery attestation bound to installation, release and managed configuration.

`deploy.sh PAYLOAD_DIR SHA256 private|published` verifies a canonical digest of sorted `path + NUL + SHA256(bytes) + LF` rows before any mutation, serializes with `monitoring.lock`, and snapshots initialized databases before changes. It never removes data or starts an older image after a failure. Runtime diagnostics remain root-private in `state/` and command resources suppress their transport output.

`backup.sh DESTINATION AGE_RECIPIENT` snapshots committed SQLite/WAL contents with the SQLite backup API, includes runtime/configuration and auxiliary files, and atomically publishes one encrypted archive. Recovery identities remain off-server. Restore only into an isolated data volume with Kuma's outbound access blocked.

Use `bun nx run lpst-infra:test:monitoring --skipNxCache` for real pinned-image, Linux SQLite/age, Caddy and deployment tests. Docker is required. Temporary fixtures use independent data volumes and an internal network; a mount-free TCP gateway allows local tests to connect without giving Kuma Internet access.

Vitest suites live beside the scripts and configuration they exercise; shared fixtures and the Linux runner live in `test-support/`. The runner mounts the checkout read-only and seeds an anonymous `node_modules` volume from the shared Linux fixture image, so container tests use Linux dependencies. Vitest caches stay under the temporary directory. The separate `infra:test:transport` target checks the pinned Pulumi CLI, builds the shared tools image, and exercises the real Command provider against an isolated SSH fixture. Set `LPST_MONITORING_TEST_IMAGE` to select an existing fixture image instead of building it.

The operator lifecycle is documented in `packages/lpst-infra/docs/kuma-monitoring.md`.
