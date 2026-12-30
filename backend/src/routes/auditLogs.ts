import { Router } from 'express';
import { Role } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { apiError, apiSuccess } from '../lib/rbac';
import { toSafeCsv } from '../lib/csv';
import { getRequestMetadata, recordAuditLog } from '../lib/audit';
import { requireAuth, requireRoleOrPermission } from '../middleware/auth';

const router = Router();
const MAX_EXPORT_ROWS = 10000;

router.get(
  '/export',
  requireAuth,
  requireRoleOrPermission(
    [
      Role.MAHAIT_ADMIN,
      Role.AUDITOR,
      Role.MAHAIT_FINANCE,
      Role.MAHAIT_REVIEWER,
      Role.DEPT_APPROVING_AUTH,
    ],
    'audit:read'
  ),
  async (req, res) => {
    try {
      const action =
        typeof req.query.action === 'string' && req.query.action
          ? req.query.action.slice(0, 128)
          : undefined;
      const search =
        typeof req.query.entitySearch === 'string'
          ? req.query.entitySearch.slice(0, 128)
          : '';
      const fromRaw =
        typeof req.query.from === 'string' ? req.query.from.trim() : '';
      const toRaw = typeof req.query.to === 'string' ? req.query.to.trim() : '';
      const fromDate = fromRaw ? new Date(`${fromRaw}T00:00:00.000Z`) : null;
      const toDate = toRaw ? new Date(`${toRaw}T23:59:59.999Z`) : null;
      if (
        (fromDate && Number.isNaN(fromDate.getTime())) ||
        (toDate && Number.isNaN(toDate.getTime()))
      ) {
        apiError(res, 'Invalid date filter format. Use YYYY-MM-DD.', 400);
        return;
      }

      const where = {
        ...(search
          ? { entityType: { contains: search, mode: 'insensitive' as const } }
          : {}),
        ...(action
          ? { action: { contains: action, mode: 'insensitive' as const } }
          : {}),
        ...(fromDate || toDate
          ? {
              createdAt: {
                ...(fromDate ? { gte: fromDate } : {}),
                ...(toDate ? { lte: toDate } : {}),
              },
            }
          : {}),
      };

      const rows = await prisma.auditLog.findMany({
        where,
        select: {
          createdAt: true,
          actorEmail: true,
          actorRole: true,
          action: true,
          entityType: true,
          entityId: true,
          ipAddress: true,
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: MAX_EXPORT_ROWS + 1,
      });

      const truncated = rows.length > MAX_EXPORT_ROWS;
      const slice = truncated ? rows.slice(0, MAX_EXPORT_ROWS) : rows;
      const user = req.user!;
      const meta = getRequestMetadata(req);
      await recordAuditLog(prisma, {
        actorId: user.sub,
        actorEmail: user.email,
        actorRole: user.role,
        action: 'AUDIT_LOG_EXPORTED',
        entityType: 'AuditLog',
        entityId: 'export',
        newState: { rowCount: slice.length, truncated, action, search },
        ...meta,
      });

      const csv = toSafeCsv(
        [
          'Timestamp',
          'ActorEmail',
          'ActorRole',
          'Action',
          'EntityType',
          'EntityId',
          'IPAddress',
        ],
        slice.map((l) => [
          l.createdAt.toISOString(),
          l.actorEmail || '',
          l.actorRole || '',
          l.action,
          l.entityType,
          l.entityId,
          l.ipAddress || '',
        ])
      );

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="mahait-audit-logs.csv"'
      );
      if (truncated) {
        res.setHeader('X-Export-Truncated', 'true');
      }
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.status(200).send(csv);
    } catch {
      apiError(res, 'Failed to export audit logs', 500);
    }
  }
);

router.get(
  '/',
  requireAuth,
  requireRoleOrPermission(
    [
      Role.MAHAIT_ADMIN,
      Role.AUDITOR,
      Role.MAHAIT_FINANCE,
      Role.MAHAIT_REVIEWER,
      Role.DEPT_APPROVING_AUTH,
    ],
    'audit:read'
  ),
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

      const page = Math.min(
        1000000,
        Math.max(1, Math.trunc(Number(req.query.page)) || 1),
      );
      const limit = Math.min(
        100,
        Math.max(1, Math.trunc(Number(req.query.limit)) || 50),
      );
      const skip = (page - 1) * limit;

      const search =
        typeof req.query.entitySearch === 'string'
          ? req.query.entitySearch.slice(0, 128)
          : '';
      const where = {
        ...(search
          ? { entityType: { contains: search, mode: 'insensitive' as const } }
          : {}),
        ...(entityType ? { entityType } : {}),
        ...(entityId ? { entityId } : {}),
        ...(action
          ? { action: { contains: action, mode: 'insensitive' as const } }
          : {}),
      };

      const [logs, total] = await Promise.all([
        prisma.auditLog.findMany({
          where,
          select: {
            id: true,
            actorEmail: true,
            actorRole: true,
            action: true,
            entityType: true,
            entityId: true,
            ipAddress: true,
            createdAt: true,
            ...(req.query.view === 'list'
              ? {}
              : {
                  actorId: true,
                  previousState: true,
                  newState: true,
                  userAgent: true,
                  actor: {
                    select: { id: true, name: true, email: true, role: true },
                  },
                }),
          },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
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
  },
);

export default router;
