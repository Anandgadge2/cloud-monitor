import { randomInt, timingSafeEqual } from 'node:crypto';
import { TOTP } from 'otpauth';
import { Prisma, User } from '@prisma/client';
import { sendResetCodeEmail } from '../lib/mailer';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { prisma } from '../lib/prisma';
import { approvedAccount, enrolment, resetCodeDigest, signFirstPasswordToken, verifyFirstPasswordToken, attachSessionCookie, clearSessionCookie, getSessionUser, hashPassword, signSessionToken, verifyPassword } from '../lib/auth';
import { resolveUserAccess } from '../lib/permissions';
import { apiError, apiSuccess } from '../lib/rbac';
import { changePasswordSchema, firstPasswordSchema, forgotPasswordSchema, resetPasswordSchema, formatZodError, loginSchema } from '../lib/validations';
import { auditTenant, getRequestMetadata, recordAuditLog } from '../lib/audit';
import { notifyUsers } from '../lib/notifications';
import { requireAuth } from '../middleware/auth';

const MAX_FAILED_LOGINS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;

// Helper function to update password hash
function passwordUpdate(newHash: string): Prisma.UserUpdateInput {
  return { passwordHash: newHash };
}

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

// Fixed accountWhere function to properly match UserWhereUniqueInput
async function accountWhere(identifier: string): Promise<Prisma.UserWhereUniqueInput | null> {
  if (identifier.includes('@')) {
    return { email: identifier };
  }
  
  // Lookup by phone number (normalized)
  const normalized = identifier.replace(/[^0-9]/g, '');
  if (normalized.length === 10) {
    // Assume 10-digit US number
    const matches = await prisma.$queryRaw<{ id: string; phone: string }[]>`
      SELECT id, phone FROM "User" 
      WHERE phone = ${normalized} 
      LIMIT 1
    `;
    if (matches.length === 1) {
      return { id: matches[0].id };
    }
  } else if (normalized.length >= 10) {
    // Lookup by phone with country code
    const matches = await prisma.$queryRaw<{ id: string; phone: string }[]>`
      SELECT id, phone FROM "User" 
      WHERE phone = ${identifier} 
      LIMIT 1
    `;
    if (matches.length === 1) {
      return { id: matches[0].id };
    }
  }
  return null;
}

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
    const where = await accountWhere(email);
    const meta = getRequestMetadata(req);

    const user = where && await prisma.user.findUnique({
      where,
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
        actorEmail: email.includes('@') ? email : undefined,
        action: 'LOGIN_FAILED',
        entityType: 'User',
        entityId: user?.id ?? (email.includes('@') ? email : 'mobile'),
        newState: { reason: !user ? 'USER_NOT_FOUND' : 'USER_INACTIVE' },
        ...meta,
        actorTenant: auditTenant(user),
      });
      apiError(res, 'Invalid email, mobile number or password', 401);
      return;
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      const minutesLeft = Math.max(1, Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60000));
      apiError(
        res,
        `Account is temporarily locked due to repeated failed attempts. Try again in ${minutesLeft} minute(s) or reset your password.`,
        423
      );
      return;
    }

    const passwordValid = await verifyPassword(password, user.passwordHash);
    if (!passwordValid) {
      const nextAttempts = (user.failedLoginAttempts ?? 0) + 1;
      const shouldLock = nextAttempts >= MAX_FAILED_LOGINS;
      await prisma.user.update({
        where: { id: user.id },
        data: shouldLock
          ? { failedLoginAttempts: nextAttempts, lockedUntil: new Date(Date.now() + LOCKOUT_MS) }
          : { failedLoginAttempts: nextAttempts },
      });
      await recordAuditLog(prisma, {
        actorId: user.id,
        actorEmail: user.email,
        actorRole: user.role,
        action: shouldLock ? 'ACCOUNT_LOCKED' : 'LOGIN_FAILED',
        entityType: 'User',
        entityId: user.id,
        newState: { reason: 'INVALID_PASSWORD', attempts: nextAttempts },
        ...meta,
        actorTenant: auditTenant(user),
      });
      if (shouldLock) {
        void notifyUsers([{
          userId: user.id,
          type: 'SECURITY',
          title: 'Account Temporarily Locked',
          message: 'Your account was locked for 15 minutes after 5 consecutive failed sign-in attempts. If this was not you, reset your password immediately.',
          link: '/login',
        }]);
        apiError(res, 'Too many failed attempts. Your account is temporarily locked for 15 minutes.', 423);
        return;
      }
      apiError(res, 'Invalid email, mobile number or password', 401);
      return;
    }

    if (user.temporaryPasswordExpiresAt && user.temporaryPasswordExpiresAt <= new Date()) {
      apiError(res, 'Temporary password expired. Reset your password to continue.', 401);
      return;
    }

    // Enrolment secrets are provisioned out-of-band and never sent to the UI.
    const { secret, factor } = enrolment(user.id);
    if (!secret && process.env.PORTAL_REQUIRE_MFA === 'true') {
      apiError(
        res,
        'Contact your administrator to enrol an authenticator.',
        403
      );
      return;
    }
    if (secret) {
      if (!req.body.otp) {
        apiError(res, 'Verification required', 401, { code: 'MFA_REQUIRED' });
        return;
      }
      const otp = new TOTP({ secret });
      const now = Date.now();
      const delta = 
        typeof req.body.otp === 'string' && /^\d{6}$/.test(req.body.otp)
          ? otp.validate({ token: req.body.otp, timestamp: now, window: 1 })
          : null;
      if (delta === null) {
        await recordAuditLog(prisma, {
          actorId: user.id,
          actorRole: user.role,
          actorEmail: user.email,
          action: 'LOGIN_FAILED',
          entityType: 'User',
          entityId: user.id,
          newState: { reason: 'INVALID_CODE' },
          ...meta,
          actorTenant: auditTenant(user),
        });
        apiError(res, 'Enter a valid authenticator code.', 401);
        return;
      }
      const counter = Math.floor(now / 30000) + delta;
      const accepted = 
        await prisma.$executeRaw`INSERT INTO "OtpCounter"(account,counter) VALUES(${user.id},${counter}) 
        ON CONFLICT(account) DO UPDATE SET counter=excluded.counter WHERE "OtpCounter".counter < excluded.counter`;
      if (!accepted) {
        apiError(res, 'Wait for a new authenticator code.', 401);
        return;
      }
    }
    if (user.temporaryPasswordExpiresAt) {
      res.set('Cache-Control', 'no-store');
      apiSuccess(res, {
        mustChangePassword: true,
        changeToken: signFirstPasswordToken(user.id, user.sessionVersion, factor),
      });
      return;
    }
    const [token, access] = await Promise.all([
      signSessionToken({ 
        factor, 
        version: user.sessionVersion, 
        sub: user.id, 
        email: user.email, 
        name: user.name, 
        role: user.role, 
        departmentId: user.departmentId, 
        cloudProviderId: user.cloudProviderId, 
      }),
      resolveUserAccess(user.id, user.role, user),
      prisma.user.update({
        where: { id: user.id },
        data: { failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: new Date() },
      }),
      recordAuditLog(prisma, {
        actorId: user.id,
        actorEmail: user.email,
        actorRole: user.role,
        action: 'LOGIN_SUCCESS',
        entityType: 'User',
        entityId: user.id,
        newState: { role: user.role },
        ...meta,
        actorTenant: auditTenant(user),
      }),
    ]);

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
        permissions: access.permissions,
        dynamicRoles: access.dynamicRoles,
      },
    });
  } catch (err) {
    console.error('[auth/login]', err instanceof Error ? err.message : 'Unknown error');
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
        actorTenant: auditTenant(user),
      });
    }

    clearSessionCookie(res);
    apiSuccess(res, { loggedOut: true });
  } catch {
    apiError(res, 'Could not confirm sign-out. Retry.', 503);
  }
});

router.post('/change-password', loginLimiter, requireAuth, async (req, res) => {
  try {
    const sessionUser = req.user!;
    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      apiError(
        res,
        'Invalid password update request',
        400,
        formatZodError(parsed.error)
      );
      return;
    }

    const user = await prisma.user.findUnique({
      where: { id: sessionUser.sub },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        departmentId: true,
        cloudProviderId: true,
        isActive: true,
        passwordHash: true,
      },
    });
    if (!user || !user.isActive) {
      apiError(res, 'User account not found or inactive', 401);
      return;
    }

    const valid = await verifyPassword(
      parsed.data.currentPassword,
      user.passwordHash
    );

    if (!valid) {
      apiError(res, 'Current password is incorrect', 401);
      return;
    }

    const passwordHash = await hashPassword(parsed.data.newPassword);
    const meta = getRequestMetadata(req);
    const updated = await prisma.$transaction(async (tx) => {
      const next = await tx.user.update({
        where: {
          id: user.id,
          sessionVersion: sessionUser.version,
          temporaryPasswordExpiresAt: null,
          passwordHash: user.passwordHash,
          AND: [approvedAccount],
        },
        data: passwordUpdate(passwordHash),
        select: { sessionVersion: true },
      });
      await recordAuditLog(tx, {
        actorId: user.id,
        actorEmail: user.email,
        actorRole: user.role,
        action: 'PASSWORD_CHANGED',
        entityType: 'User',
        entityId: user.id,
        ...meta,
      });
      return next;
    });

    const { factor } = enrolment(user.id);
    const token = await signSessionToken({
      factor,
      version: updated.sessionVersion,
      sub: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      departmentId: user.departmentId,
      cloudProviderId: user.cloudProviderId,
    });
    attachSessionCookie(res, token);
    void notifyUsers([{
      userId: user.id,
      type: 'SECURITY',
      title: 'Password Changed',
      message: 'Your portal password was changed successfully. All other active sessions were signed out.',
      link: '/dashboard/profile',
    }]);
    apiSuccess(res, { passwordChanged: true });
  } catch {
    apiError(res, 'Failed to change password', 500);
  }
});

router.post('/logout-all', requireAuth, async (req, res) => {
  try {
    const sessionUser = req.user!;
    const meta = getRequestMetadata(req);
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: sessionUser.sub },
        data: { sessionVersion: { increment: 1 } },
      });
      await recordAuditLog(tx, {
        actorId: sessionUser.sub,
        actorEmail: sessionUser.email,
        actorRole: sessionUser.role,
        action: 'ALL_SESSIONS_REVOKED',
        entityType: 'User',
        entityId: sessionUser.sub,
        ...meta,
      });
    });
    clearSessionCookie(res);
    apiSuccess(res, { loggedOutAll: true });
  } catch {
    apiError(res, 'Failed to revoke sessions', 500);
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
        employeeCode: true,
        emailNotifications: true,
        lastLoginAt: true,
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

    const { secret } = enrolment(user.id);
    apiSuccess(res, {
      user: {
        ...user,
        mfaEnabled: Boolean(secret),
        permissions: sessionUser.permissions ?? [],
        dynamicRoles: sessionUser.dynamicRoles ?? [],
      },
    });
  } catch {
    apiError(res, 'Failed to fetch user profile', 500);
  }
});

export default router;