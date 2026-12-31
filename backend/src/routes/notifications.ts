import { Router } from 'express';
import { Role } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { apiError, apiSuccess } from '../lib/rbac';
import { requireAuth } from '../middleware/auth';
import { scanOperationalAlerts } from '../lib/notifications';

const router = Router();

router.get('/', requireAuth, async (req, res) => {
  try {
    const userId = req.user!.sub;
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const unreadOnly = req.query.unreadOnly === 'true';

    const [items, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: {
          userId,
          ...(unreadOnly ? { isRead: false } : {}),
        },
        orderBy: { createdAt: 'desc' },
        take: limit,
        select: {
          id: true,
          type: true,
          title: true,
          message: true,
          link: true,
          isRead: true,
          readAt: true,
          createdAt: true,
        },
      }),
      prisma.notification.count({
        where: { userId, isRead: false },
      }),
    ]);

    apiSuccess(res, { notifications: items, unreadCount });
  } catch {
    apiError(res, 'Failed to load notifications', 500);
  }
});

router.patch('/:id/read', requireAuth, async (req, res) => {
  try {
    const userId = req.user!.sub;
    const id = String(req.params.id);
    const existing = await prisma.notification.findFirst({
      where: { id, userId },
      select: { id: true, isRead: true },
    });
    if (!existing) {
      apiError(res, 'Notification not found', 404);
      return;
    }
    const updated = existing.isRead
      ? existing
      : await prisma.notification.update({
          where: { id },
          data: { isRead: true, readAt: new Date() },
          select: { id: true, isRead: true, readAt: true },
        });
    apiSuccess(res, { notification: updated });
  } catch {
    apiError(res, 'Failed to update notification', 500);
  }
});

router.post('/read-all', requireAuth, async (req, res) => {
  try {
    const userId = req.user!.sub;
    const result = await prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });
    apiSuccess(res, { updatedCount: result.count });
  } catch {
    apiError(res, 'Failed to mark notifications as read', 500);
  }
});

router.post('/scan-alerts', requireAuth, async (req, res) => {
  try {
    const user = req.user!;
    if (
      user.role !== Role.MAHAIT_ADMIN &&
      user.role !== Role.MAHAIT_FINANCE &&
      user.role !== Role.MAHAIT_REVIEWER
    ) {
      apiError(res, 'Only MahaIT officers can run the operational alert scan.', 403);
      return;
    }
    const summary = await scanOperationalAlerts();
    apiSuccess(res, summary);
  } catch {
    apiError(res, 'Failed to scan operational alerts', 500);
  }
});

export default router;
