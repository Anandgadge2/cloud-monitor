import { Router } from 'express';
import { Role } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { apiError, apiSuccess } from '../lib/rbac';
import { requireAuth, requireRole } from '../middleware/auth';

const router = Router();

router.get(
  '/',
  requireAuth,
  requireRole([
    Role.MAHAIT_ADMIN,
    Role.AUDITOR,
    Role.MAHAIT_FINANCE,
    Role.MAHAIT_REVIEWER,
  ]),
  async (req, res) => {
    try {
      const entityType =
        typeof req.query.entityType === 'string' && req.query.entityType
          ? req.query.entityType
          : undefined;
      const entityId =
        typeof req.query.entityId === 'string' && req.query.entityId
          ? req.query.entityId
          : undefined;
      const action =
        typeof req.query.action === 'string' && req.query.action
          ? req.query.action
          : undefined;

      const page = Math.max(1, Number(req.query.page || '1'));
      const limit = Math.min(100, Math.max(1, Number(req.query.limit || '50')));
      const skip = (page - 1) * limit;

      const where = {
        ...(entityType ? { entityType } : {}),
        ...(entityId ? { entityId } : {}),
        ...(action
          ? { action: { contains: action, mode: 'insensitive' as const } }
          : {}),
      };

      const [logs, total] = await Promise.all([
        prisma.auditLog.findMany({
          where,
          include: {
            actor: {
              select: { id: true, name: true, email: true, role: true },
            },
          },
          orderBy: { createdAt: 'desc' },
          skip,
          take: limit,
        }),
        prisma.auditLog.count({ where }),
      ]);

      apiSuccess(res, {
        auditLogs: logs,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      });
    } catch {
      apiError(res, 'Failed to fetch audit logs', 500);
    }
  }
);

export default router;
