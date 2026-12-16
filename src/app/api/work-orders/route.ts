import { NextRequest } from 'next/server';
import { Role } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { ALL_ROLES, apiError, apiSuccess, requireAuth } from '@/lib/rbac';

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, ALL_ROLES);
  if (!auth.authorized) return auth.response;

  try {
    const where: Record<string, unknown> = {};

    if (auth.user.role === Role.CSP_PROVIDER && auth.user.cloudProviderId) {
      where.cloudProviderId = auth.user.cloudProviderId;
    } else if (
      (auth.user.role === Role.DEPT_NODAL_OFFICER ||
        auth.user.role === Role.DEPT_APPROVING_AUTH) &&
      auth.user.departmentId
    ) {
      where.requisition = { departmentId: auth.user.departmentId };
    }

    const workOrders = await prisma.workOrder.findMany({
      where,
      include: {
        cloudProvider: {
          select: { id: true, code: true, name: true, meityEmpanelmentNo: true },
        },
        requisition: {
          select: {
            id: true,
            requisitionNo: true,
            title: true,
            durationMonths: true,
            department: { select: { id: true, code: true, name: true } },
            project: { select: { id: true, code: true, name: true } },
          },
        },
        _count: {
          select: { invoices: true },
        },
      },
      orderBy: { issuedAt: 'desc' },
    });

    return apiSuccess({ workOrders });
  } catch {
    return apiError('Failed to fetch work orders', 500);
  }
}
