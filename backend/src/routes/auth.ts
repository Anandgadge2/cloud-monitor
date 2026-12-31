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
import { requireAuth } from '../middleware/auth';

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
    );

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
        actorTenant: auditTenant(user),
      });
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
          ...approvedAccount,
          id: user.id,
          sessionVersion: sessionUser.version,
          temporaryPasswordExpiresAt: null,
          passwordHash: user.passwordHash,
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
    );

    if (!user || !user.isActive) {
      apiError(res, 'User account not found or inactive', 401);
      return;
    }

    apiSuccess(res, {
      user: {
        ...user,
        permissions: sessionUser.permissions ?? [],
        dynamicRoles: sessionUser.dynamicRoles ?? [],
      },
    });
  } catch {
    apiError(res, 'Failed to fetch user profile', 500);
  }
});

export default router;