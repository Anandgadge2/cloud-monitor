import { TOTP } from 'otpauth';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { prisma } from '../lib/prisma';
import {
  attachSessionCookie,
  clearSessionCookie,
  getSessionUser,
  signSessionToken,
  verifyPassword,
} from '../lib/auth';
import { apiError, apiSuccess } from '../lib/rbac';
import { formatZodError, loginSchema } from '../lib/validations';
import { getRequestMetadata, recordAuditLog } from '../lib/audit';
import { requireAuth } from '../middleware/auth';

const router = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'Too many login attempts. Please try again later.',
  },
});

router.post('/login', loginLimiter, async (req, res) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      apiError(
        res,
        'Invalid login credentials format',
        400,
        formatZodError(parsed.error)
      );
      return;
    }

    const { email, password } = parsed.data;
    const normalizedEmail = email.trim().toLowerCase();
    const meta = getRequestMetadata(req);

    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      include: {
        department: {
          select: { id: true, code: true, name: true, status: true },
        },
        cloudProvider: {
          select: { id: true, code: true, name: true, status: true },
        },
      },
    });

    if (!user || !user.isActive) {
      await recordAuditLog(prisma, {
        actorEmail: normalizedEmail,
        action: 'LOGIN_FAILED',
        entityType: 'User',
        entityId: user?.id ?? normalizedEmail,
        newState: { reason: !user ? 'USER_NOT_FOUND' : 'USER_INACTIVE' },
        ...meta,
      });
      apiError(res, 'Invalid email or password', 401);
      return;
    }

    const passwordValid = await verifyPassword(password, user.passwordHash);
    if (!passwordValid) {
      await recordAuditLog(prisma, {
        actorId: user.id,
        actorEmail: user.email,
        actorRole: user.role,
        action: 'LOGIN_FAILED',
        entityType: 'User',
        entityId: user.id,
        newState: { reason: 'INVALID_PASSWORD' },
        ...meta,
      });
      apiError(res, 'Invalid email or password', 401);
      return;
    }

    // Enrolment secrets are provisioned out-of-band and never sent to the UI.
    const secrets = JSON.parse(process.env.PORTAL_TOTP_KEYS || '{}');
    const secret = secrets[user.id];
    if (!secret && process.env.PORTAL_REQUIRE_MFA === 'true') {
      apiError(
        res,
        'Contact your administrator to enrol an authenticator.',
        403
      );
      return;
    }
    if (secret) {
      const otp = new TOTP({ secret });
      const now = Date.now();
      const delta =
        typeof req.body.otp === 'string'
          ? otp.validate({ token: req.body.otp, timestamp: now, window: 1 })
          : null;
      if (delta === null) {
        apiError(res, 'Enter a valid authenticator code.', 401);
        return;
      }
      const counter = Math.floor(now / 30000) + delta;
      const accepted =
        await prisma.$executeRaw`INSERT INTO "OtpCounter"(account,counter) VALUES(${user.id},${counter}) ON CONFLICT(account) DO UPDATE SET counter=excluded.counter WHERE "OtpCounter".counter < excluded.counter`;
      if (!accepted) {
        apiError(res, 'Wait for a new authenticator code.', 401);
        return;
      }
    }
    const token = await signSessionToken({
      version: user.sessionVersion,
      sub: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      departmentId: user.departmentId,
      cloudProviderId: user.cloudProviderId,
    });

    await recordAuditLog(prisma, {
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: 'LOGIN_SUCCESS',
      entityType: 'User',
      entityId: user.id,
      newState: { role: user.role },
      ...meta,
    });

    attachSessionCookie(res, token);
    apiSuccess(res, {
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        designation: user.designation,
        phone: user.phone,
        role: user.role,
        departmentId: user.departmentId,
        cloudProviderId: user.cloudProviderId,
        department: user.department,
        cloudProvider: user.cloudProvider,
      },
    });
  } catch (err) {
    console.error(
      '[auth/login]',
      err instanceof Error ? err.message : 'Unknown error'
    );
    apiError(res, 'Authentication service error', 500);
  }
});

router.post('/logout', async (req, res) => {
  try {
    const user = await getSessionUser(req);
    if (user?.sessionId) {
      const meta = getRequestMetadata(req);
      await recordAuditLog(prisma, {
        actorId: user.sub,
        actorEmail: user.email,
        actorRole: user.role,
        action: 'LOGOUT',
        entityType: 'Session',
        entityId: user.sessionId,
        ...meta,
      });
    }

    clearSessionCookie(res);
    apiSuccess(res, { loggedOut: true });
  } catch {
    apiError(res, 'Could not confirm sign-out. Retry.', 503);
  }
});

router.get('/me', requireAuth, async (req, res) => {
  try {
    const sessionUser = req.user!;
    const user = await prisma.user.findUnique({
      where: { id: sessionUser.sub },
      select: {
        id: true,
        email: true,
        name: true,
        designation: true,
        phone: true,
        role: true,
        isActive: true,
        departmentId: true,
        cloudProviderId: true,
        department: {
          select: {
            id: true,
            code: true,
            name: true,
            nameMr: true,
            status: true,
          },
        },
        cloudProvider: {
          select: {
            id: true,
            code: true,
            name: true,
            meityEmpanelmentNo: true,
            status: true,
          },
        },
        createdAt: true,
      },
    });

    if (!user || !user.isActive) {
      apiError(res, 'User account not found or inactive', 401);
      return;
    }

    apiSuccess(res, { user });
  } catch {
    apiError(res, 'Failed to fetch user profile', 500);
  }
});

export default router;
