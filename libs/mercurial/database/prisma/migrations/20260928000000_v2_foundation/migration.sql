-- CreateTable
CREATE TABLE "v2_document" (
    "id" TEXT NOT NULL,
    "establishmentId" TEXT NOT NULL,
    "contentHash" TEXT NOT NULL,
    "storageLocator" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "byteSize" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'queued',
    "issues" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "v2_document_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "v2_document_origin" (
    "id" TEXT NOT NULL,
    "establishmentId" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "externalId" TEXT,
    "connectionId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "v2_document_origin_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "v2_import_task" (
    "id" TEXT NOT NULL,
    "establishmentId" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'queued',
    "revision" INTEGER NOT NULL DEFAULT 0,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "leaseToken" TEXT,
    "leaseUntil" TIMESTAMP(3),
    "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastErrorCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "v2_import_task_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "v2_gmail_checkpoint" (
    "id" TEXT NOT NULL,
    "establishmentId" TEXT NOT NULL,
    "connectionId" TEXT NOT NULL,
    "historyId" TEXT,
    "catchUpHistoryId" TEXT,
    "pageToken" TEXT,
    "initialComplete" BOOLEAN NOT NULL DEFAULT false,
    "historyAfter" DATE,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "leaseToken" TEXT,
    "leaseUntil" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "v2_gmail_checkpoint_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "v2_gmail_message" (
    "id" TEXT NOT NULL,
    "establishmentId" TEXT NOT NULL,
    "checkpointId" TEXT NOT NULL,
    "gmailMessageId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'queued',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastErrorCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "v2_gmail_message_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "v2_invoice" (
    "id" TEXT NOT NULL,
    "establishmentId" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "ordinal" INTEGER NOT NULL,
    "identityKey" TEXT,
    "supplierKey" TEXT,
    "supplierName" TEXT,
    "invoiceNumber" TEXT,
    "invoiceDate" DATE,
    "status" TEXT NOT NULL,
    "reconciliation" TEXT NOT NULL,
    "reasons" JSONB NOT NULL,
    "extracted" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "v2_invoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "v2_invoice_line" (
    "id" TEXT NOT NULL,
    "establishmentId" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "variantKey" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "supplierReference" TEXT,
    "unit" TEXT,
    "baseQuantity" DECIMAL(28,8),
    "netAmount" DECIMAL(28,8),
    "unitPrice" DECIMAL(28,8),
    "status" TEXT NOT NULL,
    "reasons" JSONB NOT NULL,
    "printed" JSONB NOT NULL,

    CONSTRAINT "v2_invoice_line_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "v2_inventory" (
    "id" TEXT NOT NULL,
    "establishmentId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "v2_inventory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "v2_inventory_line" (
    "id" TEXT NOT NULL,
    "establishmentId" TEXT NOT NULL,
    "inventoryId" TEXT NOT NULL,
    "sourceLineId" TEXT,
    "variantKey" TEXT,
    "supplierName" TEXT,
    "supplierReference" TEXT,
    "description" TEXT NOT NULL,
    "unit" TEXT,
    "unitPrice" DECIMAL(28,8),
    "quantity" DECIMAL(28,8),
    "position" INTEGER NOT NULL,

    CONSTRAINT "v2_inventory_line_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "v2_export_snapshot" (
    "id" TEXT NOT NULL,
    "establishmentId" TEXT NOT NULL,
    "inventoryId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "date" DATE NOT NULL,
    "lines" JSONB NOT NULL,
    "total" DECIMAL(28,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "v2_export_snapshot_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "v2_document_establishmentId_createdAt_idx" ON "v2_document"("establishmentId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "v2_document_establishmentId_id_key" ON "v2_document"("establishmentId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "v2_document_establishmentId_contentHash_key" ON "v2_document"("establishmentId", "contentHash");

-- CreateIndex
CREATE INDEX "v2_document_origin_establishmentId_documentId_idx" ON "v2_document_origin"("establishmentId", "documentId");

-- CreateIndex
CREATE UNIQUE INDEX "v2_document_origin_establishmentId_kind_externalId_key" ON "v2_document_origin"("establishmentId", "kind", "externalId");

-- CreateIndex
CREATE INDEX "v2_import_task_establishmentId_status_nextAttemptAt_idx" ON "v2_import_task"("establishmentId", "status", "nextAttemptAt");

-- CreateIndex
CREATE UNIQUE INDEX "v2_import_task_establishmentId_id_key" ON "v2_import_task"("establishmentId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "v2_import_task_establishmentId_documentId_key" ON "v2_import_task"("establishmentId", "documentId");

-- CreateIndex
CREATE UNIQUE INDEX "v2_gmail_checkpoint_connectionId_key" ON "v2_gmail_checkpoint"("connectionId");

-- CreateIndex
CREATE UNIQUE INDEX "v2_gmail_checkpoint_establishmentId_id_key" ON "v2_gmail_checkpoint"("establishmentId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "v2_gmail_checkpoint_establishmentId_connectionId_key" ON "v2_gmail_checkpoint"("establishmentId", "connectionId");

-- CreateIndex
CREATE INDEX "v2_gmail_message_establishmentId_checkpointId_status_idx" ON "v2_gmail_message"("establishmentId", "checkpointId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "v2_gmail_message_establishmentId_checkpointId_gmailMessageI_key" ON "v2_gmail_message"("establishmentId", "checkpointId", "gmailMessageId");

-- CreateIndex
CREATE INDEX "v2_invoice_establishmentId_identityKey_idx" ON "v2_invoice"("establishmentId", "identityKey");

-- CreateIndex
CREATE INDEX "v2_invoice_establishmentId_invoiceDate_idx" ON "v2_invoice"("establishmentId", "invoiceDate");

-- CreateIndex
CREATE UNIQUE INDEX "v2_invoice_establishmentId_id_key" ON "v2_invoice"("establishmentId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "v2_invoice_establishmentId_documentId_ordinal_key" ON "v2_invoice"("establishmentId", "documentId", "ordinal");

-- CreateIndex
CREATE INDEX "v2_invoice_line_establishmentId_variantKey_idx" ON "v2_invoice_line"("establishmentId", "variantKey");

-- CreateIndex
CREATE UNIQUE INDEX "v2_invoice_line_establishmentId_id_key" ON "v2_invoice_line"("establishmentId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "v2_invoice_line_establishmentId_invoiceId_position_key" ON "v2_invoice_line"("establishmentId", "invoiceId", "position");

-- CreateIndex
CREATE INDEX "v2_inventory_establishmentId_date_idx" ON "v2_inventory"("establishmentId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "v2_inventory_establishmentId_id_key" ON "v2_inventory"("establishmentId", "id");

-- CreateIndex
CREATE INDEX "v2_inventory_line_establishmentId_inventoryId_position_idx" ON "v2_inventory_line"("establishmentId", "inventoryId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "v2_inventory_line_establishmentId_id_key" ON "v2_inventory_line"("establishmentId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "v2_inventory_line_establishmentId_inventoryId_sourceLineId_key" ON "v2_inventory_line"("establishmentId", "inventoryId", "sourceLineId");

-- CreateIndex
CREATE UNIQUE INDEX "v2_export_snapshot_establishmentId_id_key" ON "v2_export_snapshot"("establishmentId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "v2_export_snapshot_establishmentId_inventoryId_revision_key" ON "v2_export_snapshot"("establishmentId", "inventoryId", "revision");


-- Legacy relationMode remains prisma so no legacy rows are rewritten. All V2
-- references are real composite foreign keys: an id cannot cross tenant boundaries.
CREATE UNIQUE INDEX "gmail_connection_establishmentId_id_key" ON "gmail_connection"("establishmentId", "id");
ALTER TABLE "v2_document" ADD CONSTRAINT "v2_document_tenant_fk" FOREIGN KEY ("establishmentId") REFERENCES "establishment"("id") ON DELETE RESTRICT;
ALTER TABLE "v2_document_origin" ADD CONSTRAINT "v2_document_origin_tenant_fk" FOREIGN KEY ("establishmentId") REFERENCES "establishment"("id") ON DELETE RESTRICT;
ALTER TABLE "v2_import_task" ADD CONSTRAINT "v2_import_task_tenant_fk" FOREIGN KEY ("establishmentId") REFERENCES "establishment"("id") ON DELETE RESTRICT;
ALTER TABLE "v2_gmail_checkpoint" ADD CONSTRAINT "v2_gmail_checkpoint_tenant_fk" FOREIGN KEY ("establishmentId") REFERENCES "establishment"("id") ON DELETE RESTRICT;
ALTER TABLE "v2_gmail_message" ADD CONSTRAINT "v2_gmail_message_tenant_fk" FOREIGN KEY ("establishmentId") REFERENCES "establishment"("id") ON DELETE RESTRICT;
ALTER TABLE "v2_invoice" ADD CONSTRAINT "v2_invoice_tenant_fk" FOREIGN KEY ("establishmentId") REFERENCES "establishment"("id") ON DELETE RESTRICT;
ALTER TABLE "v2_invoice_line" ADD CONSTRAINT "v2_invoice_line_tenant_fk" FOREIGN KEY ("establishmentId") REFERENCES "establishment"("id") ON DELETE RESTRICT;
ALTER TABLE "v2_inventory" ADD CONSTRAINT "v2_inventory_tenant_fk" FOREIGN KEY ("establishmentId") REFERENCES "establishment"("id") ON DELETE RESTRICT;
ALTER TABLE "v2_inventory_line" ADD CONSTRAINT "v2_inventory_line_tenant_fk" FOREIGN KEY ("establishmentId") REFERENCES "establishment"("id") ON DELETE RESTRICT;
ALTER TABLE "v2_export_snapshot" ADD CONSTRAINT "v2_export_snapshot_tenant_fk" FOREIGN KEY ("establishmentId") REFERENCES "establishment"("id") ON DELETE RESTRICT;
ALTER TABLE "v2_document_origin" ADD CONSTRAINT "v2_document_origin_documentId_tenant_fk" FOREIGN KEY ("establishmentId", "documentId") REFERENCES "v2_document"("establishmentId", "id") ON DELETE RESTRICT;
ALTER TABLE "v2_document_origin" ADD CONSTRAINT "v2_document_origin_connectionId_tenant_fk" FOREIGN KEY ("establishmentId", "connectionId") REFERENCES "gmail_connection"("establishmentId", "id") ON DELETE RESTRICT;
ALTER TABLE "v2_import_task" ADD CONSTRAINT "v2_import_task_documentId_tenant_fk" FOREIGN KEY ("establishmentId", "documentId") REFERENCES "v2_document"("establishmentId", "id") ON DELETE RESTRICT;
ALTER TABLE "v2_gmail_checkpoint" ADD CONSTRAINT "v2_gmail_checkpoint_connectionId_tenant_fk" FOREIGN KEY ("establishmentId", "connectionId") REFERENCES "gmail_connection"("establishmentId", "id") ON DELETE RESTRICT;
ALTER TABLE "v2_gmail_message" ADD CONSTRAINT "v2_gmail_message_checkpointId_tenant_fk" FOREIGN KEY ("establishmentId", "checkpointId") REFERENCES "v2_gmail_checkpoint"("establishmentId", "id") ON DELETE RESTRICT;
ALTER TABLE "v2_invoice" ADD CONSTRAINT "v2_invoice_documentId_tenant_fk" FOREIGN KEY ("establishmentId", "documentId") REFERENCES "v2_document"("establishmentId", "id") ON DELETE RESTRICT;
ALTER TABLE "v2_invoice_line" ADD CONSTRAINT "v2_invoice_line_invoiceId_tenant_fk" FOREIGN KEY ("establishmentId", "invoiceId") REFERENCES "v2_invoice"("establishmentId", "id") ON DELETE RESTRICT;
ALTER TABLE "v2_inventory_line" ADD CONSTRAINT "v2_inventory_line_inventoryId_tenant_fk" FOREIGN KEY ("establishmentId", "inventoryId") REFERENCES "v2_inventory"("establishmentId", "id") ON DELETE RESTRICT;
ALTER TABLE "v2_inventory_line" ADD CONSTRAINT "v2_inventory_line_sourceLineId_tenant_fk" FOREIGN KEY ("establishmentId", "sourceLineId") REFERENCES "v2_invoice_line"("establishmentId", "id") ON DELETE RESTRICT;
ALTER TABLE "v2_export_snapshot" ADD CONSTRAINT "v2_export_snapshot_inventoryId_tenant_fk" FOREIGN KEY ("establishmentId", "inventoryId") REFERENCES "v2_inventory"("establishmentId", "id") ON DELETE RESTRICT;
ALTER TABLE "v2_document" ADD CONSTRAINT "v2_document_size_check" CHECK ("byteSize" > 0);
ALTER TABLE "v2_import_task" ADD CONSTRAINT "v2_import_task_revision_check" CHECK ("revision" >= 0 AND "attempts" >= 0);
ALTER TABLE "v2_gmail_checkpoint" ADD CONSTRAINT "v2_checkpoint_revision_check" CHECK ("revision" >= 0);
ALTER TABLE "v2_inventory" ADD CONSTRAINT "v2_inventory_revision_check" CHECK ("revision" >= 0);
ALTER TABLE "v2_invoice" ADD CONSTRAINT "v2_invoice_ordinal_check" CHECK ("ordinal" >= 0);
ALTER TABLE "v2_invoice_line" ADD CONSTRAINT "v2_invoice_line_values_check" CHECK ("position" > 0 AND ("unit" IS NULL OR "unit" IN ('kg','L','piece')) AND ("unitPrice" IS NULL OR "unitPrice" >= 0) AND ("baseQuantity" IS NULL OR "baseQuantity" >= 0));
ALTER TABLE "v2_inventory_line" ADD CONSTRAINT "v2_inventory_line_values_check" CHECK ("position" >= 0 AND ("unit" IS NULL OR "unit" IN ('kg','L','piece')) AND ("unitPrice" IS NULL OR "unitPrice" >= 0) AND ("quantity" IS NULL OR "quantity" >= 0));
ALTER TABLE "v2_export_snapshot" ADD CONSTRAINT "v2_export_revision_check" CHECK ("revision" >= 0);
CREATE FUNCTION v2_reject_export_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Export snapshots are immutable' USING ERRCODE = '55000';
END;
$$;
CREATE TRIGGER v2_export_immutable BEFORE UPDATE OR DELETE ON "v2_export_snapshot" FOR EACH ROW EXECUTE FUNCTION v2_reject_export_mutation();
