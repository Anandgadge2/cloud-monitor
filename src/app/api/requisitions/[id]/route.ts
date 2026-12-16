import { NextRequest } from 'next/server';
import { RequisitionStatus, Role } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { ALL_ROLES, apiError, apiSuccess, requireAuth } from '@/lib/rbac';
import { formatZodError } from '@/lib/validations';
import { getRequestMetadata, recordAuditLog } from '@/lib/audit';

const transitionDeptSchema = z.object({
  action: z.enum(['SUBMIT', 'DEPT_APPROVE', 'REJECT']),
  remarks: z.string().trim().max(1000).optional(),
});

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req, ALL_ROLES);
  if (!auth.authorized) return auth.response;

  try {
    const { id } = await context.params;
    const requisition = await prisma.requisition.findUnique({
      where: { id },
      include: {
        department: true,
        project: true,
        cloudProvider: true,
        requestedBy: { select: { id: true, name: true, email: true, role: true } },
        workOrder: true,
      },
    });

    if (!requisition) {
      return apiError('Requisition not found', 404);
    }

    if (
      (auth.user.role === Role.DEPT_NODAL_OFFICER ||
        auth.user.role === Role.DEPT_APPROVING_AUTH) &&
      auth.user.departmentId &&
      requisition.departmentId !== auth.user.departmentId
    ) {
      return apiError('Forbidden', 403);
    }

    if (
      auth.user.role === Role.CSP_PROVIDER &&
      auth.user.cloudProviderId &&
      requisition.cloudProviderId !== auth.user.cloudProviderId
    ) {
      return apiError('Forbidden', 403);
    }

    const auditLogs = await prisma.auditLog.findMany({
      where: { entityType: 'Requisition', entityId: id },
      orderBy: { createdAt: 'desc' },
    });

    return apiSuccess({ requisition, auditLogs });
  } catch {
    return apiError('Failed to fetch requisition', 500);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req, [
    Role.DEPT_NODAL_OFFICER,
    Role.DEPT_APPROVING_AUTH,
    Role.MAHAIT_ADMIN,
  ]);
  if (!auth.authorized) return auth.response;

  try {
    const { id } = await context.params;
    const body = await req.json().catch(() => null);
    const parsed = transitionDeptSchema.safeParse(body);
    if (!parsed.success) {
      return apiError('Invalid transition payload', 400, formatZodError(parsed.error));
    }

    const existing = await prisma.requisition.findUnique({ where: { id } });
    if (!existing) {
      return apiError('Requisition not found', 404);
    }

    if (
      (auth.user.role === Role.DEPT_NODAL_OFFICER ||
        auth.user.role === Role.DEPT_APPROVING_AUTH) &&
      auth.user.departmentId &&
      existing.departmentId !== auth.user.departmentId
    ) {
      return apiError('Forbidden: cannot modify another department requisition', 403);
    }

    const { action, remarks } = parsed.data;
    let nextStatus: RequisitionStatus;

    if (action === 'SUBMIT') {
      if (
        auth.user.role !== Role.DEPT_NODAL_OFFICER &&
        auth.user.role !== Role.MAHAIT_ADMIN
      ) {
        return apiError('Only Department Nodal Officer can submit requisitions', 403);
      }
      if (
        existing.status !== RequisitionStatus.DRAFT &&
        existing.status !== RequisitionStatus.MAHAIT_SCRUTINY
      ) {
        return apiError(
          `Cannot submit requisition in status ${existing.status}`,
          400
        );
      }
      nextStatus = RequisitionStatus.SUBMITTED_TO_APPROVING_AUTH;
    } else if (action === 'DEPT_APPROVE') {
      if (
        auth.user.role !== Role.DEPT_APPROVING_AUTH &&
        auth.user.role !== Role.MAHAIT_ADMIN
      ) {
        return apiError('Only Department Approving Authority can approve requisitions', 403);
      }
      if (existing.status !== RequisitionStatus.SUBMITTED_TO_APPROVING_AUTH) {
        return apiError(
          `Requisition must be SUBMITTED_TO_APPROVING_AUTH (current: ${existing.status})`,
          400
        );
      }
      nextStatus = RequisitionStatus.DEPT_APPROVED;
    } else {
      if (
        auth.user.role !== Role.DEPT_APPROVING_AUTH &&
        auth.user.role !== Role.MAHAIT_ADMIN
      ) {
        return apiError('Only Approving Authority or Admin can reject', 403);
      }
      nextStatus = RequisitionStatus.REJECTED;
    }

    const meta = getRequestMetadata(req);

    const updated = await prisma.$transaction(async (tx) => {
      const reqRecord = await tx.requisition.update({
        where: { id },
        data: {
          status: nextStatus,
          ...(action === 'DEPT_APPROVE'
            ? {
                deptApprovedBy: auth.user.sub,
                deptApprovedAt: new Date(),
              }
            : {}),
          ...(remarks ? { scrutinyRemarks: remarks } : {}),
        },
      });

      await recordAuditLog(tx, {
        actorId: auth.user.sub,
        actorEmail: auth.user.email,
        actorRole: auth.user.role,
        action: `REQUISITION_${action}`,
        entityType: 'Requisition',
        entityId: id,
        previousState: { status: existing.status },
        newState: { status: reqRecord.status, remarks: remarks ?? null },
        ...meta,
      });

      return reqRecord;
    });

    return apiSuccess({ requisition: updated });
  } catch {
    return apiError('Failed to transition requisition', 500);
  }
}
