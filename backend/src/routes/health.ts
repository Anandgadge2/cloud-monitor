import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { apiError, apiSuccess } from '../lib/rbac';

const router = Router();

router.get('/', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    apiSuccess(res, {
      status: 'ok',
      database: 'connected',
      timestamp: new Date().toISOString(),
    });
  } catch {
    apiError(res, 'Service unavailable: database connection failed', 503);
  }
});

export default router;
