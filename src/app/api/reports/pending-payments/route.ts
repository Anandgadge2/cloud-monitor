import { NextRequest } from 'next/server';
import Decimal from 'decimal.js';
import { PaymentLedgerStatus, Role } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { ALL_ROLES, apiError, apiSuccess, requireAuth } from '@/lib/rbac';
import { round2 } from '@/lib/finance';

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, ALL_ROLES);
  if (!auth.authorized) return auth.response;

  try {
    const where: Record<string, unknown> = {
      status: { not: PaymentLedgerStatus.MAHAIT_DISBURSED_TO_CSP },
    };

    if (
      (auth.user.role === Role.DEPT_NODAL_OFFICER ||
        auth.user.role === Role.DEPT_APPROVING_AUTH) &&
      auth.user.departmentId
    ) {
      where.workOrder = {
        requisition: { departmentId: auth.user.departmentId },
      };
    } else if (
      auth.user.role === Role.CSP_PROVIDER &&
      auth.user.cloudProviderId
    ) {
      where.cloudProviderId = auth.user.cloudProviderId;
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

    return apiSuccess({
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
    return apiError('Failed to generate pending payments report', 500);
  }
}
