import { Router } from 'express';
import { z } from 'zod';
import {
  AssignmentStatus,
  HandoverCategory,
  HandoverStatus,
  PaymentLedgerStatus,
  Prisma,
  ReassignEntityType,
  RequisitionStatus,
  Role,
  TaskPriority,
  TaskStatus,
} from '@prisma/client';
import { prisma } from '../lib/prisma';
import { apiError, apiSuccess } from '../lib/rbac';
import { auditScope, getRequestMetadata, recordAuditLog } from '../lib/audit';
import { toSafeCsv } from '../lib/csv';
import { generateInstitutionalReportPdf } from '../lib/pdf';
import { effectiveAccess } from '../lib/permissions';
import type { SessionPayload } from '../lib/auth';
import { requireAuth, hasPermission, requireAnyPermission, requirePermission } from '../middleware/auth';

const router = Router();

// Office records have no cloud-provider tenant; they are internal only.
router.use(requireAuth, requirePermission('office:read'), (req, res, next) => {
  if (req.user!.role === Role.CSP_PROVIDER) return apiError(res, 'Forbidden', 403);
  next();
});

function taskScope(user: SessionPayload): Prisma.WorkTaskWhereInput {
  if (!isDeptScoped(user.role)) return {};
  const departmentId = user.departmentId!;
  return {
    assignedTo: { departmentId },
    AND: [
      { OR: [{ projectId: null }, { project: { departmentId } }] },
      { OR: [{ officeId: null }, { office: { departmentId } }] },
    ],
  };
}

async function validOfficeLinks(user: SessionPayload, officeId?: string | null, officerId?: string | null, projectId?: string | null) {
  const scope = isDeptScoped(user.role) ? { departmentId: user.departmentId! } : {};
  const [office, officer, project] = await Promise.all([
    !officeId || prisma.office.findFirst({ where: { id: officeId, ...scope }, select: { id: true } }),
    !officerId || prisma.user.findFirst({ where: { id: officerId, ...scope, role: { not: Role.CSP_PROVIDER } }, select: { id: true } }),
    !projectId || prisma.project.findFirst({ where: { id: projectId, ...scope }, select: { id: true } }),
  ]);
  return Boolean(office && officer && project);
}

function isDeptScoped(role: Role): boolean {
  return role === Role.DEPT_NODAL_OFFICER || role === Role.DEPT_APPROVING_AUTH;
}

// Keep the personal queue and workload counts on the same grants and workflow stages.
function queueStages(user: Pick<SessionPayload, 'role' | 'permissions'>) {
  const requisitions: RequisitionStatus[] = [];
  const invoices: PaymentLedgerStatus[] = [];
  if (hasPermission(user, 'requisitions:create')) requisitions.push(RequisitionStatus.DRAFT, RequisitionStatus.MAHAIT_SCRUTINY);
  if (hasPermission(user, 'requisitions:dept_approve', 'requisitions:dept_review')) requisitions.push(RequisitionStatus.SUBMITTED_TO_APPROVING_AUTH);
  if (hasPermission(user, 'quotations:approve')) requisitions.push(RequisitionStatus.QUOTATION_SUBMITTED);
  if (hasPermission(user, 'workorders:issue')) requisitions.push(RequisitionStatus.QUOTATION_ACCEPTED);
  if (hasPermission(user, 'requisitions:tech_review')) requisitions.push(RequisitionStatus.DEPT_APPROVED);
  if (hasPermission(user, 'invoices:read', 'invoices:verify')) invoices.push(PaymentLedgerStatus.DISPUTED);
  if (hasPermission(user, 'invoices:verify')) {
    if (isDeptScoped(user.role) || user.role === Role.MAHAIT_ADMIN) {
      invoices.push(PaymentLedgerStatus.INVOICE_SUBMITTED, PaymentLedgerStatus.MATCHED);
    }
    if (!isDeptScoped(user.role)) invoices.push(PaymentLedgerStatus.DELIVERY_CONFIRMED);
  }
  if (hasPermission(user, 'invoices:leg1_remit')) invoices.push(PaymentLedgerStatus.APPROVED_FOR_PAYMENT);
  if (hasPermission(user, 'invoices:leg2_disburse')) invoices.push(PaymentLedgerStatus.DEPT_PAID_TO_MAHAIT);
  return { requisitions, invoices };
}

function isAssignmentActiveNow(
  status: AssignmentStatus,
  startDate: Date,
  endDate: Date | null,
  now: Date
): boolean {
  if (status !== AssignmentStatus.ACTIVE) return false;
  if (startDate > now) return false;
  if (endDate && endDate < now) return false;
  return true;
}

function computeWorkload(metrics: {
  activeRequisitions: number;
  pendingActions: number;
  activeProjects: number;
  pendingInvoices: number;
  openTasks: number;
  overdueTasks: number;
  allocationPercent: number;
}) {
  const score =
    metrics.pendingActions * 3 +
    metrics.overdueTasks * 4 +
    metrics.openTasks * 2 +
    metrics.activeRequisitions * 2 +
    metrics.pendingInvoices * 2 +
    metrics.activeProjects;

  const taskLoadPct = Math.round((score / 25) * 100);
  const capacityPercent = Math.max(metrics.allocationPercent, Math.min(100, taskLoadPct));
  const isOverAllocated = metrics.allocationPercent > 100;

  let level: 'LIGHT' | 'BALANCED' | 'HEAVY' | 'OVERLOADED' = 'LIGHT';
  if (isOverAllocated || score >= 20) level = 'OVERLOADED';
  else if (metrics.allocationPercent >= 85 || score >= 12) level = 'HEAVY';
  else if (metrics.allocationPercent >= 40 || score >= 5) level = 'BALANCED';

  return { score, capacityPercent, allocationPercent: metrics.allocationPercent, isOverAllocated, level };
}

function daysBetween(from: Date, to: Date): number {
  return Math.max(0, Math.floor((to.getTime() - from.getTime()) / 86400000));
}

// =========================================================================
// GET /api/office/overview — Enriched HRMS Directory & Workload Overview
// =========================================================================
router.get(
  '/overview',
  async (req, res) => {
    try {
      const sessionUser = req.user!;
      const deptScoped = isDeptScoped(sessionUser.role);
      if (deptScoped && !sessionUser.departmentId) {
        apiError(res, 'Missing department assignment', 403);
        return;
      }
      const deptFilter = deptScoped ? { departmentId: sessionUser.departmentId! } : {};
      const now = new Date();

      const [users, departments, offices, projects, assignments, tasks, requisitions, invoices] =
        await Promise.all([
          prisma.user.findMany({
            where: {
              ...deptFilter,
              ...(deptScoped ? {} : { role: { not: Role.CSP_PROVIDER } }),
            },
            select: {
              id: true,
              cloudProviderId: true,
              dynamicRoles: { select: {
                isActive: true,
                role: { select: {
                  id: true, code: true, name: true, scope: true, isSystem: true, isActive: true,
                  departmentId: true, cloudProviderId: true,
                  permissions: { select: { permission: { select: { key: true } } } },
                } },
              } },
              employeeCode: true,
              name: true,
              email: true,
              designation: true,
              phone: true,
              role: true,
              isActive: true,
              departmentId: true,
              department: { select: { id: true, code: true, name: true, status: true } },
              officeId: true,
              office: { select: { id: true, code: true, name: true, teamName: true, location: true } },
              supervisorId: true,
              supervisor: { select: { id: true, name: true, designation: true } },
              postingStartDate: true,
              postingEndDate: true,
              createdAt: true,
            },
            orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
          }),
          prisma.department.findMany({
            where: deptScoped ? { id: sessionUser.departmentId! } : {},
            select: { id: true, code: true, name: true, status: true, allocatedBudget: true },
            orderBy: { name: 'asc' },
          }),
          prisma.office.findMany({
            where: deptScoped ? { departmentId: sessionUser.departmentId! } : {},
            select: {
              id: true,
              code: true,
              name: true,
              teamName: true,
              location: true,
              departmentId: true,
              department: { select: { id: true, code: true, name: true } },
              parentOfficeId: true,
              headOfficerId: true,
              isActive: true,
              createdAt: true,
            },
            orderBy: [{ name: 'asc' }],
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
          prisma.projectAssignment.findMany({
            where: deptScoped ? { project: { departmentId: sessionUser.departmentId! } } : {},
            select: {
              id: true,
              projectId: true,
              userId: true,
              isLead: true,
              responsibilities: true,
              allocationPercent: true,
              startDate: true,
              endDate: true,
              status: true,
            },
          }),
          prisma.workTask.findMany({
            where: taskScope(sessionUser),
            select: {
              id: true,
              assignedToId: true,
              officeId: true,
              projectId: true,
              status: true,
              dueDate: true,
            },
          }),
          prisma.requisition.findMany({
            where: {
              ...deptFilter,
              status: { notIn: [RequisitionStatus.REJECTED] },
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
              status: { notIn: [PaymentLedgerStatus.MAHAIT_DISBURSED_TO_CSP] },
              ...(deptScoped
                ? { workOrder: { requisition: { departmentId: sessionUser.departmentId! } } }
                : {}),
            },
            select: {
              id: true,
              invoiceNo: true,
              status: true,
              grossAmount: true,
              workOrder: {
                select: { requisition: { select: { departmentId: true, projectId: true } } },
              },
            },
          }),
        ]);

      const officers = users.map(({ dynamicRoles, cloudProviderId, ...u }) => {
        const access = effectiveAccess(u.role, { departmentId: u.departmentId, cloudProviderId }, dynamicRoles);
        const stages = queueStages({ role: u.role, permissions: access.permissions });
        const userAssignments = assignments.filter((a) => a.userId === u.id);
        const activeAllocSum = userAssignments
          .filter((a) => isAssignmentActiveNow(a.status, a.startDate, a.endDate, now))
          .reduce((sum, a) => sum + Number(a.allocationPercent), 0);

        const assignedProjectIds = new Set(userAssignments.map((a) => a.projectId));
        const assignedProjects =
          assignedProjectIds.size > 0
            ? projects.filter((p) => assignedProjectIds.has(p.id))
            : u.departmentId
              ? projects.filter((p) => p.departmentId === u.departmentId)
              : projects.filter((p) =>
                  requisitions.some(
                    (r) =>
                      r.projectId === p.id &&
                      (r.requestedById === u.id || r.reviewerId === u.id)
                  )
                );

        const userTasks = tasks.filter(
          (tk) => tk.assignedToId === u.id && tk.status !== TaskStatus.COMPLETED
        );
        const overdueTasks = userTasks.filter((tk) => tk.dueDate && tk.dueDate < now).length;

        const activeRequisitions = requisitions.filter(
          (r) =>
            r.status !== RequisitionStatus.WORK_ORDER_ISSUED &&
            (r.requestedById === u.id || (u.departmentId && r.departmentId === u.departmentId))
        );

        const pendingRequisitionActions = requisitions.filter((r) =>
          (!isDeptScoped(u.role) || r.departmentId === u.departmentId) && stages.requisitions.includes(r.status)
        );
        const pendingInvoiceActions = invoices.filter((inv) =>
          (!isDeptScoped(u.role) || inv.workOrder.requisition.departmentId === u.departmentId) && stages.invoices.includes(inv.status)
        );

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
            pendingRequisitionActions.length + pendingInvoiceActions.length + userTasks.length,
          pendingRequisitionActions: pendingRequisitionActions.length,
          pendingInvoiceActions: pendingInvoiceActions.length,
          pendingInvoices: pendingInvoiceActions.length,
          openTasks: userTasks.length,
          overdueTasks,
          allocationPercent: Math.round(activeAllocSum),
          activeProjects: assignedProjects.filter((p) => p.status === 'APPROVED').length,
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
        totalOffices: offices.length,
        totalProjects: projects.length,
        activeProjects: projects.filter((p) => p.status === 'APPROVED').length,
        totalPendingActions: officers.reduce((sum, o) => sum + o.metrics.pendingActions, 0),
        openTasks: tasks.filter((tk) => tk.status !== TaskStatus.COMPLETED).length,
        overdueTasks: tasks.filter(
          (tk) => tk.status !== TaskStatus.COMPLETED && tk.dueDate && tk.dueDate < now
        ).length,
        overAllocatedOfficers: officers.filter((o) => o.workload.isOverAllocated).length,
        overloadedOfficers: officers.filter((o) => o.workload.level === 'OVERLOADED').length,
        heavyOfficers: officers.filter((o) => o.workload.level === 'HEAVY').length,
      };

      apiSuccess(res, {
        summary,
        departments: departments.map((d) => ({
          ...d,
          allocatedBudget: d.allocatedBudget.toString(),
        })),
        offices: offices.map((off) => ({
          ...off,
          memberCount: officers.filter((o) => o.officeId === off.id).length,
        })),
        officers,
      });
    } catch {
      apiError(res, 'Failed to load office management overview', 500);
    }
  }
);

// =========================================================================
// D07 — Office Hierarchy, Creation, Update & Immutable Posting Transfers
// =========================================================================
const officeSchema = z.object({
  code: z.string().trim().min(2).max(32),
  name: z.string().trim().min(2).max(160),
  teamName: z.string().trim().max(120).optional().nullable(),
  location: z.string().trim().max(160).optional().nullable(),
  departmentId: z.string().trim().optional().nullable(),
  parentOfficeId: z.string().trim().optional().nullable(),
  headOfficerId: z.string().trim().optional().nullable(),
  isActive: z.boolean().optional(),
});

router.get(
  '/offices',
  async (req, res) => {
    try {
      const user = req.user!;
      const deptScoped = isDeptScoped(user.role);
      const offices = await prisma.office.findMany({
        where: deptScoped ? { departmentId: user.departmentId! } : {},
        include: {
          department: { select: { id: true, code: true, name: true } },
          _count: { select: { members: true } },
        },
        orderBy: [{ name: 'asc' }],
      });
      apiSuccess(res, {
        offices: offices.map((o) => ({ ...o, memberCount: o._count.members })),
      });
    } catch {
      apiError(res, 'Failed to load offices', 500);
    }
  }
);

router.post(
  '/offices',
  requirePermission('office:manage'),
  async (req, res) => {
    try {
      const parsed = officeSchema.safeParse(req.body);
      if (!parsed.success) {
        apiError(res, parsed.error.issues[0]?.message || 'Invalid office payload', 400);
        return;
      }
      const user = req.user!;
      const data = parsed.data;
      const departmentId = isDeptScoped(user.role)
        ? user.departmentId
        : data.departmentId || null;

      if (!await validOfficeLinks(user, data.parentOfficeId, data.headOfficerId)) {
        return apiError(res, 'Invalid parent office or head officer', 403);
      }
      const created = await prisma.office.create({
        data: {
          code: data.code.toUpperCase(),
          name: data.name,
          teamName: data.teamName || null,
          location: data.location || null,
          departmentId,
          parentOfficeId: data.parentOfficeId || null,
          headOfficerId: data.headOfficerId || null,
          isActive: data.isActive ?? true,
        },
      });
      await recordAuditLog(prisma, {
        actorId: user.sub,
        actorEmail: user.email,
        actorRole: user.role,
        action: 'OFFICE_CREATED',
        entityType: 'Office',
        entityId: created.id,
        newState: { code: created.code, name: created.name, departmentId },
        ...getRequestMetadata(req),
      });
      apiSuccess(res, { office: created }, 201);
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        apiError(res, 'An office with this code already exists', 409);
        return;
      }
      apiError(res, 'Failed to create office', 500);
    }
  }
);

router.patch(
  '/offices/:id',
  requirePermission('office:manage'),
  async (req, res) => {
    try {
      const parsed = officeSchema.partial().safeParse(req.body);
      if (!parsed.success) {
        apiError(res, parsed.error.issues[0]?.message || 'Invalid office update', 400);
        return;
      }
      const user = req.user!;
      const existing = await prisma.office.findUnique({ where: { id: String(req.params.id) } });
      if (!existing) {
        apiError(res, 'Office not found', 404);
        return;
      }
      if (isDeptScoped(user.role) && existing.departmentId !== user.departmentId) {
        apiError(res, 'Forbidden: outside your department', 403);
        return;
      }
      if (!await validOfficeLinks(user, parsed.data.parentOfficeId, parsed.data.headOfficerId)) {
        return apiError(res, 'Invalid parent office or head officer', 403);
      }
      const updated = await prisma.office.update({
        where: { id: existing.id },
        data: {
          ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
          ...(parsed.data.teamName !== undefined ? { teamName: parsed.data.teamName } : {}),
          ...(parsed.data.location !== undefined ? { location: parsed.data.location } : {}),
          ...(parsed.data.parentOfficeId !== undefined
            ? { parentOfficeId: parsed.data.parentOfficeId }
            : {}),
          ...(parsed.data.headOfficerId !== undefined
            ? { headOfficerId: parsed.data.headOfficerId }
            : {}),
          ...(parsed.data.isActive !== undefined ? { isActive: parsed.data.isActive } : {}),
        },
      });
      await recordAuditLog(prisma, {
        actorId: user.sub,
        actorEmail: user.email,
        actorRole: user.role,
        action: 'OFFICE_UPDATED',
        entityType: 'Office',
        entityId: updated.id,
        previousState: { name: existing.name, isActive: existing.isActive },
        newState: { name: updated.name, isActive: updated.isActive },
        ...getRequestMetadata(req),
      });
      apiSuccess(res, { office: updated });
    } catch {
      apiError(res, 'Failed to update office', 500);
    }
  }
);

router.get(
  '/officers/:id/postings',
  async (req, res) => {
    try {
      const user = req.user!;
      const target = await prisma.user.findUnique({
        where: { id: String(req.params.id) },
        select: { id: true, departmentId: true },
      });
      if (!target) {
        apiError(res, 'Officer not found', 404);
        return;
      }
      if (isDeptScoped(user.role) && target.departmentId !== user.departmentId) {
        apiError(res, 'Forbidden: outside your department', 403);
        return;
      }
      const postings = await prisma.officerPosting.findMany({
        where: { userId: target.id, ...(isDeptScoped(user.role) ? { departmentId: user.departmentId! } : {}) },
        include: {
          office: { select: { id: true, code: true, name: true, teamName: true } },
          department: { select: { id: true, code: true, name: true } },
          supervisor: { select: { id: true, name: true, designation: true } },
        },
        orderBy: [{ isCurrent: 'desc' }, { startDate: 'desc' }],
      });
      apiSuccess(res, { postings });
    } catch {
      apiError(res, 'Failed to load posting history', 500);
    }
  }
);

const transferSchema = z.object({
  officeId: z.string().trim().optional().nullable(),
  departmentId: z.string().trim().optional().nullable(),
  designation: z.string().trim().min(2).max(120),
  supervisorId: z.string().trim().optional().nullable(),
  effectiveDate: z.string().trim().min(4),
  reason: z.string().trim().min(5).max(500),
});

router.post(
  '/officers/:id/transfer',
  requirePermission('office:manage'),
  async (req, res) => {
    try {
      const parsed = transferSchema.safeParse(req.body);
      if (!parsed.success) {
        apiError(res, parsed.error.issues[0]?.message || 'Invalid transfer details', 400);
        return;
      }
      const actor = req.user!;
      const target = await prisma.user.findUnique({ where: { id: String(req.params.id) } });
      if (!target || target.role === Role.CSP_PROVIDER) {
        apiError(res, 'Officer not found', 404);
        return;
      }
      if (isDeptScoped(actor.role) && target.departmentId !== actor.departmentId) {
        apiError(res, 'Forbidden: outside your department', 403);
        return;
      }
      const effectiveDate = new Date(parsed.data.effectiveDate);
      if (Number.isNaN(effectiveDate.getTime())) {
        apiError(res, 'Invalid effective date', 400);
        return;
      }
      if (!await validOfficeLinks(actor, parsed.data.officeId, parsed.data.supervisorId)) {
        return apiError(res, 'Invalid office or supervisor', 403);
      }
      const nextDeptId = isDeptScoped(actor.role)
        ? actor.departmentId
        : parsed.data.departmentId ?? target.departmentId;

      const result = await prisma.$transaction(async (tx) => {
        // Close existing current posting without deleting history
        const currentPostings = await tx.officerPosting.findMany({
          where: { userId: target.id, isCurrent: true },
        });
        if (currentPostings.length > 0) {
          await tx.officerPosting.updateMany({
            where: { userId: target.id, isCurrent: true },
            data: { isCurrent: false, endDate: effectiveDate },
          });
        } else {
          await tx.officerPosting.create({
            data: {
              userId: target.id,
              officeId: target.officeId,
              departmentId: target.departmentId,
              designation: target.designation || target.role,
              portalRole: target.role,
              supervisorId: target.supervisorId,
              startDate: target.postingStartDate ?? target.createdAt,
              endDate: effectiveDate,
              reason: 'Baseline posting archived during transfer',
              isCurrent: false,
              recordedById: actor.sub,
            },
          });
        }

        const newPosting = await tx.officerPosting.create({
          data: {
            userId: target.id,
            officeId: parsed.data.officeId ?? null,
            departmentId: nextDeptId,
            designation: parsed.data.designation,
            portalRole: target.role,
            supervisorId: parsed.data.supervisorId ?? null,
            startDate: effectiveDate,
            reason: parsed.data.reason,
            isCurrent: true,
            recordedById: actor.sub,
          },
          include: {
            office: { select: { id: true, code: true, name: true, teamName: true } },
            department: { select: { id: true, code: true, name: true } },
            supervisor: { select: { id: true, name: true, designation: true } },
          },
        });

        await tx.user.update({
          where: { id: target.id },
          data: {
            officeId: parsed.data.officeId ?? null,
            departmentId: nextDeptId,
            designation: parsed.data.designation,
            supervisorId: parsed.data.supervisorId ?? null,
            postingStartDate: effectiveDate,
            postingEndDate: null,
          },
        });

        await recordAuditLog(tx, {
          actorId: actor.sub,
          actorEmail: actor.email,
          actorRole: actor.role,
          action: 'OFFICER_POSTING_TRANSFERRED',
          entityType: 'OfficerPosting',
          entityId: newPosting.id,
          previousState: {
            officeId: target.officeId,
            departmentId: target.departmentId,
            designation: target.designation,
            supervisorId: target.supervisorId,
          },
          newState: {
            officeId: parsed.data.officeId ?? null,
            departmentId: nextDeptId,
            designation: parsed.data.designation,
            supervisorId: parsed.data.supervisorId ?? null,
            effectiveDate: effectiveDate.toISOString(),
            reason: parsed.data.reason,
          },
          ...getRequestMetadata(req),
        });
        return newPosting;
      });

      apiSuccess(res, { posting: result }, 201);
    } catch {
      apiError(res, 'Failed to transfer officer posting', 500);
    }
  }
);

// =========================================================================
// D08 — Officer & Project Assignments (with Milestones & >100% Flag)
// =========================================================================
const assignmentSchema = z.object({
  projectId: z.string().trim().min(1),
  userId: z.string().trim().min(1),
  isLead: z.boolean().optional(),
  responsibilities: z.string().trim().min(3).max(800),
  allocationPercent: z.coerce.number().min(0).max(200),
  startDate: z.string().trim().min(4),
  endDate: z.string().trim().optional().nullable(),
  milestones: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(200),
        dueDate: z.string().optional(),
        done: z.boolean(),
      })
    )
    .optional(),
  status: z.nativeEnum(AssignmentStatus).optional(),
});

router.get(
  '/assignments',
  async (req, res) => {
    try {
      const user = req.user!;
      const deptScoped = isDeptScoped(user.role);
      const { projectId, userId, status } = req.query;
      const where: Prisma.ProjectAssignmentWhereInput = {
        ...(deptScoped ? { project: { departmentId: user.departmentId! }, user: { departmentId: user.departmentId! } } : {}),
        ...(typeof projectId === 'string' && projectId ? { projectId } : {}),
        ...(typeof userId === 'string' && userId ? { userId } : {}),
        ...(typeof status === 'string' &&
        Object.values(AssignmentStatus).includes(status as AssignmentStatus)
          ? { status: status as AssignmentStatus }
          : {}),
      };
      const assignments = await prisma.projectAssignment.findMany({
        where,
        include: {
          project: {
            select: {
              id: true,
              code: true,
              name: true,
              status: true,
              departmentId: true,
              department: { select: { id: true, code: true, name: true } },
            },
          },
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              employeeCode: true,
              designation: true,
              role: true,
              officeId: true,
              office: { select: { id: true, code: true, name: true } },
            },
          },
        },
        orderBy: [{ isLead: 'desc' }, { updatedAt: 'desc' }],
      });
      apiSuccess(res, {
        assignments: assignments.map((a) => ({
          ...a,
          allocationPercent: a.allocationPercent.toString(),
        })),
      });
    } catch {
      apiError(res, 'Failed to load project assignments', 500);
    }
  }
);

router.post(
  '/assignments',
  requirePermission('office:reassign'),
  async (req, res) => {
    try {
      const parsed = assignmentSchema.safeParse(req.body);
      if (!parsed.success) {
        apiError(res, parsed.error.issues[0]?.message || 'Invalid assignment data', 400);
        return;
      }
      const actor = req.user!;
      const project = await prisma.project.findUnique({ where: { id: parsed.data.projectId } });
      if (!project) {
        apiError(res, 'Project not found', 404);
        return;
      }
      if (isDeptScoped(actor.role) && project.departmentId !== actor.departmentId) {
        apiError(res, 'Forbidden: project outside your department', 403);
        return;
      }
      if (!await validOfficeLinks(actor, null, parsed.data.userId)) {
        return apiError(res, 'Invalid assignment officer', 403);
      }
      const created = await prisma.projectAssignment.create({
        data: {
          projectId: parsed.data.projectId,
          userId: parsed.data.userId,
          isLead: parsed.data.isLead ?? false,
          responsibilities: parsed.data.responsibilities,
          allocationPercent: new Prisma.Decimal(parsed.data.allocationPercent.toFixed(2)),
          startDate: new Date(parsed.data.startDate),
          endDate: parsed.data.endDate ? new Date(parsed.data.endDate) : null,
          milestones: parsed.data.milestones ?? [],
          status: parsed.data.status ?? AssignmentStatus.ACTIVE,
        },
      });
      const now = new Date();
      const activeList = await prisma.projectAssignment.findMany({
        where: {
          userId: created.userId,
          status: AssignmentStatus.ACTIVE,
          ...(isDeptScoped(actor.role) ? { project: { departmentId: actor.departmentId! } } : {}),
        },
      });
      const totalAlloc = activeList
        .filter((a) => isAssignmentActiveNow(a.status, a.startDate, a.endDate, now))
        .reduce((s, a) => s + Number(a.allocationPercent), 0);

      await recordAuditLog(prisma, {
        actorId: actor.sub,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: 'PROJECT_ASSIGNMENT_CREATED',
        entityType: 'ProjectAssignment',
        entityId: created.id,
        newState: {
          projectId: created.projectId,
          userId: created.userId,
          isLead: created.isLead,
          allocationPercent: created.allocationPercent.toString(),
          totalOfficerAllocation: totalAlloc,
        },
        ...getRequestMetadata(req),
      });
      apiSuccess(
        res,
        {
          assignment: { ...created, allocationPercent: created.allocationPercent.toString() },
          totalOfficerAllocation: totalAlloc,
          overAllocatedWarning: totalAlloc > 100,
        },
        201
      );
    } catch {
      apiError(res, 'Failed to create project assignment', 500);
    }
  }
);

router.patch(
  '/assignments/:id',
  requirePermission('office:reassign'),
  async (req, res) => {
    try {
      const parsed = assignmentSchema.partial().safeParse(req.body);
      if (!parsed.success) {
        apiError(res, parsed.error.issues[0]?.message || 'Invalid assignment update', 400);
        return;
      }
      const actor = req.user!;
      const existing = await prisma.projectAssignment.findFirst({
        where: { id: String(req.params.id), ...(isDeptScoped(actor.role) ? { user: { departmentId: actor.departmentId! } } : {}) },
        include: { project: { select: { departmentId: true } } },
      });
      if (!existing) {
        apiError(res, 'Assignment not found', 404);
        return;
      }
      if (isDeptScoped(actor.role) && existing.project.departmentId !== actor.departmentId) {
        apiError(res, 'Forbidden: outside your department', 403);
        return;
      }
      const updated = await prisma.projectAssignment.update({
        where: { id: existing.id },
        data: {
          ...(parsed.data.isLead !== undefined ? { isLead: parsed.data.isLead } : {}),
          ...(parsed.data.responsibilities !== undefined
            ? { responsibilities: parsed.data.responsibilities }
            : {}),
          ...(parsed.data.allocationPercent !== undefined
            ? { allocationPercent: new Prisma.Decimal(parsed.data.allocationPercent.toFixed(2)) }
            : {}),
          ...(parsed.data.endDate !== undefined
            ? { endDate: parsed.data.endDate ? new Date(parsed.data.endDate) : null }
            : {}),
          ...(parsed.data.milestones !== undefined ? { milestones: parsed.data.milestones } : {}),
          ...(parsed.data.status !== undefined ? { status: parsed.data.status } : {}),
        },
      });
      await recordAuditLog(prisma, {
        actorId: actor.sub,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: 'PROJECT_ASSIGNMENT_UPDATED',
        entityType: 'ProjectAssignment',
        entityId: updated.id,
        previousState: {
          allocationPercent: existing.allocationPercent.toString(),
          status: existing.status,
        },
        newState: {
          allocationPercent: updated.allocationPercent.toString(),
          status: updated.status,
        },
        ...getRequestMetadata(req),
      });
      apiSuccess(res, {
        assignment: { ...updated, allocationPercent: updated.allocationPercent.toString() },
      });
    } catch {
      apiError(res, 'Failed to update assignment', 500);
    }
  }
);

// =========================================================================
// D09 — Personal Work Queue & Task Tracking
// =========================================================================
router.get(
  '/my-queue',
  async (req, res) => {
    try {
      const user = req.user!;
      const deptScoped = isDeptScoped(user.role);
      const now = new Date();

      const stages = queueStages(user);
      const [tasks, reqs, invoices] = await Promise.all([
        prisma.workTask.findMany({
          where: {
            ...taskScope(user),
            assignedToId: user.sub,
            status: { not: TaskStatus.COMPLETED },
          },
          include: {
            project: { select: { id: true, code: true, name: true } },
          },
          orderBy: [{ dueDate: 'asc' }, { createdAt: 'asc' }],
        }),
        prisma.requisition.findMany({
          where: {
            ...(deptScoped ? { departmentId: user.departmentId! } : {}),
            status: { in: stages.requisitions },
          },
          include: { project: { select: { name: true, code: true } } },
          orderBy: { updatedAt: 'asc' },
          take: 40,
        }),
        prisma.invoice.findMany({
          where: {
            status: { in: stages.invoices },
            ...(deptScoped
              ? { workOrder: { requisition: { departmentId: user.departmentId! } } }
              : {}),
          },
          include: {
            workOrder: {
              select: {
                workOrderNo: true,
                requisition: { select: { project: { select: { name: true, code: true } } } },
              },
            },
          },
          orderBy: { updatedAt: 'asc' },
          take: 40,
        }),
      ]);

      const items: Array<{
        id: string;
        kind: string;
        code: string;
        title: string;
        projectName: string;
        priority: TaskPriority;
        status: string;
        dueDate: string | null;
        daysPending: number;
        isOverdue: boolean;
        nextAction: string;
        href: string;
        taskId?: string;
        progressNote?: string | null;
      }> = [];

      for (const tk of tasks) {
        const isOverdue = Boolean(tk.dueDate && tk.dueDate < now);
        items.push({
          id: `task-${tk.id}`,
          kind: 'TASK',
          code: tk.taskNo,
          title: tk.title,
          projectName: tk.project ? `${tk.project.code} — ${tk.project.name}` : 'General Office',
          priority: tk.priority,
          status: tk.status,
          dueDate: tk.dueDate ? tk.dueDate.toISOString() : null,
          daysPending: daysBetween(tk.createdAt, now),
          isOverdue,
          nextAction: tk.status === TaskStatus.BLOCKED ? 'Resolve blocker & update progress' : 'Update task status',
          href:
            tk.sourceType === 'REQUISITION'
              ? '/dashboard/requisitions'
              : tk.sourceType === 'INVOICE'
                ? '/dashboard/payments'
                : '/dashboard/office',
          taskId: tk.id,
          progressNote: tk.progressNote,
        });
      }

      for (const r of reqs) {
        let kind: string | null = null;
        let nextAction = '';
        if (r.status === RequisitionStatus.MAHAIT_SCRUTINY) {
          kind = 'CLARIFICATION';
          nextAction = 'Reply to MahaIT scrutiny query & resubmit';
        } else if (r.status === RequisitionStatus.DRAFT) {
          kind = 'APPROVAL';
          nextAction = 'Complete BoQ & submit for Dept Review';
        } else if (
          r.status === RequisitionStatus.SUBMITTED_TO_APPROVING_AUTH ||
          r.status === RequisitionStatus.QUOTATION_SUBMITTED ||
          r.status === RequisitionStatus.QUOTATION_ACCEPTED
        ) {
          kind = 'APPROVAL';
          nextAction =
            r.status === RequisitionStatus.QUOTATION_ACCEPTED
              ? 'Issue Work Order PDF & lock budget'
              : r.status === RequisitionStatus.QUOTATION_SUBMITTED
                ? 'Evaluate CSP quotation & accept'
                : hasPermission(user, 'requisitions:dept_approve')
                  ? 'Approve requisition for MahaIT scrutiny'
                  : 'Review submitted requisition';
        } else if (
          r.status === RequisitionStatus.DEPT_APPROVED
        ) {
          kind = 'APPROVAL';
          nextAction = 'Run technical scrutiny & recommend CSPs';
        }
        if (kind) {
          const days = daysBetween(r.updatedAt, now);
          items.push({
            id: `req-${r.id}`,
            kind,
            code: r.requisitionNo,
            title: r.title,
            projectName: r.project ? `${r.project.code} — ${r.project.name}` : '—',
            priority: days >= 10 ? TaskPriority.HIGH : days >= 5 ? TaskPriority.MEDIUM : TaskPriority.LOW,
            status: r.status,
            dueDate: null,
            daysPending: days,
            isOverdue: days >= 10,
            nextAction,
            href: `/dashboard/requisitions?status=${r.status}`,
          });
        }
      }

      for (const inv of invoices) {
        let kind: string | null = null;
        let nextAction = '';
        if (inv.status === PaymentLedgerStatus.DISPUTED) {
          kind = 'DISPUTE';
          nextAction = 'Inspect dispute reason & resolution trail';
        } else if (inv.status === PaymentLedgerStatus.INVOICE_SUBMITTED) {
          kind = 'INVOICE_CHECK';
          nextAction = 'Confirm monthly service receipt';
        } else if (
          inv.status === PaymentLedgerStatus.DELIVERY_CONFIRMED
        ) {
          kind = 'INVOICE_CHECK';
          nextAction = 'Verify invoice rates vs usage CSV';
        } else if (
          inv.status === PaymentLedgerStatus.MATCHED ||
          inv.status === PaymentLedgerStatus.APPROVED_FOR_PAYMENT
        ) {
          kind = 'APPROVAL';
          nextAction =
            inv.status === PaymentLedgerStatus.MATCHED
              ? 'Approve invoice for payment'
              : 'Record Leg 1 remittance (Dept → MahaIT)';
        } else if (
          inv.status === PaymentLedgerStatus.DEPT_PAID_TO_MAHAIT
        ) {
          kind = 'APPROVAL';
          nextAction = 'Deduct 4% TDS & disburse Leg 2 to CSP';
        }
        if (kind) {
          const days = daysBetween(inv.updatedAt, now);
          const proj = inv.workOrder?.requisition?.project;
          items.push({
            id: `inv-${inv.id}`,
            kind,
            code: inv.invoiceNo,
            title: `Invoice for ${inv.workOrder?.workOrderNo || 'Work Order'}`,
            projectName: proj ? `${proj.code} — ${proj.name}` : '—',
            priority: days >= 15 ? TaskPriority.CRITICAL : days >= 7 ? TaskPriority.HIGH : TaskPriority.MEDIUM,
            status: inv.status,
            dueDate: null,
            daysPending: days,
            isOverdue: days >= 15,
            nextAction,
            href: `/dashboard/payments?status=${inv.status}`,
          });
        }
      }

      const priorityRank: Record<TaskPriority, number> = {
        CRITICAL: 4,
        HIGH: 3,
        MEDIUM: 2,
        LOW: 1,
      };
      items.sort(
        (a, b) =>
          Number(b.isOverdue) - Number(a.isOverdue) ||
          priorityRank[b.priority] - priorityRank[a.priority] ||
          b.daysPending - a.daysPending
      );

      apiSuccess(res, { items });
    } catch {
      apiError(res, 'Failed to load personal work queue', 500);
    }
  }
);

const createTaskSchema = z.object({
  title: z.string().trim().min(3).max(200),
  description: z.string().trim().max(1000).optional().nullable(),
  projectId: z.string().trim().optional().nullable(),
  officeId: z.string().trim().optional().nullable(),
  assignedToId: z.string().trim().min(1),
  priority: z.nativeEnum(TaskPriority).default(TaskPriority.MEDIUM),
  dueDate: z.string().trim().optional().nullable(),
  sourceType: z.string().trim().max(40).optional().nullable(),
  sourceId: z.string().trim().max(80).optional().nullable(),
});

router.get(
  '/tasks',
  async (req, res) => {
    try {
      const user = req.user!;
      const deptScoped = isDeptScoped(user.role);
      const tasks = await prisma.workTask.findMany({
        where: taskScope(user),
        include: {
          project: { select: { id: true, code: true, name: true } },
          office: { select: { id: true, code: true, name: true } },
          assignedTo: { select: { id: true, name: true, designation: true, role: true } },
          previousOwner: { select: { id: true, name: true } },
        },
        orderBy: [{ createdAt: 'desc' }],
        take: 200,
      });
      apiSuccess(res, { tasks });
    } catch {
      apiError(res, 'Failed to load tasks', 500);
    }
  }
);

router.post(
  '/tasks',
  requirePermission('office:reassign'),
  async (req, res) => {
    try {
      const parsed = createTaskSchema.safeParse(req.body);
      if (!parsed.success) {
        apiError(res, parsed.error.issues[0]?.message || 'Invalid task data', 400);
        return;
      }
      const actor = req.user!;
      if (!await validOfficeLinks(actor, parsed.data.officeId, parsed.data.assignedToId, parsed.data.projectId)) {
        return apiError(res, 'Invalid task assignment', 403);
      }
      const count = await prisma.workTask.count();
      const taskNo = `TSK-${new Date().getFullYear()}-${String(count + 101).padStart(3, '0')}`;
      const task = await prisma.workTask.create({
        data: {
          taskNo,
          title: parsed.data.title,
          description: parsed.data.description || null,
          projectId: parsed.data.projectId || null,
          officeId: parsed.data.officeId || null,
          assignedToId: parsed.data.assignedToId,
          createdById: actor.sub,
          priority: parsed.data.priority,
          dueDate: parsed.data.dueDate ? new Date(parsed.data.dueDate) : null,
          sourceType: parsed.data.sourceType || 'MANUAL',
          sourceId: parsed.data.sourceId || null,
        },
      });
      await recordAuditLog(prisma, {
        actorId: actor.sub,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: 'WORK_TASK_CREATED',
        entityType: 'WorkTask',
        entityId: task.id,
        newState: { taskNo, title: task.title, assignedToId: task.assignedToId, priority: task.priority },
        ...getRequestMetadata(req),
      });
      apiSuccess(res, { task }, 201);
    } catch {
      apiError(res, 'Failed to create task', 500);
    }
  }
);

router.patch(
  '/tasks/:id',
  requireAnyPermission('office:update', 'office:reassign'),
  async (req, res) => {
    try {
      const schema = z.object({
        status: z.nativeEnum(TaskStatus).optional(),
        progressNote: z.string().trim().max(1000).optional(),
        priority: z.nativeEnum(TaskPriority).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        apiError(res, parsed.error.issues[0]?.message || 'Invalid update', 400);
        return;
      }
      const actor = req.user!;
      const existing = await prisma.workTask.findFirst({ where: { id: String(req.params.id), ...taskScope(actor) } });
      if (!existing) {
        apiError(res, 'Task not found', 404);
        return;
      }
      if (
        existing.assignedToId !== actor.sub &&
        !hasPermission(actor, 'office:reassign')
      ) {
        apiError(res, 'Forbidden: you can only update your own assigned tasks', 403);
        return;
      }
      const nextStatus = parsed.data.status ?? existing.status;
      const updated = await prisma.workTask.update({
        where: { id: existing.id },
        data: {
          status: nextStatus,
          ...(parsed.data.progressNote !== undefined ? { progressNote: parsed.data.progressNote } : {}),
          ...(parsed.data.priority !== undefined ? { priority: parsed.data.priority } : {}),
          completedAt: nextStatus === TaskStatus.COMPLETED ? new Date() : null,
        },
      });
      await recordAuditLog(prisma, {
        actorId: actor.sub,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: 'WORK_TASK_UPDATED',
        entityType: 'WorkTask',
        entityId: updated.id,
        previousState: { status: existing.status, progressNote: existing.progressNote },
        newState: { status: updated.status, progressNote: updated.progressNote },
        ...getRequestMetadata(req),
      });
      apiSuccess(res, { task: updated });
    } catch {
      apiError(res, 'Failed to update task', 500);
    }
  }
);

// =========================================================================
// D10 — Atomic Work Reassignment (Retaining Previous Owner + Self-Approval Block)
// =========================================================================
const reassignSchema = z.object({
  entityType: z.enum(['TASK', 'ASSIGNMENT']),
  entityId: z.string().trim().min(1),
  toOfficerId: z.string().trim().min(1),
  reason: z.string().trim().min(8, 'Provide a clear reason (min 8 characters)').max(500),
  effectiveDate: z.string().trim().min(4),
});

router.get(
  '/reassignments',
  async (req, res) => {
    try {
      const user = req.user!;
      const departmentId = user.departmentId!;
      const reassignments = await prisma.workReassignment.findMany({
        where: isDeptScoped(user.role) ? { fromOfficer: { departmentId }, toOfficer: { departmentId } } : {},
        include: {
          fromOfficer: { select: { id: true, name: true, email: true, designation: true } },
          toOfficer: { select: { id: true, name: true, email: true, designation: true } },
          reassignedBy: { select: { id: true, name: true, role: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 150,
      });
      apiSuccess(res, { reassignments });
    } catch {
      apiError(res, 'Failed to load reassignment history', 500);
    }
  }
);

router.post(
  '/reassign',
  requirePermission('office:reassign'),
  async (req, res) => {
    try {
      const parsed = reassignSchema.safeParse(req.body);
      if (!parsed.success) {
        apiError(res, parsed.error.issues[0]?.message || 'Invalid reassignment payload', 400);
        return;
      }
      const actor = req.user!;
      const { entityType, entityId, toOfficerId, reason } = parsed.data;
      const effectiveDate = new Date(parsed.data.effectiveDate);
      if (Number.isNaN(effectiveDate.getTime())) {
        apiError(res, 'Invalid effective date', 400);
        return;
      }
      const targetUser = await prisma.user.findUnique({ where: { id: toOfficerId } });
      if (!targetUser || !targetUser.isActive || targetUser.role === Role.CSP_PROVIDER ||
          (isDeptScoped(actor.role) && targetUser.departmentId !== actor.departmentId)) {
        apiError(res, 'Target officer is invalid or inactive', 400);
        return;
      }

      const record = await prisma.$transaction(async (tx) => {
        let fromOfficerId = '';
        let title = '';

        if (entityType === 'TASK') {
          const task = await tx.workTask.findFirst({ where: { id: entityId, ...taskScope(actor) } });
          if (!task) throw new Error('NOT_FOUND');
          if (task.assignedToId === toOfficerId) throw new Error('SAME_OWNER');
          if (task.previousOwnerId === actor.sub && toOfficerId === actor.sub) {
            throw new Error('SELF_APPROVAL');
          }
          fromOfficerId = task.assignedToId;
          title = `${task.taskNo}: ${task.title}`;
          await tx.workTask.update({
            where: { id: task.id },
            data: { previousOwnerId: fromOfficerId, assignedToId: toOfficerId },
          });
        } else {
          const assignment = await tx.projectAssignment.findFirst({
            where: { id: entityId, ...(isDeptScoped(actor.role) ? { user: { departmentId: actor.departmentId! } } : {}) },
            include: { project: { select: { code: true, name: true, departmentId: true } } },
          });
          if (!assignment) throw new Error('NOT_FOUND');
          if (isDeptScoped(actor.role) && assignment.project.departmentId !== actor.departmentId) {
            throw new Error('FORBIDDEN');
          }
          if (assignment.userId === toOfficerId) throw new Error('SAME_OWNER');
          fromOfficerId = assignment.userId;
          title = `${assignment.project.code}: ${assignment.project.name}`;
          await tx.projectAssignment.update({
            where: { id: assignment.id },
            data: { previousOwnerId: fromOfficerId, userId: toOfficerId },
          });
        }

        const log = await tx.workReassignment.create({
          data: {
            entityType: entityType as ReassignEntityType,
            entityId,
            title,
            fromOfficerId,
            toOfficerId,
            reason,
            effectiveDate,
            reassignedById: actor.sub,
          },
          include: {
            fromOfficer: { select: { id: true, name: true, email: true, designation: true } },
            toOfficer: { select: { id: true, name: true, email: true, designation: true } },
            reassignedBy: { select: { id: true, name: true, role: true } },
          },
        });

        await recordAuditLog(tx, {
          actorId: actor.sub,
          actorEmail: actor.email,
          actorRole: actor.role,
          action: 'WORK_REASSIGNED',
          entityType,
          entityId,
          previousState: { ownerId: fromOfficerId },
          newState: { ownerId: toOfficerId, reason, effectiveDate: effectiveDate.toISOString() },
          ...getRequestMetadata(req),
        });
        return log;
      });

      apiSuccess(res, { reassignment: record }, 201);
    } catch (err) {
      if (err instanceof Error) {
        if (err.message === 'NOT_FOUND') {
          apiError(res, 'Record not found', 404);
          return;
        }
        if (err.message === 'FORBIDDEN') {
          apiError(res, 'Forbidden: outside your department', 403);
          return;
        }
        if (err.message === 'SAME_OWNER') {
          apiError(res, 'Select a different officer than the current owner', 400);
          return;
        }
        if (err.message === 'SELF_APPROVAL') {
          apiError(res, 'Self-approval conflict: cannot reassign back to yourself', 403);
          return;
        }
      }
      apiError(res, 'Failed to reassign work', 500);
    }
  }
);

// =========================================================================
// D11 — Filtered PDF & CSV Reports (Workloads, Budgets, Orders, Invoices, Payments)
// =========================================================================
router.get(
  '/reports/export',
  requirePermission('reports:read'),
  async (req, res) => {
    try {
      const user = req.user!;
      const deptScoped = isDeptScoped(user.role);
      const type = String(req.query.type || 'workloads');
      const format = String(req.query.format || 'csv').toLowerCase() === 'pdf' ? 'pdf' : 'csv';
      const now = new Date();

      let title = 'Office Workload Report';
      let subtitle = 'Active assignments, open/overdue tasks, and allocation capacity by officer';
      let headers: string[] = [];
      let widths: number[] = [];
      let rows: string[][] = [];

      if (type === 'budgets') {
        title = 'Project Budget Utilization Report';
        subtitle = 'Sanctioned vs. utilized budgets and validity dates across departments';
        const projects = await prisma.project.findMany({
          where: deptScoped ? { departmentId: user.departmentId! } : {},
          include: { department: { select: { code: true, name: true } } },
          orderBy: { name: 'asc' },
        });
        headers = ['Code', 'Project', 'Department', 'Status', 'Sanctioned INR', 'Utilized INR', 'Valid Until'];
        widths = [1, 2.2, 1.8, 1, 1.2, 1.2, 1];
        rows = projects.map((p) => [
          p.code,
          p.name,
          p.department ? `${p.department.code} - ${p.department.name}` : '-',
          p.status,
          p.sanctionedBudget.toString(),
          p.utilizedBudget.toString(),
          p.validUntil ? p.validUntil.toISOString().slice(0, 10) : '-',
        ]);
      } else if (type === 'orders') {
        title = 'Requisition & Work Order Status Report';
        subtitle = 'End-to-end cloud procurement order status and contracted values';
        const reqs = await prisma.requisition.findMany({
          where: deptScoped ? { departmentId: user.departmentId! } : {},
          include: {
            project: { select: { code: true, name: true } },
            department: { select: { code: true } },
            cloudProvider: { select: { code: true } },
            workOrder: { select: { workOrderNo: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 500,
        });
        headers = ['Req No', 'Work Order', 'Project', 'Dept', 'CSP', 'Status', 'Grand Total INR'];
        widths = [1.2, 1.2, 2.1, 0.7, 0.8, 1.6, 1.2];
        rows = reqs.map((r) => [
          r.requisitionNo,
          r.workOrder?.workOrderNo || 'Pending',
          `${r.project.code} - ${r.project.name}`,
          r.department.code,
          r.cloudProvider.code,
          r.status,
          r.grandTotal.toString(),
        ]);
      } else if (type === 'invoices' || type === 'payments') {
        title = type === 'payments' ? 'Two-Leg Payment Settlement Report' : 'Invoice Verification & Ledger Report';
        subtitle = 'Gross Leg 1, statutory 4% TDS deductions, net Leg 2 payout, and bank UTR references';
        const invoices = await prisma.invoice.findMany({
          where: deptScoped
            ? { workOrder: { requisition: { departmentId: user.departmentId! } } }
            : {},
          include: {
            cloudProvider: { select: { code: true } },
            workOrder: { select: { workOrderNo: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 500,
        });
        headers = ['Invoice No', 'Work Order', 'CSP', 'Status', 'Gross INR', 'Net CSP INR', 'Leg 1 UTR', 'Leg 2 UTR'];
        widths = [1.2, 1.2, 0.7, 1.5, 1.0, 1.0, 1.2, 1.2];
        rows = invoices.map((i) => [
          i.invoiceNo,
          i.workOrder.workOrderNo,
          i.cloudProvider.code,
          i.status,
          i.grossAmount.toString(),
          i.netPayableToCsp.toString(),
          i.deptPaymentRef || '-',
          i.mahaitDisbursementRef || '-',
        ]);
      } else {
        const users = await prisma.user.findMany({
          where: deptScoped
            ? { departmentId: user.departmentId! }
            : { role: { not: Role.CSP_PROVIDER } },
          include: {
            department: { select: { code: true } },
            office: { select: { code: true, name: true } },
            projectAssignments: deptScoped ? { where: { project: { departmentId: user.departmentId! } } } : true,
            assignedTasks: { where: taskScope(user) },
          },
          orderBy: { name: 'asc' },
        });
        headers = ['Emp ID', 'Officer', 'Office', 'Dept', 'Role', 'Allocation %', 'Open Tasks', 'Overdue'];
        widths = [0.9, 1.8, 1.5, 0.7, 1.4, 0.9, 0.8, 0.7];
        rows = users.map((u) => {
          const alloc = u.projectAssignments
            .filter((a) => isAssignmentActiveNow(a.status, a.startDate, a.endDate, now))
            .reduce((s, a) => s + Number(a.allocationPercent), 0);
          const open = u.assignedTasks.filter((t) => t.status !== TaskStatus.COMPLETED);
          const overdue = open.filter((t) => t.dueDate && t.dueDate < now).length;
          return [
            u.employeeCode || '-',
            u.name,
            u.office?.name || 'HQ',
            u.department?.code || 'MAHAIT',
            u.role,
            `${Math.round(alloc)}%${alloc > 100 ? ' (!)' : ''}`,
            String(open.length),
            String(overdue),
          ];
        });
      }

      if (format === 'pdf') {
        const bytes = await generateInstitutionalReportPdf({
          title,
          subtitle,
          generatedBy: `${user.name} (${user.role})`,
          filtersSummary: deptScoped ? `Department-scoped` : 'All authorized departments/offices',
          columns: headers.map((label, i) => ({ label, width: widths[i] ?? 1 })),
          rows,
        });
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="mahait-${type}-report.pdf"`);
        res.status(200).send(Buffer.from(bytes));
        return;
      }

      const csv = toSafeCsv(headers, rows);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="mahait-${type}-report.csv"`);
      res.status(200).send(csv);
    } catch {
      apiError(res, 'Failed to generate institutional report', 500);
    }
  }
);

router.get(
  '/audit',
  requirePermission('audit:read'),
  async (req, res) => {
    try {
      const user = req.user!;
      const logs = await prisma.auditLog.findMany({
        where: {
          ...auditScope(user),
          entityType: {
            in: [
              'Office', 'OfficerPosting', 'ProjectAssignment', 'WorkTask', 'TASK',
              'ASSIGNMENT', 'HandoverItem', 'Requisition', 'Invoice', 'WorkOrder',
            ],
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });
      apiSuccess(res, { logs });
    } catch {
      apiError(res, 'Failed to load office audit history', 500);
    }
  }
);

// =========================================================================
// D12 — Testing, Deployment & Handover Tracker + Sign-off
// =========================================================================
router.get(
  '/handover',
  requirePermission('office:configure'),
  async (_req, res) => {
    try {
      const items = await prisma.handoverItem.findMany({
        include: {
          signedOffBy: { select: { id: true, name: true, email: true } },
        },
        orderBy: [{ category: 'asc' }, { code: 'asc' }],
      });
      apiSuccess(res, { items });
    } catch {
      apiError(res, 'Failed to load handover tracker', 500);
    }
  }
);

const handoverPatchSchema = z.object({
  status: z.nativeEnum(HandoverStatus).optional(),
  notes: z.string().trim().max(1000).optional(),
  owner: z.string().trim().max(120).optional(),
  evidenceUrl: z.string().trim().max(500).optional().nullable(),
});

router.post(
  '/handover',
  requirePermission('office:configure'),
  async (req, res) => {
    try {
      const schema = z.object({
        code: z.string().trim().min(2).max(40),
        category: z.nativeEnum(HandoverCategory),
        title: z.string().trim().min(3).max(200),
        module: z.string().trim().max(80).optional(),
        owner: z.string().trim().max(120).optional(),
        severity: z.string().trim().max(30).optional(),
        notes: z.string().trim().max(1000).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        apiError(res, parsed.error.issues[0]?.message || 'Invalid handover item', 400);
        return;
      }
      const actor = req.user!;
      const item = await prisma.handoverItem.create({
        data: {
          ...parsed.data,
          code: parsed.data.code.toUpperCase(),
          status: HandoverStatus.PENDING,
        },
      });
      await recordAuditLog(prisma, {
        actorId: actor.sub,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: 'HANDOVER_ITEM_CREATED',
        entityType: 'HandoverItem',
        entityId: item.id,
        newState: { code: item.code, category: item.category, title: item.title },
        ...getRequestMetadata(req),
      });
      apiSuccess(res, { item }, 201);
    } catch {
      apiError(res, 'Failed to create handover item', 500);
    }
  }
);

router.patch(
  '/handover/:id',
  requirePermission('office:configure'),
  async (req, res) => {
    try {
      const parsed = handoverPatchSchema.safeParse(req.body);
      if (!parsed.success) {
        apiError(res, parsed.error.issues[0]?.message || 'Invalid update', 400);
        return;
      }
      const actor = req.user!;
      const existing = await prisma.handoverItem.findUnique({ where: { id: String(req.params.id) } });
      if (!existing) {
        apiError(res, 'Handover item not found', 404);
        return;
      }
      if (parsed.data.status === HandoverStatus.SIGNED_OFF && actor.role !== Role.MAHAIT_ADMIN) {
        apiError(res, 'Only MahaIT Admin can record final sign-off', 403);
        return;
      }
      const updated = await prisma.handoverItem.update({
        where: { id: existing.id },
        data: {
          ...(parsed.data.status !== undefined ? { status: parsed.data.status } : {}),
          ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes } : {}),
          ...(parsed.data.owner !== undefined ? { owner: parsed.data.owner } : {}),
          ...(parsed.data.evidenceUrl !== undefined ? { evidenceUrl: parsed.data.evidenceUrl } : {}),
          ...(parsed.data.status === HandoverStatus.SIGNED_OFF
            ? { signedOffById: actor.sub, signedOffAt: new Date() }
            : {}),
        },
        include: { signedOffBy: { select: { id: true, name: true, email: true } } },
      });
      await recordAuditLog(prisma, {
        actorId: actor.sub,
        actorEmail: actor.email,
        actorRole: actor.role,
        action:
          parsed.data.status === HandoverStatus.SIGNED_OFF
            ? 'HANDOVER_SIGNED_OFF'
            : 'HANDOVER_ITEM_UPDATED',
        entityType: 'HandoverItem',
        entityId: updated.id,
        previousState: { status: existing.status },
        newState: { status: updated.status, notes: updated.notes },
        ...getRequestMetadata(req),
      });
      apiSuccess(res, { item: updated });
    } catch {
      apiError(res, 'Failed to update handover item', 500);
    }
  }
);

export default router;
