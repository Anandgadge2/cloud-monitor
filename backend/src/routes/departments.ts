import { listWindow } from '../lib/pagination';
import { Router } from 'express';
import { OnboardingStatus, Role } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { apiError, apiSuccess } from '../lib/rbac';
import {
  createDepartmentSchema,
  formatZodError,
  verifyOnboardingSchema,
} from '../lib/validations';
import { round2 } from '../lib/finance';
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
      const isDeptScoped =
        (user.role === Role.DEPT_NODAL_OFFICER ||
          user.role === Role.DEPT_APPROVING_AUTH) &&
        user.departmentId;

      // Page table rows, but keep form choices complete and lightweight.
      if (
        req.query.page !== undefined ||
        req.query.limit !== undefined ||
        req.query.view === 'options'
      ) {
        const { match, window, result } = listWindow(req);
        const status = req.query.status as OnboardingStatus;
        const rows = await prisma.department.findMany({
          where: {
            ...(isDeptScoped ? { id: user.departmentId! } : {}),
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
            allocatedBudget: true,
          },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          ...window,
        });
        apiSuccess(res, result('departments', rows));
        return;
      }

      const departments = await prisma.department.findMany({
        where: isDeptScoped ? { id: user.departmentId! } : {},
        include: {
          _count: {
            select: {
              projects: true,
              requisitions: true,
              users: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      apiSuccess(res, { departments });
    } catch {
      apiError(res, 'Failed to fetch departments', 500);
    }
  }
);

router.post(
  '/',
  requireAuth,
  requireRole([Role.MAHAIT_ADMIN]),
  async (req, res) => {
    try {
      const user = req.user!;
      const parsed = createDepartmentSchema.safeParse(req.body);
      if (!parsed.success) {
        apiError(
          res,
          'Invalid department payload',
          400,
          formatZodError(parsed.error)
        );
        return;
      }

      const data = parsed.data;
      const meta = getRequestMetadata(req);

      const department = await prisma.$transaction(async (tx) => {
        const created = await tx.department.create({
          data: {
            code: data.code,
            name: data.name,
            nameMr: data.nameMr,
            gstin: data.gstin,
            tan: data.tan,
            address: data.address,
            nodalOfficerEmail: data.nodalOfficerEmail,
            kycDocUrl: data.kycDocUrl,
            allocatedBudget: round2(data.allocatedBudget).toFixed(2),
            status: OnboardingStatus.PENDING,
          },
        });

        await recordAuditLog(tx, {
          actorId: user.sub,
          actorEmail: user.email,
          actorRole: user.role,
          action: 'DEPARTMENT_CREATED',
          entityType: 'Department',
          entityId: created.id,
          newState: {
            code: created.code,
            name: created.name,
            allocatedBudget: created.allocatedBudget.toString(),
            status: created.status,
          },
          ...meta,
        });

        return created;
      });

      apiSuccess(res, { department }, 201);
    } catch (err: unknown) {
      if (
        typeof err === 'object' &&
        err !== null &&
        'code' in err &&
        (err as { code?: string }).code === 'P2002'
      ) {
        apiError(res, 'Department code already exists', 409);
        return;
      }
      apiError(res, 'Failed to create department', 500);
    }
  }
);

router.patch(
  '/:id/verify',
  requireAuth,
  requireRole([Role.MAHAIT_ADMIN, Role.MAHAIT_REVIEWER]),
  async (req, res) => {
    try {
      const user = req.user!;
      const id = String(req.params.id);
      const parsed = verifyOnboardingSchema.safeParse(req.body);
      if (!parsed.success) {
        apiError(
          res,
          'Invalid verification payload',
          400,
          formatZodError(parsed.error)
        );
        return;
      }

      const existing = await prisma.department.findUnique({ where: { id } });
      if (!existing) {
        apiError(res, 'Department not found', 404);
        return;
      }

      if (existing.updatedAt.toISOString() !== parsed.data.reviewedAt) {
        apiError(res, 'Record changed. Refresh and review again.', 409);
        return;
      }
      if (parsed.data.status === 'APPROVED') {
        const latest = await prisma.auditLog.findFirst({
          where: {
            entityType: 'Department',
            entityId: id,
            action: { in: ['DEPARTMENT_CREATED'] },
          },
          orderBy: { createdAt: 'desc' },
          select: { actorId: true },
        });
        if (latest?.actorId === user.sub) {
          apiError(res, 'Another officer must approve your submission.', 403);
          return;
        }
      }
      const meta = getRequestMetadata(req);

      const updated = await prisma.$transaction(async (tx) => {
        const dept = await tx.department.update({
          where: { id, updatedAt: existing.updatedAt },
          data: { status: parsed.data.status },
        });

        await recordAuditLog(tx, {
          actorId: user.sub,
          actorEmail: user.email,
          actorRole: user.role,
          action: `DEPARTMENT_${parsed.data.status}`,
          entityType: 'Department',
          entityId: id,
          previousState: { status: existing.status },
          newState: {
            status: dept.status,
            remarks: parsed.data.remarks ?? null,
          },
          ...meta,
        });

        return dept;
      });

      apiSuccess(res, { department: updated });
    } catch (err) {
      if ((err as { code?: string }).code === 'P2025') {
        apiError(res, 'Record changed. Refresh and review again.', 409);
        return;
      }
      apiError(res, 'Failed to verify department', 500);
    }
  }
);

export default router;
