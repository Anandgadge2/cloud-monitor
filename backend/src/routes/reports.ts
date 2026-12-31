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

router.get(
  '/tds-register/export',
  requireAuth,
  requirePermission('reports:read'),
  async (req, res) => {
    try {
      const user = req.user!;
      const department =
        user.role === Role.DEPT_NODAL_OFFICER ||
        user.role === Role.DEPT_APPROVING_AUTH;
      const provider = user.role === Role.CSP_PROVIDER;
      if ((department && !user.departmentId) || (provider && !user.cloudProviderId)) {
        apiError(res, 'Missing organisation assignment', 403);
        return;
      }

      const invoices = await prisma.invoice.findMany({
        where: {
          ...(department ? { workOrder: { requisition: { departmentId: user.departmentId! } } } : {}),
          ...(provider ? { cloudProviderId: user.cloudProviderId! } : {}),
        },
        include: {
          cloudProvider: { select: { code: true, name: true, pan: true, gstin: true } },
          workOrder: {
            select: {
              workOrderNo: true,
              requisition: {
                select: {
                  department: { select: { code: true, name: true, tan: true } },
                  project: { select: { code: true, name: true } },
                },
              },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: MAX_EXPORT_ROWS,
      });

      const headers = [
        'Invoice No',
        'Created Date',
        'Billing Period Start',
        'Billing Period End',
        'Department',
        'Dept TAN',
        'Project',
        'CSP',
        'CSP PAN',
        'CSP GSTIN',
        'Base Amount (INR)',
        'GST Amount (INR)',
        'Gross Amount (INR)',
        'IT TDS 2% (INR)',
        'GST TDS 2% (INR)',
        'Net Payable to CSP (INR)',
        'Status',
        'Leg 1 Ref',
        'Leg 2 Ref',
      ];
      const rows = invoices.map((inv) => [
        inv.invoiceNo,
        inv.createdAt.toISOString().slice(0, 10),
        inv.billingPeriodStart.toISOString().slice(0, 10),
        inv.billingPeriodEnd.toISOString().slice(0, 10),
        `${inv.workOrder.requisition.department.code} - ${inv.workOrder.requisition.department.name}`,
        inv.workOrder.requisition.department.tan ?? '',
        `${inv.workOrder.requisition.project.code} - ${inv.workOrder.requisition.project.name}`,
        `${inv.cloudProvider.code} - ${inv.cloudProvider.name}`,
        inv.cloudProvider.pan ?? '',
        inv.cloudProvider.gstin ?? '',
        round2(inv.baseAmount.toString()).toFixed(2),
        round2(inv.gstAmount.toString()).toFixed(2),
        round2(inv.grossAmount.toString()).toFixed(2),
        round2(inv.itTdsAmount.toString()).toFixed(2),
        round2(inv.gstTdsAmount.toString()).toFixed(2),
        round2(inv.netPayableToCsp.toString()).toFixed(2),
        inv.status,
        inv.deptPaymentRef ?? '',
        inv.mahaitDisbursementRef ?? '',
      ]);

      const csv = toSafeCsv(headers, rows);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="mahait-tds-register.csv"');
      res.send(csv);
    } catch {
      apiError(res, 'Failed to export TDS deduction register', 500);
    }
  }
);

router.get(
  '/spend-summary/export',
  requireAuth,
  requirePermission('reports:read'),
  async (req, res) => {
    try {
      const user = req.user!;
      const department =
        user.role === Role.DEPT_NODAL_OFFICER ||
        user.role === Role.DEPT_APPROVING_AUTH;
      const provider = user.role === Role.CSP_PROVIDER;
      if ((department && !user.departmentId) || (provider && !user.cloudProviderId)) {
        apiError(res, 'Missing organisation assignment', 403);
        return;
      }

      const projects = await prisma.project.findMany({
        where: department ? { departmentId: user.departmentId! } : {},
        include: {
          department: { select: { code: true, name: true } },
          requisitions: {
            where: provider ? { cloudProviderId: user.cloudProviderId! } : {},
            select: {
              workOrder: {
                select: {
                  invoices: {
                    select: {
                      grossAmount: true,
                      mahaitDisbursedAmount: true,
                      status: true,
                    },
                  },
                },
              },
            },
          },
        },
        orderBy: [{ department: { name: 'asc' } }, { name: 'asc' }],
        take: MAX_EXPORT_ROWS,
      });

      const headers = [
        'Department Code',
        'Department Name',
        'Project Code',
        'Project Name',
        'Budget Head',
        'DDO Code',
        'Status',
        'Sanctioned Budget (INR)',
        'Utilized Budget (INR)',
        'Utilization %',
        'Total Invoiced (INR)',
        'Total Disbursed (INR)',
        'Pending Invoices',
      ];
      const rows = projects.map((p) => {
        const sanctioned = round2(p.sanctionedBudget.toString());
        const utilized = round2(p.utilizedBudget.toString());
        const pct = sanctioned.gt(0)
          ? utilized.div(sanctioned).mul(100).toFixed(2)
          : '0.00';
        let invoiced = new Decimal(0);
        let disbursed = new Decimal(0);
        let pending = 0;
        for (const r of p.requisitions) {
          for (const inv of r.workOrder?.invoices ?? []) {
            invoiced = invoiced.add(inv.grossAmount.toString());
            if (inv.status === PaymentLedgerStatus.MAHAIT_DISBURSED_TO_CSP) {
              disbursed = disbursed.add(
                (inv.mahaitDisbursedAmount ?? inv.grossAmount).toString()
              );
            } else {
              pending++;
            }
          }
        }
        return [
          p.department.code,
          p.department.name,
          p.code,
          p.name,
          p.budgetHead ?? '',
          p.ddoCode ?? '',
          p.status,
          sanctioned.toFixed(2),
          utilized.toFixed(2),
          pct,
          round2(invoiced).toFixed(2),
          round2(disbursed).toFixed(2),
          String(pending),
        ];
      });

      const csv = toSafeCsv(headers, rows);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="mahait-cloud-spend-summary.csv"');
      res.send(csv);
    } catch {
      apiError(res, 'Failed to export cloud spend summary', 500);
    }
  }
);

export default router;
