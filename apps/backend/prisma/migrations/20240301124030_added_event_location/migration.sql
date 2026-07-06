-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "eventLocation" TEXT,
ALTER COLUMN "seats" DROP NOT NULL,
ALTER COLUMN "arrivalDate" DROP NOT NULL;
