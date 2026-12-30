import { listWindow } from '../lib/pagination';
import { Router } from 'express';
import { OnboardingStatus, Role } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { apiError, apiSuccess } from '../lib/rbac';
import {
  createProjectSchema,
  formatZodError,
  updateProjectSchema,
  verifyOnboardingSchema,
} from '../lib/validations';
import { calcAvailableBudget, round2 } from '../lib/finance';
import { getRequestMetadata, recordAuditLog } from '../lib/audit';
import { requireAuth, requireRole } from '../middleware/auth';

const router = Router();

router.get(
  '/',
  requireAuth,
  requireRole([
    Role.DEPT_NODAL_OFFICER,
    Role.DEPT_APPROVING_AUTH,
    Role.MAHAIT_REVIEWER,
    Role.MAHAIT_FINANCE,
    Role.MAHAIT_ADMIN,
    Role.AUDITOR,
  ]),
  async (req, res) => {
    try {
      const user = req.user!;
      const departmentIdParam =
        typeof req.query.departmentId === 'string' && req.query.departmentId
          ? req.query.departmentId
          : undefined;

      const isDeptScoped =
        (user.role === Role.DEPT_NODAL_OFFICER ||
          user.role === Role.DEPT_APPROVING_AUTH) &&
        user.departmentId;

      const where = isDeptScoped
        ? {
            departmentId: user.departmentId!,
            ...(user.role === Role.DEPT_NODAL_OFFICER
              ? {
                  assignments: {
                    some: { userId: user.sub, status: 'ACTIVE' as const },
                  },
                }
              : {}),
          }
        : departmentIdParam
          ? { departmentId: departmentIdParam }
          : {};

      // Page table rows, but keep form choices complete and lightweight.
      if (
        req.query.page !== undefined ||
        req.query.limit !== undefined ||
        req.query.view === 'options'
      ) {
        const { match, window, result } = listWindow(req);
        const status = req.query.status as OnboardingStatus;
        const rows = await prisma.project.findMany({
          where: {
            ...where,
            ...(Object.values(OnboardingStatus).includes(status)
              ? { status }
              : {}),
            ...(match ? { OR: [{ code: match }, { name: match }] } : {}),
          },
          select: {
            id: true,
            code: true,
            name: true,
            status: true,
            updatedAt: true,
            departmentId: true,
            sanctionedBudget: true,
            ddoCode: true,
            budgetHead: true,
            legacyAccount: true,
            validUntil: true,
            utilizedBudget: true,
          },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          ...window,
        });
        apiSuccess(res, result('projects', rows));
        return;
      }

      const projects = await prisma.project.findMany({
        where,
        include: {
          department: {
            select: { id: true, code: true, name: true, nameMr: true },
          },
          _count: {
            select: { requisitions: true },
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      const enriched = projects.map((p) => ({
        ...p,
        availableBudget: calcAvailableBudget(
          p.sanctionedBudget.toString(),
          p.utilizedBudget.toString()
        ).toFixed(2),
      }));

      apiSuccess(res, { projects: enriched });
    } catch {
      apiError(res, 'Failed to fetch projects', 500);
    }
  }
);

router.post(
  '/',
  requireAuth,
  requireRole([
    Role.DEPT_NODAL_OFFICER,
    Role.DEPT_APPROVING_AUTH,
    Role.MAHAIT_ADMIN,
  ]),
  async (req, res) => {
    try {
      const user = req.user!;
      const parsed = createProjectSchema.safeParse(req.body);
      if (!parsed.success) {
        apiError(
          res,
          'Invalid project payload',
          400,
          formatZodError(parsed.error)
        );
        return;
      }

      const data = parsed.data;

      if (
        (user.role === Role.DEPT_NODAL_OFFICER ||
          user.role === Role.DEPT_APPROVING_AUTH) &&
        user.departmentId &&
        user.departmentId !== data.departmentId
      ) {
        apiError(
          res,
          'Forbidden: cannot create project for another department',
          403
        );
        return;
      }

      const department = await prisma.department.findUnique({
        where: { id: data.departmentId },
      });
      if (!department) {
        apiError(res, 'Department not found', 404);
        return;
      }

      if (department.status !== 'APPROVED') {
        apiError(res, 'Department approval required', 409);
        return;
      }
      const meta = getRequestMetadata(req);

      const { project, autoApproved } = await prisma.$transaction(async (tx) => {
        // Single-user department: auto-approve project (budget_guard trigger still validates cap).
        // Multi-user department: keep PENDING so an approving authority reviews independently.
        const activeDeptUsers = await tx.user.count({
          where: { departmentId: data.departmentId, isActive: true },
        });
        const shouldAutoApprove = activeDeptUsers <= 1;

        const created = await tx.project.create({
          data: {
            code: data.code,
            name: data.name,
            nameMr: data.nameMr,
            description: data.description,
            ddoCode: data.ddoCode,
            budgetHead: data.budgetHead,
            legacyAccount: data.legacyAccount,
            validUntil: data.validUntil,
            departmentId: data.departmentId,
            sanctionedBudget: round2(data.sanctionedBudget).toFixed(2),
            utilizedBudget: '0.00',
            status: shouldAutoApprove
              ? OnboardingStatus.APPROVED
              : OnboardingStatus.PENDING,
          },
        });

        await recordAuditLog(tx, {
          actorId: user.sub,
          actorEmail: user.email,
          actorRole: user.role,
          action: shouldAutoApprove ? 'PROJECT_AUTO_APPROVED' : 'PROJECT_CREATED',
          entityType: 'Project',
          entityId: created.id,
          newState: {
            code: created.code,
            name: created.name,
            departmentId: created.departmentId,
            sanctionedBudget: created.sanctionedBudget.toString(),
            status: created.status,
            ...(shouldAutoApprove
              ? { reason: 'SINGLE_USER_DEPARTMENT', activeDeptUsers }
              : { activeDeptUsers }),
          },
          ...meta,
        });

        return { project: created, autoApproved: shouldAutoApprove };
      });

      apiSuccess(
        res,
        {
          autoApproved,
          project: {
            ...project,
            availableBudget: calcAvailableBudget(
              project.sanctionedBudget.toString(),
              project.utilizedBudget.toString()
            ).toFixed(2),
          },
        },
        201
      );
    } catch (err: unknown) {
      if ((err as { code?: string }).code === 'P2025') {
        apiError(res, 'Record changed. Refresh and review again.', 409);
        return;
      }
      if (String(err).includes('Department allocation exceeded')) {
        apiError(res, 'Department allocation exceeded', 409);
        return;
      }
      if (
        typeof err === 'object' &&
        err !== null &&
        'code' in err &&
        (err as { code?: string }).code === 'P2002'
      ) {
        apiError(res, 'Project code already exists', 409);
        return;
      }
      apiError(res, 'Failed to create project', 500);
    }
  }
);

router.patch(
  '/:id',
  requireAuth,
  requireRole([
    Role.DEPT_NODAL_OFFICER,
    Role.DEPT_APPROVING_AUTH,
    Role.MAHAIT_ADMIN,
  ]),
  async (req, res) => {
    try {
      const user = req.user!;
      const id = String(req.params.id);
      const parsed = updateProjectSchema.safeParse(req.body);
      if (!parsed.success) {
        apiError(
          res,
          'Invalid project update payload',
          400,
          formatZodError(parsed.error)
        );
        return;
      }

      const existing = await prisma.project.findUnique({ where: { id } });
      if (!existing) {
        apiError(res, 'Project not found', 404);
        return;
      }

      const data = parsed.data;
      const isDeptScoped =
        user.role === Role.DEPT_NODAL_OFFICER && Boolean(user.departmentId);

      if (isDeptScoped && existing.departmentId !== user.departmentId) {
        apiError(
          res,
          'Forbidden: cannot edit a project belonging to another department',
          403
        );
        return;
      }

      if (
        isDeptScoped &&
        data.departmentId &&
        data.departmentId !== user.departmentId
      ) {
        apiError(
          res,
          'Forbidden: cannot move a project to another department',
          403
        );
        return;
      }

      if (data.departmentId && data.departmentId !== existing.departmentId) {
        const department = await prisma.department.findUnique({
          where: { id: data.departmentId },
        });
        if (!department) {
          apiError(res, 'Department not found', 404);
          return;
        }
        if (department.status !== 'APPROVED') {
          apiError(res, 'Department approval required', 409);
          return;
        }
      }

      const nextSanctioned =
        data.sanctionedBudget !== undefined
          ? round2(data.sanctionedBudget)
          : round2(existing.sanctionedBudget.toString());

      if (nextSanctioned.lt(round2(existing.utilizedBudget.toString()))) {
        apiError(
          res,
          'Sanctioned budget cannot be less than already utilized budget',
          409
        );
        return;
      }

      const meta = getRequestMetadata(req);

      const updated = await prisma.$transaction(async (tx) => {
        const saved = await tx.project.update({
          where: { id: existing.id },
          data: {
            ...(data.code !== undefined ? { code: data.code.toUpperCase() } : {}),
            ...(data.name !== undefined ? { name: data.name } : {}),
            ...(data.nameMr !== undefined ? { nameMr: data.nameMr || null } : {}),
            ...(data.description !== undefined
              ? { description: data.description || null }
              : {}),
            ...(data.ddoCode !== undefined ? { ddoCode: data.ddoCode } : {}),
            ...(data.budgetHead !== undefined
              ? { budgetHead: data.budgetHead }
              : {}),
            ...(data.legacyAccount !== undefined
              ? { legacyAccount: data.legacyAccount || null }
              : {}),
            ...(data.validUntil !== undefined
              ? { validUntil: data.validUntil }
              : {}),
            ...(data.departmentId !== undefined
              ? { departmentId: data.departmentId }
              : {}),
            ...(data.sanctionedBudget !== undefined
              ? { sanctionedBudget: nextSanctioned.toFixed(2) }
              : {}),
          },
          include: {
            department: {
              select: { id: true, code: true, name: true, nameMr: true },
            },
          },
        });

        await recordAuditLog(tx, {
          actorId: user.sub,
          actorEmail: user.email,
          actorRole: user.role,
          action: 'PROJECT_UPDATED',
          entityType: 'Project',
          entityId: saved.id,
          previousState: {
            code: existing.code,
            name: existing.name,
            nameMr: existing.nameMr,
            departmentId: existing.departmentId,
            ddoCode: existing.ddoCode,
            budgetHead: existing.budgetHead,
            validUntil: existing.validUntil,
            sanctionedBudget: existing.sanctionedBudget.toString(),
          },
          newState: {
            code: saved.code,
            name: saved.name,
            nameMr: saved.nameMr,
            departmentId: saved.departmentId,
            ddoCode: saved.ddoCode,
            budgetHead: saved.budgetHead,
            validUntil: saved.validUntil,
            sanctionedBudget: saved.sanctionedBudget.toString(),
          },
          ...meta,
        });

        return saved;
      });

      apiSuccess(res, {
        project: {
          ...updated,
          availableBudget: calcAvailableBudget(
            updated.sanctionedBudget.toString(),
            updated.utilizedBudget.toString()
          ).toFixed(2),
        },
      });
    } catch (err: unknown) {
      if ((err as { code?: string }).code === 'P2025') {
        apiError(res, 'Record changed. Refresh and review again.', 409);
        return;
      }
      if (String(err).includes('Department allocation exceeded')) {
        apiError(res, 'Department allocation exceeded', 409);
        return;
      }
      if (
        typeof err === 'object' &&
        err !== null &&
        'code' in err &&
        (err as { code?: string }).code === 'P2002'
      ) {
        apiError(res, 'Project code already exists', 409);
        return;
      }
      apiError(res, 'Failed to update project', 500);
    }
  }
);

router.patch(
  '/:id/verify',
  requireAuth,
  requireRole([
    Role.DEPT_APPROVING_AUTH,
    Role.MAHAIT_ADMIN,
    Role.MAHAIT_REVIEWER,
  ]),
  async (req, res) => {
    try {
      const user = req.user!;
      const id = String(req.params.id);
      const parsed = verifyOnboardingSchema.safeParse(req.body);
      if (!parsed.success) {
        apiError(
          res,
          'Invalid project verification payload',
          400,
          formatZodError(parsed.error)
        );
        return;
      }

      const existing = await prisma.project.findUnique({ where: { id } });
      if (!existing) {
        apiError(res, 'Project not found', 404);
        return;
      }

      if (
        user.role === Role.DEPT_APPROVING_AUTH &&
        user.departmentId &&
        existing.departmentId !== user.departmentId
      ) {
        apiError(
          res,
          'Forbidden: cannot approve budget for another department project',
          403
        );
        return;
      }

      if (existing.updatedAt.toISOString() !== parsed.data.reviewedAt) {
        apiError(res, 'Record changed. Refresh and review again.', 409);
        return;
      }
      if (parsed.data.status === 'APPROVED') {
        const latest = await prisma.auditLog.findFirst({
          where: {
            entityType: 'Project',
            entityId: id,
            action: { in: ['PROJECT_CREATED'] },
          },
          orderBy: { createdAt: 'desc' },
          select: { actorId: true },
        });
        if (user.role !== Role.MAHAIT_ADMIN && latest?.actorId === user.sub) {
          apiError(res, 'Another officer must approve your submission.', 403);
          return;
        }
      }
      const meta = getRequestMetadata(req);

      const updated = await prisma.$transaction(async (tx) => {
        const project = await tx.project.update({
          where: { id, updatedAt: existing.updatedAt },
          data: { status: parsed.data.status },
        });

        await recordAuditLog(tx, {
          actorId: user.sub,
          actorEmail: user.email,
          actorRole: user.role,
          action: `PROJECT_BUDGET_${parsed.data.status}`,
          entityType: 'Project',
          entityId: id,
          previousState: { status: existing.status },
          newState: {
            status: project.status,
            remarks: parsed.data.remarks ?? null,
          },
          ...meta,
        });

        return project;
      });

      apiSuccess(res, { project: updated });
    } catch (err) {
      if (
        typeof err === 'object' &&
        err !== null &&
        'code' in err &&
        (err as { code?: string }).code === 'P2025'
      ) {
        apiError(
          res,
          'Record was updated by another reviewer. Refresh and retry.',
          409
        );
        return;
      }
      if (String(err).includes('Department allocation exceeded')) {
        apiError(res, 'Department allocation exceeded', 409);
        return;
      }
      apiError(res, 'Failed to verify project budget', 500);
    }
  }
);

router.delete(
  '/:id',
  requireAuth,
  requireRole([Role.MAHAIT_ADMIN, Role.DEPT_APPROVING_AUTH]),
  async (req, res) => {
    try {
      const user = req.user!;
      const id = String(req.params.id);
      const existing = await prisma.project.findUnique({
        where: { id },
        include: { _count: { select: { requisitions: true } } },
      });
      if (!existing) {
        apiError(res, 'Project not found', 404);
        return;
      }
      if (
        user.role === Role.DEPT_APPROVING_AUTH &&
        existing.departmentId !== user.departmentId
      ) {
        apiError(res, 'Cannot delete projects outside your department', 403);
        return;
      }

      const meta = getRequestMetadata(req);
      if (existing._count.requisitions > 0) {
        const archived = await prisma.$transaction(async (tx) => {
          const updated = await tx.project.update({
            where: { id },
            data: { status: OnboardingStatus.SUSPENDED },
            select: { id: true, code: true, name: true, status: true },
          });
          await recordAuditLog(tx, {
            actorId: user.sub,
            actorEmail: user.email,
            actorRole: user.role,
            action: 'PROJECT_ARCHIVED',
            entityType: 'Project',
            entityId: id,
            previousState: { status: existing.status },
            newState: { status: updated.status },
            ...meta,
          });
          return updated;
        });
        apiSuccess(res, {
          deleted: false,
          archived: true,
          project: archived,
          message:
            'Project has linked requisitions and was archived (Suspended) instead of permanently deleted.',
        });
        return;
      }

      await prisma.$transaction(async (tx) => {
        await tx.project.delete({ where: { id } });
        await recordAuditLog(tx, {
          actorId: user.sub,
          actorEmail: user.email,
          actorRole: user.role,
          action: 'PROJECT_DELETED',
          entityType: 'Project',
          entityId: id,
          previousState: { code: existing.code, name: existing.name },
          newState: { deleted: true },
          ...meta,
        });
      });

      apiSuccess(res, { deleted: true, archived: false });
    } catch {
      apiError(res, 'Failed to delete project', 500);
    }
  }
);

export default router;
