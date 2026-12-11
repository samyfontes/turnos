-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "whatsappRemindedAt" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "Business" ADD COLUMN     "description" VARCHAR(280),
ADD COLUMN     "instagram" TEXT,
ADD COLUMN     "logoUpdatedAt" TIMESTAMPTZ(3);

-- CreateTable
CREATE TABLE "BusinessLogo" (
    "businessId" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "mime" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BusinessLogo_pkey" PRIMARY KEY ("businessId")
);

-- AddForeignKey
ALTER TABLE "BusinessLogo" ADD CONSTRAINT "BusinessLogo_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;
