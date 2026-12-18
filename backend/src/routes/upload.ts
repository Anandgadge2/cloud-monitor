import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import multer from 'multer';
import { prisma } from '../lib/prisma';
import { apiSuccess } from '../lib/rbac';
import { requireAuth, requireRole } from '../middleware/auth';
import { audit, scope, endpoint, check, serial } from '../lib/workflow';
const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024, files: 1 },
});
router.post(
  '/',
  requireAuth,
  requireRole(['MAHAIT_ADMIN', 'CSP_PROVIDER', 'DEPT_NODAL_OFFICER']),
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
      'Use PDF, JPEG or PNG up to 4 MB.',
      400
    );
    const id = randomUUID();
    await serial(async (tx) => {
      await tx.$executeRaw`INSERT INTO "UploadedFile"(id,owner_id,mime,content) VALUES (${id},${req.user!.sub},${mime},${file.buffer})`;
      await audit(tx, req, 'DOCUMENT_UPLOADED', 'Upload', id, {
        mime,
        bytes: file.size,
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
    const [owner] = await prisma.$queryRaw<
      { owner_id: string }[]
    >`SELECT owner_id FROM "UploadedFile" WHERE id=${id}`;
    check(owner, 'File unavailable', 404);
    if (
      owner.owner_id !== user.sub &&
      !['MAHAIT_REVIEWER', 'MAHAIT_ADMIN', 'AUDITOR'].includes(user.role)
    ) {
      check(
        (!user.role.startsWith('DEPT_') || user.departmentId) &&
          (user.role !== 'CSP_PROVIDER' || user.cloudProviderId),
        'Missing assignment',
        403
      );
      check(
        await prisma.invoice.findFirst({
          where: { invoiceDocUrl: url, workOrder: scope(user) },
          select: { id: true },
        }),
        'File unavailable',
        404
      );
    }
    const [file] = await prisma.$queryRaw<
      { content: Buffer; mime: string }[]
    >`SELECT content,mime FROM "UploadedFile" WHERE id=${id}`;
    await audit(prisma, req, 'DOCUMENT_READ', 'Upload', id, {
      mime: file.mime,
    });
    res
      .attachment(id + '.' + file.mime.split('/')[1])
      .type(file.mime)
      .send(Buffer.from(file.content));
  })
);
export default router;
