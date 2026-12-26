-- Migration: Add CSP Recommendation & Quotation Workflow
-- Safe to run multiple times (idempotent)

ALTER TYPE "RequisitionStatus" ADD VALUE IF NOT EXISTS 'RECOMMENDED_TO_CSP';
ALTER TYPE "RequisitionStatus" ADD VALUE IF NOT EXISTS 'QUOTATION_SUBMITTED';
ALTER TYPE "RequisitionStatus" ADD VALUE IF NOT EXISTS 'QUOTATION_ACCEPTED';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'CspQuotationStatus') THEN
    CREATE TYPE "CspQuotationStatus" AS ENUM ('REQUESTED', 'SUBMITTED', 'ACCEPTED', 'REJECTED');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "CspQuotation" (
  "id" TEXT NOT NULL,
  "requisitionId" TEXT NOT NULL,
  "cloudProviderId" TEXT NOT NULL,
  "quotationNo" TEXT,
  "status" "CspQuotationStatus" NOT NULL DEFAULT 'REQUESTED',
  "monthlyCost" DECIMAL(14,2),
  "totalCost" DECIMAL(14,2),
  "gstAmount" DECIMAL(14,2),
  "grandTotal" DECIMAL(14,2),
  "lineItems" JSONB,
  "validUntil" TIMESTAMP(3),
  "remarks" TEXT,
  "quotationDocUrl" TEXT,
  "recommendedById" TEXT,
  "recommendedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "submittedAt" TIMESTAMP(3),
  "decidedById" TEXT,
  "decidedAt" TIMESTAMP(3),
  "decisionRemarks" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CspQuotation_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CspQuotation_requisitionId_fkey" FOREIGN KEY ("requisitionId") REFERENCES "Requisition"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "CspQuotation_cloudProviderId_fkey" FOREIGN KEY ("cloudProviderId") REFERENCES "CloudProvider"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "CspQuotation_requisitionId_cloudProviderId_key" ON "CspQuotation"("requisitionId", "cloudProviderId");
CREATE INDEX IF NOT EXISTS "CspQuotation_requisitionId_idx" ON "CspQuotation"("requisitionId");
CREATE INDEX IF NOT EXISTS "CspQuotation_cloudProviderId_status_idx" ON "CspQuotation"("cloudProviderId", "status");
