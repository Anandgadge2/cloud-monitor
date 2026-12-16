import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import {
  attachSessionCookie,
  signSessionToken,
  verifyPassword,
} from '@/lib/auth';
import { apiError, apiSuccess } from '@/lib/rbac';
import { formatZodError, loginSchema } from '@/lib/validations';
import { getRequestMetadata, recordAuditLog } from '@/lib/audit';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return apiError('Invalid login credentials format', 400, formatZodError(parsed.error));
    }

    const { email, password } = parsed.data;
    const normalizedEmail = email.toLowerCase();
    const meta = getRequestMetadata(req);

    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      include: {
        department: { select: { id: true, code: true, name: true, status: true } },
        cloudProvider: { select: { id: true, code: true, name: true, status: true } },
      },
    });

    if (!user || !user.isActive) {
      await recordAuditLog(prisma, {
        actorEmail: normalizedEmail,
        action: 'LOGIN_FAILED',
        entityType: 'User',
        entityId: user?.id ?? normalizedEmail,
        newState: { reason: !user ? 'USER_NOT_FOUND' : 'USER_INACTIVE' },
        ...meta,
      });
      return apiError('Invalid email or password', 401);
    }

    const passwordValid = await verifyPassword(password, user.passwordHash);
    if (!passwordValid) {
      await recordAuditLog(prisma, {
        actorId: user.id,
        actorEmail: user.email,
        actorRole: user.role,
        action: 'LOGIN_FAILED',
        entityType: 'User',
        entityId: user.id,
        newState: { reason: 'INVALID_PASSWORD' },
        ...meta,
      });
      return apiError('Invalid email or password', 401);
    }

    const token = await signSessionToken({
      sub: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      departmentId: user.departmentId,
      cloudProviderId: user.cloudProviderId,
    });

    await recordAuditLog(prisma, {
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: 'LOGIN_SUCCESS',
      entityType: 'User',
      entityId: user.id,
      newState: { role: user.role },
      ...meta,
    });

    const response = apiSuccess({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        designation: user.designation,
        phone: user.phone,
        role: user.role,
        departmentId: user.departmentId,
        cloudProviderId: user.cloudProviderId,
        department: user.department,
        cloudProvider: user.cloudProvider,
      },
    });

    attachSessionCookie(response, token);
    return response;
  } catch {
    return apiError('Authentication service error', 500);
  }
}
