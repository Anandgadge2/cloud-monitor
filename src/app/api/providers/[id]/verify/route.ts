import { NextRequest } from 'next/server';
import { Role } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { apiError, apiSuccess, requireAuth } from '@/lib/rbac';
import { formatZodError, verifyOnboardingSchema } from '@/lib/validations';
import { getRequestMetadata, recordAuditLog } from '@/lib/audit';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req, [Role.MAHAIT_REVIEWER, Role.MAHAIT_ADMIN]);
  if (!auth.authorized) return auth.response;

  try {
    const { id } = await context.params;
    const body = await req.json().catch(() => null);
    const parsed = verifyOnboardingSchema.safeParse(body);
    if (!parsed.success) {
      return apiError('Invalid verification payload', 400, formatZodError(parsed.error));
    }

    const existing = await prisma.cloudProvider.findUnique({ where: { id } });
    if (!existing) {
      return apiError('Cloud provider not found', 404);
    }

    const meta = getRequestMetadata(req);

    const updated = await prisma.$transaction(async (tx) => {
      const provider = await tx.cloudProvider.update({
        where: { id },
        data: { status: parsed.data.status },
      });

      await recordAuditLog(tx, {
        actorId: auth.user.sub,
        actorEmail: auth.user.email,
        actorRole: auth.user.role,
        action: `CSP_${parsed.data.status}`,
        entityType: 'CloudProvider',
        entityId: id,
        previousState: { status: existing.status },
        newState: {
          status: provider.status,
          remarks: parsed.data.remarks ?? null,
        },
        ...meta,
      });

      return provider;
    });

    return apiSuccess({ provider: updated });
  } catch {
    return apiError('Failed to verify cloud provider', 500);
  }
}
