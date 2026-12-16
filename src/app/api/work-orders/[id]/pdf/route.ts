import { NextRequest, NextResponse } from 'next/server';
import { Role } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { ALL_ROLES, apiError, requireAuth } from '@/lib/rbac';
import { generateWorkOrderPdf } from '@/lib/pdf';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req, ALL_ROLES);
  if (!auth.authorized) return auth.response;

  try {
    const { id } = await context.params;
    const workOrder = await prisma.workOrder.findUnique({
      where: { id },
      include: {
        cloudProvider: true,
        requisition: {
          include: {
            department: true,
            project: true,
          },
        },
      },
    });

    if (!workOrder) {
      return apiError('Work Order not found', 404);
    }

    if (
      auth.user.role === Role.CSP_PROVIDER &&
      auth.user.cloudProviderId &&
      workOrder.cloudProviderId !== auth.user.cloudProviderId
    ) {
      return apiError('Forbidden', 403);
    }

    if (
      (auth.user.role === Role.DEPT_NODAL_OFFICER ||
        auth.user.role === Role.DEPT_APPROVING_AUTH) &&
      auth.user.departmentId &&
      workOrder.requisition.departmentId !== auth.user.departmentId
    ) {
      return apiError('Forbidden', 403);
    }

    const rawLineItems = Array.isArray(workOrder.requisition.lineItems)
      ? (workOrder.requisition.lineItems as Array<{
          skuCode?: string;
          serviceName?: string;
          quantity?: number;
          unitRate?: string;
          monthlySubtotal?: string;
        }>)
      : [];

    const pdfBytes = await generateWorkOrderPdf({
      workOrderNo: workOrder.workOrderNo,
      requisitionNo: workOrder.requisition.requisitionNo,
      issuedAt: workOrder.issuedAt,
      validFrom: workOrder.validFrom,
      validTo: workOrder.validTo,
      departmentName: workOrder.requisition.department.name,
      departmentCode: workOrder.requisition.department.code,
      departmentGstin: workOrder.requisition.department.gstin,
      projectName: workOrder.requisition.project.name,
      projectCode: workOrder.requisition.project.code,
      cspName: workOrder.cloudProvider.name,
      cspCode: workOrder.cloudProvider.code,
      meityEmpanelmentNo: workOrder.cloudProvider.meityEmpanelmentNo,
      cspGstin: workOrder.cloudProvider.gstin,
      title: workOrder.requisition.title,
      durationMonths: workOrder.requisition.durationMonths,
      sanctionedAmount: workOrder.sanctionedAmount.toFixed(2),
      gstAmount: workOrder.gstAmount.toFixed(2),
      totalContractValue: workOrder.totalContractValue.toFixed(2),
      lineItems: rawLineItems.map((item) => ({
        skuCode: String(item.skuCode ?? ''),
        serviceName: String(item.serviceName ?? ''),
        quantity: Number(item.quantity ?? 1),
        unitRate: String(item.unitRate ?? '0.00'),
        monthlySubtotal: String(item.monthlySubtotal ?? '0.00'),
      })),
    });

    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="${workOrder.workOrderNo}.pdf"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch {
    return apiError('Failed to generate Work Order PDF', 500);
  }
}
