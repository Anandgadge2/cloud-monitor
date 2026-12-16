import { NextRequest } from 'next/server';
import { OnboardingStatus, Role } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { apiError, apiSuccess, requireAuth } from '@/lib/rbac';
import { formatZodError, onboardProviderSchema } from '@/lib/validations';
import { getRequestMetadata, recordAuditLog } from '@/lib/audit';

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, [Role.CSP_PROVIDER, Role.MAHAIT_ADMIN]);
  if (!auth.authorized) return auth.response;

  try {
    const body = await req.json().catch(() => null);
    const parsed = onboardProviderSchema.safeParse(body);
    if (!parsed.success) {
      return apiError('Invalid CSP onboarding payload', 400, formatZodError(parsed.error));
    }

    const data = parsed.data;
    const meta = getRequestMetadata(req);

    const result = await prisma.$transaction(async (tx) => {
      if (auth.user.cloudProviderId) {
        const existing = await tx.cloudProvider.findUnique({
          where: { id: auth.user.cloudProviderId },
        });
        if (existing) {
          const updated = await tx.cloudProvider.update({
            where: { id: existing.id },
            data: {
              name: data.name,
              meityEmpanelmentNo: data.meityEmpanelmentNo,
              gstin: data.gstin ?? existing.gstin,
              pan: data.pan ?? existing.pan,
              contactEmail: data.contactEmail,
              contactPhone: data.contactPhone ?? existing.contactPhone,
              meityCertUrl: data.meityCertUrl ?? existing.meityCertUrl,
              kycDocUrl: data.kycDocUrl ?? existing.kycDocUrl,
              status:
                existing.status === OnboardingStatus.APPROVED
                  ? OnboardingStatus.APPROVED
                  : OnboardingStatus.UNDER_REVIEW,
            },
          });

          await recordAuditLog(tx, {
            actorId: auth.user.sub,
            actorEmail: auth.user.email,
            actorRole: auth.user.role,
            action: 'CSP_ONBOARDING_UPDATED',
            entityType: 'CloudProvider',
            entityId: updated.id,
            previousState: { status: existing.status, meityCertUrl: existing.meityCertUrl },
            newState: { status: updated.status, meityCertUrl: updated.meityCertUrl },
            ...meta,
          });

          return { provider: updated, isNew: false };
        }
      }

      const generatedCode =
        data.code ||
        `CSP-${data.name.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6)}-${Date.now().toString().slice(-4)}`;

      const created = await tx.cloudProvider.create({
        data: {
          code: generatedCode,
          name: data.name,
          meityEmpanelmentNo: data.meityEmpanelmentNo,
          gstin: data.gstin,
          pan: data.pan,
          contactEmail: data.contactEmail,
          contactPhone: data.contactPhone,
          meityCertUrl: data.meityCertUrl,
          kycDocUrl: data.kycDocUrl,
          status: OnboardingStatus.UNDER_REVIEW,
        },
      });

      await tx.user.update({
        where: { id: auth.user.sub },
        data: { cloudProviderId: created.id },
      });

      await recordAuditLog(tx, {
        actorId: auth.user.sub,
        actorEmail: auth.user.email,
        actorRole: auth.user.role,
        action: 'CSP_ONBOARDED',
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

      return { provider: created, isNew: true };
    });

    return apiSuccess(
      { provider: result.provider },
      result.isNew ? 201 : 200
    );
  } catch (err: unknown) {
    if (
      typeof err === 'object' &&
      err !== null &&
      'code' in err &&
      (err as { code?: string }).code === 'P2002'
    ) {
      return apiError('Provider code or MeitY empanelment number already exists', 409);
    }
    return apiError('Failed to onboard cloud provider', 500);
  }
}
