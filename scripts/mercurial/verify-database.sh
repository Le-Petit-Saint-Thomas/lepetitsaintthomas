#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
container="mercurial-test-${RANDOM}-$$"
cleanup() { docker rm -f "$container" >/dev/null 2>&1 || true; }
trap cleanup EXIT
# Local synthetic database only; trust is restricted to this disposable container.
docker run --detach --name "$container" --env POSTGRES_HOST_AUTH_METHOD=trust --env POSTGRES_DB=empty --publish 127.0.0.1::5432 postgres:17-alpine >/dev/null
for attempt in $(seq 1 30); do
  if docker exec "$container" pg_isready -U postgres >/dev/null 2>&1; then break; fi
  sleep 1
done
port=$(docker port "$container" 5432/tcp | sed 's/.*://')
export DATABASE_URL="postgresql://postgres@127.0.0.1:${port}/empty"
export MERCURIAL_TEST_DATABASE_URL="$DATABASE_URL"
pnpm --filter @lpst/mercurial-database build
pnpm --filter @lpst/mercurial-database exec prisma migrate deploy
pnpm mercurial:test:database
# An independent database starts from all legacy migrations, including synthetic
# sessions, Gmail state, and a ledger. Only the additive Mercurial migration follows.
docker exec "$container" createdb -U postgres legacy
for migration in libs/mercurial/database/prisma/migrations/2026092{0,1}*/migration.sql; do
  docker exec -i "$container" psql -q -v ON_ERROR_STOP=1 -U postgres -d legacy < "$migration"
done
docker exec -i "$container" psql -q -v ON_ERROR_STOP=1 -U postgres -d legacy <<'SQL'
INSERT INTO "user" (id,name,email,"updatedAt") VALUES ('synthetic-user','Synthetic','synthetic@example.test',NOW());
INSERT INTO establishment (id,name,"updatedAt") VALUES ('synthetic-establishment','Synthetic',NOW());
INSERT INTO session (id,token,"userId","expiresAt","updatedAt") VALUES ('synthetic-session','synthetic-token','synthetic-user',NOW()+INTERVAL '1 day',NOW());
INSERT INTO gmail_connection (id,"userId","googleAccountId","emailAddress",scope,"establishmentId","historyId","initialSyncComplete","updatedAt") VALUES ('synthetic-gmail','synthetic-user','synthetic-google','synthetic@example.test','synthetic','synthetic-establishment','123',TRUE,NOW());
INSERT INTO establishment_ledger (id,"establishmentId",payload,revision,"updatedAt") VALUES ('synthetic-ledger','synthetic-establishment','{"sentinel":"legacy-preserved"}',3,NOW());
SQL
for migration in libs/mercurial/database/prisma/migrations/20260928*/migration.sql; do
  docker exec -i "$container" psql -q -v ON_ERROR_STOP=1 -U postgres -d legacy < "$migration"
done
docker exec -i "$container" psql -q -v ON_ERROR_STOP=1 -U postgres -d legacy <<'SQL'
DO $$ BEGIN
 IF (SELECT COUNT(*) FROM session WHERE token='synthetic-token') <> 1 THEN RAISE EXCEPTION 'Legacy session lost'; END IF;
 IF (SELECT "historyId" FROM gmail_connection WHERE id='synthetic-gmail') <> '123' THEN RAISE EXCEPTION 'Legacy Gmail state lost'; END IF;
 IF (SELECT revision FROM establishment_ledger WHERE id='synthetic-ledger') <> 3 THEN RAISE EXCEPTION 'Legacy ledger changed'; END IF;
 IF (SELECT COUNT(*) FROM v2_invoice_line) <> 0 THEN RAISE EXCEPTION 'Mercurial inherited legacy prices'; END IF;
END $$;
SQL
printf 'Mercurial empty and populated legacy migrations verified; real database assertions passed.\n'
