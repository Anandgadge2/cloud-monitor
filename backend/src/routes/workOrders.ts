import { listWindow } from '../lib/pagination';
import { Router } from 'express';
import { Role } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { apiError, apiSuccess } from '../lib/rbac';
import { generateWorkOrderPdf } from '../lib/pdf';
import { requireAuth, requireAnyPermission } from '../middleware/auth';

const router = Router();

const readOrders = requireAnyPermission('requisitions:read');
const readOptions = requireAnyPermission(
  'requisitions:read', 'usage:submit', 'invoices:submit', 'support:create'
);
router.get('/', requireAuth, (req, res, next) =>
  (req.query.view === 'options' ? readOptions : readOrders)(req, res, next), async (req, res) => {
  try {
    const user = req.user!;
    const where: Record<string, unknown> = {};

    if (user.role === Role.CSP_PROVIDER && user.cloudProviderId) {
      where.cloudProviderId = user.cloudProviderId;
    } else if (
      (user.role === Role.DEPT_NODAL_OFFICER ||
        user.role === Role.DEPT_APPROVING_AUTH) &&
      user.departmentId
    ) {
      where.requisition = { departmentId: user.departmentId };
    }

    if (req.query.view === 'options') {
      const workOrders = await prisma.workOrder.findMany({
        where,
        select: {
          id: true,
          workOrderNo: true,
          totalContractValue: true,
          validFrom: true,
          validTo: true,
          requisition: { select: { lineItems: true } },
        },
        orderBy: [{ issuedAt: 'desc' }, { id: 'desc' }],
      });
      apiSuccess(res, { workOrders });
      return;
    }
    const { match, window, result } = listWindow(req);
    if (match)
      where.OR = [
        { workOrderNo: match },
        { requisition: { requisitionNo: match } },
        { cloudProvider: { name: match } },
      ];
    if (req.query.view === 'list' && window.take) {
      const rows = await prisma.workOrder.findMany({
        where,
        ...window,
        orderBy: [{ issuedAt: 'desc' }, { id: 'desc' }],
        select: {
          id: true,
          cloudProvider: {
            select: { id: true, code: true, name: true, meityEmpanelmentNo: true },
          },
          workOrderNo: true,
          sanctionedAmount: true,
          gstAmount: true,
          totalContractValue: true,
          validFrom: true,
          validTo: true,
          issuedAt: true,
          requisition: {
            select: {
              id: true,
              requisitionNo: true,
              title: true,
              durationMonths: true,
              lineItems: true,
              department: { select: { id: true, code: true, name: true } },
              project: { select: { id: true, code: true, name: true } },
            },
          },
        },
      });
      apiSuccess(res, result('workOrders', rows));
      return;
    }
    const workOrders = await prisma.workOrder.findMany({
      where,
      include: {
        cloudProvider: {
          select: {
            id: true,
            code: true,
            name: true,
            meityEmpanelmentNo: true,
          },
        },
        requisition: {
          select: {
            id: true,
            requisitionNo: true,
            title: true,
            durationMonths: true,
            department: { select: { id: true, code: true, name: true } },
            project: { select: { id: true, code: true, name: true } },
          },
        },
        _count: {
          select: { invoices: true },
        },
      },
      orderBy: [{ issuedAt: 'desc' }, { id: 'desc' }],
      ...window,
    });

    apiSuccess(res, result('workOrders', workOrders));
  } catch {
    apiError(res, 'Failed to fetch work orders', 500);
  }
});

router.get(
  '/:id/pdf',
  requireAuth,
  readOrders,
  async (req, res) => {
    try {
      const user = req.user!;
      const id = String(req.params.id);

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
        apiError(res, 'Work Order not found', 404);
        return;
      }

      if (
        user.role === Role.CSP_PROVIDER &&
        user.cloudProviderId &&
        workOrder.cloudProviderId !== user.cloudProviderId
      ) {
        apiError(res, 'Forbidden', 403);
        return;
      }

      if (
        (user.role === Role.DEPT_NODAL_OFFICER ||
          user.role === Role.DEPT_APPROVING_AUTH) &&
        user.departmentId &&
        workOrder.requisition.departmentId !== user.departmentId
      ) {
        apiError(res, 'Forbidden', 403);
        return;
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

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `inline; filename="${workOrder.workOrderNo}.pdf"`
      );
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).send(Buffer.from(pdfBytes));
    } catch {
      apiError(res, 'Failed to generate Work Order PDF', 500);
    }
  }
);

export default router;
