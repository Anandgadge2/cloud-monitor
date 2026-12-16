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
  const auth = await requireAuth(req, [
    Role.DEPT_APPROVING_AUTH,
    Role.MAHAIT_ADMIN,
  ]);
  if (!auth.authorized) return auth.response;

  try {
    const { id } = await context.params;
    const body = await req.json().catch(() => null);
    const parsed = verifyOnboardingSchema.safeParse(body);
    if (!parsed.success) {
      return apiError('Invalid project verification payload', 400, formatZodError(parsed.error));
    }

    const existing = await prisma.project.findUnique({ where: { id } });
    if (!existing) {
      return apiError('Project not found', 404);
    }

    if (
      auth.user.role === Role.DEPT_APPROVING_AUTH &&
      auth.user.departmentId &&
      existing.departmentId !== auth.user.departmentId
    ) {
      return apiError('Forbidden: cannot approve budget for another department project', 403);
    }

    const meta = getRequestMetadata(req);

    const updated = await prisma.$transaction(async (tx) => {
      const project = await tx.project.update({
        where: { id },
        data: { status: parsed.data.status },
      });

      await recordAuditLog(tx, {
        actorId: auth.user.sub,
        actorEmail: auth.user.email,
        actorRole: auth.user.role,
        action: `PROJECT_BUDGET_${parsed.data.status}`,
        entityType: 'Project',
        entityId: id,
        previousState: { status: existing.status },
        newState: {
          status: project.status,
          remarks: parsed.data.remarks ?? null,
        },
        ...meta,
      });

      return project;
    });

    return apiSuccess({ project: updated });
  } catch {
    return apiError('Failed to verify project budget', 500);
  }
}
