BEGIN;
CREATE TABLE codex_mailbox (
  id TEXT PRIMARY KEY, "establishmentId" TEXT NOT NULL, "ownerUserId" TEXT NOT NULL,
  "googleAccountId" TEXT NOT NULL, "emailAddress" TEXT NOT NULL, "linkId" TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'connected', "syncState" TEXT NOT NULL DEFAULT 'idle',
  "bindingRevision" INTEGER NOT NULL DEFAULT 0, revision INTEGER NOT NULL DEFAULT 0,
  attempts INTEGER NOT NULL DEFAULT 0, "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "leaseToken" TEXT, "leaseUntil" TIMESTAMP(3), "windowStart" TIMESTAMP(3), "windowEnd" TIMESTAMP(3),
  "pageToken" TEXT, "enumerationDone" BOOLEAN NOT NULL DEFAULT FALSE,
  "completedUntil" TIMESTAMP(3), "rescanMonth" TEXT, "lastSuccessfulSyncAt" TIMESTAMP(3),
  "lastAttemptedSyncAt" TIMESTAMP(3), "lastErrorCode" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT codex_mailbox_establishment_fk FOREIGN KEY ("establishmentId") REFERENCES establishment(id) ON DELETE RESTRICT,
  CONSTRAINT codex_mailbox_owner_fk FOREIGN KEY ("ownerUserId") REFERENCES "user"(id) ON DELETE RESTRICT,
  CONSTRAINT codex_mailbox_counters CHECK (revision>=0 AND "bindingRevision">=0 AND attempts>=0),
  CONSTRAINT codex_mailbox_lease CHECK (("leaseToken" IS NULL)=("leaseUntil" IS NULL)),
  CONSTRAINT codex_mailbox_window CHECK (("windowStart" IS NULL)=("windowEnd" IS NULL) AND ("windowEnd" IS NULL OR "windowStart"<"windowEnd")),
  CONSTRAINT codex_mailbox_status CHECK (status IN ('connected','disconnected','suspended','error') AND "syncState" IN ('idle','running','error'))
);
CREATE UNIQUE INDEX "codex_mailbox_establishmentId_id_key" ON codex_mailbox("establishmentId",id);
CREATE UNIQUE INDEX "codex_mailbox_establishmentId_googleAccountId_key" ON codex_mailbox("establishmentId","googleAccountId");
CREATE INDEX "codex_mailbox_establishmentId_status_idx" ON codex_mailbox("establishmentId",status);
CREATE TABLE codex_message (
  id TEXT PRIMARY KEY, "establishmentId" TEXT NOT NULL, "mailboxId" TEXT NOT NULL, "gmailMessageId" TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued', attempts INTEGER NOT NULL DEFAULT 0, revision INTEGER NOT NULL DEFAULT 0,
  "expectedAttachments" JSONB, acknowledgments JSONB NOT NULL DEFAULT '[]', "lastErrorCode" TEXT,
  "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT codex_message_mailbox_fk FOREIGN KEY ("establishmentId","mailboxId") REFERENCES codex_mailbox("establishmentId",id) ON DELETE RESTRICT,
  CONSTRAINT codex_message_counters CHECK (revision>=0 AND attempts>=0),
  CONSTRAINT codex_message_manifest CHECK (jsonb_typeof(acknowledgments)='array' AND ("expectedAttachments" IS NULL OR jsonb_typeof("expectedAttachments")='array')),
  CONSTRAINT codex_message_status CHECK (status IN ('queued','completed','failed','suspended'))
);
CREATE UNIQUE INDEX "codex_message_establishmentId_mailboxId_gmailMessageId_key" ON codex_message("establishmentId","mailboxId","gmailMessageId");
CREATE INDEX "codex_message_establishmentId_mailboxId_status_idx" ON codex_message("establishmentId","mailboxId",status);
COMMIT;
