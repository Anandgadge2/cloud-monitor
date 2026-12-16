import { v2 as cloudinary } from 'cloudinary';

export const MAX_UPLOAD_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

export const ALLOWED_UPLOAD_MIME_TYPES = new Set<string>([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'text/csv',
  'application/csv',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);

export function isCloudinaryConfigured(): boolean {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  );
}

function configureCloudinary(): void {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

export interface UploadResult {
  url: string;
  publicId: string;
  format: string;
  bytes: number;
  mimeType: string;
  isPlaceholder: boolean;
  message?: string;
}

export function validateUploadFile(mimeType: string, sizeBytes: number): string | null {
  if (!ALLOWED_UPLOAD_MIME_TYPES.has(mimeType)) {
    return `Unsupported file type: ${mimeType}. Allowed types: PDF, PNG, JPG, CSV, XLSX.`;
  }
  if (sizeBytes <= 0) {
    return 'Uploaded file is empty.';
  }
  if (sizeBytes > MAX_UPLOAD_SIZE_BYTES) {
    return 'File size exceeds maximum allowed limit of 10MB.';
  }
  return null;
}

export async function uploadToCloudinary(
  buffer: Buffer,
  fileName: string,
  mimeType: string,
  folder = process.env.CLOUDINARY_FOLDER || 'cloude_monitor'
): Promise<UploadResult> {
  const sanitizedName = fileName
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 120);

  if (!isCloudinaryConfigured()) {
    const placeholderId = `local-dev/${folder}/${Date.now()}-${sanitizedName}`;
    return {
      url: `https://res.cloudinary.com/demo/raw/upload/${placeholderId}`,
      publicId: placeholderId,
      format: sanitizedName.split('.').pop() || 'bin',
      bytes: buffer.length,
      mimeType,
      isPlaceholder: true,
      message:
        'Cloudinary environment variables are not configured; returned safe local dev placeholder metadata.',
    };
  }

  configureCloudinary();

  const resourceType =
    mimeType === 'image/png' || mimeType === 'image/jpeg' ? 'image' : 'raw';

  return new Promise<UploadResult>((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: resourceType,
        public_id: `${Date.now()}-${sanitizedName.replace(/\.[^.]+$/, '')}`,
        use_filename: true,
      },
      (error, result) => {
        if (error || !result) {
          reject(new Error(error?.message || 'Cloudinary upload failed'));
          return;
        }
        resolve({
          url: result.secure_url,
          publicId: result.public_id,
          format: result.format || sanitizedName.split('.').pop() || 'bin',
          bytes: result.bytes,
          mimeType,
          isPlaceholder: false,
        });
      }
    );

    stream.end(buffer);
  });
}
