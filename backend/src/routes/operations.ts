import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { requireAuth, requireAnyPermission } from '../middleware/auth';
import { apiSuccess } from '../lib/rbac';
import { prisma } from '../lib/prisma';
import { listWindow } from '../lib/pagination';
import {
  scope,
  serial,
  endpoint,
  check,
  audit,
  usageCost,
  usageRow,
} from '../lib/workflow';
import { calcInvoiceFinancials, round2 } from '../lib/finance';
const router = Router();
const orderFields = {
  workOrderNo: true,
  requisition: { select: { project: { select: { name: true, code: true } } } },
  cloudProvider: { select: { name: true } },
} as const;
router.get(
  '/usage',
  requireAuth,
  requireAnyPermission('usage:read', 'usage:submit'),
  endpoint(async (req, res) => {
    const { window, result, match } = listWindow(req);
    const rows = await prisma.usage.findMany({
      where: {
        workOrder: {
          ...scope(req.user!),
          ...(match ? { workOrderNo: match } : {}),
        },
      },
      include: {
        workOrder: { select: orderFields },
        invoice: { select: { invoiceNo: true, status: true } },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      ...window,
    });
    apiSuccess(res, result('usage', rows));
  })
);
router.post(
  '/usage',
  requireAuth,
  requireAnyPermission('usage:submit'),
  endpoint(async (req, res) => {
    const d = z
      .object({
        workOrderId: z.string(),
        start: z.string().date(),
        end: z.string().date(),
        items: z.array(usageRow).min(1).max(500),
      })
      .parse(req.body);
    const start = new Date(d.start),
      end = new Date(d.end);
    check(
      end >= start &&
        end <= new Date() &&
        d.start.slice(0, 7) === d.end.slice(0, 7),
      'Use a completed period within a single calendar month.'
    );
    const usage = await serial(async (tx) => {
      const order = await tx.workOrder.findFirst({
        where: { id: d.workOrderId, ...scope(req.user!) },
        include: { requisition: true },
      });
      check(order, 'Unknown order', 404);
      check(
        d.start >= order.validFrom.toISOString().slice(0, 10) &&
          end <= order.validTo,
        'Period outside work order validity.'
      );
      const month = new Date(d.start.slice(0, 7) + '-01'),
        next = new Date(month);
      next.setUTCMonth(month.getUTCMonth() + 1);
      const old = await tx.usage.findFirst({
        where: { workOrderId: order.id, start: { gte: month, lt: next } },
        include: { invoice: true },
      });
      check(
        !old?.invoice || old.invoice.status === 'DISPUTED',
        'Already invoiced for this month.'
      );
      const cost = usageCost(order.requisition.lineItems, d.items);
      const other = await tx.usage.aggregate({
        where: {
          workOrderId: order.id,
          ...(old ? { id: { not: old.id } } : {}),
        },
        _sum: { amount: true },
      });
      check(
        round2(other._sum.amount?.toString() ?? 0)
          .plus(cost.amount)
          .lte(order.sanctionedAmount.toString()),
        'Cumulative usage exceeds order.'
      );
      const data = { workOrderId: order.id, start, end, ...cost };
      const row = old
        ? await tx.usage.update({ where: { id: old.id }, data })
        : await tx.usage.create({ data });
      // Preserve historic remittances. Attaching usage requires a new evidence
      // review but must never create another transfer or change money already sent.
      const legacy = await tx.invoice.findMany({
        where: {
          workOrderId: order.id,
          usageId: null,
          status: { not: 'MAHAIT_DISBURSED_TO_CSP' },
          billingPeriodStart: { gte: month, lt: next },
        },
      });
      if (legacy.length) {
        const inv = legacy[0];
        check(
          legacy.length === 1 &&
            !old?.invoice &&
            inv.billingPeriodStart.toISOString().slice(0, 10) === d.start &&
            inv.billingPeriodEnd.toISOString().slice(0, 10) === d.end &&
            inv.baseAmount.eq(cost.amount),
          'Existing invoice requires exactly matching dates and amount.'
        );
        check(
          inv.status !== 'DEPT_PAID_TO_MAHAIT' ||
            (inv.deptPaymentRef && inv.deptPaidAmount?.eq(inv.grossAmount)),
          'Existing remittance requires finance review.'
        );
        await tx.invoice.update({
          where: { id: inv.id, updatedAt: inv.updatedAt },
          data: {
            usageId: row.id,
            status: 'DISPUTED',
            disputeReason:
              'Legacy record. Reattach original invoice for evidence review. Do not remit again.',
          },
        });
        await audit(
          tx,
          req,
          'LEGACY_EVIDENCE_ATTACHED',
          'Invoice',
          inv.id,
          { usageId: row.id, status: 'DISPUTED' },
          { status: inv.status, reference: inv.deptPaymentRef }
        );
      }
      if (old?.invoice) {
        check(
          !old.invoice.deptPaymentRef,
          'Cannot revise usage for remitted funds.'
        );
        const { totalTdsDeducted, ...values } = calcInvoiceFinancials(
          cost.amount
        );
        check(
          +cost.amount > 0 && +start === +old.start && +end === +old.end,
          'Disputed invoices require the same dates and a positive amount.'
        );
        const prior = await tx.invoice.aggregate({
          where: { workOrderId: order.id, id: { not: old.invoice.id } },
          _sum: { grossAmount: true },
        });
        check(
          round2(prior._sum.grossAmount?.toString() ?? 0)
            .plus(values.grossAmount)
            .lte(order.totalContractValue.toString()),
          'Contract exceeded.'
        );
        await tx.invoice.update({
          where: { id: old.invoice.id, status: 'DISPUTED' },
          data: values,
        });
      }
      await audit(
        tx,
        req,
        old ? 'USAGE_REVISED' : 'USAGE_RECORDED',
        'Usage',
        row.id,
        { ...cost, start: d.start, end: d.end, workOrderId: order.id },
        old ? { items: old.items, amount: old.amount.toString() } : undefined
      );
      return row;
    });
    apiSuccess(res, { usage });
  })
);
router.get(
  '/tickets',
  requireAuth,
  requireAnyPermission('support:read', 'support:create', 'support:manage'),
  endpoint(async (req, res) => {
    const { window, result } = listWindow(req);
    const rows = await prisma.ticket.findMany({
      where: { workOrder: scope(req.user!) },
      include: { workOrder: { select: orderFields } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      ...window,
    });
    apiSuccess(res, result('tickets', rows));
  })
);
router.post(
  '/tickets',
  requireAuth,
  requireAnyPermission('support:create'),
  endpoint(async (req, res) => {
    const data = z
      .object({
        workOrderId: z.string(),
        subject: z.string().trim().min(3).max(120),
        description: z.string().trim().min(5).max(2000),
      })
      .parse(req.body);
    const ticket = await serial(async (tx) => {
      check(
        await tx.workOrder.findFirst({
          where: { id: data.workOrderId, ...scope(req.user!) },
        }),
        'Unknown order',
        404
      );
      const row = await tx.ticket.create({ data });
      await audit(tx, req, 'TICKET_OPENED', 'Ticket', row.id, {
        subject: data.subject,
        workOrderId: data.workOrderId,
      });
      return row;
    });
    apiSuccess(res, { ticket });
  })
);
router.patch(
  '/tickets/:id',
  requireAuth,
  requireAnyPermission('support:manage'),
  endpoint(async (req, res) => {
    const resolution = z
      .string()
      .trim()
      .min(5)
      .max(2000)
      .parse(req.body.resolution);
    const ticket = await serial(async (tx) => {
      const row = await tx.ticket.update({
        where: { id: String(req.params.id), resolvedAt: null, workOrder: scope(req.user!) },
        data: { resolution, resolvedAt: new Date() },
      });
      await audit(tx, req, 'TICKET_RESOLVED', 'Ticket', row.id, { resolution });
      return row;
    });
    apiSuccess(res, { ticket });
  })
);
router.get(
  '/analytics',
  requireAuth,
  requireAnyPermission('reports:read'),
  endpoint(async (req, res) => {
    const u = req.user!;
    const filter =
      u.role === 'CSP_PROVIDER'
        ? Prisma.sql`w."cloudProviderId"=${u.cloudProviderId}`
        : u.role.startsWith('DEPT_')
          ? Prisma.sql`r."departmentId"=${u.departmentId}`
          : Prisma.sql`TRUE`;
    const rows = await prisma.$queryRaw`
 SELECT p.name AS project,p.code,d.name AS department,c.name AS provider,p.id AS "projectId",c.id AS "providerId",
 CASE WHEN bool_and(m.months=3 AND m.months IS NOT NULL) THEN round(sum(m.recent)/3,2)::text END AS "monthlyEstimate",
 sum(w."totalContractValue")::text AS committed,
 sum(coalesce(m.used,0))::text AS used,
 sum(coalesce(i.billed,0))::text AS billed,
 sum(coalesce(i.paid,0))::text AS paid,
 sum(coalesce(m.idle,0))::int AS idle,
 sum(coalesce(i.pending,0))::int AS pending
 FROM "WorkOrder" w JOIN "Requisition" r ON r.id=w."requisitionId"
 JOIN "Project" p ON p.id=r."projectId" JOIN "Department" d ON d.id=r."departmentId" JOIN "CloudProvider" c ON c.id=w."cloudProviderId"
 LEFT JOIN (SELECT "workOrderId",sum(amount) used,count(*) FILTER(WHERE amount=0) idle,
 count(DISTINCT date_trunc('month',start)) FILTER(WHERE start>=boundary-interval '3 months' AND start<boundary) months,
 sum(amount) FILTER(WHERE start>=boundary-interval '3 months' AND start<boundary) recent
 FROM "Usage" CROSS JOIN (SELECT date_trunc('month',now() AT TIME ZONE 'Asia/Kolkata') boundary) bounds GROUP BY 1) m ON m."workOrderId"=w.id
 LEFT JOIN (SELECT "workOrderId",sum("grossAmount") billed,sum("mahaitDisbursedAmount") paid,count(*) FILTER(WHERE status<>'MAHAIT_DISBURSED_TO_CSP') pending FROM "Invoice" GROUP BY 1) i ON i."workOrderId"=w.id
 WHERE ${filter} GROUP BY p.id,d.id,c.id ORDER BY d.name,p.name,c.name`;
    apiSuccess(res, { rows });
  })
);
export default router;
