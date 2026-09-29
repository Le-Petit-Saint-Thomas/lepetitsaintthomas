-- Durable collector status and independent attachment-processing leases.
ALTER TABLE "v2_gmail_checkpoint"
  ADD COLUMN "lastSuccessfulSyncAt" TIMESTAMP(3),
  ADD COLUMN "lastAttemptedSyncAt" TIMESTAMP(3),
  ADD COLUMN "lastErrorCode" TEXT;

ALTER TABLE "v2_gmail_message"
  ADD COLUMN "leaseToken" TEXT,
  ADD COLUMN "leaseUntil" TIMESTAMP(3),
  ADD COLUMN "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "revision" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "v2_gmail_message"
  ADD CONSTRAINT "v2_gmail_message_revision_check" CHECK ("revision" >= 0);

CREATE INDEX "v2_gmail_message_establishmentId_status_nextAttemptAt_idx"
  ON "v2_gmail_message"("establishmentId", "status", "nextAttemptAt");

-- Failed archive messages remain visible even if they have no valid PDF bytes.
ALTER TABLE "v2_archive_checkpoint"
  ADD COLUMN "issues" JSONB NOT NULL DEFAULT '[]';

ALTER TABLE "v2_archive_checkpoint"
  ADD CONSTRAINT "v2_archive_checkpoint_issues_array" CHECK (jsonb_typeof("issues") = 'array');
