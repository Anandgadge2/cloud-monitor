import crypto from 'node:crypto';
import { Request, Router } from 'express';
import rateLimit from 'express-rate-limit';
import { PaymentLedgerStatus, Role } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { apiError, apiSuccess } from '../lib/rbac';
import { formatZodError } from '../lib/validations';
import { round2 } from '../lib/finance';
import { getRequestMetadata, recordAuditLog } from '../lib/audit';
import { serial } from '../lib/workflow';
import { requireAuth, requireAnyPermission } from '../middleware/auth';

const router = Router();
const readInvoices = requireAnyPermission(
  'invoices:read', 'invoices:submit', 'invoices:verify',
  'invoices:leg1_remit', 'invoices:leg2_disburse'
);

const webhookLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'Too many webhook requests.',
  },
});

export function isSandboxGatewayEnabled(): boolean {
  return (
    process.env.NODE_ENV !== 'production' &&
    process.env.ENABLE_SANDBOX_GATEWAY !== 'false'
  );
}

export function getWebhookSecret(): string | null {
  const secret = process.env.PAYMENT_GATEWAY_WEBHOOK_SECRET?.trim();
  if (secret) {
    if (
      process.env.NODE_ENV === 'production' &&
      (Buffer.byteLength(secret) < 32 ||
        secret.startsWith('replace-') ||
        secret.startsWith('dev-'))
    ) {
      return null;
    }
    return secret;
  }
  if (process.env.NODE_ENV === 'production') {
    return null;
  }
  return 'dev-mahait-sandbox-secret';
}

const initiateSchema = z.object({
  invoiceId: z.string().trim().min(1, 'invoiceId is required'),
});

const leg1WebhookSchema = z.object({
  orderId: z.string().trim().min(1),
  invoiceId: z.string().trim().min(1),
  invoiceNumber: z.string().trim().optional(),
  amount: z.union([z.string(), z.number()]).transform((v) => String(v).trim()),
  currency: z.string().trim().default('INR'),
  gatewayRef: z.string().trim().min(2).max(120),
  status: z.enum(['PAID', 'FAILED']).default('PAID'),
});

const leg2WebhookSchema = z.object({
  payoutId: z.string().trim().min(1),
  invoiceId: z.string().trim().min(1),
  invoiceNumber: z.string().trim().optional(),
  amount: z.union([z.string(), z.number()]).transform((v) => String(v).trim()),
  currency: z.string().trim().default('INR'),
  payoutRef: z.string().trim().min(2).max(120),
  status: z.enum(['PAID', 'FAILED']).default('PAID'),
});

export function signWebhookPayload(
  payload: string | Buffer,
  secret: string
): string {
  return crypto.createHmac('sha256', secret).update(payload).digest('hex');
}

export function verifyWebhookSignature(
  rawPayload: string | Buffer | undefined,
  providedSignature: string | undefined,
  secret: string
): boolean {
  if (!rawPayload || !providedSignature || typeof providedSignature !== 'string') {
    return false;
  }
  const normalized = providedSignature.trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(normalized)) {
    return false;
  }
  const expected = signWebhookPayload(rawPayload, secret);
  const providedBuf = Buffer.from(normalized, 'hex');
  const expectedBuf = Buffer.from(expected, 'hex');
  if (providedBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

function getRawBody(req: Request): Buffer | undefined {
  return (req as Request & { rawBody?: Buffer }).rawBody;
}

// POST /api/payments/gateway/leg1/initiate
router.post(
  '/gateway/leg1/initiate',
  requireAuth,
  requireAnyPermission('invoices:leg1_remit'),
  async (req, res) => {
    try {
      if (!isSandboxGatewayEnabled()) {
        apiError(
          res,
          'Sandbox payment gateway is disabled in production. Record treasury remittance references manually.',
          403
        );
        return;
      }
      const webhookSecret = getWebhookSecret();
      if (!webhookSecret) {
        apiError(res, 'Payment gateway secret is not configured.', 503);
        return;
      }
      const user = req.user!;
      const parsed = initiateSchema.safeParse(req.body);
      if (!parsed.success) {
        apiError(
          res,
          'Invalid Leg 1 payment initiation payload',
          400,
          formatZodError(parsed.error)
        );
        return;
      }

      const invoice = await prisma.invoice.findUnique({
        where: { id: parsed.data.invoiceId },
        include: {
          workOrder: {
            include: { requisition: { select: { departmentId: true } } },
          },
        },
      });

      if (!invoice) {
        apiError(res, 'Invoice not found', 404);
        return;
      }

      if (
        user.role.startsWith('DEPT_') &&
        user.departmentId &&
        invoice.workOrder.requisition.departmentId !== user.departmentId
      ) {
        apiError(
          res,
          'Forbidden: cannot initiate Leg 1 payment for another department invoice',
          403
        );
        return;
      }

      if (
        invoice.status === PaymentLedgerStatus.DEPT_PAID_TO_MAHAIT ||
        invoice.status === PaymentLedgerStatus.MAHAIT_DISBURSED_TO_CSP ||
        invoice.deptPaymentRef
      ) {
        apiError(res, 'Leg 1 remittance has already been paid for this invoice', 409);
        return;
      }

      if (
        invoice.status !== PaymentLedgerStatus.APPROVED_FOR_PAYMENT ||
        !invoice.adviceNo
      ) {
        apiError(
          res,
          'Invoice must be approved for payment with a generated Payment Advice before initiating Leg 1',
          409
        );
        return;
      }

      const grossAmount = round2(invoice.grossAmount.toString()).toFixed(2);
      const orderId = `PG-L1-${crypto.randomUUID().slice(0, 12).toUpperCase()}`;
      const suggestedPayload = {
        orderId,
        invoiceId: invoice.id,
        invoiceNumber: invoice.invoiceNo,
        amount: grossAmount,
        currency: 'INR',
        gatewayRef: `UTR-SBX-L1-${orderId.slice(-8)}`,
        status: 'PAID' as const,
      };
      const signature = signWebhookPayload(
        JSON.stringify(suggestedPayload),
        webhookSecret
      );

      apiSuccess(res, {
        orderId,
        leg: 'LEG1',
        amount: grossAmount,
        currency: 'INR',
        invoiceId: invoice.id,
        invoiceNumber: invoice.invoiceNo,
        mode: 'SANDBOX',
        suggestedPayload,
        signature,
      });
    } catch {
      apiError(res, 'Failed to initiate Leg 1 sandbox payment', 500);
    }
  }
);

// POST /api/payments/gateway/leg1/webhook
router.post('/gateway/leg1/webhook', webhookLimiter, async (req, res) => {
  try {
    const webhookSecret = getWebhookSecret();
    if (!webhookSecret) {
      apiError(res, 'Payment gateway webhook secret is not configured', 503);
      return;
    }
    const signatureHeader = req.get('x-gateway-signature');
    const rawBody = getRawBody(req);

    if (!verifyWebhookSignature(rawBody, signatureHeader, webhookSecret)) {
      apiError(res, 'Invalid or missing gateway webhook signature', 401);
      return;
    }

    const parsed = leg1WebhookSchema.safeParse(req.body);
    if (!parsed.success) {
      apiError(
        res,
        'Invalid Leg 1 webhook payload',
        400,
        formatZodError(parsed.error)
      );
      return;
    }

    const { orderId, invoiceId, amount, gatewayRef, status } = parsed.data;
    if (status !== 'PAID') {
      apiSuccess(res, {
        accepted: true,
        leg: 'LEG1',
        status,
        orderId,
        invoiceId,
      });
      return;
    }

    const meta = getRequestMetadata(req);

    const outcome = await serial(async (tx) => {
      const invoice = await tx.invoice.findUnique({
        where: { id: invoiceId },
        include: {
          workOrder: {
            include: { requisition: { select: { departmentId: true } } },
          },
        },
      });

      if (!invoice) {
        return { error: 'Invoice not found', status: 404 as const };
      }

      // Idempotent handling if Leg 1 is already recorded as paid
      if (
        invoice.status === PaymentLedgerStatus.DEPT_PAID_TO_MAHAIT ||
        invoice.status === PaymentLedgerStatus.MAHAIT_DISBURSED_TO_CSP
      ) {
        return {
          invoice,
          idempotent: true,
          leg: 'LEG1',
          orderId,
        };
      }

      if (
        invoice.status !== PaymentLedgerStatus.APPROVED_FOR_PAYMENT ||
        !invoice.adviceNo
      ) {
        return {
          error: `Invoice in status ${invoice.status} is not eligible for Leg 1 settlement`,
          status: 409 as const,
        };
      }

      if (!round2(amount).eq(invoice.grossAmount.toString())) {
        return {
          error: `Amount mismatch: expected INR ${invoice.grossAmount.toFixed(2)}, received INR ${round2(amount).toFixed(2)}`,
          status: 400 as const,
        };
      }

      const duplicate = await tx.invoice.findFirst({
        where: {
          id: { not: invoice.id },
          workOrder: {
            requisition: {
              departmentId: invoice.workOrder.requisition.departmentId,
            },
          },
          deptPaymentRef: { equals: gatewayRef, mode: 'insensitive' },
        },
        select: { id: true },
      });
      if (duplicate) {
        return {
          error: 'Duplicate department payment reference detected',
          status: 409 as const,
        };
      }

      const updated = await tx.invoice.update({
        where: {
          id: invoice.id,
          status: invoice.status,
          updatedAt: invoice.updatedAt,
        },
        data: {
          status: PaymentLedgerStatus.DEPT_PAID_TO_MAHAIT,
          deptPaymentRef: gatewayRef,
          deptPaidAmount: invoice.grossAmount,
          deptPaidAt: new Date(),
        },
      });

      await recordAuditLog(tx, {
        actorId: null,
        actorEmail: 'sandbox-gateway@mahait.gov.in',
        actorRole: null,
        action: 'PAYMENT_GATEWAY_LEG1_PAID',
        entityType: 'Invoice',
        entityId: invoice.id,
        previousState: { status: invoice.status },
        newState: {
          status: updated.status,
          orderId,
          gatewayRef,
          amount: invoice.grossAmount.toFixed(2),
          leg: 'LEG1',
          mode: 'SANDBOX',
        },
        ...meta,
      });

      return {
        invoice: updated,
        idempotent: false,
        leg: 'LEG1',
        orderId,
      };
    });

    if ('error' in outcome) {
      apiError(res, outcome.error ?? 'Webhook processing failed', outcome.status);
      return;
    }

    apiSuccess(res, outcome);
  } catch {
    apiError(res, 'Failed to process Leg 1 payment webhook', 500);
  }
});

// POST /api/payments/gateway/leg2/initiate
router.post(
  '/gateway/leg2/initiate',
  requireAuth,
  requireAnyPermission('invoices:leg2_disburse'),
  async (req, res) => {
    try {
      if (!isSandboxGatewayEnabled()) {
        apiError(
          res,
          'Sandbox payment gateway is disabled in production. Record NEFT/RTGS UTR references manually.',
          403
        );
        return;
      }
      const webhookSecret = getWebhookSecret();
      if (!webhookSecret) {
        apiError(res, 'Payment gateway secret is not configured.', 503);
        return;
      }
      const parsed = initiateSchema.safeParse(req.body);
      if (!parsed.success) {
        apiError(
          res,
          'Invalid Leg 2 payout initiation payload',
          400,
          formatZodError(parsed.error)
        );
        return;
      }

      const invoice = await prisma.invoice.findUnique({
        where: { id: parsed.data.invoiceId },
      });

      if (!invoice) {
        apiError(res, 'Invoice not found', 404);
        return;
      }

      if (invoice.status === PaymentLedgerStatus.MAHAIT_DISBURSED_TO_CSP) {
        apiError(res, 'Leg 2 payout has already been settled for this invoice', 409);
        return;
      }

      if (
        invoice.status !== PaymentLedgerStatus.DEPT_PAID_TO_MAHAIT ||
        !invoice.deptPaymentRef ||
        !invoice.deptPaidAmount?.eq(invoice.grossAmount)
      ) {
        apiError(
          res,
          'Leg 1 remittance must be fully paid and reconciled before initiating Leg 2 payout',
          409
        );
        return;
      }

      const breakdown = {
        baseAmount: round2(invoice.baseAmount.toString()).toFixed(2),
        gstAmount: round2(invoice.gstAmount.toString()).toFixed(2),
        grossAmount: round2(invoice.grossAmount.toString()).toFixed(2),
        itTdsAmount: round2(invoice.itTdsAmount.toString()).toFixed(2),
        gstTdsAmount: round2(invoice.gstTdsAmount.toString()).toFixed(2),
        netPayableToCsp: round2(invoice.netPayableToCsp.toString()).toFixed(2),
      };

      const payoutId = `PG-L2-${crypto.randomUUID().slice(0, 12).toUpperCase()}`;
      const suggestedPayload = {
        payoutId,
        invoiceId: invoice.id,
        invoiceNumber: invoice.invoiceNo,
        amount: breakdown.netPayableToCsp,
        currency: 'INR',
        payoutRef: `NEFT-SBX-L2-${payoutId.slice(-8)}`,
        status: 'PAID' as const,
      };
      const signature = signWebhookPayload(
        JSON.stringify(suggestedPayload),
        webhookSecret
      );

      apiSuccess(res, {
        payoutId,
        leg: 'LEG2',
        amount: breakdown.netPayableToCsp,
        currency: 'INR',
        breakdown,
        invoiceId: invoice.id,
        invoiceNumber: invoice.invoiceNo,
        mode: 'SANDBOX',
        suggestedPayload,
        signature,
      });
    } catch {
      apiError(res, 'Failed to initiate Leg 2 sandbox payout', 500);
    }
  }
);

// POST /api/payments/gateway/leg2/webhook
router.post('/gateway/leg2/webhook', webhookLimiter, async (req, res) => {
  try {
    const webhookSecret = getWebhookSecret();
    if (!webhookSecret) {
      apiError(res, 'Payment gateway webhook secret is not configured', 503);
      return;
    }
    const signatureHeader = req.get('x-gateway-signature');
    const rawBody = getRawBody(req);

    if (!verifyWebhookSignature(rawBody, signatureHeader, webhookSecret)) {
      apiError(res, 'Invalid or missing gateway webhook signature', 401);
      return;
    }

    const parsed = leg2WebhookSchema.safeParse(req.body);
    if (!parsed.success) {
      apiError(
        res,
        'Invalid Leg 2 webhook payload',
        400,
        formatZodError(parsed.error)
      );
      return;
    }

    const { payoutId, invoiceId, amount, payoutRef, status } = parsed.data;
    if (status !== 'PAID') {
      apiSuccess(res, {
        accepted: true,
        leg: 'LEG2',
        status,
        payoutId,
        invoiceId,
      });
      return;
    }

    const meta = getRequestMetadata(req);

    const outcome = await serial(async (tx) => {
      const invoice = await tx.invoice.findUnique({
        where: { id: invoiceId },
      });

      if (!invoice) {
        return { error: 'Invoice not found', status: 404 as const };
      }

      // Idempotent handling if Leg 2 is already settled
      if (invoice.status === PaymentLedgerStatus.MAHAIT_DISBURSED_TO_CSP) {
        return {
          invoice,
          idempotent: true,
          leg: 'LEG2',
          payoutId,
        };
      }

      if (
        invoice.status !== PaymentLedgerStatus.DEPT_PAID_TO_MAHAIT ||
        !invoice.deptPaymentRef
      ) {
        return {
          error: `Invoice in status ${invoice.status} is not eligible for Leg 2 payout`,
          status: 409 as const,
        };
      }

      if (payoutRef.toLowerCase() === invoice.deptPaymentRef.toLowerCase()) {
        return {
          error: 'Leg 2 payout reference must differ from Leg 1 remittance reference',
          status: 409 as const,
        };
      }

      if (!round2(amount).eq(invoice.netPayableToCsp.toString())) {
        return {
          error: `Amount mismatch: expected INR ${invoice.netPayableToCsp.toFixed(2)}, received INR ${round2(amount).toFixed(2)}`,
          status: 400 as const,
        };
      }

      const duplicate = await tx.invoice.findFirst({
        where: {
          id: { not: invoice.id },
          mahaitDisbursementRef: { equals: payoutRef, mode: 'insensitive' },
        },
        select: { id: true },
      });
      if (duplicate) {
        return {
          error: 'Duplicate settlement reference detected',
          status: 409 as const,
        };
      }

      const updated = await tx.invoice.update({
        where: {
          id: invoice.id,
          status: invoice.status,
          updatedAt: invoice.updatedAt,
        },
        data: {
          status: PaymentLedgerStatus.MAHAIT_DISBURSED_TO_CSP,
          mahaitDisbursementRef: payoutRef,
          mahaitDisbursedAmount: invoice.netPayableToCsp,
          mahaitDisbursedAt: new Date(),
        },
      });

      await recordAuditLog(tx, {
        actorId: null,
        actorEmail: 'sandbox-gateway@mahait.gov.in',
        actorRole: null,
        action: 'PAYMENT_GATEWAY_LEG2_SETTLED',
        entityType: 'Invoice',
        entityId: invoice.id,
        previousState: { status: invoice.status },
        newState: {
          status: updated.status,
          payoutId,
          payoutRef,
          amount: invoice.netPayableToCsp.toFixed(2),
          leg: 'LEG2',
          mode: 'SANDBOX',
        },
        ...meta,
      });

      return {
        invoice: updated,
        idempotent: false,
        leg: 'LEG2',
        payoutId,
      };
    });

    if ('error' in outcome) {
      apiError(res, outcome.error ?? 'Webhook processing failed', outcome.status);
      return;
    }

    apiSuccess(res, outcome);
  } catch {
    apiError(res, 'Failed to process Leg 2 payment webhook', 500);
  }
});

// GET /api/payments/gateway/reconcile/:invoiceId
router.get(
  '/gateway/reconcile/:invoiceId',
  requireAuth,
  readInvoices,
  async (req, res) => {
    try {
      const user = req.user!;
      const invoiceId = String(req.params.invoiceId);

      const invoice = await prisma.invoice.findUnique({
        where: { id: invoiceId },
        include: {
          cloudProvider: { select: { id: true, code: true, name: true } },
          workOrder: {
            select: {
              id: true,
              workOrderNo: true,
              requisition: {
                select: {
                  departmentId: true,
                  department: { select: { id: true, code: true, name: true } },
                  project: { select: { id: true, code: true, name: true } },
                },
              },
            },
          },
        },
      });

      if (!invoice) {
        apiError(res, 'Invoice not found', 404);
        return;
      }

      if (
        user.role === Role.CSP_PROVIDER &&
        user.cloudProviderId &&
        invoice.cloudProviderId !== user.cloudProviderId
      ) {
        apiError(res, 'Forbidden', 403);
        return;
      }

      if (
        (user.role === Role.DEPT_NODAL_OFFICER ||
          user.role === Role.DEPT_APPROVING_AUTH) &&
        user.departmentId &&
        invoice.workOrder.requisition.departmentId !== user.departmentId
      ) {
        apiError(res, 'Forbidden', 403);
        return;
      }

      const base = round2(invoice.baseAmount.toString());
      const gst = round2(invoice.gstAmount.toString());
      const gross = round2(invoice.grossAmount.toString());
      const itTds = round2(invoice.itTdsAmount.toString());
      const gstTds = round2(invoice.gstTdsAmount.toString());
      const totalTds = round2(itTds.add(gstTds));
      const netPayable = round2(invoice.netPayableToCsp.toString());

      const leg1Paid = Boolean(
        invoice.deptPaymentRef &&
          invoice.deptPaidAmount &&
          invoice.deptPaidAmount.eq(invoice.grossAmount)
      );
      const leg2Paid = Boolean(
        invoice.mahaitDisbursementRef &&
          invoice.mahaitDisbursedAmount &&
          invoice.mahaitDisbursedAmount.eq(invoice.netPayableToCsp)
      );

      apiSuccess(res, {
        invoiceId: invoice.id,
        invoiceNo: invoice.invoiceNo,
        adviceNo: invoice.adviceNo,
        workOrderNo: invoice.workOrder.workOrderNo,
        department: invoice.workOrder.requisition.department,
        project: invoice.workOrder.requisition.project,
        cloudProvider: invoice.cloudProvider,
        ledgerStatus: invoice.status,
        currency: 'INR',
        breakdown: {
          baseAmount: base.toFixed(2),
          gstAmount: gst.toFixed(2),
          grossAmount: gross.toFixed(2),
          itTdsAmount: itTds.toFixed(2),
          gstTdsAmount: gstTds.toFixed(2),
          totalTdsDeducted: totalTds.toFixed(2),
          netPayableToCsp: netPayable.toFixed(2),
        },
        leg1: {
          label: 'Department -> MahaIT',
          status: leg1Paid ? 'PAID' : 'PENDING',
          expectedAmount: gross.toFixed(2),
          paidAmount: invoice.deptPaidAmount
            ? round2(invoice.deptPaidAmount.toString()).toFixed(2)
            : null,
          reference: invoice.deptPaymentRef,
          paidAt: invoice.deptPaidAt,
        },
        leg2: {
          label: 'MahaIT -> CSP',
          status: leg2Paid
            ? 'PAID'
            : invoice.status === PaymentLedgerStatus.DISPUTED
              ? 'DISPUTED_ON_HOLD'
              : 'PENDING',
          expectedAmount: netPayable.toFixed(2),
          paidAmount: invoice.mahaitDisbursedAmount
            ? round2(invoice.mahaitDisbursedAmount.toString()).toFixed(2)
            : null,
          reference: invoice.mahaitDisbursementRef,
          paidAt: invoice.mahaitDisbursedAt,
        },
        reconciled: leg1Paid && leg2Paid && gross.sub(totalTds).eq(netPayable),
        disputeReason: invoice.disputeReason,
      });
    } catch {
      apiError(res, 'Failed to fetch reconciliation record', 500);
    }
  }
);

export default router;
