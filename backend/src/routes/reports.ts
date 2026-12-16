import { Router } from 'express';
import Decimal from 'decimal.js';
import { PaymentLedgerStatus, Role } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { ALL_ROLES, apiError, apiSuccess } from '../lib/rbac';
import { round2 } from '../lib/finance';
import { requireAuth, requireRole } from '../middleware/auth';

const router = Router();

router.get(
  '/pending-payments',
  requireAuth,
  requireRole(ALL_ROLES),
  async (req, res) => {
    try {
      const user = req.user!;
      const where: Record<string, unknown> = {
        status: { not: PaymentLedgerStatus.MAHAIT_DISBURSED_TO_CSP },
      };

      if (
        (user.role === Role.DEPT_NODAL_OFFICER ||
          user.role === Role.DEPT_APPROVING_AUTH) &&
        user.departmentId
      ) {
        where.workOrder = {
          requisition: { departmentId: user.departmentId },
        };
      } else if (user.role === Role.CSP_PROVIDER && user.cloudProviderId) {
        where.cloudProviderId = user.cloudProviderId;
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
