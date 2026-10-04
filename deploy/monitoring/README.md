# Dedicated monitoring runtime

Kuma is pinned by `release-lock.json` and runs only in Compose project
`lpst-monitoring`, with `/opt/lpst-monitoring/data` retained. Caddy initially
responds 503. Publication requires verified ownership and an isolated encrypted
recovery attestation bound to installation, release and managed configuration.

`deploy.sh PAYLOAD_DIR SHA256 private|published` verifies a canonical digest of
sorted `path + NUL + SHA256(bytes) + LF` rows before any mutation, serializes with
`monitoring.lock`, and snapshots initialized databases before changes. It never
removes data or starts an older image after a failure. Runtime diagnostics remain
root-private in `state/` and command resources suppress their transport output.

`backup.sh DESTINATION AGE_RECIPIENT` snapshots committed SQLite/WAL contents with
the SQLite backup API, includes runtime/configuration and auxiliary files, and
atomically publishes one encrypted archive. Recovery identities remain off-server.
Restore only into an isolated data volume with Kuma's outbound access blocked.

Use `pnpm nx run infra:test:monitoring --skipNxCache` for real pinned-image,
Linux SQLite/age, Caddy and deployment tests. Docker is required. Temporary
fixtures use independent data volumes and an internal network; a mount-free TCP
gateway allows local tests to connect without giving Kuma Internet access.

The operator lifecycle is documented in `docs/operations/kuma-monitoring.md`.
