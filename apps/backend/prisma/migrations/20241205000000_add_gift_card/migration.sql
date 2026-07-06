-- CreateTable
CREATE TABLE "GiftCard" (
    "id" TEXT NOT NULL,
    "giftId" TEXT NOT NULL,
    "paymentDate" TIMESTAMPTZ(3) NOT NULL,
    "customerName" VARCHAR(255) NOT NULL,
    "dailySequence" SMALLINT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "GiftCard_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "GiftCard_giftId_key" ON "GiftCard"("giftId");

-- CreateIndex
CREATE INDEX "GiftCard_paymentDate_idx" ON "GiftCard"("paymentDate");
