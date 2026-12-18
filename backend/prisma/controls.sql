-- Preserve catalogue history independently of the current SKU.
CREATE TABLE "RateHistory" ("id" bigserial primary key, "providerId" text NOT NULL, "sku" text NOT NULL, "snapshot" jsonb NOT NULL, "savedAt" timestamptz NOT NULL DEFAULT now());
CREATE INDEX "RateHistory_lookup" ON "RateHistory" ("providerId","sku","id");
CREATE FUNCTION archive_rate() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO "RateHistory" ("providerId","sku","snapshot") VALUES (OLD."cloudProviderId", OLD."skuCode",to_jsonb(OLD));
 RETURN NEW;
END $$;
CREATE TRIGGER archive_rate BEFORE UPDATE ON "RateCardItem" FOR EACH ROW EXECUTE FUNCTION archive_rate();
CREATE FUNCTION deny_history_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'History is append only'; END $$;
CREATE TRIGGER protect_audit BEFORE UPDATE OR DELETE OR TRUNCATE ON "AuditLog" FOR EACH STATEMENT EXECUTE FUNCTION deny_history_change();
CREATE TRIGGER protect_history BEFORE UPDATE OR DELETE OR TRUNCATE ON "RateHistory" FOR EACH STATEMENT EXECUTE FUNCTION deny_history_change();
CREATE FUNCTION check_project_budget() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE cap numeric;
BEGIN
 IF NEW.status='APPROVED' THEN
 SELECT "allocatedBudget" INTO cap FROM "Department" WHERE id=NEW."departmentId" FOR UPDATE;
 IF NEW."sanctionedBudget"+(SELECT coalesce(sum("sanctionedBudget"),0) FROM "Project" WHERE status='APPROVED' AND "departmentId"=NEW."departmentId" AND id<>NEW.id)>cap THEN
 RAISE EXCEPTION 'Department allocation exceeded';
 END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER budget_guard BEFORE INSERT OR UPDATE OF status,"sanctionedBudget","departmentId" ON "Project" FOR EACH ROW EXECUTE FUNCTION check_project_budget();
CREATE TABLE "UploadedFile" (id text PRIMARY KEY, owner_id text NOT NULL REFERENCES "User"(id), mime text NOT NULL, content bytea NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE "OtpCounter" (account text PRIMARY KEY REFERENCES "User"(id), counter bigint NOT NULL);
CREATE INDEX "Usage_order_month" ON "Usage" ("workOrderId", "end");
CREATE INDEX "Invoice_order_period" ON "Invoice" ("workOrderId", "billingPeriodStart", "billingPeriodEnd");
