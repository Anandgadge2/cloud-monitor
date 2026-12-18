-- Run each statement outside a transaction on the direct connection.
CREATE INDEX CONCURRENTLY IF NOT EXISTS "Project_createdAt_id_idx" ON "Project" ("createdAt", "id");
CREATE INDEX CONCURRENTLY IF NOT EXISTS "Project_departmentId_createdAt_id_idx" ON "Project" ("departmentId", "createdAt", "id");
CREATE INDEX CONCURRENTLY IF NOT EXISTS "Requisition_createdAt_id_idx" ON "Requisition" ("createdAt", "id");
CREATE INDEX CONCURRENTLY IF NOT EXISTS "Requisition_departmentId_createdAt_id_idx" ON "Requisition" ("departmentId", "createdAt", "id");
CREATE INDEX CONCURRENTLY IF NOT EXISTS "Requisition_cloudProviderId_createdAt_id_idx" ON "Requisition" ("cloudProviderId", "createdAt", "id");
CREATE INDEX CONCURRENTLY IF NOT EXISTS "WorkOrder_issuedAt_id_idx" ON "WorkOrder" ("issuedAt", "id");
CREATE INDEX CONCURRENTLY IF NOT EXISTS "WorkOrder_cloudProviderId_issuedAt_id_idx" ON "WorkOrder" ("cloudProviderId", "issuedAt", "id");
CREATE INDEX CONCURRENTLY IF NOT EXISTS "Invoice_createdAt_id_idx" ON "Invoice" ("createdAt", "id");
CREATE INDEX CONCURRENTLY IF NOT EXISTS "Invoice_cloudProviderId_createdAt_id_idx" ON "Invoice" ("cloudProviderId", "createdAt", "id");
CREATE INDEX CONCURRENTLY IF NOT EXISTS "AuditLog_createdAt_id_idx" ON "AuditLog" ("createdAt", "id");
