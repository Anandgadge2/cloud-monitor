import { listWindow } from '../lib/pagination';
import { Router } from 'express';
import Decimal from 'decimal.js';
import { Prisma, PaymentLedgerStatus, Role } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { apiError, apiSuccess } from '../lib/rbac';
import { toSafeCsv } from '../lib/csv';
import { round2 } from '../lib/finance';
import { requireAuth, requirePermission } from '../middleware/auth';

const router = Router();
const MAX_EXPORT_ROWS = 10000;

router.get(
  '/pending-payments/export',
  requireAuth,
  requirePermission('reports:read'),
  async (req, res) => {
    try {
      const user = req.user!;
      const where: Record<string, unknown> = {
        status: { not: PaymentLedgerStatus.MAHAIT_DISBURSED_TO_CSP },
      };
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
      if (department) {
        where.workOrder = { requisition: { departmentId: user.departmentId } };
      } else if (provider) {
        where.cloudProviderId = user.cloudProviderId;
      }

      const nowMs = Date.now();
      const cutoff = (days: number) => new Date(nowMs - days * 86400000);
      const buckets: Record<string, object> = {
        '0_15': { gt: cutoff(16) },
        '16_30': { lte: cutoff(16), gt: cutoff(31) },
        '31_60': { lte: cutoff(31), gt: cutoff(61) },
        '60_PLUS': { lte: cutoff(61) },
      };
      const band = String(req.query.bucket || '');
      if (Object.hasOwn(buckets, band)) {
        where.createdAt = buckets[band];
      }
      const q =
        typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 128) : '';
      if (q) {
        const match = { contains: q, mode: 'insensitive' as const };
        where.OR = [
          { invoiceNo: match },
          { workOrder: { workOrderNo: match } },
          { cloudProvider: { name: match } },
        ];
      }

      const rows = await prisma.invoice.findMany({
        where,
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        take: MAX_EXPORT_ROWS + 1,
        select: {
          invoiceNo: true,
          createdAt: true,
          status: true,
          grossAmount: true,
          netPayableToCsp: true,
          deptPaymentRef: true,
          mahaitDisbursementRef: true,
          workOrder: { select: { workOrderNo: true } },
          cloudProvider: { select: { name: true } },
        },
      });

      const truncated = rows.length > MAX_EXPORT_ROWS;
      const slice = truncated ? rows.slice(0, MAX_EXPORT_ROWS) : rows;
      const csv = toSafeCsv(
        [
          'InvoiceNo',
          'WorkOrderNo',
          'CSP',
          'GrossAmountINR',
          'NetPayableINR',
          'Status',
          'AgingDays',
          'Leg1Ref',
          'Leg2Ref',
        ],
        slice.map((inv) => [
          inv.invoiceNo,
          inv.workOrder?.workOrderNo || '',
          inv.cloudProvider?.name || '',
          inv.grossAmount.toString(),
          inv.netPayableToCsp.toString(),
          inv.status,
          Math.floor((nowMs - inv.createdAt.getTime()) / 86400000),
          inv.deptPaymentRef || '',
          inv.mahaitDisbursementRef || '',
        ])
      );

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="mahait-pending-payment-aging.csv"'
      );
      if (truncated) {
        res.setHeader('X-Export-Truncated', 'true');
      }
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.status(200).send(csv);
    } catch {
      apiError(res, 'Failed to export pending payments report', 500);
    }
  }
);

router.get(
  '/pending-payments',
  requireAuth,
  requirePermission('reports:read'),
  async (req, res) => {
    try {
      const user = req.user!;
      const where: Record<string, unknown> = {
        status: { not: PaymentLedgerStatus.MAHAIT_DISBURSED_TO_CSP },
      };

      const department = user.role === Role.DEPT_NODAL_OFFICER ||
        user.role === Role.DEPT_APPROVING_AUTH;
      const provider = user.role === Role.CSP_PROVIDER;
      if ((department && !user.departmentId) || (provider && !user.cloudProviderId)) {
        apiError(res, 'Missing organisation assignment', 403);
        return;
      }
      if (department) {
        where.workOrder = {
          requisition: { departmentId: user.departmentId },
        };
      } else if (user.role === Role.CSP_PROVIDER && user.cloudProviderId) {
        where.cloudProviderId = user.cloudProviderId;
      }

      const nowMs = Date.now();
      const cutoff = (days: number) => new Date(nowMs - days * 86400000);
      // Match floor(age in days), including the complete last day of each band.
      const buckets = {
        '0_15': { gt: cutoff(16) },
        '16_30': { lte: cutoff(16), gt: cutoff(31) },
        '31_60': { lte: cutoff(31), gt: cutoff(61) },
        '60_PLUS': { lte: cutoff(61) },
      };
      if (req.query.view === 'buckets') {
        const scope = provider
          ? Prisma.sql`i."cloudProviderId" = ${user.cloudProviderId}`
          : department
            ? Prisma.sql`i."workOrderId" IN (
                SELECT w.id FROM "WorkOrder" w JOIN "Requisition" r ON r.id = w."requisitionId"
                WHERE r."departmentId" = ${user.departmentId}
              )`
            : Prisma.sql`TRUE`;
        const [counts] = await prisma.$queryRaw<Record<string, number>[]>`
          SELECT
            count(*) FILTER (WHERE "createdAt" > ${cutoff(16)})::int AS "0_15",
            count(*) FILTER (WHERE "createdAt" <= ${cutoff(16)} AND "createdAt" > ${cutoff(31)})::int AS "16_30",
            count(*) FILTER (WHERE "createdAt" <= ${cutoff(31)} AND "createdAt" > ${cutoff(61)})::int AS "31_60",
            count(*) FILTER (WHERE "createdAt" <= ${cutoff(61)})::int AS "60_PLUS"
          FROM "Invoice" i WHERE ${scope} AND status <> 'MAHAIT_DISBURSED_TO_CSP'
        `;
        apiSuccess(res, counts);
        return;
      }
      if (req.query.limit !== undefined || req.query.page !== undefined) {
        const { match, window, result } = listWindow(req);
        const band = String(req.query.bucket);
        if (Object.hasOwn(buckets, band))
          where.createdAt = buckets[band as keyof typeof buckets];
        if (match)
          where.OR = [
            { invoiceNo: match },
            { workOrder: { workOrderNo: match } },
            { cloudProvider: { name: match } },
          ];
        const rows = await prisma.invoice.findMany({
          where,
          ...window,
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          select: {
            id: true,
            invoiceNo: true,
            createdAt: true,
            status: true,
            grossAmount: true,
            netPayableToCsp: true,
            deptPaymentRef: true,
            mahaitDisbursementRef: true,
            workOrder: { select: { workOrderNo: true } },
            cloudProvider: { select: { name: true } },
          },
        });
        apiSuccess(res, result('pendingInvoices', rows));
        return;
      }
      const pendingInvoices = await prisma.invoice.findMany({
        where,
        include: {
          cloudProvider: { select: { id: true, code: true, name: true } },
          workOrder: {
            select: {
              id: true,
              workOrderNo: true,
              requisition: {
                select: {
                  department: { select: { id: true, code: true, name: true } },
                  project: { select: { id: true, code: true, name: true } },
                },
              },
            },
          },
        },
        orderBy: { createdAt: 'asc' },
      });

      const now = Date.now();
      let totalGrossPending = new Decimal(0);
      let totalNetPayablePending = new Decimal(0);
      let leg1PendingCount = 0;
      let leg2PendingCount = 0;
      let disputedCount = 0;

      const items = pendingInvoices.map((inv) => {
        const ageDays = Math.floor(
          (now - inv.createdAt.getTime()) / (1000 * 60 * 60 * 24)
        );
        totalGrossPending = totalGrossPending.add(inv.grossAmount.toString());
        totalNetPayablePending = totalNetPayablePending.add(
          inv.netPayableToCsp.toString()
        );

        if (inv.status === PaymentLedgerStatus.DEPT_PAID_TO_MAHAIT) {
          leg2PendingCount += 1;
        } else if (inv.status === PaymentLedgerStatus.DISPUTED) {
          disputedCount += 1;
        } else {
          leg1PendingCount += 1;
        }

        return {
          ...inv,
          ageDays,
          agingBucket:
            ageDays <= 15
              ? '0-15 days'
              : ageDays <= 30
                ? '16-30 days'
                : ageDays <= 60
                  ? '31-60 days'
                  : '60+ days',
        };
      });

      apiSuccess(res, {
        summary: {
          totalPendingCount: items.length,
          leg1PendingCount,
          leg2PendingCount,
          disputedCount,
          totalGrossPending: round2(totalGrossPending).toFixed(2),
          totalNetPayablePending: round2(totalNetPayablePending).toFixed(2),
        },
        pendingInvoices: items,
      });
    } catch {
      apiError(res, 'Failed to generate pending payments report', 500);
    }
  }
);

export default router;
