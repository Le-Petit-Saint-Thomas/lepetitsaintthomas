-- CreateEnum
CREATE TYPE "MenuType" AS ENUM ('takeaway', 'menu', 'valentine_day', 'christmas', 'new_year_eve');

-- CreateTable
CREATE TABLE "Menu" (
    "id" TEXT NOT NULL,
    "type" "MenuType" NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "pdfUrl" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Menu_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Menu_type_key" ON "Menu"("type");