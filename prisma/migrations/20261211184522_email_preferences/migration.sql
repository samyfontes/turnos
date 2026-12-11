-- AlterTable
ALTER TABLE "Business" ADD COLUMN     "emailConfirmations" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "emailReminders" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "ownerEmailAlerts" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "Customer" ADD COLUMN     "emailOptOutAt" TIMESTAMPTZ(3);
