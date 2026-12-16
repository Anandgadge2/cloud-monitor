import { Router } from 'express';
import multer from 'multer';
import { prisma } from '../lib/prisma';
import { apiError, apiSuccess } from '../lib/rbac';
import {
  MAX_UPLOAD_SIZE_BYTES,
  uploadToCloudinary,
  validateUploadFile,
} from '../lib/cloudinary';
import { getRequestMetadata, recordAuditLog } from '../lib/audit';
import { requireAuth } from '../middleware/auth';

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_UPLOAD_SIZE_BYTES,
  },
});

router.post('/', requireAuth, upload.single('file'), async (req, res) => {
  try {
    const user = req.user!;
    const file = req.file;
    const rawFolder = typeof req.body?.folder === 'string' ? req.body.folder : '';
    const folder = rawFolder.trim()
      ? rawFolder.trim().replace(/[^a-zA-Z0-9/_-]/g, '_')
      : process.env.CLOUDINARY_FOLDER || 'cloude_monitor';

    if (!file) {
      apiError(res, 'A valid file field is required in multipart/form-data', 400);
      return;
    }

    const validationError = validateUploadFile(file.mimetype, file.size);
    if (validationError) {
      apiError(res, validationError, 400);
      return;
    }

    const result = await uploadToCloudinary(
      file.buffer,
      file.originalname,
      file.mimetype,
      folder
    );
    const meta = getRequestMetadata(req);

    await recordAuditLog(prisma, {
      actorId: user.sub,
      actorEmail: user.email,
      actorRole: user.role,
      action: 'DOCUMENT_UPLOADED',
      entityType: 'Upload',
      entityId: result.publicId,
      newState: {
        url: result.url,
        mimeType: result.mimeType,
        bytes: result.bytes,
        isPlaceholder: result.isPlaceholder,
      },
      ...meta,
    });

    apiSuccess(res, result, 201);
  } catch {
    apiError(res, 'Failed to process file upload', 500);
  }
});

export default router;
