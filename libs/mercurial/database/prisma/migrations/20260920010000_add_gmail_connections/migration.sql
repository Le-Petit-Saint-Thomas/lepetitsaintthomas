-- CreateTable
CREATE TABLE "gmail_connection" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "googleAccountId" TEXT NOT NULL,
    "emailAddress" TEXT NOT NULL,
    "encryptedAccessToken" TEXT,
    "encryptedRefreshToken" TEXT,
    "accessTokenExpiresAt" TIMESTAMP(3),
    "refreshTokenExpiresAt" TIMESTAMP(3),
    "scope" TEXT NOT NULL,
    "historyId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'connected',
    "syncState" TEXT NOT NULL DEFAULT 'idle',
    "syncLeaseId" TEXT,
    "syncLeaseUntil" TIMESTAMP(3),
    "syncProcessedMessages" INTEGER NOT NULL DEFAULT 0,
    "syncTotalMessages" INTEGER NOT NULL DEFAULT 0,
    "syncDiscoveredDocuments" INTEGER NOT NULL DEFAULT 0,
    "syncImportedDocuments" INTEGER NOT NULL DEFAULT 0,
    "syncDuplicateDocuments" INTEGER NOT NULL DEFAULT 0,
    "syncFailureCount" INTEGER NOT NULL DEFAULT 0,
    "lastSuccessfulSyncAt" TIMESTAMP(3),
    "lastAttemptedSyncAt" TIMESTAMP(3),
    "lastError" TEXT,
    "disconnectedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "gmail_connection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gmail_oauth_state" (
    "id" TEXT NOT NULL,
    "stateHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "redirectPath" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gmail_oauth_state_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gmail_message" (
    "id" TEXT NOT NULL,
    "connectionId" TEXT NOT NULL,
    "gmailMessageId" TEXT NOT NULL,
    "historyId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'processing',
    "attemptCount" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "processedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "gmail_message_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gmail_attachment" (
    "id" TEXT NOT NULL,
    "connectionId" TEXT NOT NULL,
    "messageId" TEXT NOT NULL,
    "gmailAttachmentId" TEXT,
    "partPath" TEXT NOT NULL,
    "filename" TEXT,
    "contentHash" TEXT,
    "status" TEXT NOT NULL DEFAULT 'processing',
    "error" TEXT,
    "importedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "gmail_attachment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "gmail_connection_userId_googleAccountId_key" ON "gmail_connection"("userId", "googleAccountId");
CREATE INDEX "gmail_connection_userId_idx" ON "gmail_connection"("userId");
CREATE INDEX "gmail_connection_status_syncLeaseUntil_idx" ON "gmail_connection"("status", "syncLeaseUntil");
CREATE UNIQUE INDEX "gmail_oauth_state_stateHash_key" ON "gmail_oauth_state"("stateHash");
CREATE INDEX "gmail_oauth_state_userId_idx" ON "gmail_oauth_state"("userId");
CREATE INDEX "gmail_oauth_state_expiresAt_idx" ON "gmail_oauth_state"("expiresAt");
CREATE UNIQUE INDEX "gmail_message_connectionId_gmailMessageId_key" ON "gmail_message"("connectionId", "gmailMessageId");
CREATE INDEX "gmail_message_connectionId_status_idx" ON "gmail_message"("connectionId", "status");
CREATE UNIQUE INDEX "gmail_attachment_connectionId_messageId_partPath_key" ON "gmail_attachment"("connectionId", "messageId", "partPath");
CREATE INDEX "gmail_attachment_messageId_idx" ON "gmail_attachment"("messageId");
CREATE INDEX "gmail_attachment_connectionId_status_idx" ON "gmail_attachment"("connectionId", "status");

-- AddForeignKey
ALTER TABLE "gmail_connection" ADD CONSTRAINT "gmail_connection_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "gmail_oauth_state" ADD CONSTRAINT "gmail_oauth_state_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "gmail_message" ADD CONSTRAINT "gmail_message_connectionId_fkey" FOREIGN KEY ("connectionId") REFERENCES "gmail_connection"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "gmail_attachment" ADD CONSTRAINT "gmail_attachment_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "gmail_message"("id") ON DELETE CASCADE ON UPDATE CASCADE;
