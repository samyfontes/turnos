-- AlterTable
ALTER TABLE "Statement" ADD COLUMN     "paidPeriodEnd" TIMESTAMPTZ(3),
ADD COLUMN     "prevPeriodEnd" TIMESTAMPTZ(3),
ADD COLUMN     "prevSubStatus" "SubscriptionStatus";
