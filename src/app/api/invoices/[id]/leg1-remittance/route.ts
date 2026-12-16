import { NextRequest } from 'next/server';
import { PaymentLedgerStatus, Role } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { apiError, apiSuccess, requireAuth } from '@/lib/rbac';
import { formatZodError, leg1RemittanceSchema } from '@/lib/validations';
import { round2 } from '@/lib/finance';
import { getRequestMetadata, recordAuditLog } from '@/lib/audit';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req, [
    Role.DEPT_APPROVING_AUTH,
    Role.MAHAIT_FINANCE,
    Role.MAHAIT_ADMIN,
  ]);
  if (!auth.authorized) return auth.response;

  try {
    const { id } = await context.params;
    const body = await req.json().catch(() => null);
    const parsed = leg1RemittanceSchema.safeParse(body);
    if (!parsed.success) {
      return apiError('Invalid Leg 1 remittance payload', 400, formatZodError(parsed.error));
    }

    const existing = await prisma.invoice.findUnique({
      where: { id },
      include: {
        workOrder: {
          include: { requisition: { select: { departmentId: true } } },
        },
      },
    });
    if (!existing) {
      return apiError('Invoice not found', 404);
    }

    if (
      auth.user.role === Role.DEPT_APPROVING_AUTH &&
      auth.user.departmentId &&
      existing.workOrder.requisition.departmentId !== auth.user.departmentId
    ) {
      return apiError('Forbidden: cannot record Leg 1 remittance for another department', 403);
    }

    const eligibleStatuses: PaymentLedgerStatus[] = [
      PaymentLedgerStatus.APPROVED_FOR_PAYMENT,
      PaymentLedgerStatus.MATCHED,
      PaymentLedgerStatus.INVOICE_SUBMITTED,
    ];
    if (!eligibleStatuses.includes(existing.status)) {
      return apiError(
        `Invoice in status ${existing.status} cannot record Leg 1 remittance`,
        400
      );
    }

    const deptPaidAmount = parsed.data.deptPaidAmount
      ? round2(parsed.data.deptPaidAmount).toFixed(2)
      : round2(existing.grossAmount.toString()).toFixed(2);
    const deptPaidAt = parsed.data.deptPaidAt
      ? new Date(parsed.data.deptPaidAt)
      : new Date();

    const meta = getRequestMetadata(req);

    const updated = await prisma.$transaction(async (tx) => {
      const invoice = await tx.invoice.update({
        where: { id },
        data: {
          status: PaymentLedgerStatus.DEPT_PAID_TO_MAHAIT,
          deptPaymentRef: parsed.data.deptPaymentRef,
          deptPaidAmount,
          deptPaidAt,
        },
      });

      await recordAuditLog(tx, {
        actorId: auth.user.sub,
        actorEmail: auth.user.email,
        actorRole: auth.user.role,
        action: 'INVOICE_LEG1_REMITTANCE_RECORDED',
        entityType: 'Invoice',
        entityId: id,
        previousState: { status: existing.status },
        newState: {
          status: invoice.status,
          deptPaymentRef: invoice.deptPaymentRef,
          deptPaidAmount,
          deptPaidAt: deptPaidAt.toISOString(),
        },
        ...meta,
      });

      return invoice;
    });

    return apiSuccess({ invoice: updated });
  } catch {
    return apiError('Failed to record Leg 1 remittance', 500);
  }
}
