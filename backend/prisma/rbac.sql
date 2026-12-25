-- Additive, idempotent migration for Dynamic RBAC & Invite Onboarding
-- Safe to run on existing Phase 1 databases without dropping data.

DO $$ BEGIN
  CREATE TYPE "RoleScope" AS ENUM ('PLATFORM', 'MAHAIT', 'DEPARTMENT', 'CSP', 'GLOBAL_AUDIT');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "Permission" (
  "id" text PRIMARY KEY,
  "key" text NOT NULL UNIQUE,
  "module" text NOT NULL,
  "description" text NOT NULL,
  "allowedScopes" "RoleScope"[] NOT NULL,
  "createdAt" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "Permission_module_idx" ON "Permission" ("module");

CREATE TABLE IF NOT EXISTS "DynamicRole" (
  "id" text PRIMARY KEY,
  "code" text NOT NULL,
  "name" text NOT NULL,
  "description" text,
  "scope" "RoleScope" NOT NULL,
  "departmentId" text REFERENCES "Department"("id") ON DELETE CASCADE,
  "isSystem" boolean NOT NULL DEFAULT false,
  "isActive" boolean NOT NULL DEFAULT true,
  "createdById" text,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "DynamicRole_code_departmentId_key" UNIQUE ("code", "departmentId")
);
-- PostgreSQL treats NULLs as distinct in UNIQUE constraints; enforce unique global template codes too.
CREATE UNIQUE INDEX IF NOT EXISTS "DynamicRole_global_code_key"
  ON "DynamicRole" ("code") WHERE "departmentId" IS NULL;
CREATE INDEX IF NOT EXISTS "DynamicRole_scope_departmentId_idx" ON "DynamicRole" ("scope", "departmentId");
CREATE INDEX IF NOT EXISTS "DynamicRole_isActive_idx" ON "DynamicRole" ("isActive");

CREATE TABLE IF NOT EXISTS "DynamicRolePermission" (
  "roleId" text NOT NULL REFERENCES "DynamicRole"("id") ON DELETE CASCADE,
  "permissionId" text NOT NULL REFERENCES "Permission"("id") ON DELETE CASCADE,
  PRIMARY KEY ("roleId", "permissionId")
);

CREATE TABLE IF NOT EXISTS "UserDynamicRole" (
  "id" text PRIMARY KEY,
  "userId" text NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "roleId" text NOT NULL REFERENCES "DynamicRole"("id") ON DELETE CASCADE,
  "assignedById" text,
  "assignedAt" timestamptz NOT NULL DEFAULT now(),
  "isActive" boolean NOT NULL DEFAULT true,
  CONSTRAINT "UserDynamicRole_userId_roleId_key" UNIQUE ("userId", "roleId")
);
CREATE INDEX IF NOT EXISTS "UserDynamicRole_userId_isActive_idx" ON "UserDynamicRole" ("userId", "isActive");
CREATE INDEX IF NOT EXISTS "UserDynamicRole_roleId_idx" ON "UserDynamicRole" ("roleId");

CREATE TABLE IF NOT EXISTS "UserInvite" (
  "id" text PRIMARY KEY,
  "email" text NOT NULL,
  "name" text NOT NULL,
  "designation" text,
  "scope" "RoleScope" NOT NULL,
  "legacyRole" "Role" NOT NULL,
  "departmentId" text REFERENCES "Department"("id") ON DELETE CASCADE,
  "cloudProviderId" text,
  "roleIds" text[] NOT NULL DEFAULT ARRAY[]::text[],
  "tokenHash" text NOT NULL UNIQUE,
  "expiresAt" timestamptz NOT NULL,
  "acceptedAt" timestamptz,
  "revokedAt" timestamptz,
  "invitedById" text NOT NULL,
  "createdAt" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "UserInvite_email_expiresAt_idx" ON "UserInvite" ("email", "expiresAt");
CREATE INDEX IF NOT EXISTS "UserInvite_departmentId_idx" ON "UserInvite" ("departmentId");
