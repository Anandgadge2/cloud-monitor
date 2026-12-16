import { NextRequest } from 'next/server';
import { Role } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { apiError, apiSuccess, requireAuth } from '@/lib/rbac';
import { formatZodError, verifyRateCardItemSchema } from '@/lib/validations';
import { getRequestMetadata, recordAuditLog } from '@/lib/audit';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string; itemId: string }> }
) {
  const auth = await requireAuth(req, [Role.MAHAIT_REVIEWER, Role.MAHAIT_ADMIN]);
  if (!auth.authorized) return auth.response;

  try {
    const { id, itemId } = await context.params;
    const body = await req.json().catch(() => null);
    const parsed = verifyRateCardItemSchema.safeParse(body);
    if (!parsed.success) {
      return apiError('Invalid rate card verification payload', 400, formatZodError(parsed.error));
    }

    const existing = await prisma.rateCardItem.findFirst({
      where: { id: itemId, cloudProviderId: id },
    });
    if (!existing) {
      return apiError('Rate card item not found for this provider', 404);
    }

    const meta = getRequestMetadata(req);

    const updated = await prisma.$transaction(async (tx) => {
      const item = await tx.rateCardItem.update({
        where: { id: itemId },
        data: { isApproved: parsed.data.isApproved },
      });

      await recordAuditLog(tx, {
        actorId: auth.user.sub,
        actorEmail: auth.user.email,
        actorRole: auth.user.role,
        action: parsed.data.isApproved ? 'RATE_CARD_APPROVED' : 'RATE_CARD_REVOKED',
        entityType: 'RateCardItem',
        entityId: itemId,
        previousState: { isApproved: existing.isApproved, skuCode: existing.skuCode },
        newState: { isApproved: item.isApproved, skuCode: item.skuCode },
        ...meta,
      });

      return item;
    });

    return apiSuccess({ rateCardItem: updated });
  } catch {
    return apiError('Failed to verify rate card item', 500);
  }
}
