-- Run against disposable qualification databases only. Test writes roll back.
BEGIN;
DO $$
DECLARE actual text[]; expected text[];
BEGIN
  SELECT array_agg(tablename ORDER BY tablename) INTO actual FROM pg_tables WHERE schemaname='public';
  SELECT array_agg(name ORDER BY name) INTO expected FROM unnest(ARRAY[
    '_prisma_migrations','user','session','account','verification','rateLimit',
    'establishment','establishment_member','gmail_connection','gmail_oauth_state',
    'document','document_origin','import_task','gmail_checkpoint','gmail_message',
    'invoice','invoice_line','inventory','inventory_line','export_snapshot','archive_checkpoint',
    'codex_mailbox','codex_message'
  ]) AS name;
  IF actual IS DISTINCT FROM expected THEN RAISE EXCEPTION 'Canonical table set mismatch: %', actual; END IF;
  IF EXISTS (SELECT 1 FROM pg_class WHERE relnamespace='public'::regnamespace AND left(relname,3)='v2_')
    OR EXISTS (SELECT 1 FROM pg_constraint WHERE connamespace='public'::regnamespace AND left(conname,3)='v2_')
    OR EXISTS (SELECT 1 FROM pg_proc WHERE pronamespace='public'::regnamespace AND left(proname,3)='v2_')
    OR EXISTS (SELECT 1 FROM pg_trigger t JOIN pg_class r ON r.oid=t.tgrelid WHERE r.relnamespace='public'::regnamespace AND left(t.tgname,3)='v2_')
  THEN RAISE EXCEPTION 'Retired versioned database object remains'; END IF;
  IF (SELECT count(*) FROM pg_constraint c JOIN pg_class r ON r.oid=c.conrelid
      WHERE r.relname IN ('document','document_origin','import_task','gmail_checkpoint','gmail_message','invoice','invoice_line','inventory','inventory_line','export_snapshot','archive_checkpoint')
      AND r.relnamespace='public'::regnamespace AND c.contype='f' AND c.convalidated AND c.confdeltype='r') <> 21
  THEN RAISE EXCEPTION 'Tenant foreign keys changed'; END IF;
  IF (SELECT count(*) FROM pg_constraint c JOIN pg_class r ON r.oid=c.conrelid
      WHERE r.relname IN ('document','document_origin','import_task','gmail_checkpoint','gmail_message','invoice','invoice_line','inventory','inventory_line','export_snapshot','archive_checkpoint')
      AND r.relnamespace='public'::regnamespace AND c.contype='c' AND c.convalidated) <> 12
  THEN RAISE EXCEPTION 'Business checks changed'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger t JOIN pg_proc p ON p.oid=t.tgfoid
      WHERE t.tgrelid='public.export_snapshot'::regclass AND t.tgname='export_immutable'
      AND p.proname='reject_export_mutation' AND t.tgenabled='O')
  THEN RAISE EXCEPTION 'Immutable export trigger changed'; END IF;
  IF EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid='public.gmail_connection'::regclass AND attname='establishmentId' AND NOT attnotnull)
  THEN RAISE EXCEPTION 'Mailbox ownership remains nullable'; END IF;
  IF to_regclass('public."gmail_message_establishmentId_checkpointId_gmailMessageId_key"') IS NULL
  THEN RAISE EXCEPTION 'Canonical Gmail unique index missing'; END IF;
  IF (SELECT count(*) FROM pg_constraint c JOIN pg_class r ON r.oid=c.conrelid WHERE r.relname IN ('codex_mailbox','codex_message') AND r.relnamespace='public'::regnamespace AND c.contype='f' AND c.convalidated AND c.confdeltype='r')<>3
    OR (SELECT count(*) FROM pg_constraint c JOIN pg_class r ON r.oid=c.conrelid WHERE r.relname IN ('codex_mailbox','codex_message') AND r.relnamespace='public'::regnamespace AND c.contype='c' AND c.convalidated)<>8
  THEN RAISE EXCEPTION 'Codex source constraints missing'; END IF;
END $$;

INSERT INTO establishment (id,name,"updatedAt") VALUES ('qualification-immutability','Synthetic',NOW());
INSERT INTO "user" (id,name,email,"updatedAt") VALUES ('qualification-codex-owner','Synthetic','qualification-codex@example.test',NOW());
INSERT INTO codex_mailbox (id,"establishmentId","ownerUserId","googleAccountId","emailAddress","linkId","updatedAt") VALUES ('qualification-codex','qualification-immutability','qualification-codex-owner','synthetic','synthetic@example.test','link_synthetic',NOW());
INSERT INTO inventory (id,"establishmentId",date,"updatedAt") VALUES ('qualification-immutability','qualification-immutability','2026-10-06',NOW());
INSERT INTO export_snapshot (id,"establishmentId","inventoryId",revision,date,lines,total)
VALUES ('qualification-immutability','qualification-immutability','qualification-immutability',0,'2026-10-06','[]',0);
DO $$ BEGIN
  BEGIN
    UPDATE export_snapshot SET total=99 WHERE id='qualification-immutability';
    RAISE EXCEPTION 'Direct SQL export update was admitted';
  EXCEPTION WHEN SQLSTATE '55000' THEN NULL; END;
  BEGIN
    DELETE FROM export_snapshot WHERE id='qualification-immutability';
    RAISE EXCEPTION 'Direct SQL export delete was admitted';
  EXCEPTION WHEN SQLSTATE '55000' THEN NULL; END;
  IF (SELECT total FROM export_snapshot WHERE id='qualification-immutability') <> 0 THEN RAISE EXCEPTION 'Export changed'; END IF;
  BEGIN
    INSERT INTO import_task (id,"establishmentId","documentId","updatedAt") VALUES ('qualification-foreign','qualification-immutability','absent-document',NOW());
    RAISE EXCEPTION 'Foreign document reference was admitted';
  EXCEPTION WHEN foreign_key_violation THEN NULL; END;
  BEGIN
    UPDATE inventory SET revision=-1 WHERE id='qualification-immutability';
    RAISE EXCEPTION 'Invalid inventory revision was admitted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    INSERT INTO codex_message(id,"establishmentId","mailboxId","gmailMessageId","updatedAt") VALUES ('qualification-codex-foreign','absent-establishment','qualification-codex','one',NOW());
    RAISE EXCEPTION 'Foreign Codex mailbox reference was admitted';
  EXCEPTION WHEN foreign_key_violation THEN NULL; END;
  BEGIN
    UPDATE codex_mailbox SET "leaseToken"='unpaired' WHERE id='qualification-codex';
    RAISE EXCEPTION 'Unpaired Codex lease was admitted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    UPDATE codex_mailbox SET attempts=-1 WHERE id='qualification-codex';
    RAISE EXCEPTION 'Negative Codex attempts were admitted';
  EXCEPTION WHEN check_violation THEN NULL; END;
END $$;
ROLLBACK;
