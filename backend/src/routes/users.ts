import { hashPassword } from '../lib/auth';
import { serial, endpoint, audit, check } from '../lib/workflow';
import { listWindow } from '../lib/pagination';
import { Router } from 'express';
import { Role } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { apiError, apiSuccess } from '../lib/rbac';
import { formatZodError } from '../lib/validations';
import { getRequestMetadata, recordAuditLog } from '../lib/audit';
import { requireAuth, requireRole } from '../middleware/auth';

const router = Router();

const updateMeSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Name must be at least 2 characters')
      .max(120)
      .optional(),
    phone: z
      .string()
      .trim()
      .refine(
        (v) => {
          if (!v) return true;
          const digits = v.replace(/\D/g, '');
          return (
            digits.length >= 10 &&
            digits.length <= 13 &&
            /^(?:\+91[\-\s]?)?[6-9]\d{9}$|^(?:\+91[\-\s]?|0)?\d{2,4}[\-\s]?\d{6,8}$/.test(
              v
            )
          );
        },
        { message: 'Enter a valid 10-digit mobile or Indian landline number' }
      )
      .nullable()
      .optional(),
    designation: z.string().trim().max(150).nullable().optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.phone !== undefined ||
      data.designation !== undefined,
    { message: 'At least one field (name, phone, or designation) is required' }
  );

router.get('/', requireAuth, async (req, res) => {
  try {
    const actor = req.user!;
    const isGlobal =
      actor.role === Role.MAHAIT_ADMIN || actor.role === Role.AUDITOR;
    const perms = actor.permissions ?? [];
    const canDeptRead =
      (perms.includes('rbac:read') || perms.includes('rbac:assign')) &&
      Boolean(actor.departmentId) &&
      actor.role.startsWith('DEPT_');

    if (!isGlobal && !canDeptRead) {
      apiError(
        res,
        `Forbidden: role ${actor.role} is not permitted for this operation`,
        403
      );
      return;
    }

    const { match, window, result } = listWindow(req);
    const where = {
      ...(isGlobal ? {} : { departmentId: actor.departmentId! }),
      ...(match ? { OR: [{ name: match }, { email: match }] } : {}),
    };
    const users = await prisma.user.findMany({
      ...window,
      where,
      select: {
        id: true,
        email: true,
        name: true,
        designation: true,
        phone: true,
        role: true,
        isActive: true,
        departmentId: true,
        cloudProviderId: true,
        department: { select: { id: true, code: true, name: true } },
        cloudProvider: { select: { id: true, code: true, name: true } },
        dynamicRoles: {
          where: { isActive: true },
          select: {
            role: {
              select: {
                id: true,
                code: true,
                name: true,
                scope: true,
                departmentId: true,
              },
            },
          },
        },
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    apiSuccess(res, result('users', users));
  } catch {
    apiError(res, 'Failed to fetch users', 500);
  }
});

router.patch('/me', requireAuth, async (req, res) => {
  try {
    const sessionUser = req.user!;
    const parsed = updateMeSchema.safeParse(req.body);
    if (!parsed.success) {
      apiError(
        res,
        'Invalid profile update payload',
        400,
        formatZodError(parsed.error)
      );
      return;
    }

    const existing = await prisma.user.findUnique({
      where: { id: sessionUser.sub },
      select: {
        id: true,
        email: true,
        name: true,
        phone: true,
        designation: true,
        isActive: true,
      },
    });

    if (!existing || !existing.isActive) {
      apiError(res, 'User account not found or inactive', 404);
      return;
    }

    const meta = getRequestMetadata(req);
    const { name, phone, designation } = parsed.data;

    const updatedUser = await prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id: sessionUser.sub },
        data: {
          ...(name !== undefined ? { name } : {}),
          ...(phone !== undefined ? { phone } : {}),
          ...(designation !== undefined ? { designation } : {}),
        },
        select: {
          id: true,
          email: true,
          name: true,
          designation: true,
          phone: true,
          role: true,
          isActive: true,
          departmentId: true,
          cloudProviderId: true,
          department: {
            select: {
              id: true,
              code: true,
              name: true,
              nameMr: true,
              status: true,
            },
          },
          cloudProvider: {
            select: {
              id: true,
              code: true,
              name: true,
              meityEmpanelmentNo: true,
              status: true,
            },
          },
          createdAt: true,
          updatedAt: true,
        },
      });

      await recordAuditLog(tx, {
        actorId: sessionUser.sub,
        actorEmail: sessionUser.email,
        actorRole: sessionUser.role,
        action: 'PROFILE_UPDATED',
        entityType: 'User',
        entityId: sessionUser.sub,
        previousState: {
          name: existing.name,
          phone: existing.phone,
          designation: existing.designation,
        },
        newState: {
          name: user.name,
          phone: user.phone,
          designation: user.designation,
        },
        ...meta,
      });

      return user;
    });

    apiSuccess(res, { user: updatedUser });
  } catch {
    apiError(res, 'Failed to update profile', 500);
  }
});

const account = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().email().toLowerCase(),
  role: z.nativeEnum(Role),
  departmentId: z.string().nullable(),
  cloudProviderId: z.string().nullable(),
  isActive: z.boolean(),
  password: z.string().min(14).max(64).optional(),
});
const manage = endpoint(async (req, res) => {
  const d = account.parse(req.body),
    id = req.params.id ? String(req.params.id) : undefined;
  check(id !== req.user!.sub, 'Another administrator must change your access.');
  check(
    d.role.startsWith('DEPT_') === !!d.departmentId &&
      (d.role === 'CSP_PROVIDER') === !!d.cloudProviderId,
    'Assign exactly the organisation required for this role.'
  );
  check(id || d.password, 'Password required.');
  const { password, ...fields } = d;
  const data = {
    ...fields,
    ...(password ? { passwordHash: await hashPassword(password) } : {}),
  };
  const user = await serial(async (tx) => {
    if (d.departmentId) {
      const dept = await tx.department.findUnique({
        where: { id: d.departmentId },
        select: { id: true },
      });
      check(dept, 'Department not found', 404);
    }
    if (d.cloudProviderId) {
      const csp = await tx.cloudProvider.findUnique({
        where: { id: d.cloudProviderId },
        select: { id: true },
      });
      check(csp, 'Cloud provider not found', 404);
    }
    const select = {
      id: true,
      email: true,
      name: true,
      role: true,
      isActive: true,
      departmentId: true,
      cloudProviderId: true,
    };
    const previous = id
      ? await tx.user.findUnique({ where: { id }, select })
      : undefined;
    if (id) {
      check(previous, 'User not found', 404);
      const removingAdmin =
        previous.role === Role.MAHAIT_ADMIN &&
        previous.isActive &&
        (d.role !== Role.MAHAIT_ADMIN || !d.isActive);
      if (removingAdmin) {
        const otherAdmins = await tx.user.count({
          where: {
            id: { not: id },
            role: Role.MAHAIT_ADMIN,
            isActive: true,
          },
        });
        check(
          otherAdmins >= 1,
          'Cannot disable or demote the last active MahaIT administrator.',
          409
        );
      }
    }
    const current = id
      ? await tx.user.update({
          where: { id },
          select,
          data: { ...data, sessionVersion: { increment: 1 } },
        })
      : await tx.user.create({
          select,
          data: { ...data, passwordHash: data.passwordHash! },
        });
    await audit(
      tx,
      req,
      id ? 'ACCESS_UPDATED' : 'USER_CREATED',
      'User',
      current.id,
      current,
      previous ?? undefined
    );
    return current;
  });
  apiSuccess(res, { user });
});
router.post('/', requireAuth, requireRole([Role.MAHAIT_ADMIN]), manage);
router.patch('/:id', requireAuth, requireRole([Role.MAHAIT_ADMIN]), manage);
export default router;
