-- AlterEnum
ALTER TYPE "Category" ADD VALUE 'CATERING';

-- AlterTable
ALTER TABLE "Booking" ALTER COLUMN "category" DROP DEFAULT;
