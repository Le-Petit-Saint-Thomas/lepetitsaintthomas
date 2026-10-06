-- The eight applied migrations remain immutable provenance.
-- Stop application writers and deploy only the matching canonical-schema image.
BEGIN;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '60s';
LOCK TABLE "gmail_attachment", "gmail_message", "inventory_close_line", "inventory_close", "business_line", "physical_stock", "business_document", "catalog_product", "supplier", "durable_task", "alert_event", "establishment_ledger", "Page", "gmail_connection" IN ACCESS EXCLUSIVE MODE;
DO $$
DECLARE name text; occupied boolean;
BEGIN
  FOREACH name IN ARRAY ARRAY['gmail_attachment','gmail_message','inventory_close_line','inventory_close','business_line','physical_stock','business_document','catalog_product','supplier','durable_task','alert_event','establishment_ledger','Page'] LOOP
    EXECUTE format('SELECT EXISTS (SELECT 1 FROM public.%I)', name) INTO occupied;
    IF occupied THEN RAISE EXCEPTION 'Obsolete table % is not empty; cleanup stopped', name; END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM gmail_connection WHERE "establishmentId" IS NULL) THEN RAISE EXCEPTION 'Unbound mailbox connection; cleanup stopped'; END IF;
END $$;

DROP TABLE "gmail_attachment";
DROP TABLE "gmail_message";
DROP TABLE "inventory_close_line";
DROP TABLE "inventory_close";
DROP TABLE "business_line";
DROP TABLE "physical_stock";
DROP TABLE "business_document";
DROP TABLE "catalog_product";
DROP TABLE "supplier";
DROP TABLE "durable_task";
DROP TABLE "alert_event";
DROP TABLE "establishment_ledger";
DROP TABLE "Page";

ALTER TABLE "v2_archive_checkpoint" RENAME TO "archive_checkpoint";
ALTER TABLE "v2_document" RENAME TO "document";
ALTER TABLE "v2_document_origin" RENAME TO "document_origin";
ALTER TABLE "v2_export_snapshot" RENAME TO "export_snapshot";
ALTER TABLE "v2_gmail_checkpoint" RENAME TO "gmail_checkpoint";
ALTER TABLE "v2_gmail_message" RENAME TO "gmail_message";
ALTER TABLE "v2_import_task" RENAME TO "import_task";
ALTER TABLE "v2_inventory" RENAME TO "inventory";
ALTER TABLE "v2_inventory_line" RENAME TO "inventory_line";
ALTER TABLE "v2_invoice" RENAME TO "invoice";
ALTER TABLE "v2_invoice_line" RENAME TO "invoice_line";

ALTER TABLE "archive_checkpoint" RENAME CONSTRAINT "v2_archive_checkpoint_issues_array" TO "archive_checkpoint_issues_array";
ALTER TABLE "archive_checkpoint" RENAME CONSTRAINT "v2_archive_checkpoint_pkey" TO "archive_checkpoint_pkey";
ALTER TABLE "archive_checkpoint" RENAME CONSTRAINT "v2_archive_checkpoint_progress_check" TO "archive_checkpoint_progress_check";
ALTER TABLE "archive_checkpoint" RENAME CONSTRAINT "v2_archive_checkpoint_tenant_fk" TO "archive_checkpoint_tenant_fk";
ALTER TABLE "document" RENAME CONSTRAINT "v2_document_pkey" TO "document_pkey";
ALTER TABLE "document" RENAME CONSTRAINT "v2_document_size_check" TO "document_size_check";
ALTER TABLE "document" RENAME CONSTRAINT "v2_document_tenant_fk" TO "document_tenant_fk";
ALTER TABLE "document_origin" RENAME CONSTRAINT "v2_document_origin_connectionId_tenant_fk" TO "document_origin_connectionId_tenant_fk";
ALTER TABLE "document_origin" RENAME CONSTRAINT "v2_document_origin_documentId_tenant_fk" TO "document_origin_documentId_tenant_fk";
ALTER TABLE "document_origin" RENAME CONSTRAINT "v2_document_origin_pkey" TO "document_origin_pkey";
ALTER TABLE "document_origin" RENAME CONSTRAINT "v2_document_origin_tenant_fk" TO "document_origin_tenant_fk";
ALTER TABLE "export_snapshot" RENAME CONSTRAINT "v2_export_revision_check" TO "export_snapshot_revision_check";
ALTER TABLE "export_snapshot" RENAME CONSTRAINT "v2_export_snapshot_inventoryId_tenant_fk" TO "export_snapshot_inventoryId_tenant_fk";
ALTER TABLE "export_snapshot" RENAME CONSTRAINT "v2_export_snapshot_pkey" TO "export_snapshot_pkey";
ALTER TABLE "export_snapshot" RENAME CONSTRAINT "v2_export_snapshot_tenant_fk" TO "export_snapshot_tenant_fk";
ALTER TABLE "gmail_checkpoint" RENAME CONSTRAINT "v2_checkpoint_revision_check" TO "gmail_checkpoint_revision_check";
ALTER TABLE "gmail_checkpoint" RENAME CONSTRAINT "v2_gmail_checkpoint_connectionId_tenant_fk" TO "gmail_checkpoint_connectionId_tenant_fk";
ALTER TABLE "gmail_checkpoint" RENAME CONSTRAINT "v2_gmail_checkpoint_pkey" TO "gmail_checkpoint_pkey";
ALTER TABLE "gmail_checkpoint" RENAME CONSTRAINT "v2_gmail_checkpoint_tenant_fk" TO "gmail_checkpoint_tenant_fk";
ALTER TABLE "gmail_message" RENAME CONSTRAINT "v2_gmail_message_checkpointId_tenant_fk" TO "gmail_message_checkpointId_tenant_fk";
ALTER TABLE "gmail_message" RENAME CONSTRAINT "v2_gmail_message_issues_array" TO "gmail_message_issues_array";
ALTER TABLE "gmail_message" RENAME CONSTRAINT "v2_gmail_message_pkey" TO "gmail_message_pkey";
ALTER TABLE "gmail_message" RENAME CONSTRAINT "v2_gmail_message_revision_check" TO "gmail_message_revision_check";
ALTER TABLE "gmail_message" RENAME CONSTRAINT "v2_gmail_message_tenant_fk" TO "gmail_message_tenant_fk";
ALTER TABLE "import_task" RENAME CONSTRAINT "v2_import_task_documentId_tenant_fk" TO "import_task_documentId_tenant_fk";
ALTER TABLE "import_task" RENAME CONSTRAINT "v2_import_task_pkey" TO "import_task_pkey";
ALTER TABLE "import_task" RENAME CONSTRAINT "v2_import_task_revision_check" TO "import_task_revision_check";
ALTER TABLE "import_task" RENAME CONSTRAINT "v2_import_task_tenant_fk" TO "import_task_tenant_fk";
ALTER TABLE "inventory" RENAME CONSTRAINT "v2_inventory_pkey" TO "inventory_pkey";
ALTER TABLE "inventory" RENAME CONSTRAINT "v2_inventory_revision_check" TO "inventory_revision_check";
ALTER TABLE "inventory" RENAME CONSTRAINT "v2_inventory_tenant_fk" TO "inventory_tenant_fk";
ALTER TABLE "inventory_line" RENAME CONSTRAINT "v2_inventory_line_inventoryId_tenant_fk" TO "inventory_line_inventoryId_tenant_fk";
ALTER TABLE "inventory_line" RENAME CONSTRAINT "v2_inventory_line_pkey" TO "inventory_line_pkey";
ALTER TABLE "inventory_line" RENAME CONSTRAINT "v2_inventory_line_sourceLineId_tenant_fk" TO "inventory_line_sourceLineId_tenant_fk";
ALTER TABLE "inventory_line" RENAME CONSTRAINT "v2_inventory_line_tenant_fk" TO "inventory_line_tenant_fk";
ALTER TABLE "inventory_line" RENAME CONSTRAINT "v2_inventory_line_values_check" TO "inventory_line_values_check";
ALTER TABLE "invoice" RENAME CONSTRAINT "v2_invoice_documentId_tenant_fk" TO "invoice_documentId_tenant_fk";
ALTER TABLE "invoice" RENAME CONSTRAINT "v2_invoice_ordinal_check" TO "invoice_ordinal_check";
ALTER TABLE "invoice" RENAME CONSTRAINT "v2_invoice_pkey" TO "invoice_pkey";
ALTER TABLE "invoice" RENAME CONSTRAINT "v2_invoice_tenant_fk" TO "invoice_tenant_fk";
ALTER TABLE "invoice_line" RENAME CONSTRAINT "v2_invoice_line_invoiceId_tenant_fk" TO "invoice_line_invoiceId_tenant_fk";
ALTER TABLE "invoice_line" RENAME CONSTRAINT "v2_invoice_line_pkey" TO "invoice_line_pkey";
ALTER TABLE "invoice_line" RENAME CONSTRAINT "v2_invoice_line_tenant_fk" TO "invoice_line_tenant_fk";
ALTER TABLE "invoice_line" RENAME CONSTRAINT "v2_invoice_line_values_check" TO "invoice_line_values_check";

ALTER INDEX "v2_archive_checkpoint_establishmentId_archiveHash_key" RENAME TO "archive_checkpoint_establishmentId_archiveHash_key";
ALTER INDEX "v2_archive_checkpoint_establishmentId_id_key" RENAME TO "archive_checkpoint_establishmentId_id_key";
ALTER INDEX "v2_document_establishmentId_contentHash_key" RENAME TO "document_establishmentId_contentHash_key";
ALTER INDEX "v2_document_establishmentId_createdAt_idx" RENAME TO "document_establishmentId_createdAt_idx";
ALTER INDEX "v2_document_establishmentId_id_key" RENAME TO "document_establishmentId_id_key";
ALTER INDEX "v2_document_origin_establishmentId_documentId_idx" RENAME TO "document_origin_establishmentId_documentId_idx";
ALTER INDEX "v2_document_origin_establishmentId_kind_externalId_key" RENAME TO "document_origin_establishmentId_kind_externalId_key";
ALTER INDEX "v2_export_snapshot_establishmentId_id_key" RENAME TO "export_snapshot_establishmentId_id_key";
ALTER INDEX "v2_export_snapshot_establishmentId_inventoryId_revision_key" RENAME TO "export_snapshot_establishmentId_inventoryId_revision_key";
ALTER INDEX "v2_gmail_checkpoint_connectionId_key" RENAME TO "gmail_checkpoint_connectionId_key";
ALTER INDEX "v2_gmail_checkpoint_establishmentId_connectionId_key" RENAME TO "gmail_checkpoint_establishmentId_connectionId_key";
ALTER INDEX "v2_gmail_checkpoint_establishmentId_id_key" RENAME TO "gmail_checkpoint_establishmentId_id_key";
ALTER INDEX "v2_gmail_message_establishmentId_checkpointId_gmailMessageI_key" RENAME TO "gmail_message_establishmentId_checkpointId_gmailMessageId_key";
ALTER INDEX "v2_gmail_message_establishmentId_checkpointId_status_idx" RENAME TO "gmail_message_establishmentId_checkpointId_status_idx";
ALTER INDEX "v2_gmail_message_establishmentId_status_nextAttemptAt_idx" RENAME TO "gmail_message_establishmentId_status_nextAttemptAt_idx";
ALTER INDEX "v2_import_task_establishmentId_documentId_key" RENAME TO "import_task_establishmentId_documentId_key";
ALTER INDEX "v2_import_task_establishmentId_id_key" RENAME TO "import_task_establishmentId_id_key";
ALTER INDEX "v2_import_task_establishmentId_status_nextAttemptAt_idx" RENAME TO "import_task_establishmentId_status_nextAttemptAt_idx";
ALTER INDEX "v2_inventory_establishmentId_date_idx" RENAME TO "inventory_establishmentId_date_idx";
ALTER INDEX "v2_inventory_establishmentId_id_key" RENAME TO "inventory_establishmentId_id_key";
ALTER INDEX "v2_inventory_line_establishmentId_id_key" RENAME TO "inventory_line_establishmentId_id_key";
ALTER INDEX "v2_inventory_line_establishmentId_inventoryId_position_idx" RENAME TO "inventory_line_establishmentId_inventoryId_position_idx";
ALTER INDEX "v2_inventory_line_establishmentId_inventoryId_sourceLineId_key" RENAME TO "inventory_line_establishmentId_inventoryId_sourceLineId_key";
ALTER INDEX "v2_invoice_establishmentId_documentId_ordinal_key" RENAME TO "invoice_establishmentId_documentId_ordinal_key";
ALTER INDEX "v2_invoice_establishmentId_id_key" RENAME TO "invoice_establishmentId_id_key";
ALTER INDEX "v2_invoice_establishmentId_identityKey_idx" RENAME TO "invoice_establishmentId_identityKey_idx";
ALTER INDEX "v2_invoice_establishmentId_invoiceDate_idx" RENAME TO "invoice_establishmentId_invoiceDate_idx";
ALTER INDEX "v2_invoice_line_establishmentId_id_key" RENAME TO "invoice_line_establishmentId_id_key";
ALTER INDEX "v2_invoice_line_establishmentId_invoiceId_position_key" RENAME TO "invoice_line_establishmentId_invoiceId_position_key";
ALTER INDEX "v2_invoice_line_establishmentId_variantKey_idx" RENAME TO "invoice_line_establishmentId_variantKey_idx";

-- PostgreSQL 18 catalogs named NOT NULL constraints; PostgreSQL 17 has none.
DO $$
DECLARE item record;
BEGIN
  FOR item IN SELECT r.relname,c.conname FROM pg_constraint c JOIN pg_class r ON r.oid=c.conrelid WHERE c.connamespace='public'::regnamespace AND c.contype='n' AND left(c.conname,3)='v2_' LOOP
    EXECUTE format('ALTER TABLE public.%I RENAME CONSTRAINT %I TO %I',item.relname,item.conname,substring(item.conname FROM 4));
  END LOOP;
END $$;

ALTER FUNCTION v2_reject_export_mutation() RENAME TO reject_export_mutation;
ALTER TRIGGER v2_export_immutable ON export_snapshot RENAME TO export_immutable;

ALTER TABLE gmail_connection
  DROP COLUMN "historyId",
  DROP COLUMN "syncState",
  DROP COLUMN "syncLeaseId",
  DROP COLUMN "syncLeaseUntil",
  DROP COLUMN "syncProcessedMessages",
  DROP COLUMN "syncTotalMessages",
  DROP COLUMN "syncDiscoveredDocuments",
  DROP COLUMN "syncImportedDocuments",
  DROP COLUMN "syncDuplicateDocuments",
  DROP COLUMN "syncFailureCount",
  DROP COLUMN "lastSuccessfulSyncAt",
  DROP COLUMN "lastAttemptedSyncAt",
  DROP COLUMN "lastError",
  DROP COLUMN "historyMonths",
  DROP COLUMN "historyBefore",
  DROP COLUMN "initialSyncPageToken",
  DROP COLUMN "initialSyncComplete",
  DROP COLUMN "catchUpHistoryId",
  DROP COLUMN "historyPageToken",
  DROP COLUMN "lastCompleteCollectionAt",
  DROP COLUMN "lastSuccessfulIntegrationAt",
  DROP COLUMN "refreshTokenExpiresAt",
  ALTER COLUMN "establishmentId" SET NOT NULL;
CREATE INDEX "gmail_connection_status_idx" ON gmail_connection(status);
ALTER TABLE gmail_oauth_state DROP COLUMN "historyMonths", DROP COLUMN "historyAfter", DROP COLUMN "historyBefore";

COMMIT;
