-- AlterEnum
ALTER TYPE "PaymentLedgerStatus" ADD VALUE 'DELIVERY_CONFIRMED';

-- AlterEnum
ALTER TYPE "RequisitionStatus" ADD VALUE 'TECH_APPROVED';

-- AlterTable
ALTER TABLE "CloudProvider" ADD COLUMN     "agreement" TEXT,
ADD COLUMN     "agreementExpiry" TIMESTAMP(3),
ADD COLUMN     "bankEvidence" TEXT,
ADD COLUMN     "platform" TEXT,
ADD COLUMN     "residencyDeclaration" TEXT,
ADD COLUMN     "securityCertificate" TEXT;

-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN     "adviceNo" TEXT,
ADD COLUMN     "usageId" TEXT;

-- AlterTable
ALTER TABLE "Project" ADD COLUMN     "budgetHead" TEXT,
ADD COLUMN     "ddoCode" TEXT,
ADD COLUMN     "legacyAccount" TEXT,
ADD COLUMN     "validUntil" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Requisition" ADD COLUMN     "reviewerId" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "sessionVersion" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "Usage" (
    "id" TEXT NOT NULL,
    "workOrderId" TEXT NOT NULL,
    "start" TIMESTAMP(3) NOT NULL,
    "end" TIMESTAMP(3) NOT NULL,
    "items" JSONB NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Usage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Ticket" (
    "id" TEXT NOT NULL,
    "workOrderId" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "resolution" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "Ticket_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Usage_createdAt_id_idx" ON "Usage"("createdAt", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Usage_workOrderId_start_key" ON "Usage"("workOrderId", "start");

-- CreateIndex
CREATE INDEX "Ticket_workOrderId_createdAt_idx" ON "Ticket"("workOrderId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_usageId_key" ON "Invoice"("usageId");

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_adviceNo_key" ON "Invoice"("adviceNo");

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_usageId_fkey" FOREIGN KEY ("usageId") REFERENCES "Usage"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Usage" ADD CONSTRAINT "Usage_workOrderId_fkey" FOREIGN KEY ("workOrderId") REFERENCES "WorkOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ticket" ADD CONSTRAINT "Ticket_workOrderId_fkey" FOREIGN KEY ("workOrderId") REFERENCES "WorkOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
