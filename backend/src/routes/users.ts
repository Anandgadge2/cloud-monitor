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
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120).optional(),
    phone: z.string().trim().max(30).nullable().optional(),
    designation: z.string().trim().max(150).nullable().optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.phone !== undefined ||
      data.designation !== undefined,
    { message: 'At least one field (name, phone, or designation) is required' }
  );

router.get(
  '/',
  requireAuth,
  requireRole([Role.MAHAIT_ADMIN, Role.AUDITOR]),
  async (_req, res) => {
    try {
      const users = await prisma.user.findMany({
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
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
      });

      apiSuccess(res, { users });
    } catch {
      apiError(res, 'Failed to fetch users', 500);
    }
  }
);

router.patch('/me', requireAuth, async (req, res) => {
  try {
    const sessionUser = req.user!;
    const parsed = updateMeSchema.safeParse(req.body);
    if (!parsed.success) {
      apiError(res, 'Invalid profile update payload', 400, formatZodError(parsed.error));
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

export default router;
