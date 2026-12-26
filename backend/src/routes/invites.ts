import { createHash, randomBytes } from 'node:crypto';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { Role, RoleScope } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { apiError, apiSuccess } from '../lib/rbac';
import { hashPassword } from '../lib/auth';
import { defaultLegacyRoleForScope } from '../lib/permissions';
import { sendInviteEmail } from '../lib/mailer';
import { audit, check, endpoint, serial } from '../lib/workflow';
import { requireAuth, requirePermission } from '../middleware/auth';

const router = Router();

const publicInviteLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'Too many invitation requests. Please try again later.',
  },
});

const createInviteSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  name: z.string().trim().min(2).max(120),
  designation: z.string().trim().max(150).optional(),
  scope: z.nativeEnum(RoleScope),
  departmentId: z.string().trim().min(1).nullable().optional(),
  cloudProviderId: z.string().trim().min(1).nullable().optional(),
  roleIds: z.array(z.string().trim().min(1)).min(1),
});

const acceptInviteSchema = z.object({
  token: z.string().trim().min(32).max(256),
  password: z.string().min(14, 'Password must be at least 14 characters').max(64),
  name: z.string().trim().min(2).max(120).optional(),
});

function hashToken(rawToken: string): string {
  return createHash('sha256').update(rawToken).digest('hex');
}

function getFrontendBaseUrl(reqOrigin?: string): string {
  const configured = (process.env.FRONTEND_URL || '')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .find(Boolean);
  if (configured) return configured;
  if (reqOrigin) return reqOrigin.replace(/\/+$/, '');
  return 'http://localhost:3000';
}

router.get(
  '/',
  requireAuth,
  requirePermission('rbac:read'),
  endpoint(async (req, res) => {
    const user = req.user!;
    const isDeptScoped =
      user.role === Role.DEPT_NODAL_OFFICER ||
      user.role === Role.DEPT_APPROVING_AUTH;

    const invites = await prisma.userInvite.findMany({
      where: isDeptScoped ? { departmentId: user.departmentId! } : {},
      include: {
        department: { select: { id: true, code: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    const roleIds = [...new Set(invites.flatMap((i) => i.roleIds))];
    const roles = roleIds.length
      ? await prisma.dynamicRole.findMany({
          where: { id: { in: roleIds } },
          select: { id: true, code: true, name: true, scope: true },
        })
      : [];
    const roleMap = new Map(roles.map((r) => [r.id, r]));

    apiSuccess(res, {
      invites: invites.map((inv) => ({
        id: inv.id,
        email: inv.email,
        name: inv.name,
        designation: inv.designation,
        scope: inv.scope,
        departmentId: inv.departmentId,
        department: inv.department,
        cloudProviderId: inv.cloudProviderId,
        roles: inv.roleIds
          .map((rid) => roleMap.get(rid))
          .filter(Boolean),
        expiresAt: inv.expiresAt,
        acceptedAt: inv.acceptedAt,
        revokedAt: inv.revokedAt,
        createdAt: inv.createdAt,
      })),
    });
  })
);

router.post(
  '/',
  requireAuth,
  requirePermission('users:invite'),
  endpoint(async (req, res) => {
    const actor = req.user!;
    const data = createInviteSchema.parse(req.body);
    const isPlatformAdmin = actor.role === Role.MAHAIT_ADMIN;
    const uniqueRoleIds = [...new Set(data.roleIds)];

    const targetDeptId = isPlatformAdmin
      ? data.scope === RoleScope.DEPARTMENT
        ? (data.departmentId ?? null)
        : null
      : actor.departmentId;
    const targetCspId =
      isPlatformAdmin && data.scope === RoleScope.CSP
        ? (data.cloudProviderId ?? null)
        : null;

    if (!isPlatformAdmin) {
      check(
        data.scope === RoleScope.DEPARTMENT && !!targetDeptId,
        'Department administrators can only invite users inside their own department.',
        403
      );
    }
    if (data.scope === RoleScope.DEPARTMENT) {
      check(!!targetDeptId, 'Select a department for this invitation.', 400);
    }
    if (data.scope === RoleScope.CSP) {
      check(!!targetCspId, 'Select a Cloud Service Provider for this invitation.', 400);
    }

    const existingUser = await prisma.user.findUnique({
      where: { email: data.email },
      select: { id: true },
    });
    check(
      !existingUser,
      'A user account with this email already exists. Assign roles directly in Users/RBAC.',
      409
    );

    const roles = await prisma.dynamicRole.findMany({
      where: { id: { in: uniqueRoleIds }, isActive: true },
      select: { id: true, name: true, code: true, scope: true, departmentId: true },
    });
    check(
      roles.length === uniqueRoleIds.length,
      'One or more selected roles are missing or inactive.',
      400
    );

    for (const r of roles) {
      check(
        r.scope === data.scope &&
          (r.departmentId === null || r.departmentId === targetDeptId),
        `Role "${r.name}" cannot be assigned for this scope/department.`,
        400
      );
    }

    let orgName = 'MahaIT Platform';
    if (targetDeptId) {
      const dept = await prisma.department.findUnique({
        where: { id: targetDeptId },
        select: { name: true },
      });
      check(dept, 'Department not found', 404);
      orgName = dept.name;
    } else if (targetCspId) {
      const csp = await prisma.cloudProvider.findUnique({
        where: { id: targetCspId },
        select: { name: true },
      });
      check(csp, 'Cloud Provider not found', 404);
      orgName = csp.name;
    }

    const isProd = process.env.NODE_ENV === 'production';
    if (
      isProd &&
      (!process.env.SMTP_HOST?.trim() ||
        !process.env.SMTP_USER?.trim() ||
        !process.env.SMTP_PASS?.trim())
    ) {
      apiError(
        res,
        'Invitation email service (SMTP) is not configured in production.',
        503
      );
      return;
    }

    const rawToken = randomBytes(32).toString('hex');
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000);
    const legacyRole = defaultLegacyRoleForScope(data.scope);

    const invite = await serial(async (tx) => {
      const created = await tx.userInvite.create({
        data: {
          email: data.email,
          name: data.name,
          designation: data.designation ?? null,
          scope: data.scope,
          legacyRole,
          departmentId: targetDeptId,
          cloudProviderId: targetCspId,
          roleIds: uniqueRoleIds,
          tokenHash,
          expiresAt,
          invitedById: actor.sub,
        },
      });

      await audit(tx, req, 'INVITE_SENT', 'UserInvite', created.id, {
        email: created.email,
        name: created.name,
        scope: created.scope,
        departmentId: created.departmentId,
        cloudProviderId: created.cloudProviderId,
        roles: roles.map((r) => r.code),
        expiresAt: created.expiresAt.toISOString(),
      });

      return created;
    });

    const inviteUrl = `${getFrontendBaseUrl(req.get('origin'))}/accept-invite?token=${rawToken}`;
    const emailResult = await sendInviteEmail({
      to: invite.email,
      recipientName: invite.name,
      organizationName: orgName,
      roleNames: roles.map((r) => r.name),
      inviteUrl,
      expiresAt,
    });

    apiSuccess(
      res,
      {
        invite: {
          id: invite.id,
          email: invite.email,
          name: invite.name,
          scope: invite.scope,
          departmentId: invite.departmentId,
          organizationName: orgName,
          roles: roles.map((r) => ({ id: r.id, code: r.code, name: r.name })),
          expiresAt: invite.expiresAt,
        },
        deliveredVia: emailResult.deliveredVia,
        ...(!isProd && emailResult.deliveredVia === 'PREVIEW'
          ? { inviteUrl }
          : {}),
        ...(isProd && emailResult.deliveredVia === 'PREVIEW'
          ? {
              warning:
                'SMTP is not configured in production. Configure SMTP_* to deliver invitation emails.',
            }
          : {}),
      },
      201
    );
  })
);

router.delete(
  '/:id',
  requireAuth,
  requirePermission('users:invite'),
  endpoint(async (req, res) => {
    const actor = req.user!;
    const id = String(req.params.id);
    const existing = await prisma.userInvite.findUnique({ where: { id } });
    if (!existing) {
      apiError(res, 'Invite not found', 404);
      return;
    }

    if (actor.role !== Role.MAHAIT_ADMIN) {
      check(
        existing.departmentId === actor.departmentId && !!actor.departmentId,
        'You can only revoke invites inside your own department.',
        403
      );
    }

    check(!existing.acceptedAt, 'Accepted invite cannot be revoked.', 409);

    await serial(async (tx) => {
      await tx.userInvite.update({
        where: { id },
        data: { revokedAt: new Date() },
      });
      await audit(tx, req, 'INVITE_REVOKED', 'UserInvite', id, {
        email: existing.email,
      });
    });

    apiSuccess(res, { revoked: true });
  })
);

router.get(
  '/verify',
  publicInviteLimiter,
  endpoint(async (req, res) => {
    const token =
      typeof req.query.token === 'string' ? req.query.token.trim() : '';
    check(token.length >= 32, 'Invalid invitation link.', 400);

    const invite = await prisma.userInvite.findUnique({
      where: { tokenHash: hashToken(token) },
      include: {
        department: { select: { name: true, code: true } },
      },
    });

    if (!invite || invite.revokedAt || invite.acceptedAt) {
      apiError(res, 'This invitation link is invalid or already used.', 404);
      return;
    }
    if (invite.expiresAt.getTime() <= Date.now()) {
      apiError(res, 'This invitation link has expired.', 410);
      return;
    }

    const roles = await prisma.dynamicRole.findMany({
      where: { id: { in: invite.roleIds } },
      select: { id: true, name: true, code: true, scope: true },
    });

    let organizationName = 'MahaIT Platform';
    if (invite.department) {
      organizationName = invite.department.name;
    } else if (invite.cloudProviderId) {
      const csp = await prisma.cloudProvider.findUnique({
        where: { id: invite.cloudProviderId },
        select: { name: true },
      });
      if (csp) organizationName = csp.name;
    }

    apiSuccess(res, {
      invite: {
        email: invite.email,
        name: invite.name,
        designation: invite.designation,
        scope: invite.scope,
        organizationName,
        roles,
        expiresAt: invite.expiresAt,
      },
    });
  })
);

router.post(
  '/accept',
  publicInviteLimiter,
  endpoint(async (req, res) => {
    const data = acceptInviteSchema.parse(req.body);
    const tokenHash = hashToken(data.token);
    const passwordHash = await hashPassword(data.password);

    const user = await serial(async (tx) => {
      const invite = await tx.userInvite.findUnique({
        where: { tokenHash },
      });
      check(
        invite && !invite.revokedAt && !invite.acceptedAt,
        'This invitation link is invalid or already used.',
        404
      );
      check(
        invite.expiresAt.getTime() > Date.now(),
        'This invitation link has expired.',
        410
      );

      const exists = await tx.user.findUnique({
        where: { email: invite.email },
        select: { id: true },
      });
      check(!exists, 'An account with this email already exists.', 409);

      const created = await tx.user.create({
        data: {
          email: invite.email,
          name: data.name ?? invite.name,
          designation: invite.designation,
          passwordHash,
          role: invite.legacyRole,
          departmentId: invite.departmentId,
          cloudProviderId: invite.cloudProviderId,
          isActive: true,
        },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          departmentId: true,
          cloudProviderId: true,
        },
      });

      if (invite.roleIds.length > 0) {
        await tx.userDynamicRole.createMany({
          data: invite.roleIds.map((roleId) => ({
            userId: created.id,
            roleId,
            assignedById: invite.invitedById,
            isActive: true,
          })),
        });
      }

      await tx.userInvite.update({
        where: { id: invite.id },
        data: { acceptedAt: new Date() },
      });

      await tx.auditLog.create({
        data: {
          actorId: created.id,
          actorEmail: created.email,
          actorRole: created.role,
          action: 'INVITE_ACCEPTED',
          entityType: 'UserInvite',
          entityId: invite.id,
          newState: {
            userId: created.id,
            email: created.email,
            roleIds: invite.roleIds,
          },
        },
      });

      return created;
    });

    apiSuccess(
      res,
      {
        user,
        mfaRequired: process.env.PORTAL_REQUIRE_MFA === 'true',
      },
      201
    );
  })
);

export default router;
