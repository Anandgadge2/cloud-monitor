import { Router } from 'express';
import { Prisma, Role } from '@prisma/client';
import { requireAuth, requireRole } from '../middleware/auth';
import { ALL_ROLES, apiError, apiSuccess } from '../lib/rbac';
import { prisma } from '../lib/prisma';

const router = Router();

router.get(
  '/summary',
  requireAuth,
  requireRole(ALL_ROLES),
  async (req, res) => {
    const user = req.user!;
    const department =
      user.role === Role.DEPT_NODAL_OFFICER ||
      user.role === Role.DEPT_APPROVING_AUTH;
    const provider = user.role === Role.CSP_PROVIDER;
    if (
      (department && !user.departmentId) ||
      (provider && !user.cloudProviderId)
    ) {
      apiError(res, 'Missing organisation assignment', 403);
      return;
    }

    // One snapshot and one round trip. Keep money as decimal strings, including in JSON.
    const projects = provider
      ? Prisma.sql`FALSE`
      : department
        ? Prisma.sql`"departmentId" = ${user.departmentId}`
        : Prisma.sql`TRUE`;
    const requests = provider
      ? Prisma.sql`"cloudProviderId" = ${user.cloudProviderId}`
      : projects;
    const orders = provider
      ? Prisma.sql`w."cloudProviderId" = ${user.cloudProviderId}`
      : department
        ? Prisma.sql`w."requisitionId" IN (SELECT id FROM "Requisition" WHERE ${requests})`
        : Prisma.sql`TRUE`;
    const invoices = provider
      ? Prisma.sql`i."cloudProviderId" = ${user.cloudProviderId}`
      : department
        ? Prisma.sql`i."workOrderId" IN (SELECT w.id FROM "WorkOrder" w WHERE ${orders})`
        : Prisma.sql`TRUE`;
    try {
      const [summary] = (await prisma.$queryRaw`
      SELECT
        (SELECT json_object_agg(status,n) FROM (SELECT status,count(*)::int n FROM "Requisition" WHERE ${requests} GROUP BY status) q) AS "requestCounts",
        (SELECT json_object_agg(status,n) FROM (SELECT status,count(*)::int n FROM "Invoice" i WHERE ${invoices} GROUP BY status) q) AS "invoiceCounts",
        (SELECT count(*)::int FROM "Project" WHERE ${projects} AND status='APPROVED' AND "sanctionedBudget">0 AND "utilizedBudget">="sanctionedBudget"*0.8) AS "budgetAlerts",
        (SELECT count(*)::int FROM "CloudProvider" WHERE ${department ? Prisma.sql`FALSE` : provider ? Prisma.sql`id=${user.cloudProviderId}` : Prisma.sql`TRUE`} AND "agreementExpiry"<=NOW()+interval '30 days') AS "expiryAlerts",
        count(*) FILTER (WHERE status='DISPUTED')::int AS "disputes",
        count(*) FILTER (WHERE status<>'MAHAIT_DISBURSED_TO_CSP' AND "createdAt" < now()-interval '30 days')::int AS "overdue",
        (SELECT COALESCE(SUM("sanctionedBudget"),0)::text FROM "Project" WHERE ${projects} AND status='APPROVED') AS "totalSanctionedBudget",
        (SELECT COALESCE(SUM("utilizedBudget"),0)::text FROM "Project" WHERE ${projects} AND status='APPROVED') AS "utilizedBudget",
        (SELECT count(*)::int FROM "Requisition" WHERE ${requests} AND status <> 'REJECTED') AS "activeRequisitions",
        (SELECT count(*)::int FROM "WorkOrder" w WHERE ${orders}) AS "issuedWorkOrders",
        (SELECT COALESCE(json_agg(p),'[]') FROM (
          SELECT id, code, name, "sanctionedBudget"::text, "utilizedBudget"::text
          FROM "Project" WHERE ${projects} AND status='APPROVED' ORDER BY "createdAt" DESC, id DESC LIMIT 5
        ) p) AS projects,
        (SELECT COALESCE(json_agg(r),'[]') FROM (
          SELECT id, "requisitionNo", title, "grandTotal"::text, status, "createdAt" AT TIME ZONE 'UTC' AS "createdAt"
          FROM "Requisition" WHERE ${requests} ORDER BY "createdAt" DESC, id DESC LIMIT 4
        ) r) AS requisitions,
        count(*) FILTER (WHERE status='APPROVED_FOR_PAYMENT')::int AS "pendingLeg1Count",
        COALESCE(SUM("grossAmount") FILTER (WHERE status='APPROVED_FOR_PAYMENT'),0)::text AS "pendingLeg1Amount",
        count(*) FILTER (WHERE status='DEPT_PAID_TO_MAHAIT')::int AS "pendingLeg2Count",
        COALESCE(SUM("netPayableToCsp") FILTER (WHERE status='DEPT_PAID_TO_MAHAIT'),0)::text AS "pendingLeg2Amount",
        COALESCE(SUM(COALESCE("mahaitDisbursedAmount","netPayableToCsp")) FILTER (WHERE status='MAHAIT_DISBURSED_TO_CSP'),0)::text AS "totalDisbursed"
      FROM "Invoice" i WHERE ${invoices}
    `) as unknown[];
      apiSuccess(res, summary);
    } catch {
      apiError(res, 'Failed to load dashboard', 500);
    }
  }
);

export default router;
