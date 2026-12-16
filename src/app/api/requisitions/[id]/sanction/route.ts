import { NextRequest } from 'next/server';
import { RequisitionStatus, Role } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { apiError, apiSuccess, requireAuth } from '@/lib/rbac';
import { formatZodError, sanctionRequisitionSchema } from '@/lib/validations';
import { calcAvailableBudget, round2, toDecimal } from '@/lib/finance';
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
    const body = await req.json().catch(() => ({}));
    const parsed = sanctionRequisitionSchema.safeParse(body ?? {});
    if (!parsed.success) {
      return apiError('Invalid sanction payload', 400, formatZodError(parsed.error));
    }

    const meta = getRequestMetadata(req);

    const result = await prisma.$transaction(async (tx) => {
      const requisition = await tx.requisition.findUnique({
        where: { id },
        include: { project: true, workOrder: true },
      });

      if (!requisition) {
        return { error: 'Requisition not found', status: 404 as const };
      }

      if (
        auth.user.role === Role.DEPT_APPROVING_AUTH &&
        auth.user.departmentId &&
        requisition.departmentId !== auth.user.departmentId
      ) {
        return {
          error: 'Forbidden: cannot sanction another department requisition',
          status: 403 as const,
        };
      }

      if (requisition.workOrder || requisition.status === RequisitionStatus.WORK_ORDER_ISSUED) {
        return {
          error: 'Work Order has already been issued for this requisition',
          status: 409 as const,
        };
      }

      const eligibleStatuses: RequisitionStatus[] = [
        RequisitionStatus.FINANCE_SANCTIONED,
        RequisitionStatus.DEPT_APPROVED,
        RequisitionStatus.MAHAIT_SCRUTINY,
      ];
      if (!eligibleStatuses.includes(requisition.status)) {
        return {
          error: `Requisition in status ${requisition.status} cannot be sanctioned`,
          status: 400 as const,
        };
      }

      const grandTotal = round2(requisition.grandTotal.toString());
      const availableBudget = calcAvailableBudget(
        requisition.project.sanctionedBudget.toString(),
        requisition.project.utilizedBudget.toString()
      );

      if (availableBudget.lt(grandTotal)) {
        return {
          error: `Insufficient project budget: available INR ${availableBudget.toFixed(2)}, required INR ${grandTotal.toFixed(2)}`,
          status: 400 as const,
        };
      }

      const newUtilizedBudget = round2(
        toDecimal(requisition.project.utilizedBudget.toString()).add(grandTotal)
      );

      await tx.project.update({
        where: { id: requisition.projectId },
        data: { utilizedBudget: newUtilizedBudget.toFixed(2) },
      });

      const now = new Date();
      const validFrom = parsed.data.validFrom
        ? new Date(parsed.data.validFrom)
        : now;
      const validTo = parsed.data.validTo
        ? new Date(parsed.data.validTo)
        : new Date(
            new Date(validFrom).setMonth(
              validFrom.getMonth() + requisition.durationMonths
            )
          );

      const woCount = await tx.workOrder.count();
      const workOrderNo = `WO-MH-2026-${String(woCount + 1).padStart(4, '0')}`;

      const updatedRequisition = await tx.requisition.update({
        where: { id },
        data: {
          status: RequisitionStatus.WORK_ORDER_ISSUED,
          sanctionedAmount: grandTotal.toFixed(2),
          sanctionedAt: now,
        },
      });

      const workOrder = await tx.workOrder.create({
        data: {
          workOrderNo,
          requisitionId: requisition.id,
          cloudProviderId: requisition.cloudProviderId,
          sanctionedAmount: round2(
            requisition.totalEstimatedCost.toString()
          ).toFixed(2),
          gstAmount: round2(requisition.gstAmount.toString()).toFixed(2),
          totalContractValue: grandTotal.toFixed(2),
          validFrom,
          validTo,
          workOrderPdfUrl: `/api/work-orders/${requisition.id}/pdf`,
          issuedById: auth.user.sub,
          issuedAt: now,
        },
      });

      // Update workOrderPdfUrl with actual workOrder.id
      const finalWorkOrder = await tx.workOrder.update({
        where: { id: workOrder.id },
        data: { workOrderPdfUrl: `/api/work-orders/${workOrder.id}/pdf` },
      });

      await recordAuditLog(tx, {
        actorId: auth.user.sub,
        actorEmail: auth.user.email,
        actorRole: auth.user.role,
        action: 'REQUISITION_SANCTIONED_AND_WO_ISSUED',
        entityType: 'Requisition',
        entityId: requisition.id,
        previousState: {
          status: requisition.status,
          projectUtilizedBudget: requisition.project.utilizedBudget.toString(),
        },
        newState: {
          status: updatedRequisition.status,
          sanctionedAmount: grandTotal.toFixed(2),
          projectUtilizedBudget: newUtilizedBudget.toFixed(2),
          workOrderId: finalWorkOrder.id,
          workOrderNo: finalWorkOrder.workOrderNo,
          remarks: parsed.data.remarks ?? null,
        },
        ...meta,
      });

      await recordAuditLog(tx, {
        actorId: auth.user.sub,
        actorEmail: auth.user.email,
        actorRole: auth.user.role,
        action: 'WORK_ORDER_CREATED',
        entityType: 'WorkOrder',
        entityId: finalWorkOrder.id,
        newState: {
          workOrderNo: finalWorkOrder.workOrderNo,
          requisitionId: requisition.id,
          totalContractValue: finalWorkOrder.totalContractValue.toString(),
        },
        ...meta,
      });

      return {
        requisition: updatedRequisition,
        workOrder: finalWorkOrder,
      };
    });

    if ('error' in result) {
      return apiError(result.error ?? 'Sanction failed', result.status);
    }

    return apiSuccess(result);
  } catch {
    return apiError('Failed to sanction requisition and issue Work Order', 500);
  }
}
