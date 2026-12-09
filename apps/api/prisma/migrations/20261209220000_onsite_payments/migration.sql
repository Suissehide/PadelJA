-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "clientRef" TEXT,
ADD COLUMN     "recordedById" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Payment_clientRef_key" ON "Payment"("clientRef");

