import { NextRequest } from 'next/server';
import { RequisitionStatus, Role } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { apiError, apiSuccess, requireAuth } from '@/lib/rbac';
import { formatZodError, mahaitReviewSchema } from '@/lib/validations';
import { getRequestMetadata, recordAuditLog } from '@/lib/audit';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req, [
    Role.MAHAIT_REVIEWER,
    Role.MAHAIT_ADMIN,
  ]);
  if (!auth.authorized) return auth.response;

  try {
    const { id } = await context.params;
    const body = await req.json().catch(() => null);
    const parsed = mahaitReviewSchema.safeParse(body);
    if (!parsed.success) {
      return apiError('Invalid review payload', 400, formatZodError(parsed.error));
    }

    const existing = await prisma.requisition.findUnique({ where: { id } });
    if (!existing) {
      return apiError('Requisition not found', 404);
    }

    const allowedSourceStatuses: RequisitionStatus[] = [
      RequisitionStatus.DEPT_APPROVED,
      RequisitionStatus.MAHAIT_SCRUTINY,
      RequisitionStatus.SUBMITTED_TO_APPROVING_AUTH,
    ];
    if (!allowedSourceStatuses.includes(existing.status)) {
      return apiError(
        `Requisition in status ${existing.status} is not eligible for MahaIT technical review`,
        400
      );
    }

    const { decision, scrutinyRemarks } = parsed.data;
    const nextStatus =
      decision === 'TECH_APPROVED'
        ? RequisitionStatus.FINANCE_SANCTIONED
        : decision === 'TECH_CLARIFICATION'
          ? RequisitionStatus.MAHAIT_SCRUTINY
          : RequisitionStatus.REJECTED;

    const meta = getRequestMetadata(req);

    const updated = await prisma.$transaction(async (tx) => {
      const requisition = await tx.requisition.update({
        where: { id },
        data: {
          status: nextStatus,
          scrutinyRemarks,
          scrutinizedAt: new Date(),
        },
      });

      await recordAuditLog(tx, {
        actorId: auth.user.sub,
        actorEmail: auth.user.email,
        actorRole: auth.user.role,
        action: `REQUISITION_${decision}`,
        entityType: 'Requisition',
        entityId: id,
        previousState: { status: existing.status },
        newState: {
          status: requisition.status,
          decision,
          scrutinyRemarks,
        },
        ...meta,
      });

      return requisition;
    });

    return apiSuccess({ requisition: updated, decision });
  } catch {
    return apiError('Failed to record MahaIT technical review', 500);
  }
}
