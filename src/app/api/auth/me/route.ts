import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { apiError, apiSuccess, requireAuth } from '@/lib/rbac';

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (!auth.authorized) return auth.response;

  try {
    const user = await prisma.user.findUnique({
      where: { id: auth.user.sub },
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
      },
    });

    if (!user || !user.isActive) {
      return apiError('User account not found or inactive', 401);
    }

    return apiSuccess({ user });
  } catch {
    return apiError('Failed to fetch user profile', 500);
  }
}
