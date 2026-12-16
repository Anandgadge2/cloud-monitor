import { NextRequest } from 'next/server';
import { Role } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { apiError, apiSuccess, requireAuth } from '@/lib/rbac';

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, [
    Role.MAHAIT_ADMIN,
    Role.AUDITOR,
    Role.MAHAIT_FINANCE,
    Role.MAHAIT_REVIEWER,
  ]);
  if (!auth.authorized) return auth.response;

  try {
    const { searchParams } = new URL(req.url);
    const entityType = searchParams.get('entityType') || undefined;
    const entityId = searchParams.get('entityId') || undefined;
    const action = searchParams.get('action') || undefined;
    const page = Math.max(1, Number(searchParams.get('page') || '1'));
    const limit = Math.min(100, Math.max(1, Number(searchParams.get('limit') || '50')));
    const skip = (page - 1) * limit;

    const where = {
      ...(entityType ? { entityType } : {}),
      ...(entityId ? { entityId } : {}),
      ...(action ? { action: { contains: action, mode: 'insensitive' as const } } : {}),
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

    return apiSuccess({
      auditLogs: logs,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch {
    return apiError('Failed to fetch audit logs', 500);
  }
}
