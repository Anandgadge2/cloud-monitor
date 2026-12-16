import { NextRequest } from 'next/server';
import { PaymentLedgerStatus, Role } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { apiError, apiSuccess, requireAuth } from '@/lib/rbac';
import { formatZodError, verifyInvoiceSchema } from '@/lib/validations';
import { getRequestMetadata, recordAuditLog } from '@/lib/audit';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req, [
    Role.MAHAIT_REVIEWER,
    Role.DEPT_APPROVING_AUTH,
    Role.MAHAIT_FINANCE,
    Role.MAHAIT_ADMIN,
  ]);
  if (!auth.authorized) return auth.response;

  try {
    const { id } = await context.params;
    const body = await req.json().catch(() => null);
    const parsed = verifyInvoiceSchema.safeParse(body);
    if (!parsed.success) {
      return apiError('Invalid invoice verification payload', 400, formatZodError(parsed.error));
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
      return apiError('Forbidden: cannot verify invoice for another department', 403);
    }

    const { action, disputeReason } = parsed.data;
    let nextStatus: PaymentLedgerStatus;

    if (action === 'MATCH_RATES') {
      if (
        auth.user.role !== Role.MAHAIT_REVIEWER &&
        auth.user.role !== Role.MAHAIT_ADMIN
      ) {
        return apiError('Only MahaIT Reviewer can verify invoice rates', 403);
      }
      if (existing.status !== PaymentLedgerStatus.INVOICE_SUBMITTED) {
        return apiError(
          `Invoice must be INVOICE_SUBMITTED to match rates (current: ${existing.status})`,
          400
        );
      }
      nextStatus = PaymentLedgerStatus.MATCHED;
    } else if (action === 'APPROVE_DELIVERY') {
      if (
        auth.user.role !== Role.DEPT_APPROVING_AUTH &&
        auth.user.role !== Role.MAHAIT_FINANCE &&
        auth.user.role !== Role.MAHAIT_ADMIN
      ) {
        return apiError(
          'Only Department Approving Authority or MahaIT Finance can verify delivery',
          403
        );
      }
      if (
        existing.status !== PaymentLedgerStatus.MATCHED &&
        existing.status !== PaymentLedgerStatus.INVOICE_SUBMITTED
      ) {
        return apiError(
          `Invoice in status ${existing.status} cannot be approved for payment`,
          400
        );
      }
      nextStatus = PaymentLedgerStatus.APPROVED_FOR_PAYMENT;
    } else {
      nextStatus = PaymentLedgerStatus.DISPUTED;
    }

    const meta = getRequestMetadata(req);

    const updated = await prisma.$transaction(async (tx) => {
      const invoice = await tx.invoice.update({
        where: { id },
        data: {
          status: nextStatus,
          ...(action === 'DISPUTE'
            ? { disputeReason: disputeReason || 'Disputed during verification' }
            : {}),
        },
      });

      await recordAuditLog(tx, {
        actorId: auth.user.sub,
        actorEmail: auth.user.email,
        actorRole: auth.user.role,
        action: `INVOICE_${action}`,
        entityType: 'Invoice',
        entityId: id,
        previousState: { status: existing.status },
        newState: {
          status: invoice.status,
          disputeReason: invoice.disputeReason ?? null,
        },
        ...meta,
      });

      return invoice;
    });

    return apiSuccess({ invoice: updated });
  } catch {
    return apiError('Failed to verify invoice', 500);
  }
}
