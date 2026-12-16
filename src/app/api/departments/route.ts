import { NextRequest } from 'next/server';
import { OnboardingStatus, Role } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { apiError, apiSuccess, requireAuth } from '@/lib/rbac';
import { createDepartmentSchema, formatZodError } from '@/lib/validations';
import { round2 } from '@/lib/finance';
import { getRequestMetadata, recordAuditLog } from '@/lib/audit';

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, [
    Role.DEPT_NODAL_OFFICER,
    Role.DEPT_APPROVING_AUTH,
    Role.MAHAIT_REVIEWER,
    Role.MAHAIT_FINANCE,
    Role.MAHAIT_ADMIN,
    Role.AUDITOR,
  ]);
  if (!auth.authorized) return auth.response;

  try {
    const isDeptScoped =
      (auth.user.role === Role.DEPT_NODAL_OFFICER ||
        auth.user.role === Role.DEPT_APPROVING_AUTH) &&
      auth.user.departmentId;

    const departments = await prisma.department.findMany({
      where: isDeptScoped ? { id: auth.user.departmentId! } : {},
      include: {
        _count: {
          select: {
            projects: true,
            requisitions: true,
            users: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return apiSuccess({ departments });
  } catch {
    return apiError('Failed to fetch departments', 500);
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, [
    Role.DEPT_NODAL_OFFICER,
    Role.MAHAIT_ADMIN,
  ]);
  if (!auth.authorized) return auth.response;

  try {
    const body = await req.json().catch(() => null);
    const parsed = createDepartmentSchema.safeParse(body);
    if (!parsed.success) {
      return apiError('Invalid department payload', 400, formatZodError(parsed.error));
    }

    const data = parsed.data;
    const meta = getRequestMetadata(req);

    const department = await prisma.$transaction(async (tx) => {
      const created = await tx.department.create({
        data: {
          code: data.code,
          name: data.name,
          nameMr: data.nameMr,
          gstin: data.gstin,
          tan: data.tan,
          address: data.address,
          nodalOfficerEmail: data.nodalOfficerEmail,
          kycDocUrl: data.kycDocUrl,
          allocatedBudget: round2(data.allocatedBudget).toFixed(2),
          status: OnboardingStatus.PENDING,
        },
      });

      await recordAuditLog(tx, {
        actorId: auth.user.sub,
        actorEmail: auth.user.email,
        actorRole: auth.user.role,
        action: 'DEPARTMENT_CREATED',
        entityType: 'Department',
        entityId: created.id,
        newState: {
          code: created.code,
          name: created.name,
          allocatedBudget: created.allocatedBudget.toString(),
          status: created.status,
        },
        ...meta,
      });

      return created;
    });

    return apiSuccess({ department }, 201);
  } catch (err: unknown) {
    if (
      typeof err === 'object' &&
      err !== null &&
      'code' in err &&
      (err as { code?: string }).code === 'P2002'
    ) {
      return apiError('Department code already exists', 409);
    }
    return apiError('Failed to create department', 500);
  }
}
