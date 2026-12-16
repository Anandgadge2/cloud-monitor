import { Router } from 'express';
import { Role } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { apiError, apiSuccess } from '../lib/rbac';
import { requireAuth, requireRole } from '../middleware/auth';

const router = Router();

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

export default router;
