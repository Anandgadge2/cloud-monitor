import { NextRequest } from 'next/server';
import { Role } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { ALL_ROLES, apiError, apiSuccess, requireAuth } from '@/lib/rbac';
import {
  bulkRateCardSchema,
  formatZodError,
  rateCardItemSchema,
} from '@/lib/validations';
import { parseRateCardCsv, ValidatedRateCardItem } from '@/lib/csv';
import { round2 } from '@/lib/finance';
import { getRequestMetadata, recordAuditLog } from '@/lib/audit';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req, ALL_ROLES);
  if (!auth.authorized) return auth.response;

  try {
    const { id } = await context.params;
    const { searchParams } = new URL(req.url);
    const approvedOnly = searchParams.get('approvedOnly') === 'true';

    const provider = await prisma.cloudProvider.findUnique({
      where: { id },
      select: { id: true, code: true, name: true, status: true },
    });
    if (!provider) {
      return apiError('Cloud provider not found', 404);
    }

    const rateCards = await prisma.rateCardItem.findMany({
      where: {
        cloudProviderId: id,
        ...(approvedOnly ? { isApproved: true } : {}),
      },
      orderBy: [{ serviceCategory: 'asc' }, { skuCode: 'asc' }],
    });

    return apiSuccess({ provider, rateCards });
  } catch {
    return apiError('Failed to fetch rate cards', 500);
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req, [Role.CSP_PROVIDER, Role.MAHAIT_ADMIN]);
  if (!auth.authorized) return auth.response;

  try {
    const { id } = await context.params;

    if (
      auth.user.role === Role.CSP_PROVIDER &&
      auth.user.cloudProviderId &&
      auth.user.cloudProviderId !== id
    ) {
      return apiError('Forbidden: cannot upload rate cards for another CSP', 403);
    }

    const provider = await prisma.cloudProvider.findUnique({ where: { id } });
    if (!provider) {
      return apiError('Cloud provider not found', 404);
    }

    const contentType = req.headers.get('content-type') || '';
    let itemsToUpsert: ValidatedRateCardItem[] = [];

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      const file = formData.get('file');
      const csvTextField = formData.get('csv');
      let csvText = '';

      if (file instanceof File) {
        csvText = await file.text();
      } else if (typeof csvTextField === 'string') {
        csvText = csvTextField;
      } else {
        return apiError('CSV file or csv text field is required', 400);
      }

      const parsedCsv = parseRateCardCsv(csvText);
      if (parsedCsv.errors.length > 0 && parsedCsv.items.length === 0) {
        return apiError('CSV validation failed', 400, { errors: parsedCsv.errors });
      }
      if (parsedCsv.errors.length > 0) {
        return apiError('CSV contains invalid rows', 400, { errors: parsedCsv.errors });
      }
      itemsToUpsert = parsedCsv.items;
    } else if (contentType.includes('text/csv')) {
      const csvText = await req.text();
      const parsedCsv = parseRateCardCsv(csvText);
      if (parsedCsv.errors.length > 0) {
        return apiError('CSV validation failed', 400, { errors: parsedCsv.errors });
      }
      itemsToUpsert = parsedCsv.items;
    } else {
      const body = await req.json().catch(() => null);
      if (body && typeof body === 'object' && 'csv' in body && typeof body.csv === 'string') {
        const parsedCsv = parseRateCardCsv(body.csv);
        if (parsedCsv.errors.length > 0) {
          return apiError('CSV validation failed', 400, { errors: parsedCsv.errors });
        }
        itemsToUpsert = parsedCsv.items;
      } else if (body && typeof body === 'object' && 'items' in body) {
        const parsedBulk = bulkRateCardSchema.safeParse(body);
        if (!parsedBulk.success) {
          return apiError('Invalid rate card items', 400, formatZodError(parsedBulk.error));
        }
        itemsToUpsert = parsedBulk.data.items;
      } else {
        const parsedSingle = rateCardItemSchema.safeParse(body);
        if (!parsedSingle.success) {
          return apiError('Invalid rate card item', 400, formatZodError(parsedSingle.error));
        }
        itemsToUpsert = [parsedSingle.data];
      }
    }

    if (itemsToUpsert.length === 0) {
      return apiError('No valid rate card items found', 400);
    }

    const meta = getRequestMetadata(req);

    const savedItems = await prisma.$transaction(async (tx) => {
      const results = [];
      for (const item of itemsToUpsert) {
        const upserted = await tx.rateCardItem.upsert({
          where: {
            cloudProviderId_skuCode: {
              cloudProviderId: id,
              skuCode: item.skuCode,
            },
          },
          update: {
            serviceCategory: item.serviceCategory,
            serviceName: item.serviceName,
            unit: item.unit,
            unitRate: round2(item.unitRate).toFixed(2),
            currency: item.currency,
            gstPercent: round2(item.gstPercent).toFixed(2),
            isApproved: false,
            effectiveFrom: item.effectiveFrom ? new Date(item.effectiveFrom) : new Date(),
            effectiveTo: item.effectiveTo ? new Date(item.effectiveTo) : null,
          },
          create: {
            cloudProviderId: id,
            skuCode: item.skuCode,
            serviceCategory: item.serviceCategory,
            serviceName: item.serviceName,
            unit: item.unit,
            unitRate: round2(item.unitRate).toFixed(2),
            currency: item.currency,
            gstPercent: round2(item.gstPercent).toFixed(2),
            isApproved: false,
            effectiveFrom: item.effectiveFrom ? new Date(item.effectiveFrom) : new Date(),
            effectiveTo: item.effectiveTo ? new Date(item.effectiveTo) : null,
          },
        });
        results.push(upserted);
      }

      await recordAuditLog(tx, {
        actorId: auth.user.sub,
        actorEmail: auth.user.email,
        actorRole: auth.user.role,
        action: 'RATE_CARDS_UPLOADED',
        entityType: 'CloudProvider',
        entityId: id,
        newState: {
          count: results.length,
          skuCodes: results.map((r) => r.skuCode),
        },
        ...meta,
      });

      return results;
    });

    return apiSuccess({ rateCards: savedItems, count: savedItems.length }, 201);
  } catch {
    return apiError('Failed to save rate card items', 500);
  }
}
