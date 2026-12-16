import { NextRequest } from 'next/server';
import { PaymentLedgerStatus, Role } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { ALL_ROLES, apiError, apiSuccess, requireAuth } from '@/lib/rbac';
import { createInvoiceSchema, formatZodError } from '@/lib/validations';
import { calcInvoiceFinancials } from '@/lib/finance';
import { getRequestMetadata, recordAuditLog } from '@/lib/audit';

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, ALL_ROLES);
  if (!auth.authorized) return auth.response;

  try {
    const { searchParams } = new URL(req.url);
    const statusParam = searchParams.get('status') as PaymentLedgerStatus | null;

    const where: Record<string, unknown> = {};
    if (auth.user.role === Role.CSP_PROVIDER && auth.user.cloudProviderId) {
      where.cloudProviderId = auth.user.cloudProviderId;
    } else if (
      (auth.user.role === Role.DEPT_NODAL_OFFICER ||
        auth.user.role === Role.DEPT_APPROVING_AUTH) &&
      auth.user.departmentId
    ) {
      where.workOrder = {
        requisition: { departmentId: auth.user.departmentId },
      };
    }

    if (
      statusParam &&
      Object.values(PaymentLedgerStatus).includes(statusParam)
    ) {
      where.status = statusParam;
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
      orderBy: { createdAt: 'desc' },
    });

    return apiSuccess({ invoices });
  } catch {
    return apiError('Failed to fetch invoices', 500);
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, [
    Role.CSP_PROVIDER,
    Role.MAHAIT_ADMIN,
  ]);
  if (!auth.authorized) return auth.response;

  try {
    const body = await req.json().catch(() => null);
    const parsed = createInvoiceSchema.safeParse(body);
    if (!parsed.success) {
      return apiError('Invalid invoice payload', 400, formatZodError(parsed.error));
    }

    const data = parsed.data;
    const workOrder = await prisma.workOrder.findUnique({
      where: { id: data.workOrderId },
    });
    if (!workOrder) {
      return apiError('Work Order not found', 404);
    }

    if (
      auth.user.role === Role.CSP_PROVIDER &&
      auth.user.cloudProviderId &&
      workOrder.cloudProviderId !== auth.user.cloudProviderId
    ) {
      return apiError('Forbidden: cannot submit invoice for another CSP Work Order', 403);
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
        actorId: auth.user.sub,
        actorEmail: auth.user.email,
        actorRole: auth.user.role,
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

    return apiSuccess({ invoice }, 201);
  } catch (err: unknown) {
    if (
      typeof err === 'object' &&
      err !== null &&
      'code' in err &&
      (err as { code?: string }).code === 'P2002'
    ) {
      return apiError('Invoice number already exists', 409);
    }
    return apiError('Failed to submit invoice', 500);
  }
}
