-- Optimistic concurrency guard for the whole-ledger payload. Every accepted
-- mutation replaces the payload only when the revision it read is still
-- current; concurrent writers retry against the fresh payload.
ALTER TABLE "establishment_ledger" ADD COLUMN "revision" INTEGER NOT NULL DEFAULT 0;
