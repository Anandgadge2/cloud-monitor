import { endpoint, check } from '../lib/workflow';
import { ownsFiles } from '../lib/workflow';
import { listWindow } from '../lib/pagination';
import { Router } from 'express';
import multer from 'multer';
import { OnboardingStatus, Role } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { ALL_ROLES, apiError, apiSuccess } from '../lib/rbac';
import {
  bulkRateCardSchema,
  createProviderSchema,
  formatZodError,
  onboardProviderSchema,
  rateCardItemSchema,
  updateProviderSchema,
  updateRateCardItemSchema,
  verifyOnboardingSchema,
  verifyRateCardItemSchema,
} from '../lib/validations';
import { parseRateCardCsv, ValidatedRateCardItem } from '../lib/csv';
import { round2 } from '../lib/finance';
import { getRequestMetadata, recordAuditLog } from '../lib/audit';
import { hashPassword } from '../lib/auth';
import { MAX_UPLOAD_SIZE_BYTES } from '../lib/cloudinary';
import { requireAuth, requireRole } from '../middleware/auth';

const router = Router();

const csvUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_SIZE_BYTES },
});

router.get('/', requireAuth, requireRole(ALL_ROLES), async (req, res) => {
  try {
    const user = req.user!;
    const statusParam = req.query.status as OnboardingStatus | undefined;

    const where =
      user.role === Role.CSP_PROVIDER && user.cloudProviderId
        ? { id: user.cloudProviderId }
        : statusParam && Object.values(OnboardingStatus).includes(statusParam)
          ? { status: statusParam }
          : {};

    // Page table rows, but keep form choices complete and lightweight.
    if (
      req.query.page !== undefined ||
      req.query.limit !== undefined ||
      req.query.view === 'options'
    ) {
      const { match, window, result } = listWindow(req);
      const status = req.query.status as OnboardingStatus;
      const rows = await prisma.cloudProvider.findMany({
        where: {
          ...where,
          ...(Object.values(OnboardingStatus).includes(status)
            ? { status }
            : {}),
          ...(match
            ? {
                OR: [
                  { code: match },
                  { name: match },
                  { meityEmpanelmentNo: match },
                ],
              }
            : {}),
        },
        select: {
          id: true,
          code: true,
          name: true,
          status: true,
          updatedAt: true,
          platform: true,
          agreementExpiry: true,
          ...((user.role === Role.MAHAIT_REVIEWER ||
            user.role === Role.MAHAIT_ADMIN ||
            (user.role === Role.CSP_PROVIDER && !!user.cloudProviderId)) &&
          req.query.view !== 'options'
            ? {
                bankEvidence: true,
                agreement: true,
                securityCertificate: true,
                residencyDeclaration: true,
                meityCertUrl: true,
                kycDocUrl: true,
                pan: true,
                gstin: true,
                contactPhone: true,
              }
            : { contactPhone: true }),
          meityEmpanelmentNo: true,
          contactEmail: true,
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        ...window,
      });
      apiSuccess(res, result('providers', rows));
      return;
    }

    const providers = await prisma.cloudProvider.findMany({
      where,
      select: {
        id: true,
        name: true,
        code: true,
        status: true,
        meityEmpanelmentNo: true,
        contactEmail: true,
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

    apiSuccess(res, { providers });
  } catch {
    apiError(res, 'Failed to fetch cloud providers', 500);
  }
});

router.post(
  '/',
  requireAuth,
  requireRole([Role.MAHAIT_ADMIN]),
  async (req, res) => {
    try {
      const user = req.user!;
      const parsed = createProviderSchema.safeParse(req.body);
      if (!parsed.success) {
        apiError(
          res,
          'Invalid provider payload',
          400,
          formatZodError(parsed.error)
        );
        return;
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

        if (user.role === Role.CSP_PROVIDER && !user.cloudProviderId) {
          await tx.user.update({
            where: { id: user.sub },
            data: { cloudProviderId: created.id },
          });
        }

        await recordAuditLog(tx, {
          actorId: user.sub,
          actorEmail: user.email,
          actorRole: user.role,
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

      apiSuccess(res, { provider }, 201);
    } catch (err: unknown) {
      if (
        typeof err === 'object' &&
        err !== null &&
        'code' in err &&
        (err as { code?: string }).code === 'P2002'
      ) {
        apiError(
          res,
          'Provider code or MeitY empanelment number already exists',
          409
        );
        return;
      }
      apiError(res, 'Failed to create cloud provider', 500);
    }
  }
);

router.post(
  '/onboard',
  requireAuth,
  requireRole([Role.CSP_PROVIDER, Role.MAHAIT_ADMIN]),
  async (req, res) => {
    try {
      const user = req.user!;
      const parsed = onboardProviderSchema.safeParse(req.body);
      if (!parsed.success) {
        apiError(
          res,
          'Invalid CSP onboarding payload',
          400,
          formatZodError(parsed.error)
        );
        return;
      }

      const data = parsed.data;
      const meta = getRequestMetadata(req);
      const cspEmail = data.contactEmail.trim().toLowerCase();

      if (data.contactPassword && user.role === Role.MAHAIT_ADMIN) {
        const existingUser = await prisma.user.findUnique({
          where: { email: cspEmail },
          select: { id: true },
        });
        if (existingUser) {
          apiError(
            res,
            'An account with this CSP contact email already exists',
            409
          );
          return;
        }
      }

      const passwordHash =
        data.contactPassword && user.role === Role.MAHAIT_ADMIN
          ? await hashPassword(data.contactPassword)
          : null;

      if (
        !data.pan ||
        !data.gstin ||
        !data.meityCertUrl ||
        !(await ownsFiles(user, [
          data.meityCertUrl,
          data.kycDocUrl,
          data.agreement,
          data.securityCertificate,
          data.bankEvidence,
          data.residencyDeclaration,
        ]))
      ) {
        apiError(
          res,
          'PAN, GSTIN and six separate uploaded documents required',
          400
        );
        return;
      }
      const evidence = {
        platform: data.platform,
        bankEvidence: data.bankEvidence,
        agreement: data.agreement,
        agreementExpiry: data.agreementExpiry,
        securityCertificate: data.securityCertificate,
        residencyDeclaration: data.residencyDeclaration,
      };
      const result = await prisma.$transaction(async (tx) => {
        if (user.cloudProviderId) {
          const existing = await tx.cloudProvider.findUnique({
            where: { id: user.cloudProviderId },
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
                ...evidence,
                status: OnboardingStatus.UNDER_REVIEW,
              },
            });

            await recordAuditLog(tx, {
              actorId: user.sub,
              actorEmail: user.email,
              actorRole: user.role,
              action: 'CSP_ONBOARDING_UPDATED',
              entityType: 'CloudProvider',
              entityId: updated.id,
              previousState: {
                status: existing.status,
                meityCertUrl: existing.meityCertUrl,
              },
              newState: {
                status: updated.status,
                meityCertUrl: updated.meityCertUrl,
              },
              ...meta,
            });

            return { provider: updated, isNew: false };
          }
        }

        const generatedCode =
          data.code ||
          `CSP-${data.name
            .replace(/[^a-zA-Z0-9]/g, '')
            .toUpperCase()
            .slice(0, 6)}-${Date.now().toString().slice(-4)}`;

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
            ...evidence,
            status: OnboardingStatus.UNDER_REVIEW,
          },
        });

        if (user.role === Role.CSP_PROVIDER) {
          await tx.user.update({
            where: { id: user.sub },
            data: { cloudProviderId: created.id },
          });
        }

        if (passwordHash) {
          const cspUser = await tx.user.create({
            data: {
              email: cspEmail,
              name: `${created.name} Admin`.slice(0, 120),
              passwordHash,
              role: Role.CSP_PROVIDER,
              cloudProviderId: created.id,
              isActive: true,
            },
            select: { id: true, email: true, role: true },
          });

          await recordAuditLog(tx, {
            actorId: user.sub,
            actorEmail: user.email,
            actorRole: user.role,
            action: 'USER_CREATED',
            entityType: 'User',
            entityId: cspUser.id,
            newState: {
              email: cspUser.email,
              role: cspUser.role,
              cloudProviderId: created.id,
              source: 'CSP_ONBOARDING',
            },
            ...meta,
          });
        }

        await recordAuditLog(tx, {
          actorId: user.sub,
          actorEmail: user.email,
          actorRole: user.role,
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

      apiSuccess(res, { provider: result.provider }, result.isNew ? 201 : 200);
    } catch (err: unknown) {
      if (
        typeof err === 'object' &&
        err !== null &&
        'code' in err &&
        (err as { code?: string }).code === 'P2002'
      ) {
        apiError(
          res,
          'Provider code or MeitY empanelment number already exists',
          409
        );
        return;
      }
      apiError(res, 'Failed to onboard cloud provider', 500);
    }
  }
);

router.patch(
  '/:id',
  requireAuth,
  requireRole([Role.CSP_PROVIDER, Role.MAHAIT_ADMIN]),
  async (req, res) => {
    try {
      const user = req.user!;
      const id = String(req.params.id);
      const existing = await prisma.cloudProvider.findUnique({ where: { id } });
      if (!existing) {
        apiError(res, 'Cloud provider not found', 404);
        return;
      }
      if (user.role === Role.CSP_PROVIDER && user.cloudProviderId !== existing.id) {
        apiError(res, 'Forbidden: you can only edit your own provider profile', 403);
        return;
      }

      const parsed = updateProviderSchema.safeParse(req.body);
      if (!parsed.success) {
        apiError(
          res,
          'Invalid cloud provider update payload',
          400,
          formatZodError(parsed.error)
        );
        return;
      }

      const data = parsed.data;
      const nextCode = data.code ?? existing.code;
      const nextName = data.name ?? existing.name;
      const nextPlatform =
        data.platform !== undefined ? data.platform : existing.platform;
      const nextMeity = data.meityEmpanelmentNo ?? existing.meityEmpanelmentNo;
      const nextGstin =
        data.gstin !== undefined ? data.gstin : existing.gstin;
      const nextPan = data.pan !== undefined ? data.pan : existing.pan;
      const nextEmail = data.contactEmail ?? existing.contactEmail;
      const nextPhone =
        data.contactPhone !== undefined
          ? data.contactPhone
          : existing.contactPhone;
      const nextExpiry = data.agreementExpiry ?? existing.agreementExpiry;

      if (nextGstin && nextPan && nextGstin.slice(2, 12) !== nextPan) {
        apiError(
          res,
          `GSTIN PAN segment (${nextGstin.slice(2, 12)}) must match the PAN (${nextPan})`,
          400,
          { gstin: ['GSTIN PAN segment must match the entered PAN'] }
        );
        return;
      }

      const docKeys = [
        'meityCertUrl',
        'kycDocUrl',
        'agreement',
        'bankEvidence',
        'securityCertificate',
        'residencyDeclaration',
      ] as const;

      const changedDocs: string[] = [];
      const docUpdates: Partial<Record<(typeof docKeys)[number], string | null>> = {};
      for (const k of docKeys) {
        const val = data[k];
        if (val && val !== existing[k]) {
          changedDocs.push(val);
          docUpdates[k] = val;
        }
      }
      if (changedDocs.length > 0 && !(await ownsFiles(user, changedDocs))) {
        apiError(res, 'One or more uploaded documents could not be verified', 400);
        return;
      }

      const updated = await prisma.$transaction(async (tx) => {
        const saved = await tx.cloudProvider.update({
          where: { id: existing.id },
          data: {
            code: nextCode,
            name: nextName,
            platform: nextPlatform,
            meityEmpanelmentNo: nextMeity,
            gstin: nextGstin,
            pan: nextPan,
            contactEmail: nextEmail,
            contactPhone: nextPhone,
            agreementExpiry: nextExpiry,
            ...docUpdates,
          },
        });

        await recordAuditLog(tx, {
          actorId: user.sub,
          actorEmail: user.email,
          actorRole: user.role,
          action: 'CSP_UPDATED',
          entityType: 'CloudProvider',
          entityId: saved.id,
          previousState: {
            code: existing.code,
            name: existing.name,
            platform: existing.platform,
            contactEmail: existing.contactEmail,
            contactPhone: existing.contactPhone,
            gstin: existing.gstin,
            pan: existing.pan,
          },
          newState: {
            code: saved.code,
            name: saved.name,
            platform: saved.platform,
            contactEmail: saved.contactEmail,
            contactPhone: saved.contactPhone,
            gstin: saved.gstin,
            pan: saved.pan,
            updatedDocs: Object.keys(docUpdates),
          },
          ...getRequestMetadata(req),
        });

        return saved;
      });

      apiSuccess(res, { provider: updated });
    } catch (err: unknown) {
      if (
        typeof err === 'object' &&
        err !== null &&
        'code' in err &&
        (err as { code?: string }).code === 'P2002'
      ) {
        apiError(
          res,
          'Provider code or MeitY empanelment number already exists',
          409
        );
        return;
      }
      apiError(res, 'Failed to update cloud provider details', 500);
    }
  }
);

router.patch(
  '/:id/verify',
  requireAuth,
  requireRole([Role.MAHAIT_REVIEWER, Role.MAHAIT_ADMIN]),
  async (req, res) => {
    try {
      const user = req.user!;
      const id = String(req.params.id);
      const parsed = verifyOnboardingSchema.safeParse(req.body);
      if (!parsed.success) {
        apiError(
          res,
          'Invalid verification payload',
          400,
          formatZodError(parsed.error)
        );
        return;
      }

      const existing = await prisma.cloudProvider.findUnique({ where: { id } });
      if (!existing) {
        apiError(res, 'Cloud provider not found', 404);
        return;
      }

      if (existing.updatedAt.toISOString() !== parsed.data.reviewedAt) {
        apiError(res, 'Record changed. Refresh and review again.', 409);
        return;
      }
      if (parsed.data.status === 'APPROVED') {
        const latest = await prisma.auditLog.findFirst({
          where: {
            entityType: 'CloudProvider',
            entityId: id,
            action: {
              in: ['CSP_ONBOARDED', 'CSP_ONBOARDING_UPDATED', 'CSP_CREATED'],
            },
          },
          orderBy: { createdAt: 'desc' },
          select: { actorId: true },
        });
        if (user.role !== Role.MAHAIT_ADMIN && latest?.actorId === user.sub) {
          apiError(res, 'Another officer must approve your submission.', 403);
          return;
        }
      }
      const meta = getRequestMetadata(req);

      const updated = await prisma.$transaction(async (tx) => {
        if (
          parsed.data.status === 'APPROVED' &&
          (!existing.bankEvidence ||
            !existing.kycDocUrl ||
            !existing.meityCertUrl ||
            !existing.agreement ||
            !existing.agreementExpiry ||
            existing.agreementExpiry < new Date() ||
            !existing.securityCertificate ||
            !existing.residencyDeclaration ||
            !existing.pan ||
            !existing.gstin)
        )
          throw new Error('Incomplete KYC');
        const provider = await tx.cloudProvider.update({
          where: { id, updatedAt: existing.updatedAt },
          data: { status: parsed.data.status },
        });

        await recordAuditLog(tx, {
          actorId: user.sub,
          actorEmail: user.email,
          actorRole: user.role,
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

      apiSuccess(res, { provider: updated });
    } catch (error) {
      if ((error as { code?: string }).code === 'P2025') {
        apiError(res, 'Record changed. Refresh and review again.', 409);
        return;
      }
      if (error instanceof Error && error.message === 'Incomplete KYC') {
        apiError(res, 'Missing or expired provider evidence', 409);
        return;
      }
      apiError(res, 'Failed to verify cloud provider', 500);
    }
  }
);

router.get(
  '/:id/rate-cards',
  requireAuth,
  requireRole(ALL_ROLES),
  async (req, res) => {
    try {
      const id = String(req.params.id);
      if (
        req.user!.role === 'CSP_PROVIDER' &&
        req.user!.cloudProviderId !== id
      ) {
        apiError(res, 'Forbidden', 403);
        return;
      }
      const approvedOnly =
        req.query.approvedOnly === 'true' || req.user!.role.startsWith('DEPT_');

      const provider = await prisma.cloudProvider.findUnique({
        where: { id },
        select: { id: true, code: true, name: true, status: true },
      });
      if (!provider) {
        apiError(res, 'Cloud provider not found', 404);
        return;
      }

      const { window, result } = listWindow(req);
      const rateCards = await prisma.rateCardItem.findMany({
        ...window,
        where: {
          cloudProviderId: id,
          ...(approvedOnly
            ? {
                isApproved: true,
                currency: 'INR',
                gstPercent: 18,
                effectiveFrom: { lte: new Date() },
                OR: [
                  { effectiveTo: null },
                  { effectiveTo: { gte: new Date() } },
                ],
              }
            : {}),
        },
        orderBy: [{ serviceCategory: 'asc' }, { skuCode: 'asc' }],
      });

      apiSuccess(res, { provider, ...result('rateCards', rateCards) });
    } catch {
      apiError(res, 'Failed to fetch rate cards', 500);
    }
  }
);

router.post(
  '/:id/rate-cards',
  requireAuth,
  requireRole([Role.CSP_PROVIDER, Role.MAHAIT_ADMIN]),
  csvUpload.single('file'),
  async (req, res) => {
    try {
      const user = req.user!;
      const id = String(req.params.id);

      if (
        user.role === Role.CSP_PROVIDER &&
        user.cloudProviderId &&
        user.cloudProviderId !== id
      ) {
        apiError(
          res,
          'Forbidden: cannot upload rate cards for another CSP',
          403
        );
        return;
      }

      const provider = await prisma.cloudProvider.findUnique({ where: { id } });
      if (!provider) {
        apiError(res, 'Cloud provider not found', 404);
        return;
      }

      const contentType = req.headers['content-type'] || '';
      let itemsToUpsert: ValidatedRateCardItem[] = [];

      if (req.file) {
        const csvText = req.file.buffer.toString('utf-8');
        const parsedCsv = parseRateCardCsv(csvText);
        if (parsedCsv.errors.length > 0) {
          apiError(res, 'CSV validation failed', 400, {
            errors: parsedCsv.errors,
          });
          return;
        }
        itemsToUpsert = parsedCsv.items;
      } else if (contentType.includes('multipart/form-data')) {
        const csvTextField =
          typeof req.body?.csv === 'string' ? req.body.csv : '';
        if (!csvTextField) {
          apiError(res, 'CSV file or csv text field is required', 400);
          return;
        }
        const parsedCsv = parseRateCardCsv(csvTextField);
        if (parsedCsv.errors.length > 0) {
          apiError(res, 'CSV validation failed', 400, {
            errors: parsedCsv.errors,
          });
          return;
        }
        itemsToUpsert = parsedCsv.items;
      } else if (contentType.includes('text/csv')) {
        const csvText = typeof req.body === 'string' ? req.body : '';
        const parsedCsv = parseRateCardCsv(csvText);
        if (parsedCsv.errors.length > 0) {
          apiError(res, 'CSV validation failed', 400, {
            errors: parsedCsv.errors,
          });
          return;
        }
        itemsToUpsert = parsedCsv.items;
      } else {
        const body = req.body;
        if (
          body &&
          typeof body === 'object' &&
          'csv' in body &&
          typeof body.csv === 'string'
        ) {
          const parsedCsv = parseRateCardCsv(body.csv);
          if (parsedCsv.errors.length > 0) {
            apiError(res, 'CSV validation failed', 400, {
              errors: parsedCsv.errors,
            });
            return;
          }
          itemsToUpsert = parsedCsv.items;
        } else if (body && typeof body === 'object' && 'items' in body) {
          const parsedBulk = bulkRateCardSchema.safeParse(body);
          if (!parsedBulk.success) {
            apiError(
              res,
              'Invalid rate card items',
              400,
              formatZodError(parsedBulk.error)
            );
            return;
          }
          itemsToUpsert = parsedBulk.data.items;
        } else {
          const parsedSingle = rateCardItemSchema.safeParse(body);
          if (!parsedSingle.success) {
            apiError(
              res,
              'Invalid rate card item',
              400,
              formatZodError(parsedSingle.error)
            );
            return;
          }
          itemsToUpsert = [parsedSingle.data];
        }
      }

      if (itemsToUpsert.length === 0) {
        apiError(res, 'No valid rate card items found', 400);
        return;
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
              effectiveFrom: item.effectiveFrom
                ? new Date(item.effectiveFrom)
                : new Date(),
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
              effectiveFrom: item.effectiveFrom
                ? new Date(item.effectiveFrom)
                : new Date(),
              effectiveTo: item.effectiveTo ? new Date(item.effectiveTo) : null,
            },
          });
          results.push(upserted);
        }

        await recordAuditLog(tx, {
          actorId: user.sub,
          actorEmail: user.email,
          actorRole: user.role,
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

      apiSuccess(res, { rateCards: savedItems, count: savedItems.length }, 201);
    } catch {
      apiError(res, 'Failed to save rate card items', 500);
    }
  }
);

router.patch(
  '/:id/rate-cards/:itemId',
  requireAuth,
  requireRole([Role.CSP_PROVIDER, Role.MAHAIT_ADMIN]),
  async (req, res) => {
    try {
      const user = req.user!;
      const id = String(req.params.id);
      const itemId = String(req.params.itemId);

      if (
        user.role === Role.CSP_PROVIDER &&
        user.cloudProviderId &&
        user.cloudProviderId !== id
      ) {
        apiError(
          res,
          'Forbidden: cannot edit rate cards for another CSP',
          403
        );
        return;
      }

      const parsed = updateRateCardItemSchema.safeParse(req.body);
      if (!parsed.success) {
        apiError(
          res,
          'Invalid rate card update payload',
          400,
          formatZodError(parsed.error)
        );
        return;
      }

      const existing = await prisma.rateCardItem.findFirst({
        where: { id: itemId, cloudProviderId: id },
      });
      if (!existing) {
        apiError(res, 'Rate card item not found for this provider', 404);
        return;
      }

      const data = parsed.data;
      const nextFrom = data.effectiveFrom
        ? new Date(data.effectiveFrom)
        : existing.effectiveFrom;
      const nextTo =
        data.effectiveTo === null
          ? null
          : data.effectiveTo !== undefined
            ? new Date(data.effectiveTo)
            : existing.effectiveTo;

      if (nextTo && nextTo < nextFrom) {
        apiError(res, 'Effective To date must be after Effective From date', 400);
        return;
      }

      const meta = getRequestMetadata(req);

      const updated = await prisma.$transaction(async (tx) => {
        const saved = await tx.rateCardItem.update({
          where: { id: existing.id },
          data: {
            ...(data.skuCode !== undefined ? { skuCode: data.skuCode } : {}),
            ...(data.serviceCategory !== undefined
              ? { serviceCategory: data.serviceCategory }
              : {}),
            ...(data.serviceName !== undefined
              ? { serviceName: data.serviceName }
              : {}),
            ...(data.unit !== undefined ? { unit: data.unit } : {}),
            ...(data.unitRate !== undefined
              ? { unitRate: round2(data.unitRate).toFixed(2) }
              : {}),
            ...(data.currency !== undefined
              ? { currency: data.currency.toUpperCase() }
              : {}),
            ...(data.gstPercent !== undefined
              ? { gstPercent: round2(data.gstPercent).toFixed(2) }
              : {}),
            effectiveFrom: nextFrom,
            effectiveTo: nextTo,
            isApproved: false,
          },
        });

        await recordAuditLog(tx, {
          actorId: user.sub,
          actorEmail: user.email,
          actorRole: user.role,
          action: 'RATE_CARD_UPDATED',
          entityType: 'CloudProvider',
          entityId: id,
          previousState: {
            itemId: existing.id,
            skuCode: existing.skuCode,
            serviceCategory: existing.serviceCategory,
            serviceName: existing.serviceName,
            unit: existing.unit,
            unitRate: existing.unitRate.toString(),
            currency: existing.currency,
            gstPercent: existing.gstPercent.toString(),
            isApproved: existing.isApproved,
          },
          newState: {
            itemId: saved.id,
            skuCode: saved.skuCode,
            skuCodes: [saved.skuCode],
            serviceCategory: saved.serviceCategory,
            serviceName: saved.serviceName,
            unit: saved.unit,
            unitRate: saved.unitRate.toString(),
            currency: saved.currency,
            gstPercent: saved.gstPercent.toString(),
            isApproved: saved.isApproved,
          },
          ...meta,
        });

        return saved;
      });

      apiSuccess(res, { rateCardItem: updated });
    } catch (err: unknown) {
      if ((err as { code?: string }).code === 'P2025') {
        apiError(res, 'Record changed. Refresh and review again.', 409);
        return;
      }
      if (
        typeof err === 'object' &&
        err !== null &&
        'code' in err &&
        (err as { code?: string }).code === 'P2002'
      ) {
        apiError(res, 'SKU code already exists for this provider', 409);
        return;
      }
      apiError(res, 'Failed to update rate card item', 500);
    }
  }
);

router.patch(
  '/:id/rate-cards/:itemId/verify',
  requireAuth,
  requireRole([Role.MAHAIT_REVIEWER, Role.MAHAIT_ADMIN]),
  async (req, res) => {
    try {
      const user = req.user!;
      const id = String(req.params.id);
      const itemId = String(req.params.itemId);
      const parsed = verifyRateCardItemSchema.safeParse(req.body);
      if (!parsed.success) {
        apiError(
          res,
          'Invalid rate card verification payload',
          400,
          formatZodError(parsed.error)
        );
        return;
      }

      const existing = await prisma.rateCardItem.findFirst({
        where: { id: itemId, cloudProviderId: id },
      });
      if (!existing) {
        apiError(res, 'Rate card item not found for this provider', 404);
        return;
      }

      if (existing.updatedAt.toISOString() !== parsed.data.reviewedAt) {
        apiError(res, 'Rate changed. Refresh and review again.', 409);
        return;
      }
      if (
        parsed.data.isApproved &&
        (existing.currency !== 'INR' ||
          !existing.gstPercent.equals(18) ||
          (existing.effectiveTo && existing.effectiveTo <= new Date()))
      ) {
        apiError(
          res,
          'This rate has expired or uses an unsupported currency or tax rate.',
          409
        );
        return;
      }
      const meta = getRequestMetadata(req);
      const updated = await prisma.$transaction(async (tx) => {
        if (parsed.data.isApproved) {
          const author = await tx.auditLog.findFirst({
            where: {
              entityId: id,
              entityType: 'CloudProvider',
              action: { in: ['RATE_CARDS_UPLOADED', 'RATE_CARD_UPDATED'] },
              newState: {
                path: ['skuCodes'],
                array_contains: [existing.skuCode],
              },
            },
            orderBy: { createdAt: 'desc' },
            select: { actorId: true },
          });
          if (user.role !== Role.MAHAIT_ADMIN && author?.actorId === user.sub)
            throw new Error('Another officer must approve your rate card.');
        }
        const item = await tx.rateCardItem.update({
          where: { id: itemId, updatedAt: new Date(parsed.data.reviewedAt) },
          data: { isApproved: parsed.data.isApproved },
        });

        await recordAuditLog(tx, {
          actorId: user.sub,
          actorEmail: user.email,
          actorRole: user.role,
          action: parsed.data.isApproved
            ? 'RATE_CARD_APPROVED'
            : 'RATE_CARD_REVOKED',
          entityType: 'RateCardItem',
          entityId: itemId,
          previousState: {
            isApproved: existing.isApproved,
            skuCode: existing.skuCode,
          },
          newState: { isApproved: item.isApproved, skuCode: item.skuCode },
          ...meta,
        });

        return item;
      });

      apiSuccess(res, { rateCardItem: updated });
    } catch (err) {
      if ((err as { code?: string }).code === 'P2025') {
        apiError(res, 'Record changed. Refresh and review again.', 409);
        return;
      }
      if (err instanceof Error && err.message.startsWith('Another officer')) {
        apiError(res, err.message, 403);
        return;
      }
      apiError(res, 'Failed to verify rate card item', 500);
    }
  }
);

router.get(
  '/:id/history',
  requireAuth,
  requireRole([
    Role.MAHAIT_REVIEWER,
    Role.MAHAIT_ADMIN,
    Role.AUDITOR,
    Role.CSP_PROVIDER,
  ]),
  endpoint(async (req, res) => {
    const id = String(req.params.id),
      sku = String(req.query.sku);
    check(
      req.user!.role !== 'CSP_PROVIDER' || req.user!.cloudProviderId === id,
      'Forbidden',
      403
    );
    const rows =
      await prisma.$queryRaw`SELECT "savedAt",snapshot->>'unitRate' AS rate, snapshot->>'isApproved' AS approved FROM "RateHistory" WHERE "providerId"=${id} AND sku=${sku} ORDER BY id DESC LIMIT 25`;
    apiSuccess(res, { rows });
  })
);
export default router;
