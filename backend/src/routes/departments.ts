import { listWindow } from '../lib/pagination';
import { Router, type RequestHandler } from 'express';
import { OnboardingStatus, Role } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { apiError, apiSuccess } from '../lib/rbac';
import {
  createDepartmentSchema,
  formatZodError,
  updateDepartmentSchema,
  verifyOnboardingSchema,
} from '../lib/validations';
import { round2 } from '../lib/finance';
import { getRequestMetadata, recordAuditLog } from '../lib/audit';
import { hashPassword } from '../lib/auth';
import { requireAuth, requireAnyPermission, requirePermission } from '../middleware/auth';

const router = Router();

const registerPermissions = [
  'departments:read',
  'departments:create',
  'departments:approve',
];
const readRegister = requireAnyPermission(...registerPermissions);
const readOptions = requireAnyPermission(
  ...registerPermissions,
  'projects:manage',
);
const listAccess: RequestHandler = (req, res, next) =>
  req.user?.role === Role.CSP_PROVIDER
    ? apiError(res, 'Forbidden', 403)
    : req.query.view === 'options'
      ? readOptions(req, res, next)
      : readRegister(req, res, next);

router.get(
  '/',
  requireAuth,
  listAccess,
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
            allocatedBudget: req.query.view !== 'options',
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
  requirePermission('departments:create'),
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
      const nodalEmail = data.nodalOfficerEmail?.trim().toLowerCase();

      if (nodalEmail && data.nodalOfficerPassword) {
        const existingUser = await prisma.user.findUnique({
          where: { email: nodalEmail },
          select: { id: true },
        });
        if (existingUser) {
          apiError(res, 'An account with this nodal officer email already exists', 409);
          return;
        }
      }

      const passwordHash =
        nodalEmail && data.nodalOfficerPassword
          ? await hashPassword(data.nodalOfficerPassword)
          : null;

      const { department, nodalUser } = await prisma.$transaction(
        async (tx) => {
          const created = await tx.department.create({
            data: {
              code: data.code,
              name: data.name,
              nameMr: data.nameMr,
              gstin: data.gstin,
              tan: data.tan,
              address: data.address,
              nodalOfficerEmail: nodalEmail,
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

          let createdUser: {
            id: string;
            email: string;
            name: string;
            role: Role;
          } | null = null;
          if (nodalEmail && passwordHash) {
            createdUser = await tx.user.create({
              data: {
                email: nodalEmail,
                name: `${created.name} Dept Admin`.slice(0, 120),
                passwordHash,
                role: Role.DEPT_APPROVING_AUTH,
                departmentId: created.id,
                isActive: true,
              },
              select: { id: true, email: true, name: true, role: true },
            });

            await recordAuditLog(tx, {
              actorId: user.sub,
              actorEmail: user.email,
              actorRole: user.role,
              action: 'USER_CREATED',
              entityType: 'User',
              entityId: createdUser.id,
              newState: {
                email: createdUser.email,
                role: createdUser.role,
                departmentId: created.id,
                source: 'DEPARTMENT_REGISTRATION',
              },
              ...meta,
            });
          }

          return { department: created, nodalUser: createdUser };
        }
      );

      apiSuccess(
        res,
        { department, ...(nodalUser ? { nodalUser } : {}) },
        201
      );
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
  '/:id',
  requireAuth,
  requirePermission('departments:create'),
  async (req, res) => {
    try {
      const user = req.user!;
      const id = String(req.params.id);
      const parsed = updateDepartmentSchema.safeParse(req.body);
      if (!parsed.success) {
        apiError(
          res,
          'Invalid department update payload',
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

      const data = parsed.data;

      if (data.allocatedBudget !== undefined) {
        const nextBudget = round2(data.allocatedBudget);
        const approvedSum = await prisma.project.aggregate({
          where: { departmentId: id, status: OnboardingStatus.APPROVED },
          _sum: { sanctionedBudget: true },
        });
        const committed = round2(
          approvedSum._sum.sanctionedBudget?.toString() ?? '0'
        );
        if (nextBudget.lt(committed)) {
          apiError(
            res,
            'Allocated budget cannot be less than total approved project budgets',
            409
          );
          return;
        }
      }

      const meta = getRequestMetadata(req);

      const updated = await prisma.$transaction(async (tx) => {
        const dept = await tx.department.update({
          where: { id: existing.id },
          data: {
            ...(data.code !== undefined ? { code: data.code.toUpperCase() } : {}),
            ...(data.name !== undefined ? { name: data.name } : {}),
            ...(data.nameMr !== undefined ? { nameMr: data.nameMr || null } : {}),
            ...(data.gstin !== undefined ? { gstin: data.gstin || null } : {}),
            ...(data.tan !== undefined ? { tan: data.tan || null } : {}),
            ...(data.address !== undefined ? { address: data.address || null } : {}),
            ...(data.nodalOfficerEmail !== undefined
              ? { nodalOfficerEmail: data.nodalOfficerEmail || null }
              : {}),
            ...(data.kycDocUrl !== undefined
              ? { kycDocUrl: data.kycDocUrl || null }
              : {}),
            ...(data.allocatedBudget !== undefined
              ? { allocatedBudget: round2(data.allocatedBudget).toFixed(2) }
              : {}),
          },
        });

        await recordAuditLog(tx, {
          actorId: user.sub,
          actorEmail: user.email,
          actorRole: user.role,
          action: 'DEPARTMENT_UPDATED',
          entityType: 'Department',
          entityId: dept.id,
          previousState: {
            code: existing.code,
            name: existing.name,
            nameMr: existing.nameMr,
            gstin: existing.gstin,
            tan: existing.tan,
            nodalOfficerEmail: existing.nodalOfficerEmail,
            allocatedBudget: existing.allocatedBudget.toString(),
          },
          newState: {
            code: dept.code,
            name: dept.name,
            nameMr: dept.nameMr,
            gstin: dept.gstin,
            tan: dept.tan,
            nodalOfficerEmail: dept.nodalOfficerEmail,
            allocatedBudget: dept.allocatedBudget.toString(),
          },
          ...meta,
        });

        return dept;
      });

      apiSuccess(res, { department: updated });
    } catch (err: unknown) {
      if ((err as { code?: string }).code === 'P2025') {
        apiError(res, 'Record changed. Refresh and review again.', 409);
        return;
      }
      if (
        typeof err === 'object' &&
        err !== null &&
        'code' in err &&
        (err as { code?: string }).code === 'P2002'
      ) {
        apiError(res, 'Department code already exists', 409);
        return;
      }
      apiError(res, 'Failed to update department', 500);
    }
  }
);

router.patch(
  '/:id/verify',
  requireAuth,
  requirePermission('departments:approve'),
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
        if (user.role !== Role.MAHAIT_ADMIN && latest?.actorId === user.sub) {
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
