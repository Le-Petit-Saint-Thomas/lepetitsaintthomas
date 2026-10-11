#!/usr/bin/env bash
# Genuine applied-ten migration upgrade with existing failed source receipts.
set -euo pipefail
cd "$(dirname "$0")/../.."
container="mercurial-source-recovery-${RANDOM}-$$"
scratch=$(mktemp -d "${TMPDIR:-/tmp}/mercurial-source-recovery.XXXXXX")
cleanup() { docker rm -f "$container" >/dev/null 2>&1 || true; rm -rf "$scratch"; }
trap cleanup EXIT
node scripts/mercurial/verify-migration-history.mjs prepare-codex "$scratch"
docker run --detach --name "$container" --env POSTGRES_HOST_AUTH_METHOD=trust --env POSTGRES_DB=sourceupgrade --publish 127.0.0.1::5432 postgres:18-alpine >/dev/null
for attempt in $(seq 1 30); do
  if docker exec "$container" pg_isready -U postgres >/dev/null 2>&1; then break; fi
  sleep 1
done
port=$(docker port "$container" 5432/tcp | sed 's/.*://')
export DATABASE_URL="postgresql://postgres@127.0.0.1:${port}/sourceupgrade"
sql() { docker exec -i "$container" psql -q -v ON_ERROR_STOP=1 -U postgres -d sourceupgrade; }
history() { docker exec "$container" psql -At -U postgres -d sourceupgrade -c 'SELECT json_agg(t ORDER BY migration_name) FROM (SELECT migration_name,checksum,finished_at,rolled_back_at,applied_steps_count FROM _prisma_migrations) t' > "$1"; }
pnpm --filter @lpst/mercurial-database exec prisma migrate deploy --config "$scratch/prisma.config.mjs"
history "$scratch/before.json"
sql <<'SQL'
INSERT INTO "user" (id,name,email,"updatedAt") VALUES ('source-owner','Synthetic','source-owner@example.test',NOW());
INSERT INTO establishment (id,name,"updatedAt") VALUES ('source-tenant','Synthetic',NOW());
INSERT INTO establishment_member (id,"establishmentId","userId",role) VALUES ('source-member','source-tenant','source-owner','owner');
INSERT INTO codex_mailbox (id,"establishmentId","ownerUserId","googleAccountId","emailAddress","linkId",attempts,revision,"bindingRevision","windowStart","windowEnd","pageToken","completedUntil","updatedAt")
VALUES ('source-mailbox','source-tenant','source-owner','source-google','synthetic@example.test','link_synthetic',2,7,3,'2026-01-01','2026-10-01','retained-cursor','2026-09-01',NOW());
INSERT INTO codex_message (id,"establishmentId","mailboxId","gmailMessageId",status,attempts,revision,"expectedAttachments",acknowledgments,"lastErrorCode","updatedAt")
VALUES ('source-failed','source-tenant','source-mailbox','source-message','failed',2,4,'["unsupported-first"]','[{"attachmentId":"unsupported-first","status":"failed","documentId":null,"errorCode":"invalid_response","externalId":"source-external"}]','source_failed',NOW());
CREATE TABLE source_qualification_before (table_name text PRIMARY KEY,rows jsonb);
INSERT INTO source_qualification_before
SELECT 'mailbox',jsonb_agg(to_jsonb(m) ORDER BY id) FROM codex_mailbox m
UNION ALL SELECT 'message',jsonb_agg(to_jsonb(m) ORDER BY id) FROM codex_message m;
SQL
pnpm --filter @lpst/mercurial-database exec prisma migrate deploy
sql <<'SQL'
DO $$ BEGIN
  IF (SELECT rows FROM source_qualification_before WHERE table_name='mailbox') IS DISTINCT FROM (SELECT jsonb_agg(to_jsonb(m) ORDER BY id) FROM codex_mailbox m)
    OR (SELECT rows FROM source_qualification_before WHERE table_name='message') IS DISTINCT FROM (SELECT jsonb_agg(to_jsonb(m)-'recoveryHistory' ORDER BY id) FROM codex_message m)
    OR EXISTS(SELECT 1 FROM codex_message WHERE "recoveryHistory"<>'[]'::jsonb)
  THEN RAISE EXCEPTION 'Source recovery upgrade changed existing receipts or counters'; END IF;
END $$;
DROP TABLE source_qualification_before;
SQL
sql < scripts/mercurial/schema-assertions.sql
history "$scratch/after.json"
node scripts/mercurial/verify-migration-history.mjs verify "$scratch/after.json" "$scratch/before.json"
pnpm --filter @lpst/mercurial-database exec prisma migrate deploy
history "$scratch/repeat.json"
node scripts/mercurial/verify-migration-history.mjs verify "$scratch/repeat.json" "$scratch/after.json"
printf 'Applied-ten upgrade preserved source rows, receipts, counters, windows and genuine migration ledger; no-op deploy passed.\n'
