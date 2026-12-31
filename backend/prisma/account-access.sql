-- Apply before deploying the updated Prisma client. Existing users keep their passwords.
BEGIN;
ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "temporaryPasswordExpiresAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "resetCodeHash" TEXT,
  ADD COLUMN IF NOT EXISTS "resetCodeExpiresAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "resetAttempts" INTEGER NOT NULL DEFAULT 0;
COMMIT;
