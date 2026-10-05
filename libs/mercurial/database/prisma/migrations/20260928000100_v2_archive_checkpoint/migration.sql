-- CreateTable
CREATE TABLE "v2_archive_checkpoint" (
    "id" TEXT NOT NULL,
    "establishmentId" TEXT NOT NULL,
    "archiveHash" TEXT NOT NULL,
    "byteOffset" BIGINT NOT NULL DEFAULT 0,
    "messageCount" INTEGER NOT NULL DEFAULT 0,
    "complete" BOOLEAN NOT NULL DEFAULT false,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "leaseToken" TEXT,
    "leaseUntil" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "v2_archive_checkpoint_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "v2_archive_checkpoint_establishmentId_id_key" ON "v2_archive_checkpoint"("establishmentId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "v2_archive_checkpoint_establishmentId_archiveHash_key" ON "v2_archive_checkpoint"("establishmentId", "archiveHash");

ALTER TABLE "v2_archive_checkpoint" ADD CONSTRAINT "v2_archive_checkpoint_tenant_fk" FOREIGN KEY ("establishmentId") REFERENCES "establishment"("id") ON DELETE RESTRICT;
ALTER TABLE "v2_archive_checkpoint" ADD CONSTRAINT "v2_archive_checkpoint_progress_check" CHECK ("byteOffset" >= 0 AND "messageCount" >= 0 AND "revision" >= 0);
