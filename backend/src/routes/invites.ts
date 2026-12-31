import { Router } from 'express';
import { apiError, apiSuccess } from '../lib/rbac';
import { requireAuth, requireAnyPermission } from '../middleware/auth';

const router = Router();

// Legacy invite links have been replaced by the unified Users creation &
// temporary-password invitation flow (POST /api/users with sendInvitation: true).
router.get(
  '/',
  requireAuth,
  requireAnyPermission('rbac:read', 'users:invite'),
  (_req, res) => {
    apiSuccess(res, { invites: [], deprecated: true });
  }
);

router.post('/', requireAuth, (_req, res) => {
  apiError(
    res,
    'Legacy invitation links have been replaced. Create the user from Manage Users with "Send invitation" enabled.',
    410
  );
});

router.delete('/:id', requireAuth, (_req, res) => {
  apiError(res, 'Legacy invitations are no longer supported.', 410);
});

router.get('/verify', (_req, res) => {
  apiError(
    res,
    'Legacy invitation links are no longer supported. Please sign in with the temporary password emailed by your administrator or request a new invitation.',
    410
  );
});

router.post('/accept', (_req, res) => {
  apiError(
    res,
    'Legacy invitation links are no longer supported. Please sign in with the temporary password emailed by your administrator or request a new invitation.',
    410
  );
});

export default router;
