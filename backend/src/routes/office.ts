import { Router } from 'express';
import { PaymentLedgerStatus, RequisitionStatus, Role } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { apiError, apiSuccess } from '../lib/rbac';
import { requireAuth, requireRole } from '../middleware/auth';

const router = Router();

const ALLOWED_ROLES: Role[] = [
  Role.MAHAIT_ADMIN,
  Role.MAHAIT_REVIEWER,
  Role.MAHAIT_FINANCE,
  Role.AUDITOR,
  Role.DEPT_APPROVING_AUTH,
  Role.DEPT_NODAL_OFFICER,
];

function computeWorkload(metrics: {
  activeRequisitions: number;
  pendingActions: number;
  activeProjects: number;
  pendingInvoices: number;
}) {
  const score =
    metrics.pendingActions * 3 +
    metrics.activeRequisitions * 2 +
    metrics.pendingInvoices * 2 +
    metrics.activeProjects;

  const capacityPercent = Math.min(100, Math.round((score / 25) * 100));
  let level: 'LIGHT' | 'BALANCED' | 'HEAVY' | 'OVERLOADED' = 'LIGHT';
  if (score >= 20) level = 'OVERLOADED';
  else if (score >= 12) level = 'HEAVY';
  else if (score >= 5) level = 'BALANCED';

  return { score, capacityPercent, level };
}

router.get(
  '/overview',
  requireAuth,
  requireRole(ALLOWED_ROLES),
  async (req, res) => {
    try {
      const sessionUser = req.user!;
      const isDeptScoped = sessionUser.role.startsWith('DEPT_');
      const deptFilter = isDeptScoped
        ? { departmentId: sessionUser.departmentId! }
        : {};

      const [users, departments, projects, requisitions, invoices] =
        await Promise.all([
          prisma.user.findMany({
            where: {
              ...deptFilter,
              ...(isDeptScoped
                ? {}
                : { role: { not: Role.CSP_PROVIDER } }),
            },
            select: {
              id: true,
              name: true,
              email: true,
              designation: true,
              phone: true,
              role: true,
              isActive: true,
              departmentId: true,
              department: {
                select: {
                  id: true,
                  code: true,
                  name: true,
                  status: true,
                },
              },
              createdAt: true,
            },
            orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
          }),
          prisma.department.findMany({
            where: isDeptScoped ? { id: sessionUser.departmentId! } : {},
            select: {
              id: true,
              code: true,
              name: true,
              status: true,
              allocatedBudget: true,
            },
            orderBy: { name: 'asc' },
          }),
          prisma.project.findMany({
            where: deptFilter,
            select: {
              id: true,
              code: true,
              name: true,
              departmentId: true,
              sanctionedBudget: true,
              utilizedBudget: true,
              status: true,
              validUntil: true,
            },
            orderBy: { name: 'asc' },
          }),
          prisma.requisition.findMany({
            where: {
              ...deptFilter,
              status: {
                notIn: [
                  RequisitionStatus.REJECTED,
                ],
              },
            },
            select: {
              id: true,
              requisitionNo: true,
              title: true,
              departmentId: true,
              projectId: true,
              requestedById: true,
              reviewerId: true,
              status: true,
              grandTotal: true,
            },
          }),
          prisma.invoice.findMany({
            where: {
              status: {
                notIn: [PaymentLedgerStatus.MAHAIT_DISBURSED_TO_CSP],
              },
              ...(isDeptScoped
                ? {
                    workOrder: {
                      requisition: { departmentId: sessionUser.departmentId! },
                    },
                  }
                : {}),
            },
            select: {
              id: true,
              invoiceNo: true,
              status: true,
              grossAmount: true,
              workOrder: {
                select: {
                  requisition: {
                    select: {
                      departmentId: true,
                      projectId: true,
                    },
                  },
                },
              },
            },
          }),
        ]);

      const officers = users.map((u) => {
        const assignedProjects = u.departmentId
          ? projects.filter((p) => p.departmentId === u.departmentId)
          : projects.filter((p) =>
              requisitions.some(
                (r) =>
                  r.projectId === p.id &&
                  (r.requestedById === u.id || r.reviewerId === u.id)
              )
            );

        const activeRequisitions = requisitions.filter(
          (r) =>
            r.status !== RequisitionStatus.WORK_ORDER_ISSUED &&
            (r.requestedById === u.id ||
              (u.departmentId && r.departmentId === u.departmentId))
        );

        const pendingRequisitionActions = requisitions.filter((r) => {
          if (u.role === Role.DEPT_NODAL_OFFICER) {
            return (
              r.departmentId === u.departmentId &&
              (r.status === RequisitionStatus.DRAFT ||
                r.status === RequisitionStatus.MAHAIT_SCRUTINY)
            );
          }
          if (u.role === Role.DEPT_APPROVING_AUTH) {
            return (
              r.departmentId === u.departmentId &&
              (r.status === RequisitionStatus.SUBMITTED_TO_APPROVING_AUTH ||
                r.status === RequisitionStatus.TECH_APPROVED)
            );
          }
          if (u.role === Role.MAHAIT_REVIEWER) {
            return (
              r.status === RequisitionStatus.DEPT_APPROVED ||
              r.status === RequisitionStatus.FINANCE_SANCTIONED
            );
          }
          return false;
        });

        const pendingInvoiceActions = invoices.filter((inv) => {
          const invDeptId = inv.workOrder.requisition.departmentId;
          if (u.role === Role.DEPT_NODAL_OFFICER) {
            return (
              invDeptId === u.departmentId &&
              inv.status === PaymentLedgerStatus.INVOICE_SUBMITTED
            );
          }
          if (u.role === Role.DEPT_APPROVING_AUTH) {
            return (
              invDeptId === u.departmentId &&
              (inv.status === PaymentLedgerStatus.MATCHED ||
                inv.status === PaymentLedgerStatus.APPROVED_FOR_PAYMENT)
            );
          }
          if (u.role === Role.MAHAIT_REVIEWER) {
            return inv.status === PaymentLedgerStatus.DELIVERY_CONFIRMED;
          }
          if (u.role === Role.MAHAIT_FINANCE) {
            return inv.status === PaymentLedgerStatus.DEPT_PAID_TO_MAHAIT;
          }
          return false;
        });

        const issuedWorkOrders = requisitions.filter(
          (r) =>
            r.status === RequisitionStatus.WORK_ORDER_ISSUED &&
            (r.requestedById === u.id ||
              r.reviewerId === u.id ||
              (u.departmentId && r.departmentId === u.departmentId))
        ).length;

        const metrics = {
          activeRequisitions: activeRequisitions.length,
          pendingActions:
            pendingRequisitionActions.length + pendingInvoiceActions.length,
          pendingRequisitionActions: pendingRequisitionActions.length,
          pendingInvoiceActions: pendingInvoiceActions.length,
          pendingInvoices: pendingInvoiceActions.length,
          activeProjects: assignedProjects.filter((p) => p.status === 'APPROVED')
            .length,
          totalProjects: assignedProjects.length,
          issuedWorkOrders,
        };

        const workload = computeWorkload(metrics);

        return {
          ...u,
          metrics,
          workload,
          projects: assignedProjects.map((p) => ({
            id: p.id,
            code: p.code,
            name: p.name,
            status: p.status,
            sanctionedBudget: p.sanctionedBudget.toString(),
            utilizedBudget: p.utilizedBudget.toString(),
            validUntil: p.validUntil,
          })),
        };
      });

      const summary = {
        totalOfficers: officers.length,
        activeOfficers: officers.filter((o) => o.isActive).length,
        totalDepartments: departments.length,
        totalProjects: projects.length,
        activeProjects: projects.filter((p) => p.status === 'APPROVED').length,
        totalPendingActions: officers.reduce(
          (sum, o) => sum + o.metrics.pendingActions,
          0
        ),
        overloadedOfficers: officers.filter(
          (o) => o.workload.level === 'OVERLOADED'
        ).length,
        heavyOfficers: officers.filter((o) => o.workload.level === 'HEAVY')
          .length,
      };

      apiSuccess(res, {
        summary,
        departments: departments.map((d) => ({
          ...d,
          allocatedBudget: d.allocatedBudget.toString(),
        })),
        officers,
      });
    } catch {
      apiError(res, 'Failed to load office management overview', 500);
    }
  }
);

export default router;
