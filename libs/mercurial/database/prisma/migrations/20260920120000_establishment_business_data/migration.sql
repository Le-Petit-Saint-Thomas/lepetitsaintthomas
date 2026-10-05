-- AlterTable
ALTER TABLE "gmail_connection" ADD COLUMN "establishmentId" TEXT;
ALTER TABLE "gmail_connection" ADD COLUMN "historyMonths" INTEGER NOT NULL DEFAULT 12;
ALTER TABLE "gmail_connection" ADD COLUMN "historyAfter" TIMESTAMP(3);
ALTER TABLE "gmail_connection" ADD COLUMN "historyBefore" TIMESTAMP(3);
ALTER TABLE "gmail_connection" ADD COLUMN "initialSyncPageToken" TEXT;
ALTER TABLE "gmail_connection" ADD COLUMN "initialSyncComplete" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "gmail_connection" ADD COLUMN "catchUpHistoryId" TEXT;
ALTER TABLE "gmail_connection" ADD COLUMN "historyPageToken" TEXT;
ALTER TABLE "gmail_connection" ADD COLUMN "lastCompleteCollectionAt" TIMESTAMP(3);
ALTER TABLE "gmail_connection" ADD COLUMN "lastSuccessfulIntegrationAt" TIMESTAMP(3);

UPDATE "gmail_connection" SET "initialSyncComplete" = true WHERE "historyId" IS NOT NULL;

-- AlterTable
ALTER TABLE "gmail_oauth_state" ADD COLUMN "historyMonths" INTEGER;
ALTER TABLE "gmail_oauth_state" ADD COLUMN "historyAfter" TIMESTAMP(3);
ALTER TABLE "gmail_oauth_state" ADD COLUMN "historyBefore" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "establishment" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "timezone" TEXT NOT NULL DEFAULT 'Europe/Paris',
    "currency" TEXT NOT NULL DEFAULT 'EUR',
    "historyMonths" INTEGER NOT NULL DEFAULT 12,
    "demo" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "establishment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "establishment_member" (
    "id" TEXT NOT NULL,
    "establishmentId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'member',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "establishment_member_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "establishment_ledger" (
    "id" TEXT NOT NULL,
    "establishmentId" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "establishment_ledger_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "supplier" (
    "id" TEXT NOT NULL,
    "establishmentId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "aliases" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "supplier_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "catalog_product" (
    "id" TEXT NOT NULL,
    "establishmentId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "aliases" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "category" TEXT NOT NULL DEFAULT 'a-classer',
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "catalog_product_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "physical_stock" (
    "id" TEXT NOT NULL,
    "establishmentId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "quantity" DECIMAL(20,6),
    "version" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "physical_stock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "business_document" (
    "id" TEXT NOT NULL,
    "establishmentId" TEXT NOT NULL,
    "contentHash" TEXT NOT NULL,
    "storagePath" TEXT NOT NULL,
    "storageBackend" TEXT NOT NULL DEFAULT 'fs',
    "kind" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "supplier" TEXT,
    "invoiceDate" TIMESTAMP(3),
    "currency" TEXT NOT NULL DEFAULT 'EUR',
    "payload" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "business_document_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "business_line" (
    "id" TEXT NOT NULL,
    "establishmentId" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "productId" TEXT,
    "status" TEXT NOT NULL,
    "quantity" DECIMAL(20,6) NOT NULL,
    "unitPrice" DECIMAL(20,8),
    "netHT" DECIMAL(20,2),
    "payload" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "business_line_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inventory_close" (
    "id" TEXT NOT NULL,
    "establishmentId" TEXT NOT NULL,
    "closed" BOOLEAN NOT NULL DEFAULT false,
    "closedAt" TIMESTAMP(3),
    "closedBy" TEXT,
    "totalHT" DECIMAL(20,2) NOT NULL,
    "payload" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "inventory_close_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inventory_close_line" (
    "id" TEXT NOT NULL,
    "snapshotId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "productName" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "quantity" DECIMAL(20,6) NOT NULL,
    "unitPriceHT" DECIMAL(20,8),
    "valueHT" DECIMAL(20,2),

    CONSTRAINT "inventory_close_line_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "durable_task" (
    "id" TEXT NOT NULL,
    "establishmentId" TEXT,
    "connectionId" TEXT,
    "kind" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "cursor" JSONB,
    "progress" JSONB,
    "lastError" TEXT,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "durable_task_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "alert_event" (
    "id" TEXT NOT NULL,
    "establishmentId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "productId" TEXT,
    "documentId" TEXT,
    "message" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'open',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "alert_event_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "gmail_connection_establishmentId_idx" ON "gmail_connection"("establishmentId");
CREATE UNIQUE INDEX "establishment_member_establishmentId_userId_key" ON "establishment_member"("establishmentId", "userId");
CREATE INDEX "establishment_member_userId_idx" ON "establishment_member"("userId");
CREATE INDEX "establishment_member_establishmentId_idx" ON "establishment_member"("establishmentId");
CREATE UNIQUE INDEX "establishment_ledger_establishmentId_key" ON "establishment_ledger"("establishmentId");
CREATE UNIQUE INDEX "supplier_establishmentId_name_key" ON "supplier"("establishmentId", "name");
CREATE INDEX "supplier_establishmentId_idx" ON "supplier"("establishmentId");
CREATE INDEX "catalog_product_establishmentId_name_idx" ON "catalog_product"("establishmentId", "name");
CREATE INDEX "catalog_product_establishmentId_idx" ON "catalog_product"("establishmentId");
CREATE UNIQUE INDEX "physical_stock_productId_key" ON "physical_stock"("productId");
CREATE UNIQUE INDEX "physical_stock_establishmentId_productId_key" ON "physical_stock"("establishmentId", "productId");
CREATE INDEX "physical_stock_establishmentId_idx" ON "physical_stock"("establishmentId");
CREATE UNIQUE INDEX "business_document_establishmentId_contentHash_key" ON "business_document"("establishmentId", "contentHash");
CREATE INDEX "business_document_establishmentId_invoiceDate_idx" ON "business_document"("establishmentId", "invoiceDate");
CREATE INDEX "business_document_establishmentId_idx" ON "business_document"("establishmentId");
CREATE INDEX "business_line_establishmentId_productId_idx" ON "business_line"("establishmentId", "productId");
CREATE INDEX "business_line_documentId_idx" ON "business_line"("documentId");
CREATE INDEX "business_line_productId_idx" ON "business_line"("productId");
CREATE INDEX "inventory_close_establishmentId_createdAt_idx" ON "inventory_close"("establishmentId", "createdAt");
CREATE INDEX "inventory_close_line_snapshotId_idx" ON "inventory_close_line"("snapshotId");
CREATE INDEX "durable_task_establishmentId_status_idx" ON "durable_task"("establishmentId", "status");
CREATE INDEX "durable_task_connectionId_status_idx" ON "durable_task"("connectionId", "status");
CREATE INDEX "alert_event_establishmentId_status_idx" ON "alert_event"("establishmentId", "status");

-- AddForeignKey
ALTER TABLE "gmail_connection" ADD CONSTRAINT "gmail_connection_establishmentId_fkey" FOREIGN KEY ("establishmentId") REFERENCES "establishment"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "establishment_member" ADD CONSTRAINT "establishment_member_establishmentId_fkey" FOREIGN KEY ("establishmentId") REFERENCES "establishment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "establishment_member" ADD CONSTRAINT "establishment_member_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "establishment_ledger" ADD CONSTRAINT "establishment_ledger_establishmentId_fkey" FOREIGN KEY ("establishmentId") REFERENCES "establishment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "supplier" ADD CONSTRAINT "supplier_establishmentId_fkey" FOREIGN KEY ("establishmentId") REFERENCES "establishment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "catalog_product" ADD CONSTRAINT "catalog_product_establishmentId_fkey" FOREIGN KEY ("establishmentId") REFERENCES "establishment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "physical_stock" ADD CONSTRAINT "physical_stock_establishmentId_fkey" FOREIGN KEY ("establishmentId") REFERENCES "establishment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "physical_stock" ADD CONSTRAINT "physical_stock_productId_fkey" FOREIGN KEY ("productId") REFERENCES "catalog_product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "business_document" ADD CONSTRAINT "business_document_establishmentId_fkey" FOREIGN KEY ("establishmentId") REFERENCES "establishment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "business_line" ADD CONSTRAINT "business_line_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "business_document"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "business_line" ADD CONSTRAINT "business_line_productId_fkey" FOREIGN KEY ("productId") REFERENCES "catalog_product"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "inventory_close" ADD CONSTRAINT "inventory_close_establishmentId_fkey" FOREIGN KEY ("establishmentId") REFERENCES "establishment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory_close_line" ADD CONSTRAINT "inventory_close_line_snapshotId_fkey" FOREIGN KEY ("snapshotId") REFERENCES "inventory_close"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "durable_task" ADD CONSTRAINT "durable_task_establishmentId_fkey" FOREIGN KEY ("establishmentId") REFERENCES "establishment"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "alert_event" ADD CONSTRAINT "alert_event_establishmentId_fkey" FOREIGN KEY ("establishmentId") REFERENCES "establishment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
