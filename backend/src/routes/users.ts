import { randomInt } from 'node:crypto';
import { hashPassword } from '../lib/auth';
import { serial, endpoint, audit, check } from '../lib/workflow';
import { listWindow } from '../lib/pagination';
import { sendTemporaryPasswordEmail } from '../lib/mailer';
import { Router } from 'express';
import { Prisma, Role, RoleScope } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { apiError, apiSuccess } from '../lib/rbac';
import { formatZodError, normalizeIndianMobile, phoneSchema } from '../lib/validations';
import { getRequestMetadata, recordAuditLog } from '../lib/audit';
import { requireAuth, requireAnyPermission, requirePermission } from '../middleware/auth';
import {
  DEFAULT_ROLE_TEMPLATES,
  effectiveAccess,
  getLegacyDefaultPermissions,
  legacyRoleToScope,
} from '../lib/permissions';
import {
  accountKeys,
  assignmentAccess,
  checkTenant,
  checkGrant,
  grantableRoles,
  tenantFilter,
} from './rbac';

const router = Router();

const TEMP_PASSWORD_TTL_MS = 24 * 60 * 60 * 1000;
const TEMP_UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const TEMP_LOWER = 'abcdefghijkmnopqrstuvwxyz';
const TEMP_DIGITS = '23456789';
const TEMP_SYMBOLS = '@#$%!';
const TEMP_ALL = TEMP_UPPER + TEMP_LOWER + TEMP_DIGITS + TEMP_SYMBOLS;

function generateTemporaryPassword(): string {
  const chars = [
    TEMP_UPPER[randomInt(TEMP_UPPER.length)],
    TEMP_LOWER[randomInt(TEMP_LOWER.length)],
    TEMP_DIGITS[randomInt(TEMP_DIGITS.length)],
    TEMP_SYMBOLS[randomInt(TEMP_SYMBOLS.length)],
  ];
  while (chars.length < 12) {
    chars.push(TEMP_ALL[randomInt(TEMP_ALL.length)]);
  }
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

function getLoginUrl(origin?: string): string {
  const configured = process.env.FRONTEND_URL?.trim().replace(/\/+$/, '');
  const base = configured || origin?.trim().replace(/\/+$/, '') || 'http://localhost:3000';
  try {
    return `${new URL(base).origin}/login`;
  } catch {
    return 'http://localhost:3000/login';
  }
}

async function assertUniquePhone(
  tx: Prisma.TransactionClient,
  normalizedPhone: string,
  excludeUserId?: string
) {
  const matches = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM "User"
    WHERE phone IS NOT NULL
      AND regexp_replace(regexp_replace(phone, '[^0-9]', '', 'g'), '^(91|0)', '') = ${normalizedPhone}
      ${excludeUserId ? Prisma.sql`AND id <> ${excludeUserId}` : Prisma.empty}
    LIMIT 1
  `;
  check(
    matches.length === 0,
    'This mobile number is already registered to another user.',
    409
  );
}

function deriveLegacyRoleFromDynamicRoles(
  scope: RoleScope,
  roleCodes: string[]
): Role {
  if (scope === RoleScope.CSP) return Role.CSP_PROVIDER;
  if (scope === RoleScope.MAHAIT) {
    return roleCodes.includes('MAHAIT_FINANCE') && !roleCodes.includes('MAHAIT_REVIEWER')
      ? Role.MAHAIT_FINANCE
      : Role.MAHAIT_REVIEWER;
  }
  if (scope === RoleScope.DEPARTMENT) {
    if (roleCodes.includes('DEPT_ADMIN') || roleCodes.includes('DEPT_FINANCE_DDO')) {
      return Role.DEPT_APPROVING_AUTH;
    }
    return Role.DEPT_NODAL_OFFICER;
  }
  return Role.AUDITOR;
}

const updateMeSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Name must be at least 2 characters')
      .max(120)
      .optional(),
    phone: z
      .union([z.literal('').transform(() => null), phoneSchema])
      .nullable()
      .optional(),
    designation: z
      .union([z.literal('').transform(() => null), z.string().trim().max(150)])
      .nullable()
      .optional(),
    emailNotifications: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.phone !== undefined ||
      data.designation !== undefined ||
      data.emailNotifications !== undefined,
    { message: 'At least one field is required' }
  );

router.get(
  '/',
  requireAuth,
  requireAnyPermission('users:read', 'users:invite', 'rbac:assign'),
  async (req, res) => {
    try {
      const actor = req.user!;
      const { match, window, result } = listWindow(req);
      const where = {
        ...tenantFilter(actor),
        ...(match ? { OR: [{ name: match }, { email: match }, { phone: match }] } : {}),
      };
      const users = await prisma.user.findMany({
        ...window,
        where,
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
          temporaryPasswordExpiresAt: true,
          department: { select: { id: true, code: true, name: true } },
          cloudProvider: { select: { id: true, code: true, name: true } },
          dynamicRoles: assignmentAccess,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
      });

      const accounts = users.map(({ dynamicRoles, ...account }) => {
        const access = effectiveAccess(account.role, account, dynamicRoles);
        return {
          ...account,
          dynamicRoles: access.dynamicRoles.map((role) => ({ role })),
          hasRoleHistory: dynamicRoles.length > 0,
          manageable:
            account.id !== actor.sub &&
            account.role !== Role.MAHAIT_ADMIN &&
            (actor.role === Role.MAHAIT_ADMIN ||
              access.permissions.every((key) => actor.permissions?.includes(key))),
        };
      });
      const grantableDefaults = Object.values(Role).filter(
        (role) =>
          role !== Role.MAHAIT_ADMIN &&
          role !== Role.AUDITOR &&
          (actor.role === Role.MAHAIT_ADMIN ||
            (legacyRoleToScope(actor.role) === legacyRoleToScope(role) &&
              getLegacyDefaultPermissions(role).every((key) =>
                actor.permissions?.includes(key)
              )))
      );
      apiSuccess(res, { ...result('users', accounts), grantableDefaults });
    } catch {
      apiError(res, 'Failed to fetch users', 500);
    }
  }
);

router.patch('/me', requireAuth, async (req, res) => {
  try {
    const sessionUser = req.user!;
    const parsed = updateMeSchema.safeParse(req.body);
    if (!parsed.success) {
      apiError(
        res,
        'Invalid profile update payload',
        400,
        formatZodError(parsed.error)
      );
      return;
    }

    const existing = await prisma.user.findUnique({
      where: { id: sessionUser.sub },
      select: {
        id: true,
        email: true,
        name: true,
        phone: true,
        designation: true,
        isActive: true,
      },
    });

    if (!existing || !existing.isActive) {
      apiError(res, 'User account not found or inactive', 404);
      return;
    }

    const meta = getRequestMetadata(req);
    const { name, phone, designation, emailNotifications } = parsed.data;
    const normalizedPhone = phone ? normalizeIndianMobile(phone) : null;

    const updatedUser = await prisma.$transaction(async (tx) => {
      if (normalizedPhone) {
        await assertUniquePhone(tx, normalizedPhone, sessionUser.sub);
      }
      const user = await tx.user.update({
        where: { id: sessionUser.sub },
        data: {
          ...(name !== undefined ? { name } : {}),
          ...(phone !== undefined ? { phone: normalizedPhone } : {}),
          ...(designation !== undefined ? { designation } : {}),
          ...(emailNotifications !== undefined ? { emailNotifications } : {}),
        },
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

      await recordAuditLog(tx, {
        actorId: sessionUser.sub,
        actorEmail: existing.email,
        actorRole: user.role,
        action: 'PROFILE_UPDATED',
        entityType: 'User',
        entityId: sessionUser.sub,
        previousState: {
          name: existing.name,
          phone: existing.phone,
          designation: existing.designation,
        },
        newState: {
          name: user.name,
          phone: user.phone,
          designation: user.designation,
        },
        ...meta,
      });

      return user;
    });

    apiSuccess(res, { user: updatedUser });
  } catch (err) {
    if (err instanceof Error && 'status' in err) {
      apiError(res, err.message, Number((err as { status: number }).status) || 400);
      return;
    }
    apiError(res, 'Failed to update profile', 500);
  }
});

const createUserSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.email().trim().toLowerCase(),
  phone: z
    .union([z.literal('').transform(() => null), z.string().trim()])
    .nullable()
    .optional(),
  designation: z.string().trim().max(150).nullable().optional(),
  roleIds: z.array(z.string().trim().min(1)).min(1).optional(),
  role: z.nativeEnum(Role).optional(),
  departmentId: z.string().trim().min(1).nullable().optional(),
  cloudProviderId: z.string().trim().min(1).nullable().optional(),
  isActive: z.boolean().default(true),
  sendInvitation: z.boolean().default(false),
  password: z.string().min(6).max(64).optional(),
});

const updateUserSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.email().trim().toLowerCase(),
  phone: z
    .union([z.literal('').transform(() => null), z.string().trim()])
    .nullable()
    .optional(),
  designation: z.string().trim().max(150).nullable().optional(),
  isActive: z.boolean(),
  password: z.string().min(6).max(64).optional(),
  role: z.nativeEnum(Role).optional(),
  departmentId: z.string().trim().min(1).nullable().optional(),
  cloudProviderId: z.string().trim().min(1).nullable().optional(),
});

router.post(
  '/',
  requireAuth,
  requirePermission('users:invite'),
  endpoint(async (req, res) => {
    const actor = req.user!;
    const d = createUserSchema.parse(req.body);

    const normalizedPhone = d.phone ? normalizeIndianMobile(d.phone) : null;
    check(!d.phone || normalizedPhone, 'Enter a valid 10-digit Indian mobile number.', 400);

    const uniqueRoleIds = [...new Set(d.roleIds ?? [])];
    check(
      uniqueRoleIds.length > 0 || d.role !== undefined,
      'Select at least one role for this user.',
      400
    );

    const isPlatformAdmin = actor.role === Role.MAHAIT_ADMIN;
    const targetDeptId =
      d.departmentId !== undefined
        ? d.departmentId
        : isPlatformAdmin
          ? null
          : actor.departmentId;
    const targetCspId =
      d.cloudProviderId !== undefined
        ? d.cloudProviderId
        : isPlatformAdmin
          ? null
          : actor.cloudProviderId;
    const tenant = { departmentId: targetDeptId, cloudProviderId: targetCspId };

    check(
      d.sendInvitation || (d.password && d.password.length >= 6),
      'Password (6–64 characters) is required when not sending an invitation.',
      400
    );

    const tempPassword = d.sendInvitation ? generateTemporaryPassword() : null;
    const rawPassword = tempPassword ?? d.password!;
    const passwordHash = await hashPassword(rawPassword);
    const temporaryPasswordExpiresAt = d.sendInvitation
      ? new Date(Date.now() + TEMP_PASSWORD_TTL_MS)
      : null;

    const created = await serial(async (tx) => {
      const emailExists = await tx.user.findUnique({
        where: { email: d.email },
        select: { id: true },
      });
      check(!emailExists, 'A user account with this email already exists.', 409);

      if (normalizedPhone) {
        await assertUniquePhone(tx, normalizedPhone);
      }

      let orgName = 'MahaIT Platform';
      if (targetDeptId) {
        const dept = await tx.department.findUnique({
          where: { id: targetDeptId },
          select: { id: true, name: true },
        });
        check(dept, 'Department not found.', 404);
        orgName = dept.name;
      } else if (targetCspId) {
        const csp = await tx.cloudProvider.findUnique({
          where: { id: targetCspId },
          select: { id: true, name: true },
        });
        check(csp, 'Cloud provider not found.', 404);
        orgName = csp.name;
      }

      let targetRole: Role;
      let assignedRoles: Array<{ id: string; code: string; name: string; scope: RoleScope }> = [];

      if (uniqueRoleIds.length > 0) {
        const firstRoles = await tx.dynamicRole.findMany({
          where: { id: { in: uniqueRoleIds }, isActive: true },
          select: { id: true, scope: true },
        });
        check(
          firstRoles.length === uniqueRoleIds.length,
          'One or more selected roles were not found or are inactive.',
          400
        );
        const scopes = [...new Set(firstRoles.map((r) => r.scope))];
        check(scopes.length === 1, 'All selected roles must share the same scope.', 400);
        const scope = scopes[0];
        assignedRoles = await grantableRoles(tx, actor, tenant, scope, uniqueRoleIds);
        targetRole = deriveLegacyRoleFromDynamicRoles(
          scope,
          assignedRoles.map((r) => r.code)
        );
      } else {
        targetRole = d.role!;
        check(
          targetRole !== Role.MAHAIT_ADMIN && targetRole !== Role.AUDITOR,
          'This base role cannot be assigned.',
          403
        );
        checkTenant(actor, tenant, legacyRoleToScope(targetRole));
        checkGrant(actor, getLegacyDefaultPermissions(targetRole));
      }

      const user = await tx.user.create({
        data: {
          name: d.name,
          email: d.email,
          phone: normalizedPhone,
          designation: d.designation ?? null,
          role: targetRole,
          departmentId: targetDeptId,
          cloudProviderId: targetCspId,
          isActive: d.isActive,
          passwordHash,
          temporaryPasswordExpiresAt,
        },
        select: {
          id: true,
          email: true,
          name: true,
          phone: true,
          designation: true,
          role: true,
          isActive: true,
          departmentId: true,
          cloudProviderId: true,
          temporaryPasswordExpiresAt: true,
        },
      });

      if (assignedRoles.length > 0) {
        await tx.userDynamicRole.createMany({
          data: assignedRoles.map((r) => ({
            userId: user.id,
            roleId: r.id,
            assignedById: actor.sub,
            isActive: true,
          })),
        });
      }

      await audit(tx, req, d.sendInvitation ? 'USER_INVITED' : 'USER_CREATED', 'User', user.id, {
        email: user.email,
        role: user.role,
        departmentId: user.departmentId,
        cloudProviderId: user.cloudProviderId,
        roles: assignedRoles.map((r) => r.code),
        sendInvitation: d.sendInvitation,
      });

      return { user, orgName, assignedRoles };
    });

    if (d.sendInvitation && tempPassword && temporaryPasswordExpiresAt) {
      try {
        await sendTemporaryPasswordEmail({
          to: created.user.email,
          recipientName: created.user.name,
          organizationName: created.orgName,
          roleNames:
            created.assignedRoles.length > 0
              ? created.assignedRoles.map((r) => r.name)
              : [
                  DEFAULT_ROLE_TEMPLATES.find((t) => t.legacyRole === created.user.role)
                    ?.name ?? created.user.role,
                ],
          loginUrl: getLoginUrl(req.get('origin')),
          temporaryPassword: tempPassword,
          expiresAt: temporaryPasswordExpiresAt,
          phone: created.user.phone,
        });
      } catch {
        console.error('[users/create] SMTP invitation delivery failed');
        apiError(
          res,
          'Account was created, but sending the invitation email failed. Click Resend Invite to retry.',
          502,
          { accountCreated: true, userId: created.user.id }
        );
        return;
      }
    }

    apiSuccess(
      res,
      {
        user: created.user,
        invitationSent: d.sendInvitation,
      },
      201
    );
  })
);

router.patch(
  '/:id',
  requireAuth,
  requirePermission('users:invite'),
  endpoint(async (req, res) => {
    const actor = req.user!;
    const id = String(req.params.id);
    check(id !== actor.sub, 'Another administrator must change your access.', 403);

    const d = updateUserSchema.parse(req.body);
    const normalizedPhone = d.phone ? normalizeIndianMobile(d.phone) : null;
    check(!d.phone || normalizedPhone, 'Enter a valid 10-digit Indian mobile number.', 400);

    const passwordHash = d.password ? await hashPassword(d.password) : undefined;

    const updated = await serial(async (tx) => {
      const previous = await tx.user.findUnique({
        where: { id },
        select: {
          id: true,
          email: true,
          name: true,
          phone: true,
          designation: true,
          role: true,
          isActive: true,
          departmentId: true,
          cloudProviderId: true,
          temporaryPasswordExpiresAt: true,
          dynamicRoles: assignmentAccess,
        },
      });
      check(previous, 'User not found.', 404);
      checkTenant(actor, previous, legacyRoleToScope(previous.role));
      checkGrant(actor, accountKeys(previous));

      if (d.password) {
        check(
          !previous.temporaryPasswordExpiresAt,
          'Pending invitation users must change their own password on first sign-in or use Resend Invite.',
          400
        );
      }

      if (d.email !== previous.email) {
        const dup = await tx.user.findUnique({
          where: { email: d.email },
          select: { id: true },
        });
        check(!dup || dup.id === id, 'Another account already uses this email.', 409);
      }

      if (normalizedPhone) {
        await assertUniquePhone(tx, normalizedPhone, id);
      }

      const roleChanged =
        (d.role !== undefined && d.role !== previous.role) ||
        (d.departmentId !== undefined && d.departmentId !== previous.departmentId) ||
        (d.cloudProviderId !== undefined && d.cloudProviderId !== previous.cloudProviderId);

      const nextRole = d.role ?? previous.role;
      const nextDeptId = d.departmentId !== undefined ? d.departmentId : previous.departmentId;
      const nextCspId =
        d.cloudProviderId !== undefined ? d.cloudProviderId : previous.cloudProviderId;

      if (roleChanged) {
        check(
          actor.role === Role.MAHAIT_ADMIN || actor.permissions?.includes('rbac:assign'),
          'Role assignment permission required.',
          403
        );
        checkTenant(
          actor,
          { departmentId: nextDeptId, cloudProviderId: nextCspId },
          legacyRoleToScope(nextRole)
        );
        checkGrant(actor, getLegacyDefaultPermissions(nextRole));
      }

      const credentialReset =
        passwordHash !== undefined || d.email !== previous.email;

      const user = await tx.user.update({
        where: { id },
        data: {
          name: d.name,
          email: d.email,
          phone: normalizedPhone,
          ...(d.designation !== undefined ? { designation: d.designation } : {}),
          isActive: d.isActive,
          role: nextRole,
          departmentId: nextDeptId,
          cloudProviderId: nextCspId,
          ...(passwordHash ? { passwordHash, temporaryPasswordExpiresAt: null } : {}),
          ...(credentialReset
            ? {
                resetCodeHash: null,
                resetCodeExpiresAt: null,
                resetAttempts: 0,
              }
            : {}),
          sessionVersion: { increment: 1 },
        },
        select: {
          id: true,
          email: true,
          name: true,
          phone: true,
          designation: true,
          role: true,
          isActive: true,
          departmentId: true,
          cloudProviderId: true,
          temporaryPasswordExpiresAt: true,
        },
      });

      if (roleChanged && previous.dynamicRoles.length > 0) {
        await tx.userDynamicRole.deleteMany({ where: { userId: id } });
      }

      await audit(tx, req, 'ACCESS_UPDATED', 'User', id, user, {
        id: previous.id,
        email: previous.email,
        name: previous.name,
        phone: previous.phone,
        role: previous.role,
        isActive: previous.isActive,
        departmentId: previous.departmentId,
        cloudProviderId: previous.cloudProviderId,
      });
      return user;
    });

    apiSuccess(res, { user: updated });
  })
);

router.post(
  '/:id/resend-invitation',
  requireAuth,
  requirePermission('users:invite'),
  endpoint(async (req, res) => {
    const actor = req.user!;
    const id = String(req.params.id);
    check(id !== actor.sub, 'You cannot resend an invitation to yourself.', 403);

    const tempPassword = generateTemporaryPassword();
    const passwordHash = await hashPassword(tempPassword);
    const temporaryPasswordExpiresAt = new Date(Date.now() + TEMP_PASSWORD_TTL_MS);

    const payload = await serial(async (tx) => {
      const target = await tx.user.findUnique({
        where: { id },
        select: {
          id: true,
          email: true,
          name: true,
          phone: true,
          role: true,
          isActive: true,
          departmentId: true,
          cloudProviderId: true,
          temporaryPasswordExpiresAt: true,
          department: { select: { name: true } },
          cloudProvider: { select: { name: true } },
          dynamicRoles: assignmentAccess,
        },
      });
      check(target, 'User not found.', 404);
      check(target.isActive, 'Reactivate this user before resending an invitation.', 400);
      check(
        target.temporaryPasswordExpiresAt !== null,
        'This user has already completed initial password setup.',
        400
      );
      checkTenant(actor, target, legacyRoleToScope(target.role));
      checkGrant(actor, accountKeys(target));

      await tx.user.update({
        where: { id },
        data: {
          passwordHash,
          temporaryPasswordExpiresAt,
          resetCodeHash: null,
          resetCodeExpiresAt: null,
          resetAttempts: 0,
          sessionVersion: { increment: 1 },
        },
      });

      await audit(tx, req, 'USER_INVITATION_RESENT', 'User', id, {
        email: target.email,
        expiresAt: temporaryPasswordExpiresAt.toISOString(),
      });

      const access = effectiveAccess(target.role, target, target.dynamicRoles);
      return {
        to: target.email,
        recipientName: target.name,
        phone: target.phone,
        organizationName:
          target.department?.name ?? target.cloudProvider?.name ?? 'MahaIT Platform',
        roleNames:
          access.dynamicRoles.length > 0
            ? access.dynamicRoles.map((r) => r.name)
            : [
                DEFAULT_ROLE_TEMPLATES.find((t) => t.legacyRole === target.role)?.name ??
                  target.role,
              ],
      };
    });

    try {
      await sendTemporaryPasswordEmail({
        ...payload,
        loginUrl: getLoginUrl(req.get('origin')),
        temporaryPassword: tempPassword,
        expiresAt: temporaryPasswordExpiresAt,
      });
    } catch {
      console.error('[users/resend-invitation] SMTP delivery failed');
      apiError(res, 'Failed to send invitation email. Please retry.', 502);
      return;
    }

    apiSuccess(res, {
      resent: true,
      expiresAt: temporaryPasswordExpiresAt.toISOString(),
    });
  })
);

router.delete(
  '/:id',
  requireAuth,
  requirePermission('users:invite'),
  endpoint(async (req, res) => {
    const actor = req.user!;
    const id = String(req.params.id);
    check(id !== actor.sub, 'You cannot delete your own account.', 403);

    const getTarget = async (tx: Prisma.TransactionClient) => {
      const existing = await tx.user.findUnique({
        where: { id },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          isActive: true,
          departmentId: true,
          cloudProviderId: true,
          dynamicRoles: assignmentAccess,
        },
      });
      check(existing, 'User not found.', 404);
      checkTenant(actor, existing, legacyRoleToScope(existing.role));
      checkGrant(actor, accountKeys(existing));
      const { dynamicRoles, ...summary } = existing;
      return summary;
    };

    try {
      await serial(async (tx) => {
        const existing = await getTarget(tx);
        await tx.user.delete({ where: { id } });
        await audit(
          tx,
          req,
          'USER_DELETED',
          'User',
          id,
          {
            email: existing.email,
            role: existing.role,
            deleted: true,
          },
          existing
        );
      });
      apiSuccess(res, { deleted: true, deactivated: false });
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === 'P2003') {
        await serial(async (tx) => {
          const existing = await getTarget(tx);
          const updated = await tx.user.update({
            where: { id },
            data: { isActive: false, sessionVersion: { increment: 1 } },
            select: { id: true, email: true, role: true, isActive: true },
          });
          await audit(tx, req, 'USER_DEACTIVATED', 'User', id, updated, existing);
        });
        apiSuccess(res, {
          deleted: false,
          deactivated: true,
          message:
            'User has linked portal history and was deactivated instead of permanently deleted.',
        });
        return;
      }
      throw err;
    }
  })
);

router.get('/me/activity', requireAuth, async (req, res) => {
  try {
    const userId = req.user!.sub;
    const logs = await prisma.auditLog.findMany({
      where: {
        OR: [{ actorId: userId }, { entityType: 'User', entityId: userId }],
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
      select: {
        id: true,
        action: true,
        entityType: true,
        ipAddress: true,
        createdAt: true,
      },
    });
    apiSuccess(res, { activity: logs });
  } catch {
    apiError(res, 'Failed to load account activity', 500);
  }
});

const bulkImportSchema = z.object({
  rows: z
    .array(
      z.object({
        name: z.string().trim().min(2).max(120),
        email: z.email().trim().toLowerCase(),
        phone: z.string().trim().optional(),
        designation: z.string().trim().max(150).optional(),
        roleCode: z.string().trim().min(2).max(60),
        sendInvitation: z.boolean().default(true),
        password: z.string().min(6).max(64).optional(),
      })
    )
    .min(1)
    .max(100),
});

router.post(
  '/bulk-import',
  requireAuth,
  requirePermission('users:invite'),
  endpoint(async (req, res) => {
    const actor = req.user!;
    const { rows } = bulkImportSchema.parse(req.body);
    const results: Array<{
      row: number;
      email: string;
      status: 'CREATED' | 'INVITED' | 'FAILED';
      message: string;
    }> = [];

    const allRoles = await prisma.dynamicRole.findMany({
      where: { isActive: true },
      select: { id: true, code: true, name: true, scope: true, departmentId: true, cloudProviderId: true },
    });

    for (let i = 0; i < rows.length; i++) {
      const item = rows[i];
      try {
        const normalizedPhone = item.phone ? normalizeIndianMobile(item.phone) : null;
        if (item.phone && !normalizedPhone) {
          results.push({ row: i + 1, email: item.email, status: 'FAILED', message: 'Invalid mobile number' });
          continue;
        }
        const matchedRole = allRoles.find(
          (r) =>
            r.code === item.roleCode &&
            (actor.role === Role.MAHAIT_ADMIN ||
              (actor.departmentId && (!r.departmentId || r.departmentId === actor.departmentId)) ||
              (actor.cloudProviderId && (!r.cloudProviderId || r.cloudProviderId === actor.cloudProviderId)))
        );
        if (!matchedRole) {
          results.push({ row: i + 1, email: item.email, status: 'FAILED', message: `Role code "${item.roleCode}" not found or out of scope` });
          continue;
        }
        const tenant = {
          departmentId: matchedRole.scope === RoleScope.DEPARTMENT ? actor.departmentId : null,
          cloudProviderId: matchedRole.scope === RoleScope.CSP ? actor.cloudProviderId : null,
        };
        if (matchedRole.scope === RoleScope.DEPARTMENT && !tenant.departmentId) {
          results.push({ row: i + 1, email: item.email, status: 'FAILED', message: 'Department context required for department role' });
          continue;
        }
        if (matchedRole.scope === RoleScope.CSP && !tenant.cloudProviderId) {
          results.push({ row: i + 1, email: item.email, status: 'FAILED', message: 'CSP context required for CSP role' });
          continue;
        }
        const existingEmail = await prisma.user.findUnique({ where: { email: item.email }, select: { id: true } });
        if (existingEmail) {
          results.push({ row: i + 1, email: item.email, status: 'FAILED', message: 'Email already exists' });
          continue;
        }

        const tempPass = item.sendInvitation ? generateTemporaryPassword() : null;
        const rawPass = tempPass ?? item.password;
        if (!rawPass || rawPass.length < 6) {
          results.push({ row: i + 1, email: item.email, status: 'FAILED', message: 'Password (6–64 chars) required when sendInvitation is false' });
          continue;
        }
        const passwordHash = await hashPassword(rawPass);
        const expiresAt = item.sendInvitation ? new Date(Date.now() + TEMP_PASSWORD_TTL_MS) : null;
        const legacyRole = deriveLegacyRoleFromDynamicRoles(matchedRole.scope, [matchedRole.code]);

        const created = await serial(async (tx) => {
          if (normalizedPhone) await assertUniquePhone(tx, normalizedPhone);
          const allowed = await grantableRoles(tx, actor, tenant, matchedRole.scope, [matchedRole.id]);
          const u = await tx.user.create({
            data: {
              name: item.name,
              email: item.email,
              phone: normalizedPhone,
              designation: item.designation ?? null,
              role: legacyRole,
              departmentId: tenant.departmentId,
              cloudProviderId: tenant.cloudProviderId,
              isActive: true,
              passwordHash,
              temporaryPasswordExpiresAt: expiresAt,
            },
            select: { id: true, email: true, name: true, phone: true },
          });
          await tx.userDynamicRole.createMany({
            data: allowed.map((r) => ({ userId: u.id, roleId: r.id, assignedById: actor.sub, isActive: true })),
          });
          await audit(tx, req, 'USER_BULK_IMPORTED', 'User', u.id, { email: u.email, role: matchedRole.code });
          return { u, allowed };
        });

        if (item.sendInvitation && tempPass && expiresAt) {
          await sendTemporaryPasswordEmail({
            to: created.u.email,
            recipientName: created.u.name,
            organizationName: 'MahaIT Cloud Portal',
            roleNames: created.allowed.map((r) => r.name),
            loginUrl: getLoginUrl(req.get('origin')),
            temporaryPassword: tempPass,
            expiresAt,
            phone: created.u.phone,
          }).catch(() => undefined);
          results.push({ row: i + 1, email: item.email, status: 'INVITED', message: 'Created & invitation emailed' });
        } else {
          results.push({ row: i + 1, email: item.email, status: 'CREATED', message: 'Created with manual password' });
        }
      } catch (err) {
        results.push({
          row: i + 1,
          email: item.email,
          status: 'FAILED',
          message: err instanceof Error ? err.message : 'Failed to create user',
        });
      }
    }

    const summary = {
      total: results.length,
      created: results.filter((r) => r.status === 'CREATED').length,
      invited: results.filter((r) => r.status === 'INVITED').length,
      failed: results.filter((r) => r.status === 'FAILED').length,
    };
    apiSuccess(res, { summary, results });
  })
);

export default router;
