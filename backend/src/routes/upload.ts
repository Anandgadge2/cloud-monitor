import { scanDocument } from '../lib/scanner';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { randomUUID } from 'node:crypto';
import multer from 'multer';
import { prisma } from '../lib/prisma';
import { apiSuccess } from '../lib/rbac';
import { requireAuth, hasPermission, requireAnyPermission } from '../middleware/auth';
import {
  uploadContext,
  audit,
  scope,
  endpoint,
  check,
  serial,
} from '../lib/workflow';
const router = Router();
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uploadLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'Too many document uploads. Please wait a minute and retry.',
  },
});
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
});
router.post(
  '/',
  uploadLimiter,
  requireAuth,
  requireAnyPermission('departments:create', 'providers:create', 'providers:manage', 'quotations:submit', 'invoices:submit', 'requisitions:create'),
  upload.single('file'),
  endpoint(async (req, res) => {
    const file = req.file;
    check(file, 'File required', 400);
    const magic = file.buffer.subarray(0, 8).toString('hex');
    const mime = magic.startsWith('255044462d')
      ? 'application/pdf'
      : magic.startsWith('ffd8ff')
        ? 'image/jpeg'
        : magic === '89504e470d0a1a0a'
          ? 'image/png'
          : null;
    check(
      mime && file.mimetype === mime,
      'Use PDF, JPEG or PNG up to 5 MB.',
      400
    );
    const scan = await scanDocument(file.buffer);
    const id = randomUUID();
    await serial(async (tx) => {
      await tx.$executeRaw`INSERT INTO "UploadedFile"(id,owner_id,mime,content) VALUES (${id},${req.user!.sub},${mime},${file.buffer})`;
      await audit(tx, req, 'DOCUMENT_UPLOADED', 'Upload', id, {
        mime,
        bytes: file.size,
        scan,
        assignment: uploadContext(req.user!),
      });
    });
    apiSuccess(res, { url: '/api/upload/' + id }, 201);
  })
);
router.get(
  '/:id',
  requireAuth,
  endpoint(async (req, res) => {
    const user = req.user!,
      id = String(req.params.id),
      url = '/api/upload/' + id;
    check(UUID_REGEX.test(id), 'File unavailable', 404);
    if (user.role !== 'MAHAIT_ADMIN') {
      const invoiceMatch = hasPermission(user, 'invoices:read', 'invoices:submit', 'invoices:verify', 'invoices:leg1_remit', 'invoices:leg2_disburse') && await prisma.invoice.findFirst({
        where: { invoiceDocUrl: url, workOrder: scope(user) },
        select: { id: true },
      });
      const quotationScope =
        user.role === 'CSP_PROVIDER'
          ? { cloudProviderId: user.cloudProviderId! }
          : user.role.startsWith('DEPT_')
            ? { requisition: { departmentId: user.departmentId! } }
            : {};
      const quotationMatch = invoiceMatch || !hasPermission(user, 'requisitions:read', 'quotations:submit', 'quotations:approve', 'workorders:issue', 'requisitions:tech_review')
        ? null
        : await prisma.cspQuotation.findFirst({
            where: { quotationDocUrl: url, ...quotationScope },
            select: { id: true },
          });
      const providerDocMatch =
        invoiceMatch || quotationMatch || !(hasPermission(user, 'providers:manage', 'providers:create', 'providers:approve') || (user.role === 'CSP_PROVIDER' && hasPermission(user, 'providers:read')))
          ? null
          : await prisma.cloudProvider.findFirst({
              where: {
                ...(user.role === 'CSP_PROVIDER' ? { id: user.cloudProviderId! } : {}),
                OR: [
                  { meityCertUrl: url },
                  { kycDocUrl: url },
                  { agreement: url },
                  { bankEvidence: url },
                  { securityCertificate: url },
                  { residencyDeclaration: url },
                ],
              },
              select: { id: true },
            });
      const deptDocMatch =
        invoiceMatch ||
        quotationMatch ||
        providerDocMatch ||
        !(hasPermission(user, 'departments:approve', 'departments:create') || (user.role.startsWith('DEPT_') && hasPermission(user, 'departments:read')))
          ? null
          : await prisma.department.findFirst({
              where: { ...(user.role.startsWith('DEPT_') ? { id: user.departmentId! } : {}), kycDocUrl: url },
              select: { id: true },
            });
      check(
        invoiceMatch || quotationMatch || providerDocMatch || deptDocMatch,
        'File unavailable',
        404
      );
    }
    if (process.env.PORTAL_REQUIRE_SCAN === 'true') {
      const scanRecord = await prisma.auditLog.findFirst({
        where: {
          entityType: 'Upload',
          entityId: id,
          action: 'DOCUMENT_UPLOADED',
        },
        orderBy: { createdAt: 'desc' },
        select: { newState: true },
      });
      const verdict =
        scanRecord &&
        typeof scanRecord.newState === 'object' &&
        scanRecord.newState !== null &&
        !Array.isArray(scanRecord.newState)
          ? (scanRecord.newState as Record<string, unknown>).scan
          : null;
      check(verdict === 'clean', 'Document awaiting security scan.', 403);
    }
    const [file] = await prisma.$queryRaw<
      { content: Buffer; mime: string }[]
    >`SELECT content,mime FROM "UploadedFile" WHERE id=${id}`;
    check(file, 'File unavailable', 404);
    await audit(prisma, req, 'DOCUMENT_READ', 'Upload', id, {
      mime: file.mime,
    });
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res
      .attachment(id + '.' + file.mime.split('/')[1])
      .type(file.mime)
      .send(Buffer.from(file.content));
  })
);
export default router;
