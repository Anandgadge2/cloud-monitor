import { listWindow } from '../lib/pagination';
import { Router } from 'express';
import { PaymentLedgerStatus, Role } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { ALL_ROLES, apiError, apiSuccess } from '../lib/rbac';
import {
  createInvoiceSchema,
  formatZodError,
  leg1RemittanceSchema,
  leg2DisbursementSchema,
  verifyInvoiceSchema,
} from '../lib/validations';
import { calcInvoiceFinancials, round2 } from '../lib/finance';
import { getRequestMetadata, recordAuditLog } from '../lib/audit';
import { requireAuth, requireRole } from '../middleware/auth';

const router = Router();

router.get('/', requireAuth, requireRole(ALL_ROLES), async (req, res) => {
  try {
    const user = req.user!;
    const statusParam = req.query.status as PaymentLedgerStatus | undefined;

    const where: Record<string, unknown> = {};
    if (user.role === Role.CSP_PROVIDER && user.cloudProviderId) {
      where.cloudProviderId = user.cloudProviderId;
    } else if (
      (user.role === Role.DEPT_NODAL_OFFICER ||
        user.role === Role.DEPT_APPROVING_AUTH) &&
      user.departmentId
    ) {
      where.workOrder = {
        requisition: { departmentId: user.departmentId },
      };
    }

    if (
      statusParam &&
      Object.values(PaymentLedgerStatus).includes(statusParam)
    ) {
      where.status = statusParam;
    }

    const {match, window, result} = listWindow(req);
    if (match) where.OR = [{invoiceNo: match}, {workOrder: {workOrderNo: match}}, {cloudProvider: {name: match}}];
    if (req.query.view === 'list' && window.take) {
      const rows = await prisma.invoice.findMany({
        where,
        ...window,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        select: {
          id: true,
          cloudProvider: { select: { name: true } },
          invoiceNo: true,
          status: true,
          billingPeriodStart: true,
          billingPeriodEnd: true,
          deptPaidAmount: true,
          deptPaidAt: true,
          deptPaymentRef: true,
          grossAmount: true,
          gstTdsAmount: true,
          itTdsAmount: true,
          mahaitDisbursedAmount: true,
          mahaitDisbursedAt: true,
          mahaitDisbursementRef: true,
          netPayableToCsp: true,
          workOrder: { select: { workOrderNo: true } },
        },
      });
      apiSuccess(res, result('invoices', rows));
      return;
    }
    const invoices = await prisma.invoice.findMany({
      where,
      include: {
        cloudProvider: { select: { id: true, code: true, name: true } },
        workOrder: {
          select: {
            id: true,
            workOrderNo: true,
            totalContractValue: true,
            requisition: {
              select: {
                id: true,
                requisitionNo: true,
                title: true,
                department: { select: { id: true, code: true, name: true } },
                project: { select: { id: true, code: true, name: true } },
              },
            },
          },
        },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      ...window,
    });

    apiSuccess(res, result('invoices', invoices));
  } catch {
    apiError(res, 'Failed to fetch invoices', 500);
  }
});

router.post(
  '/',
  requireAuth,
  requireRole([Role.CSP_PROVIDER, Role.MAHAIT_ADMIN]),
  async (req, res) => {
    try {
      const user = req.user!;
      const parsed = createInvoiceSchema.safeParse(req.body);
      if (!parsed.success) {
        apiError(res, 'Invalid invoice payload', 400, formatZodError(parsed.error));
        return;
      }

      const data = parsed.data;
      const workOrder = await prisma.workOrder.findUnique({
        where: { id: data.workOrderId },
      });
      if (!workOrder) {
        apiError(res, 'Work Order not found', 404);
        return;
      }

      if (
        user.role === Role.CSP_PROVIDER &&
        user.cloudProviderId &&
        workOrder.cloudProviderId !== user.cloudProviderId
      ) {
        apiError(
          res,
          'Forbidden: cannot submit invoice for another CSP Work Order',
          403
        );
        return;
      }

      const financials = calcInvoiceFinancials(data.baseAmount);
      const meta = getRequestMetadata(req);

      const invoice = await prisma.$transaction(async (tx) => {
        const created = await tx.invoice.create({
          data: {
            invoiceNo: data.invoiceNo,
            workOrderId: workOrder.id,
            cloudProviderId: workOrder.cloudProviderId,
            billingPeriodStart: new Date(data.billingPeriodStart),
            billingPeriodEnd: new Date(data.billingPeriodEnd),
            baseAmount: financials.baseAmount,
            gstAmount: financials.gstAmount,
            grossAmount: financials.grossAmount,
            itTdsAmount: financials.itTdsAmount,
            gstTdsAmount: financials.gstTdsAmount,
            netPayableToCsp: financials.netPayableToCsp,
            invoiceDocUrl: data.invoiceDocUrl,
            status: PaymentLedgerStatus.INVOICE_SUBMITTED,
          },
        });

        await recordAuditLog(tx, {
          actorId: user.sub,
          actorEmail: user.email,
          actorRole: user.role,
          action: 'INVOICE_SUBMITTED',
          entityType: 'Invoice',
          entityId: created.id,
          newState: {
            invoiceNo: created.invoiceNo,
            workOrderId: created.workOrderId,
            baseAmount: financials.baseAmount,
            gstAmount: financials.gstAmount,
            grossAmount: financials.grossAmount,
            itTdsAmount: financials.itTdsAmount,
            gstTdsAmount: financials.gstTdsAmount,
            netPayableToCsp: financials.netPayableToCsp,
            status: created.status,
          },
          ...meta,
        });

        return created;
      });

      apiSuccess(res, { invoice }, 201);
    } catch (err: unknown) {
      if (
        typeof err === 'object' &&
        err !== null &&
        'code' in err &&
        (err as { code?: string }).code === 'P2002'
      ) {
        apiError(res, 'Invoice number already exists', 409);
        return;
      }
      apiError(res, 'Failed to submit invoice', 500);
    }
  }
);

router.patch(
  '/:id/verify',
  requireAuth,
  requireRole([
    Role.MAHAIT_REVIEWER,
    Role.DEPT_APPROVING_AUTH,
    Role.MAHAIT_FINANCE,
    Role.MAHAIT_ADMIN,
  ]),
  async (req, res) => {
    try {
      const user = req.user!;
      const id = String(req.params.id);
      const parsed = verifyInvoiceSchema.safeParse(req.body);
      if (!parsed.success) {
        apiError(
          res,
          'Invalid invoice verification payload',
          400,
          formatZodError(parsed.error)
        );
        return;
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
        apiError(res, 'Invoice not found', 404);
        return;
      }

      if (
        user.role === Role.DEPT_APPROVING_AUTH &&
        user.departmentId &&
        existing.workOrder.requisition.departmentId !== user.departmentId
      ) {
        apiError(
          res,
          'Forbidden: cannot verify invoice for another department',
          403
        );
        return;
      }

      const { action, disputeReason } = parsed.data;
      let nextStatus: PaymentLedgerStatus;

      if (action === 'MATCH_RATES') {
        if (
          user.role !== Role.MAHAIT_REVIEWER &&
          user.role !== Role.MAHAIT_ADMIN
        ) {
          apiError(res, 'Only MahaIT Reviewer can verify invoice rates', 403);
          return;
        }
        if (existing.status !== PaymentLedgerStatus.INVOICE_SUBMITTED) {
          apiError(
            res,
            `Invoice must be INVOICE_SUBMITTED to match rates (current: ${existing.status})`,
            400
          );
          return;
        }
        nextStatus = PaymentLedgerStatus.MATCHED;
      } else if (action === 'APPROVE_DELIVERY') {
        if (
          user.role !== Role.DEPT_APPROVING_AUTH &&
          user.role !== Role.MAHAIT_FINANCE &&
          user.role !== Role.MAHAIT_ADMIN
        ) {
          apiError(
            res,
            'Only Department Approving Authority or MahaIT Finance can verify delivery',
            403
          );
          return;
        }
        if (
          existing.status !== PaymentLedgerStatus.MATCHED &&
          existing.status !== PaymentLedgerStatus.INVOICE_SUBMITTED
        ) {
          apiError(
            res,
            `Invoice in status ${existing.status} cannot be approved for payment`,
            400
          );
          return;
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
          actorId: user.sub,
          actorEmail: user.email,
          actorRole: user.role,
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

      apiSuccess(res, { invoice: updated });
    } catch {
      apiError(res, 'Failed to verify invoice', 500);
    }
  }
);

router.patch(
  '/:id/leg1-remittance',
  requireAuth,
  requireRole([
    Role.DEPT_APPROVING_AUTH,
    Role.MAHAIT_FINANCE,
    Role.MAHAIT_ADMIN,
  ]),
  async (req, res) => {
    try {
      const user = req.user!;
      const id = String(req.params.id);
      const parsed = leg1RemittanceSchema.safeParse(req.body);
      if (!parsed.success) {
        apiError(
          res,
          'Invalid Leg 1 remittance payload',
          400,
          formatZodError(parsed.error)
        );
        return;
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
        apiError(res, 'Invoice not found', 404);
        return;
      }

      if (
        user.role === Role.DEPT_APPROVING_AUTH &&
        user.departmentId &&
        existing.workOrder.requisition.departmentId !== user.departmentId
      ) {
        apiError(
          res,
          'Forbidden: cannot record Leg 1 remittance for another department',
          403
        );
        return;
      }

      const eligibleStatuses: PaymentLedgerStatus[] = [
        PaymentLedgerStatus.APPROVED_FOR_PAYMENT,
        PaymentLedgerStatus.MATCHED,
        PaymentLedgerStatus.INVOICE_SUBMITTED,
      ];
      if (!eligibleStatuses.includes(existing.status)) {
        apiError(
          res,
          `Invoice in status ${existing.status} cannot record Leg 1 remittance`,
          400
        );
        return;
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
          actorId: user.sub,
          actorEmail: user.email,
          actorRole: user.role,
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

      apiSuccess(res, { invoice: updated });
    } catch {
      apiError(res, 'Failed to record Leg 1 remittance', 500);
    }
  }
);

router.patch(
  '/:id/leg2-disbursement',
  requireAuth,
  requireRole([Role.MAHAIT_FINANCE, Role.MAHAIT_ADMIN]),
  async (req, res) => {
    try {
      const user = req.user!;
      const id = String(req.params.id);
      const parsed = leg2DisbursementSchema.safeParse(req.body);
      if (!parsed.success) {
        apiError(
          res,
          'Invalid Leg 2 disbursement payload',
          400,
          formatZodError(parsed.error)
        );
        return;
      }

      const existing = await prisma.invoice.findUnique({ where: { id } });
      if (!existing) {
        apiError(res, 'Invoice not found', 404);
        return;
      }

      const meta = getRequestMetadata(req);
      const {
        action,
        mahaitDisbursementRef,
        mahaitDisbursedAmount,
        mahaitDisbursedAt,
        disputeReason,
      } = parsed.data;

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
            actorId: user.sub,
            actorEmail: user.email,
            actorRole: user.role,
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

        apiSuccess(res, { invoice: updated });
        return;
      }

      if (existing.status !== PaymentLedgerStatus.DEPT_PAID_TO_MAHAIT) {
        apiError(
          res,
          `Leg 2 disbursement requires Leg 1 receipt (DEPT_PAID_TO_MAHAIT). Current status: ${existing.status}`,
          400
        );
        return;
      }

      if (!mahaitDisbursementRef) {
        apiError(
          res,
          'UTR / disbursement reference (mahaitDisbursementRef) is required',
          400
        );
        return;
      }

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
          actorId: user.sub,
          actorEmail: user.email,
          actorRole: user.role,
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

      apiSuccess(res, { invoice: updated, tdsBreakdown: financials });
    } catch {
      apiError(res, 'Failed to record Leg 2 disbursement', 500);
    }
  }
);

export default router;
