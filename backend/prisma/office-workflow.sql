-- Additive, idempotent migration for Office Management & Delivery Workflow (Deliverables 07-12)
-- Safe to run on existing Phase 1 databases without dropping data.

DO $$ BEGIN
  CREATE TYPE "AssignmentStatus" AS ENUM ('ACTIVE', 'ON_HOLD', 'COMPLETED', 'RELEASED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "TaskPriority" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "TaskStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'BLOCKED', 'COMPLETED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "ReassignEntityType" AS ENUM ('TASK', 'ASSIGNMENT', 'REQUISITION', 'INVOICE');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "HandoverCategory" AS ENUM ('TEST_CASE', 'UAT', 'ISSUE', 'GUIDE', 'TRAINING', 'DEPLOYMENT', 'SIGN_OFF');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "HandoverStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'PASSED', 'FAILED', 'SIGNED_OFF', 'CLOSED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "Office" (
  "id" text PRIMARY KEY,
  "code" text NOT NULL UNIQUE,
  "name" text NOT NULL,
  "teamName" text,
  "location" text,
  "departmentId" text REFERENCES "Department"("id") ON DELETE SET NULL,
  "parentOfficeId" text REFERENCES "Office"("id") ON DELETE SET NULL,
  "headOfficerId" text,
  "isActive" boolean NOT NULL DEFAULT true,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "Office_departmentId_idx" ON "Office" ("departmentId");
CREATE INDEX IF NOT EXISTS "Office_parentOfficeId_idx" ON "Office" ("parentOfficeId");
CREATE INDEX IF NOT EXISTS "Office_isActive_idx" ON "Office" ("isActive");

-- Additive columns on User
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "employeeCode" text;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "officeId" text REFERENCES "Office"("id") ON DELETE SET NULL;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "supervisorId" text REFERENCES "User"("id") ON DELETE SET NULL;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "postingStartDate" timestamptz;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "postingEndDate" timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS "User_employeeCode_key" ON "User" ("employeeCode") WHERE "employeeCode" IS NOT NULL;
CREATE INDEX IF NOT EXISTS "User_officeId_idx" ON "User" ("officeId");
CREATE INDEX IF NOT EXISTS "User_supervisorId_idx" ON "User" ("supervisorId");

CREATE TABLE IF NOT EXISTS "OfficerPosting" (
  "id" text PRIMARY KEY,
  "userId" text NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "officeId" text REFERENCES "Office"("id") ON DELETE SET NULL,
  "departmentId" text REFERENCES "Department"("id") ON DELETE SET NULL,
  "designation" text NOT NULL,
  "portalRole" "Role" NOT NULL,
  "supervisorId" text REFERENCES "User"("id") ON DELETE SET NULL,
  "startDate" timestamptz NOT NULL,
  "endDate" timestamptz,
  "reason" text,
  "isCurrent" boolean NOT NULL DEFAULT true,
  "recordedById" text,
  "createdAt" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "OfficerPosting_userId_isCurrent_idx" ON "OfficerPosting" ("userId", "isCurrent");
CREATE INDEX IF NOT EXISTS "OfficerPosting_officeId_idx" ON "OfficerPosting" ("officeId");
CREATE INDEX IF NOT EXISTS "OfficerPosting_departmentId_idx" ON "OfficerPosting" ("departmentId");

CREATE TABLE IF NOT EXISTS "ProjectAssignment" (
  "id" text PRIMARY KEY,
  "projectId" text NOT NULL REFERENCES "Project"("id") ON DELETE CASCADE,
  "userId" text NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "isLead" boolean NOT NULL DEFAULT false,
  "responsibilities" text NOT NULL,
  "allocationPercent" numeric(5,2) NOT NULL DEFAULT 0,
  "startDate" timestamptz NOT NULL,
  "endDate" timestamptz,
  "milestones" jsonb,
  "status" "AssignmentStatus" NOT NULL DEFAULT 'ACTIVE',
  "previousOwnerId" text,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "ProjectAssignment_projectId_status_idx" ON "ProjectAssignment" ("projectId", "status");
CREATE INDEX IF NOT EXISTS "ProjectAssignment_userId_status_idx" ON "ProjectAssignment" ("userId", "status");

CREATE TABLE IF NOT EXISTS "WorkTask" (
  "id" text PRIMARY KEY,
  "taskNo" text NOT NULL UNIQUE,
  "title" text NOT NULL,
  "description" text,
  "projectId" text REFERENCES "Project"("id") ON DELETE SET NULL,
  "officeId" text REFERENCES "Office"("id") ON DELETE SET NULL,
  "assignedToId" text NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT,
  "previousOwnerId" text REFERENCES "User"("id") ON DELETE SET NULL,
  "createdById" text REFERENCES "User"("id") ON DELETE SET NULL,
  "sourceType" text,
  "sourceId" text,
  "priority" "TaskPriority" NOT NULL DEFAULT 'MEDIUM',
  "status" "TaskStatus" NOT NULL DEFAULT 'OPEN',
  "dueDate" timestamptz,
  "progressNote" text,
  "completedAt" timestamptz,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "WorkTask_assignedToId_status_idx" ON "WorkTask" ("assignedToId", "status");
CREATE INDEX IF NOT EXISTS "WorkTask_projectId_idx" ON "WorkTask" ("projectId");
CREATE INDEX IF NOT EXISTS "WorkTask_officeId_idx" ON "WorkTask" ("officeId");
CREATE INDEX IF NOT EXISTS "WorkTask_dueDate_idx" ON "WorkTask" ("dueDate");

CREATE TABLE IF NOT EXISTS "WorkReassignment" (
  "id" text PRIMARY KEY,
  "entityType" "ReassignEntityType" NOT NULL,
  "entityId" text NOT NULL,
  "title" text NOT NULL,
  "fromOfficerId" text NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT,
  "toOfficerId" text NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT,
  "reason" text NOT NULL,
  "effectiveDate" timestamptz NOT NULL,
  "reassignedById" text NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT,
  "createdAt" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "WorkReassignment_entityType_entityId_idx" ON "WorkReassignment" ("entityType", "entityId");
CREATE INDEX IF NOT EXISTS "WorkReassignment_fromOfficerId_idx" ON "WorkReassignment" ("fromOfficerId");
CREATE INDEX IF NOT EXISTS "WorkReassignment_toOfficerId_idx" ON "WorkReassignment" ("toOfficerId");
CREATE INDEX IF NOT EXISTS "WorkReassignment_createdAt_idx" ON "WorkReassignment" ("createdAt");

CREATE TABLE IF NOT EXISTS "HandoverItem" (
  "id" text PRIMARY KEY,
  "code" text NOT NULL UNIQUE,
  "category" "HandoverCategory" NOT NULL,
  "title" text NOT NULL,
  "module" text,
  "owner" text,
  "severity" text,
  "status" "HandoverStatus" NOT NULL DEFAULT 'PENDING',
  "evidenceUrl" text,
  "notes" text,
  "signedOffById" text REFERENCES "User"("id") ON DELETE SET NULL,
  "signedOffAt" timestamptz,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "HandoverItem_category_status_idx" ON "HandoverItem" ("category", "status");
