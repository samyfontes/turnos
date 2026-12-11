-- CreateEnum
CREATE TYPE "BillingPlan" AS ENUM ('FIXED', 'PER_BOOKING');

-- CreateEnum
CREATE TYPE "StatementStatus" AS ENUM ('DRAFT', 'SENT', 'PAID', 'VOID');

-- AlterTable
ALTER TABLE "Subscription" ADD COLUMN     "capArs" INTEGER,
ADD COLUMN     "discountPct" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "discountUntil" TIMESTAMPTZ(3),
ADD COLUMN     "includedBookings" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "perBookingArs" INTEGER NOT NULL DEFAULT 300,
ADD COLUMN     "plan" "BillingPlan" NOT NULL DEFAULT 'FIXED',
ADD COLUMN     "whatsappAutoArs" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "Statement" (
    "id" TEXT NOT NULL,
    "number" SERIAL NOT NULL,
    "businessId" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "status" "StatementStatus" NOT NULL DEFAULT 'DRAFT',
    "plan" "BillingPlan" NOT NULL,
    "lines" JSONB NOT NULL,
    "metrics" JSONB NOT NULL,
    "totalArs" INTEGER NOT NULL,
    "dueAt" TIMESTAMPTZ(3) NOT NULL,
    "sentAt" TIMESTAMPTZ(3),
    "paidAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Statement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Statement_number_key" ON "Statement"("number");

-- CreateIndex
CREATE UNIQUE INDEX "Statement_businessId_period_key" ON "Statement"("businessId", "period");

-- AddForeignKey
ALTER TABLE "Statement" ADD CONSTRAINT "Statement_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;
