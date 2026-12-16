import { NextRequest } from 'next/server';
import { PaymentLedgerStatus, Role } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { apiError, apiSuccess, requireAuth } from '@/lib/rbac';
import { formatZodError, leg2DisbursementSchema } from '@/lib/validations';
import { calcInvoiceFinancials, round2 } from '@/lib/finance';
import { getRequestMetadata, recordAuditLog } from '@/lib/audit';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req, [
    Role.MAHAIT_FINANCE,
    Role.MAHAIT_ADMIN,
  ]);
  if (!auth.authorized) return auth.response;

  try {
    const { id } = await context.params;
    const body = await req.json().catch(() => null);
    const parsed = leg2DisbursementSchema.safeParse(body);
    if (!parsed.success) {
      return apiError('Invalid Leg 2 disbursement payload', 400, formatZodError(parsed.error));
    }

    const existing = await prisma.invoice.findUnique({ where: { id } });
    if (!existing) {
      return apiError('Invoice not found', 404);
    }

    const meta = getRequestMetadata(req);
    const { action, mahaitDisbursementRef, mahaitDisbursedAmount, mahaitDisbursedAt, disputeReason } =
      parsed.data;

    if (action === 'DISPUTED_ON_HOLD') {
      const updated = await prisma.$transaction(async (tx) => {
        const invoice = await tx.invoice.update({
          where: { id },
          data: {
            status: PaymentLedgerStatus.DISPUTED,
            disputeReason: disputeReason || 'Placed on hold by MahaIT Finance',
          },
        });

        await recordAuditLog(tx, {
          actorId: auth.user.sub,
          actorEmail: auth.user.email,
          actorRole: auth.user.role,
          action: 'INVOICE_LEG2_DISPUTED_ON_HOLD',
          entityType: 'Invoice',
          entityId: id,
          previousState: { status: existing.status },
          newState: {
            status: invoice.status,
            disputeReason: invoice.disputeReason,
          },
          ...meta,
        });

        return invoice;
      });

      return apiSuccess({ invoice: updated });
    }

    if (existing.status !== PaymentLedgerStatus.DEPT_PAID_TO_MAHAIT) {
      return apiError(
        `Leg 2 disbursement requires Leg 1 receipt (DEPT_PAID_TO_MAHAIT). Current status: ${existing.status}`,
        400
      );
    }

    if (!mahaitDisbursementRef) {
      return apiError('UTR / disbursement reference (mahaitDisbursementRef) is required', 400);
    }

    // Recompute statutory TDS via decimal.js to guarantee exact 2% IT TDS + 2% GST TDS
    const financials = calcInvoiceFinancials(existing.baseAmount.toString());
    const disbursedAmount = mahaitDisbursedAmount
      ? round2(mahaitDisbursedAmount).toFixed(2)
      : financials.netPayableToCsp;
    const disbursedAt = mahaitDisbursedAt
      ? new Date(mahaitDisbursedAt)
      : new Date();

    const updated = await prisma.$transaction(async (tx) => {
      const invoice = await tx.invoice.update({
        where: { id },
        data: {
          gstAmount: financials.gstAmount,
          grossAmount: financials.grossAmount,
          itTdsAmount: financials.itTdsAmount,
          gstTdsAmount: financials.gstTdsAmount,
          netPayableToCsp: financials.netPayableToCsp,
          status: PaymentLedgerStatus.MAHAIT_DISBURSED_TO_CSP,
          mahaitDisbursementRef,
          mahaitDisbursedAmount: disbursedAmount,
          mahaitDisbursedAt: disbursedAt,
        },
      });

      await recordAuditLog(tx, {
        actorId: auth.user.sub,
        actorEmail: auth.user.email,
        actorRole: auth.user.role,
        action: 'INVOICE_LEG2_DISBURSED_TO_CSP',
        entityType: 'Invoice',
        entityId: id,
        previousState: { status: existing.status },
        newState: {
          status: invoice.status,
          itTdsAmount: financials.itTdsAmount,
          gstTdsAmount: financials.gstTdsAmount,
          netPayableToCsp: financials.netPayableToCsp,
          mahaitDisbursementRef,
          mahaitDisbursedAmount: disbursedAmount,
          mahaitDisbursedAt: disbursedAt.toISOString(),
        },
        ...meta,
      });

      return invoice;
    });

    return apiSuccess({ invoice: updated, tdsBreakdown: financials });
  } catch {
    return apiError('Failed to record Leg 2 disbursement', 500);
  }
}
