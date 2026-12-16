import { NextRequest } from 'next/server';
import { requireAuth, apiError, apiSuccess } from '@/lib/rbac';
import { uploadToCloudinary, validateUploadFile } from '@/lib/cloudinary';
import { getRequestMetadata, recordAuditLog } from '@/lib/audit';

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if (!auth.authorized) return auth.response;

  try {
    const formData = await req.formData();
    const file = formData.get('file');
    const folderEntry = formData.get('folder');
    const folder =
      typeof folderEntry === 'string' && folderEntry.trim()
        ? folderEntry.trim().replace(/[^a-zA-Z0-9/_-]/g, '_')
        : 'mahait-cloud-portal';

    if (!file || !(file instanceof File)) {
      return apiError('A valid file field is required in multipart/form-data', 400);
    }

    const validationError = validateUploadFile(file.type, file.size);
    if (validationError) {
      return apiError(validationError, 400);
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const result = await uploadToCloudinary(buffer, file.name, file.type, folder);
    const meta = getRequestMetadata(req);

    await recordAuditLog(
      (await import('@/lib/prisma')).prisma,
      {
        actorId: auth.user.sub,
        actorEmail: auth.user.email,
        actorRole: auth.user.role,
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
      }
    );

    return apiSuccess(result, 201);
  } catch {
    return apiError('Failed to process file upload', 500);
  }
}
