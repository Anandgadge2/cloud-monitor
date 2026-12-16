import { NextRequest } from 'next/server';
import { Prisma, RequisitionStatus, Role } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { apiError, apiSuccess, requireAuth } from '@/lib/rbac';
import { createRequisitionSchema, formatZodError } from '@/lib/validations';
import {
  calcAvailableBudget,
  calcRequisitionFinancials,
  toDecimal,
} from '@/lib/finance';
import { getRequestMetadata, recordAuditLog } from '@/lib/audit';

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, [
    Role.DEPT_NODAL_OFFICER,
    Role.DEPT_APPROVING_AUTH,
    Role.MAHAIT_REVIEWER,
    Role.MAHAIT_FINANCE,
    Role.MAHAIT_ADMIN,
    Role.AUDITOR,
    Role.CSP_PROVIDER,
  ]);
  if (!auth.authorized) return auth.response;

  try {
    const { searchParams } = new URL(req.url);
    const statusParam = searchParams.get('status') as RequisitionStatus | null;

    const where: Record<string, unknown> = {};
    if (
      (auth.user.role === Role.DEPT_NODAL_OFFICER ||
        auth.user.role === Role.DEPT_APPROVING_AUTH) &&
      auth.user.departmentId
    ) {
      where.departmentId = auth.user.departmentId;
    } else if (
      auth.user.role === Role.CSP_PROVIDER &&
      auth.user.cloudProviderId
    ) {
      where.cloudProviderId = auth.user.cloudProviderId;
    }

    if (
      statusParam &&
      Object.values(RequisitionStatus).includes(statusParam)
    ) {
      where.status = statusParam;
    }

    const requisitions = await prisma.requisition.findMany({
      where,
      include: {
        department: { select: { id: true, code: true, name: true, nameMr: true } },
        project: {
          select: {
            id: true,
            code: true,
            name: true,
            sanctionedBudget: true,
            utilizedBudget: true,
          },
        },
        cloudProvider: {
          select: { id: true, code: true, name: true, meityEmpanelmentNo: true },
        },
        requestedBy: { select: { id: true, name: true, email: true } },
        workOrder: {
          select: { id: true, workOrderNo: true, issuedAt: true, totalContractValue: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return apiSuccess({ requisitions });
  } catch {
    return apiError('Failed to fetch requisitions', 500);
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, [
    Role.DEPT_NODAL_OFFICER,
    Role.MAHAIT_ADMIN,
  ]);
  if (!auth.authorized) return auth.response;

  try {
    const body = await req.json().catch(() => null);
    const parsed = createRequisitionSchema.safeParse(body);
    if (!parsed.success) {
      return apiError('Invalid requisition payload', 400, formatZodError(parsed.error));
    }

    const data = parsed.data;
    const project = await prisma.project.findUnique({
      where: { id: data.projectId },
    });
    if (!project) {
      return apiError('Project not found', 404);
    }

    const targetDepartmentId = data.departmentId || project.departmentId;
    if (targetDepartmentId !== project.departmentId) {
      return apiError('Project does not belong to the specified department', 400);
    }

    if (
      auth.user.role === Role.DEPT_NODAL_OFFICER &&
      auth.user.departmentId &&
      auth.user.departmentId !== project.departmentId
    ) {
      return apiError('Forbidden: cannot create requisition for another department', 403);
    }

    const provider = await prisma.cloudProvider.findUnique({
      where: { id: data.cloudProviderId },
    });
    if (!provider) {
      return apiError('Cloud provider not found', 404);
    }

    const financials = calcRequisitionFinancials(data.lineItems, data.durationMonths);
    const availableBudget = calcAvailableBudget(
      project.sanctionedBudget.toString(),
      project.utilizedBudget.toString()
    );

    if (availableBudget.lt(toDecimal(financials.grandTotal))) {
      return apiError(
        `Insufficient project budget: available INR ${availableBudget.toFixed(2)}, required INR ${financials.grandTotal}`,
        400
      );
    }

    const initialStatus = data.submitImmediately
      ? RequisitionStatus.SUBMITTED_TO_APPROVING_AUTH
      : RequisitionStatus.DRAFT;

    const meta = getRequestMetadata(req);

    const requisition = await prisma.$transaction(async (tx) => {
      const count = await tx.requisition.count();
      const requisitionNo = `REQ-2026-${String(count + 1).padStart(4, '0')}-${Date.now().toString().slice(-3)}`;

      const created = await tx.requisition.create({
        data: {
          requisitionNo,
          departmentId: project.departmentId,
          projectId: project.id,
          cloudProviderId: provider.id,
          requestedById: auth.user.sub,
          title: data.title,
          justification: data.justification,
          lineItems: financials.lineItems as unknown as Prisma.InputJsonValue,
          estimatedMonthlyCost: financials.estimatedMonthlyCost,
          durationMonths: financials.durationMonths,
          totalEstimatedCost: financials.totalEstimatedCost,
          gstAmount: financials.gstAmount,
          grandTotal: financials.grandTotal,
          status: initialStatus,
        },
        include: {
          department: { select: { id: true, code: true, name: true } },
          project: { select: { id: true, code: true, name: true } },
          cloudProvider: { select: { id: true, code: true, name: true } },
        },
      });

      await recordAuditLog(tx, {
        actorId: auth.user.sub,
        actorEmail: auth.user.email,
        actorRole: auth.user.role,
        action: data.submitImmediately
          ? 'REQUISITION_CREATED_AND_SUBMITTED'
          : 'REQUISITION_DRAFT_CREATED',
        entityType: 'Requisition',
        entityId: created.id,
        newState: {
          requisitionNo: created.requisitionNo,
          status: created.status,
          grandTotal: created.grandTotal.toString(),
        },
        ...meta,
      });

      return created;
    });

    return apiSuccess({ requisition }, 201);
  } catch {
    return apiError('Failed to create requisition', 500);
  }
}
