import { prisma } from '@/lib/prisma';
import { apiError, apiSuccess } from '@/lib/rbac';

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return apiSuccess({
      status: 'ok',
      database: 'connected',
      timestamp: new Date().toISOString(),
    });
  } catch {
    return apiError('Service unavailable: database connection failed', 503);
  }
}
