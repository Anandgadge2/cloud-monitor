import { NextRequest } from 'next/server';
import { Role } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { apiError, apiSuccess, requireAuth } from '@/lib/rbac';

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, [Role.MAHAIT_ADMIN, Role.AUDITOR]);
  if (!auth.authorized) return auth.response;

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

    return apiSuccess({ users });
  } catch {
    return apiError('Failed to fetch users', 500);
  }
}
