#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
container="mercurial-test-${RANDOM}-$$"
scratch=$(mktemp -d "${TMPDIR:-/tmp}/mercurial-migrations.XXXXXX")
cleanup() {
  docker rm -f "$container" >/dev/null 2>&1 || true
  rm -rf "$scratch"
}
trap cleanup EXIT
node scripts/mercurial/verify-migration-history.mjs prepare "$scratch"
# Local synthetic databases only; trust is restricted to this disposable container.
docker run --detach --name "$container" --env POSTGRES_HOST_AUTH_METHOD=trust --env POSTGRES_DB=fresh --publish 127.0.0.1::5432 postgres:18-alpine >/dev/null
for attempt in $(seq 1 30); do
  if docker exec "$container" pg_isready -U postgres >/dev/null 2>&1; then break; fi
  sleep 1
done
port=$(docker port "$container" 5432/tcp | sed 's/.*://')
sql() { docker exec -i "$container" psql -q -v ON_ERROR_STOP=1 -U postgres -d "$1"; }
history() {
  docker exec "$container" psql -At -U postgres -d "$1" -c 'SELECT json_agg(t ORDER BY migration_name) FROM (SELECT migration_name,checksum,finished_at,rolled_back_at,applied_steps_count FROM _prisma_migrations) t' > "$2"
}
export DATABASE_URL="postgresql://postgres@127.0.0.1:${port}/fresh"
export MERCURIAL_TEST_DATABASE_URL="$DATABASE_URL"
pnpm --filter @lpst/mercurial-database build
pnpm --filter @lpst/mercurial-database exec prisma migrate deploy
sql fresh <<'SQL'
DO $$ DECLARE name text; occupied boolean; BEGIN
  FOR name IN SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename<>'_prisma_migrations' LOOP
    EXECUTE format('SELECT EXISTS (SELECT 1 FROM public.%I)',name) INTO occupied;
    IF occupied THEN RAISE EXCEPTION 'Fresh table % is not empty',name; END IF;
  END LOOP;
END $$;
SQL
sql fresh < scripts/mercurial/schema-assertions.sql
history fresh "$scratch/fresh-before.json"
pnpm --filter @lpst/mercurial-database exec prisma migrate deploy
history fresh "$scratch/fresh-after.json"
node scripts/mercurial/verify-migration-history.mjs verify "$scratch/fresh-after.json" "$scratch/fresh-before.json"

# Upgrade through the real eight-entry Prisma ledger, with current rows retained.
docker exec "$container" createdb -U postgres upgrade
export DATABASE_URL="postgresql://postgres@127.0.0.1:${port}/upgrade"
pnpm --filter @lpst/mercurial-database exec prisma migrate deploy --config "$scratch/prisma.config.mjs"
history upgrade "$scratch/upgrade-before.json"
sql upgrade < scripts/mercurial/upgrade-fixture.sql
sql upgrade <<'SQL'
INSERT INTO "Page" (name) VALUES ('qualification-obsolete');
SQL
if sql upgrade < libs/mercurial/database/prisma/migrations/20261006000000_canonical_schema/migration.sql > "$scratch/occupied.log" 2>&1; then
  printf 'Cleanup admitted populated obsolete data.\n' >&2
  exit 1
fi
rg -q 'Obsolete table Page is not empty; cleanup stopped' "$scratch/occupied.log"
sql upgrade <<'SQL'
DO $$ BEGIN
  IF (SELECT count(*) FROM pg_tables WHERE schemaname='public')<>34 OR NOT EXISTS (SELECT 1 FROM "Page" WHERE name='qualification-obsolete') THEN RAISE EXCEPTION 'Rejected cleanup did not roll back'; END IF;
END $$;
DELETE FROM "Page" WHERE name='qualification-obsolete';
INSERT INTO gmail_connection (id,"userId","googleAccountId","emailAddress",scope,"updatedAt") VALUES ('qualification-unbound','qualification-owner','qualification-unbound','unbound@example.test','synthetic',NOW());
SQL
if sql upgrade < libs/mercurial/database/prisma/migrations/20261006000000_canonical_schema/migration.sql > "$scratch/unbound.log" 2>&1; then
  printf 'Cleanup admitted an unbound mailbox.\n' >&2
  exit 1
fi
rg -q 'Unbound mailbox connection; cleanup stopped' "$scratch/unbound.log"
sql upgrade <<'SQL'
DO $$ BEGIN
  IF (SELECT count(*) FROM pg_tables WHERE schemaname='public')<>34 THEN RAISE EXCEPTION 'Rejected ownership cleanup did not roll back'; END IF;
END $$;
DELETE FROM gmail_connection WHERE id='qualification-unbound';
SQL
pnpm --filter @lpst/mercurial-database exec prisma migrate deploy
sql upgrade < scripts/mercurial/schema-assertions.sql
sql upgrade < scripts/mercurial/upgrade-assertions.sql
history upgrade "$scratch/upgrade-after.json"
node scripts/mercurial/verify-migration-history.mjs verify "$scratch/upgrade-after.json" "$scratch/upgrade-before.json"
pnpm --filter @lpst/mercurial-database exec prisma migrate deploy
history upgrade "$scratch/upgrade-repeat.json"
node scripts/mercurial/verify-migration-history.mjs verify "$scratch/upgrade-repeat.json" "$scratch/upgrade-after.json"

export DATABASE_URL="$MERCURIAL_TEST_DATABASE_URL"
bash scripts/mercurial/verify-source-recovery.sh
pnpm mercurial:test:database
printf 'Canonical fresh and upgrade migrations, checksums, no-op deploys, guards and real database suite passed.\n'
