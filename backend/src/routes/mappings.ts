import { Router } from 'express';
import { AssignmentStatus, Role } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { apiError, apiSuccess } from '../lib/rbac';
import { audit, check, endpoint, serial } from '../lib/workflow';
import { requireAuth, requirePermission, requireAnyPermission, hasPermission } from '../middleware/auth';

const router = Router();

// Project assignments are internal. CSP users never have a department-wide view.
router.use(requireAuth, (req, res, next) => {
  if (req.user!.role === Role.CSP_PROVIDER) return apiError(res, 'Forbidden', 403);
  next();
});

function isDepartment(role: Role) {
  return role === Role.DEPT_APPROVING_AUTH || role === Role.DEPT_NODAL_OFFICER;
}

const createMappingSchema = z.object({
  projectId: z.string().trim().min(1),
  userId: z.string().trim().min(1),
  allocationPercent: z.coerce.number().min(1).max(100),
  responsibilities: z.string().trim().min(2).max(500),
  isLead: z.boolean().optional().default(false),
  startDate: z.string().date().optional(),
  endDate: z.string().date().nullable().optional(),
});

const updateMappingSchema = z.object({
  allocationPercent: z.coerce.number().min(1).max(100).optional(),
  responsibilities: z.string().trim().min(2).max(500).optional(),
  isLead: z.boolean().optional(),
  status: z.nativeEnum(AssignmentStatus).optional(),
  endDate: z.string().date().nullable().optional(),
});

function buildAllocationTotals(
  rows: Array<{ userId: string; status: AssignmentStatus; allocationPercent: unknown }>,
): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const r of rows) {
    if (r.status === AssignmentStatus.ACTIVE) {
      totals[r.userId] = (totals[r.userId] ?? 0) + Number(r.allocationPercent ?? 0);
    }
  }
  return totals;
}

router.get(
  '/',
  requireAnyPermission('mappings:read', 'mappings:manage'),
  endpoint(async (req, res) => {
    const actor = req.user!;
    const isDeptScoped = isDepartment(actor.role);
    const canManage = hasPermission(actor, 'mappings:manage');

    const where = isDeptScoped
      ? {
          project: { departmentId: actor.departmentId! },
          user: { departmentId: actor.departmentId! },
          ...(!canManage && actor.role === Role.DEPT_NODAL_OFFICER
            ? { userId: actor.sub }
            : {}),
        }
      : {};

    const mappings = await prisma.projectAssignment.findMany({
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
            role: true,
            isActive: true,
            departmentId: true,
          },
        },
      },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    });

    // Managers need a scoped picker, not permission to browse the user administration API.
    const officers = canManage ? await prisma.user.findMany({
      where: {
        isActive: true,
        role: { in: [Role.DEPT_APPROVING_AUTH, Role.DEPT_NODAL_OFFICER] },
        ...(isDeptScoped ? { departmentId: actor.departmentId! } : {}),
      },
      select: { id: true, name: true, role: true, departmentId: true },
      orderBy: { name: 'asc' },
    }) : [];
    const userAllocationTotals = buildAllocationTotals(mappings);

    apiSuccess(res, {
      officers,
      mappings: mappings.map((m) => ({
        ...m,
        allocationPercent: Number(m.allocationPercent),
        userTotalAllocation: userAllocationTotals[m.userId] ?? 0,
      })),
      userAllocationTotals,
    });
  }),
);

router.post(
  '/',
  requirePermission('mappings:manage'),
  endpoint(async (req, res) => {
    const actor = req.user!;
    const d = createMappingSchema.parse(req.body);
    const isDeptAdmin = isDepartment(actor.role);

    const result = await serial(async (tx) => {
      const [project, targetUser] = await Promise.all([
        tx.project.findUnique({
          where: { id: d.projectId },
          select: { id: true, name: true, code: true, departmentId: true },
        }),
        tx.user.findUnique({
          where: { id: d.userId },
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            departmentId: true,
            isActive: true,
          },
        }),
      ]);

      check(project, 'Project not found.', 404);
      check(targetUser && targetUser.isActive && isDepartment(targetUser.role), 'Active user not found.', 404);

      if (isDeptAdmin) {
        check(
          project.departmentId === actor.departmentId,
          'Cannot map projects outside your department.',
          403,
        );
        check(
          targetUser.departmentId === actor.departmentId,
          'Cannot map officers outside your department.',
          403,
        );
      } else {
        check(
          !targetUser.departmentId ||
            targetUser.departmentId === project.departmentId,
          'Officer belongs to a different department than this project.',
          409,
        );
      }

      const duplicate = await tx.projectAssignment.findFirst({
        where: {
          projectId: d.projectId,
          userId: d.userId,
          status: AssignmentStatus.ACTIVE,
        },
        select: { id: true },
      });
      check(
        !duplicate,
        'This officer already has an active assignment on this project.',
        409,
      );

      const created = await tx.projectAssignment.create({
        data: {
          projectId: d.projectId,
          userId: d.userId,
          allocationPercent: d.allocationPercent.toFixed(2),
          responsibilities: d.responsibilities,
          isLead: d.isLead,
          startDate: d.startDate ? new Date(d.startDate + 'T00:00:00Z') : new Date(),
          endDate: d.endDate ? new Date(d.endDate + 'T23:59:59Z') : null,
          status: AssignmentStatus.ACTIVE,
        },
        include: {
          project: { select: { id: true, code: true, name: true } },
          user: { select: { id: true, name: true, email: true, role: true } },
        },
      });

      const activeForUser = await tx.projectAssignment.aggregate({
        where: {
          userId: d.userId,
          status: AssignmentStatus.ACTIVE,
          ...(isDeptAdmin ? { project: { departmentId: actor.departmentId! } } : {}),
        },
        _sum: { allocationPercent: true },
      });
      const totalAllocation = Number(activeForUser._sum.allocationPercent ?? 0);

      await audit(tx, req, 'PROJECT_USER_MAPPED', 'ProjectAssignment', created.id, {
        projectId: created.projectId,
        userId: created.userId,
        allocationPercent: Number(created.allocationPercent),
        isLead: created.isLead,
      });

      return {
        mapping: {
          ...created,
          allocationPercent: Number(created.allocationPercent),
          userTotalAllocation: totalAllocation,
        },
        overAllocated: totalAllocation > 100,
        totalAllocation,
      };
    });

    apiSuccess(res, result, 201);
  }),
);

router.patch(
  '/:id',
  requirePermission('mappings:manage'),
  endpoint(async (req, res) => {
    const actor = req.user!;
    const id = String(req.params.id);
    const d = updateMappingSchema.parse(req.body);
    const isDeptAdmin = isDepartment(actor.role);

    const existing = await prisma.projectAssignment.findUnique({
      where: { id },
      include: { project: { select: { departmentId: true } }, user: { select: { departmentId: true } } },
    });
    if (!existing) {
      apiError(res, 'Mapping not found.', 404);
      return;
    }
    if (isDeptAdmin) {
      check(
        existing.project.departmentId === actor.departmentId && existing.user.departmentId === actor.departmentId,
        'Cannot modify mappings outside your department.',
        403,
      );
    }

    const result = await serial(async (tx) => {
      const updated = await tx.projectAssignment.update({
        where: { id },
        data: {
          ...(d.allocationPercent !== undefined
            ? { allocationPercent: d.allocationPercent.toFixed(2) }
            : {}),
          ...(d.responsibilities !== undefined
            ? { responsibilities: d.responsibilities }
            : {}),
          ...(d.isLead !== undefined ? { isLead: d.isLead } : {}),
          ...(d.status !== undefined ? { status: d.status } : {}),
          ...(d.endDate !== undefined
            ? { endDate: d.endDate ? new Date(d.endDate + 'T23:59:59Z') : null }
            : {}),
        },
        include: {
          project: { select: { id: true, code: true, name: true } },
          user: { select: { id: true, name: true, email: true, role: true } },
        },
      });

      const activeForUser = await tx.projectAssignment.aggregate({
        where: {
          userId: updated.userId,
          status: AssignmentStatus.ACTIVE,
          ...(isDeptAdmin ? { project: { departmentId: actor.departmentId! } } : {}),
        },
        _sum: { allocationPercent: true },
      });
      const totalAllocation = Number(activeForUser._sum.allocationPercent ?? 0);

      await audit(tx, req, 'PROJECT_USER_MAPPING_UPDATED', 'ProjectAssignment', id, {
        allocationPercent: Number(updated.allocationPercent),
        status: updated.status,
        isLead: updated.isLead,
      });

      return {
        mapping: {
          ...updated,
          allocationPercent: Number(updated.allocationPercent),
          userTotalAllocation: totalAllocation,
        },
        overAllocated: totalAllocation > 100,
        totalAllocation,
      };
    });

    apiSuccess(res, result);
  }),
);

router.delete(
  '/:id',
  requirePermission('mappings:manage'),
  endpoint(async (req, res) => {
    const actor = req.user!;
    const id = String(req.params.id);
    const isDeptAdmin = isDepartment(actor.role);

    const existing = await prisma.projectAssignment.findUnique({
      where: { id },
      include: { project: { select: { departmentId: true } }, user: { select: { departmentId: true } } },
    });
    if (!existing) {
      apiError(res, 'Mapping not found.', 404);
      return;
    }
    if (isDeptAdmin) {
      check(
        existing.project.departmentId === actor.departmentId && existing.user.departmentId === actor.departmentId,
        'Cannot remove mappings outside your department.',
        403,
      );
    }

    await serial(async (tx) => {
      await tx.projectAssignment.delete({ where: { id } });
      await audit(tx, req, 'PROJECT_USER_UNMAPPED', 'ProjectAssignment', id, {
        projectId: existing.projectId,
        userId: existing.userId,
        deleted: true,
      });
    });

    apiSuccess(res, { deleted: true });
  }),
);

export default router;
