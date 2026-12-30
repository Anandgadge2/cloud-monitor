-- Additive, idempotent migration: isolate custom CSP DynamicRoles by cloudProviderId
ALTER TABLE "DynamicRole"
  ADD COLUMN IF NOT EXISTS "cloudProviderId" text REFERENCES "CloudProvider"("id") ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS "DynamicRole_scope_cloudProviderId_idx"
  ON "DynamicRole" ("scope", "cloudProviderId");
