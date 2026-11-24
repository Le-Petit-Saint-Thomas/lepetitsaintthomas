-- CreateEnum
CREATE TYPE "Category" AS ENUM ('RESTAURANT', 'WINEBAR');

-- CreateTable
CREATE TABLE "Booking" (
    "id" TEXT NOT NULL,
    "firstName" VARCHAR(255) NOT NULL,
    "lastName" VARCHAR(255) NOT NULL,
    "email" TEXT NOT NULL,
    "phone" VARCHAR(15) NOT NULL,
    "seats" SMALLINT NOT NULL,
    "arrivalDate" TIMESTAMP(3) NOT NULL,
    "comment" TEXT,
    "category" "Category" NOT NULL DEFAULT 'RESTAURANT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Booking_pkey" PRIMARY KEY ("id")
);
