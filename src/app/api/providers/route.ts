import { NextRequest } from 'next/server';
import { OnboardingStatus, Role } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { ALL_ROLES, apiError, apiSuccess, requireAuth } from '@/lib/rbac';
import { createProviderSchema, formatZodError } from '@/lib/validations';
import { getRequestMetadata, recordAuditLog } from '@/lib/audit';

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, ALL_ROLES);
  if (!auth.authorized) return auth.response;

  try {
    const { searchParams } = new URL(req.url);
    const statusParam = searchParams.get('status') as OnboardingStatus | null;

    const where =
      auth.user.role === Role.CSP_PROVIDER && auth.user.cloudProviderId
        ? { id: auth.user.cloudProviderId }
        : statusParam && Object.values(OnboardingStatus).includes(statusParam)
          ? { status: statusParam }
          : {};

    const providers = await prisma.cloudProvider.findMany({
      where,
      include: {
        _count: {
          select: {
            rateCardItems: true,
            workOrders: true,
            invoices: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return apiSuccess({ providers });
  } catch {
    return apiError('Failed to fetch cloud providers', 500);
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, [Role.MAHAIT_ADMIN, Role.CSP_PROVIDER]);
  if (!auth.authorized) return auth.response;

  try {
    const body = await req.json().catch(() => null);
    const parsed = createProviderSchema.safeParse(body);
    if (!parsed.success) {
      return apiError('Invalid provider payload', 400, formatZodError(parsed.error));
    }

    const data = parsed.data;
    const meta = getRequestMetadata(req);

    const provider = await prisma.$transaction(async (tx) => {
      const created = await tx.cloudProvider.create({
        data: {
          code: data.code,
          name: data.name,
          meityEmpanelmentNo: data.meityEmpanelmentNo,
          gstin: data.gstin,
          pan: data.pan,
          contactEmail: data.contactEmail,
          contactPhone: data.contactPhone,
          meityCertUrl: data.meityCertUrl,
          kycDocUrl: data.kycDocUrl,
          status: OnboardingStatus.PENDING,
        },
      });

      if (auth.user.role === Role.CSP_PROVIDER && !auth.user.cloudProviderId) {
        await tx.user.update({
          where: { id: auth.user.sub },
          data: { cloudProviderId: created.id },
        });
      }

      await recordAuditLog(tx, {
        actorId: auth.user.sub,
        actorEmail: auth.user.email,
        actorRole: auth.user.role,
        action: 'CSP_CREATED',
        entityType: 'CloudProvider',
        entityId: created.id,
        newState: {
          code: created.code,
          name: created.name,
          meityEmpanelmentNo: created.meityEmpanelmentNo,
          status: created.status,
        },
        ...meta,
      });

      return created;
    });

    return apiSuccess({ provider }, 201);
  } catch (err: unknown) {
    if (
      typeof err === 'object' &&
      err !== null &&
      'code' in err &&
      (err as { code?: string }).code === 'P2002'
    ) {
      return apiError('Provider code or MeitY empanelment number already exists', 409);
    }
    return apiError('Failed to create cloud provider', 500);
  }
}
