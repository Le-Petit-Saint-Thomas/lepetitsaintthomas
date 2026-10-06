-- Synthetic retained rows for the canonical-schema upgrade, never production.
INSERT INTO "user" (id,name,email,"updatedAt") VALUES ('qualification-owner','Synthetic','qualification@example.test',NOW());
INSERT INTO account (id,"accountId","providerId","userId","updatedAt") VALUES ('qualification-account','qualification-google','google','qualification-owner',NOW());
INSERT INTO session (id,token,"userId","expiresAt","updatedAt") VALUES ('qualification-session','qualification-token','qualification-owner',NOW()+INTERVAL '1 day',NOW());
INSERT INTO establishment (id,name,"updatedAt") VALUES ('qualification-tenant','Synthetic',NOW());
INSERT INTO establishment_member (id,"establishmentId","userId",role) VALUES ('qualification-membership','qualification-tenant','qualification-owner','owner');
INSERT INTO gmail_connection (id,"userId","googleAccountId","emailAddress",scope,"establishmentId","encryptedAccessToken","encryptedRefreshToken","historyAfter","updatedAt")
VALUES ('qualification-connection','qualification-owner','qualification-mailbox','qualification@gmail.com','https://www.googleapis.com/auth/gmail.readonly','qualification-tenant','synthetic-encrypted-access','synthetic-encrypted-refresh','2025-10-06',NOW());
INSERT INTO v2_gmail_checkpoint (id,"establishmentId","connectionId","historyId","initialComplete",revision,"updatedAt")
VALUES ('qualification-checkpoint','qualification-tenant','qualification-connection','314159',TRUE,4,NOW());
INSERT INTO v2_gmail_message (id,"establishmentId","checkpointId","gmailMessageId",status,attempts,issues,revision,"updatedAt")
VALUES ('qualification-message','qualification-tenant','qualification-checkpoint','qualification-remote-message','processed',2,'[{"partPath":"0.0","code":"attachment_missing"}]',3,NOW());
INSERT INTO v2_document (id,"establishmentId","contentHash","storageLocator",filename,"byteSize",status,"updatedAt")
VALUES ('qualification-document','qualification-tenant',repeat('a',64),'r2:invoice-docs/qualification.pdf','synthetic.pdf',100,'completed',NOW());
INSERT INTO v2_document_origin (id,"establishmentId","documentId",kind,"externalId","connectionId")
VALUES ('qualification-origin','qualification-tenant','qualification-document','gmail','qualification-connection:qualification-remote-message:0.1','qualification-connection');
INSERT INTO v2_import_task (id,"establishmentId","documentId",status,attempts,revision,"updatedAt")
VALUES ('qualification-task','qualification-tenant','qualification-document','completed',1,7,NOW());
INSERT INTO v2_invoice (id,"establishmentId","documentId",ordinal,status,reconciliation,reasons,extracted)
VALUES ('qualification-invoice','qualification-tenant','qualification-document',0,'accepted','balanced','[]','{"sentinel":"current-observation-preserved"}');
INSERT INTO v2_invoice_line (id,"establishmentId","invoiceId",position,"variantKey",description,unit,"baseQuantity","unitPrice",status,reasons,printed)
VALUES ('qualification-invoice-line','qualification-tenant','qualification-invoice',1,'qualification-variant','Synthetic','kg',2,15.60000001,'ready','[]','{"sentinel":"printed-preserved"}');
INSERT INTO v2_inventory (id,"establishmentId",date,revision,"updatedAt") VALUES ('qualification-inventory','qualification-tenant','2026-10-06',1,NOW());
INSERT INTO v2_inventory_line (id,"establishmentId","inventoryId","sourceLineId",description,unit,"unitPrice",quantity,position)
VALUES ('qualification-inventory-line','qualification-tenant','qualification-inventory','qualification-invoice-line','Synthetic','kg',15.60000001,2,0);
INSERT INTO v2_export_snapshot (id,"establishmentId","inventoryId",revision,date,lines,total)
VALUES ('qualification-export','qualification-tenant','qualification-inventory',1,'2026-10-06','[{"sentinel":"immutable-preserved"}]',31.20);
INSERT INTO v2_archive_checkpoint (id,"establishmentId","archiveHash","byteOffset","messageCount",complete,issues,revision,"updatedAt")
VALUES ('qualification-archive','qualification-tenant',repeat('c',64),9007199254740993,17,TRUE,'[]',5,NOW());

-- Metadata and complete current business rows must survive renaming unchanged.
CREATE SCHEMA qualification;
CREATE TABLE qualification.objects AS
SELECT 'relation' AS kind,oid,relowner AS owner,relacl::text AS acl FROM pg_class WHERE relnamespace='public'::regnamespace AND left(relname,3)='v2_'
UNION ALL SELECT 'function',oid,proowner,proacl::text FROM pg_proc WHERE pronamespace='public'::regnamespace AND left(proname,3)='v2_';
CREATE TABLE qualification.rows (name text PRIMARY KEY, rows jsonb);
DO $$ DECLARE name text; rows jsonb; BEGIN
  FOR name IN SELECT tablename FROM pg_tables WHERE schemaname='public' AND left(tablename,3)='v2_' LOOP
    EXECUTE format('SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM public.%I t',name) INTO rows;
    INSERT INTO qualification.rows VALUES (substring(name FROM 4),rows);
  END LOOP;
END $$;
