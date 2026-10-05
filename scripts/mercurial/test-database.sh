#!/usr/bin/env bash
set -euo pipefail
: "${MERCURIAL_TEST_DATABASE_URL:?Set MERCURIAL_TEST_DATABASE_URL to a migrated synthetic PostgreSQL test database}"
# Running the entire suite with this variable makes every conditional database
# regression mandatory, including new import and inventory service tests.
exec pnpm --filter @lpst/mercurial test "$@"
