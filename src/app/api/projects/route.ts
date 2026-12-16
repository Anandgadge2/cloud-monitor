import { NextRequest } from 'next/server';
import { OnboardingStatus, Role } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { apiError, apiSuccess, requireAuth } from '@/lib/rbac';
import { createProjectSchema, formatZodError } from '@/lib/validations';
import { calcAvailableBudget, round2 } from '@/lib/finance';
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
    const { searchParams } = new URL(req.url);
    const departmentIdParam = searchParams.get('departmentId');

    const isDeptScoped =
      (auth.user.role === Role.DEPT_NODAL_OFFICER ||
        auth.user.role === Role.DEPT_APPROVING_AUTH) &&
      auth.user.departmentId;

    const where = isDeptScoped
      ? { departmentId: auth.user.departmentId! }
      : departmentIdParam
        ? { departmentId: departmentIdParam }
        : {};

    const projects = await prisma.project.findMany({
      where,
      include: {
        department: {
          select: { id: true, code: true, name: true, nameMr: true },
        },
        _count: {
          select: { requisitions: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const enriched = projects.map((p) => ({
      ...p,
      availableBudget: calcAvailableBudget(
        p.sanctionedBudget.toString(),
        p.utilizedBudget.toString()
      ).toFixed(2),
    }));

    return apiSuccess({ projects: enriched });
  } catch {
    return apiError('Failed to fetch projects', 500);
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, [
    Role.DEPT_NODAL_OFFICER,
    Role.DEPT_APPROVING_AUTH,
    Role.MAHAIT_ADMIN,
  ]);
  if (!auth.authorized) return auth.response;

  try {
    const body = await req.json().catch(() => null);
    const parsed = createProjectSchema.safeParse(body);
    if (!parsed.success) {
      return apiError('Invalid project payload', 400, formatZodError(parsed.error));
    }

    const data = parsed.data;

    if (
      (auth.user.role === Role.DEPT_NODAL_OFFICER ||
        auth.user.role === Role.DEPT_APPROVING_AUTH) &&
      auth.user.departmentId &&
      auth.user.departmentId !== data.departmentId
    ) {
      return apiError('Forbidden: cannot create project for another department', 403);
    }

    const department = await prisma.department.findUnique({
      where: { id: data.departmentId },
    });
    if (!department) {
      return apiError('Department not found', 404);
    }

    const meta = getRequestMetadata(req);

    const project = await prisma.$transaction(async (tx) => {
      const created = await tx.project.create({
        data: {
          code: data.code,
          name: data.name,
          nameMr: data.nameMr,
          description: data.description,
          departmentId: data.departmentId,
          sanctionedBudget: round2(data.sanctionedBudget).toFixed(2),
          utilizedBudget: '0.00',
          status:
            auth.user.role === Role.DEPT_APPROVING_AUTH ||
            auth.user.role === Role.MAHAIT_ADMIN
              ? OnboardingStatus.APPROVED
              : OnboardingStatus.PENDING,
        },
      });

      await recordAuditLog(tx, {
        actorId: auth.user.sub,
        actorEmail: auth.user.email,
        actorRole: auth.user.role,
        action: 'PROJECT_CREATED',
        entityType: 'Project',
        entityId: created.id,
        newState: {
          code: created.code,
          name: created.name,
          departmentId: created.departmentId,
          sanctionedBudget: created.sanctionedBudget.toString(),
          status: created.status,
        },
        ...meta,
      });

      return created;
    });

    return apiSuccess(
      {
        project: {
          ...project,
          availableBudget: calcAvailableBudget(
            project.sanctionedBudget.toString(),
            project.utilizedBudget.toString()
          ).toFixed(2),
        },
      },
      201
    );
  } catch (err: unknown) {
    if (
      typeof err === 'object' &&
      err !== null &&
      'code' in err &&
      (err as { code?: string }).code === 'P2002'
    ) {
      return apiError('Project code already exists', 409);
    }
    return apiError('Failed to create project', 500);
  }
}
