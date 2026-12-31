import { Router } from 'express';
import { Prisma, Role, RoleScope } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { apiSuccess } from '../lib/rbac';
import {
  PERMISSION_CATALOG,
  DEFAULT_ROLE_TEMPLATES,
  RETIRED_ROLE_CODES,
  systemTemplate,
  ensureRbacSeeded,
  effectiveAccess,
  legacyRoleToScope,
  validatePermissionsForScope,
} from '../lib/permissions';
import { audit, check, endpoint, serial } from '../lib/workflow';
import { requireAuth, requireAnyPermission, requirePermission } from '../middleware/auth';

const router = Router();

type Tenant = { departmentId: string | null; cloudProviderId: string | null };
type Actor = Tenant & { role: Role; permissions?: string[] };

export function tenantFilter(actor: Actor) {
  if (actor.role.startsWith('DEPT_')) {
    check(actor.departmentId, 'Missing department.', 403);
    return { departmentId: actor.departmentId, cloudProviderId: null };
  }
  if (actor.role === Role.CSP_PROVIDER) {
    check(actor.cloudProviderId, 'Missing provider.', 403);
    return { cloudProviderId: actor.cloudProviderId, departmentId: null };
  }
  return {};
}

export function checkTenant(actor: Actor, target: Tenant, scope: RoleScope) {
  check(scope !== RoleScope.PLATFORM && scope !== RoleScope.GLOBAL_AUDIT, 'This scope cannot be delegated.', 403);
  check((scope === RoleScope.DEPARTMENT) === !!target.departmentId &&
    (scope === RoleScope.CSP) === !!target.cloudProviderId, 'Invalid organisation for this scope.', 400);
  if (actor.role === Role.MAHAIT_ADMIN) return;
  const tenant = tenantFilter(actor);
  check(legacyRoleToScope(actor.role) === scope &&
    tenant.departmentId === target.departmentId && tenant.cloudProviderId === target.cloudProviderId,
    'You can only manage users in your own organisation.', 403);
}

export function checkGrant(actor: Actor, keys: string[]) {
  check(actor.role === Role.MAHAIT_ADMIN || keys.every(key => actor.permissions?.includes(key)),
    'You cannot manage permissions you do not hold.', 403);
}

export const roleAccess = {
  permissions: { select: { permission: { select: { key: true } } } },
} as const;
export const assignmentAccess = {
  select: { isActive: true, role: { include: roleAccess } },
} as const;

type AccountAccess = Prisma.UserGetPayload<{ select: {
  role: true; departmentId: true; cloudProviderId: true; dynamicRoles: typeof assignmentAccess;
} }>;
export function accountKeys(account: AccountAccess) {
  return effectiveAccess(account.role, account, account.dynamicRoles).permissions;
}

export async function grantableRoles(tx: Prisma.TransactionClient, actor: Actor,
  target: Tenant, scope: RoleScope, ids: string[]) {
  checkTenant(actor, target, scope);
  const roles = await tx.dynamicRole.findMany({
    where: { id: { in: ids }, isActive: true, scope }, include: roleAccess,
  });
  check(roles.length === ids.length, 'Missing, inactive or incompatible role.', 400);
  for (const role of roles) {
    if (role.isSystem) {
      const template = systemTemplate(role.code, scope);
      check(template && !role.departmentId && !role.cloudProviderId, 'Invalid built-in role.', 400);
      check(role.permissions.every(p => template.permissions.includes(p.permission.key)),
        'Built-in role permissions need synchronisation.', 400);
    }
    check(role.isSystem || (scope !== RoleScope.DEPARTMENT || !!role.departmentId) &&
      (scope !== RoleScope.CSP || !!role.cloudProviderId), 'Missing role organisation.', 400);
    check((!role.departmentId || role.departmentId === target.departmentId) &&
      (!role.cloudProviderId || role.cloudProviderId === target.cloudProviderId),
      'Role belongs to another organisation.', 403);
    const keys = role.permissions.map(p => p.permission.key);
    check(validatePermissionsForScope(scope, keys).ok, 'Invalid permissions for this scope.', 400);
    checkGrant(actor, keys);
  }
  return roles.map(({ id, code, name, scope, isSystem }) => ({
    id, code, scope, name: isSystem ? systemTemplate(code, scope)!.name : name,
  }));
}


const createRoleSchema = z.object({
  code: z
    .string()
    .trim()
    .min(3)
    .max(60)
    .regex(
      /^[A-Z0-9_]+$/,
      'Code must contain only uppercase letters, numbers, and underscores'
    ),
  name: z.string().trim().min(3).max(120),
  description: z.string().trim().max(400).optional(),
  scope: z.nativeEnum(RoleScope),
  departmentId: z.string().trim().min(1).nullable().optional(),
  cloudProviderId: z.string().trim().min(1).nullable().optional(),
  permissionKeys: z.array(z.string().trim().min(1)).min(1),
});

const updateRoleSchema = z.object({
  name: z.string().trim().min(3).max(120).optional(),
  description: z.string().trim().max(400).nullable().optional(),
  isActive: z.boolean().optional(),
  permissionKeys: z.array(z.string().trim().min(1)).min(1).optional(),
});

const assignUserRolesSchema = z.object({
  roleIds: z.array(z.string().trim().min(1)).max(100),
});

router.get(
  '/permissions',
  requireAuth,
  requireAnyPermission('rbac:read', 'rbac:manage', 'rbac:assign', 'users:invite'),
  endpoint(async (req, res) => {
    const scopeParam = req.query.scope as RoleScope | undefined;
    const tenant = tenantFilter(req.user!);
    const effectiveScope = tenant.departmentId || tenant.cloudProviderId
      ? legacyRoleToScope(req.user!.role) : scopeParam;

    const permissions = PERMISSION_CATALOG.filter((p) =>
      effectiveScope ? p.allowedScopes.includes(effectiveScope) : true
    );

    apiSuccess(res, { permissions });
  })
);

router.get(
  '/roles',
  requireAuth,
  requireAnyPermission('rbac:read', 'rbac:manage', 'rbac:assign', 'users:invite'),
  endpoint(async (req, res) => {
    const user = req.user!;
    const tenant = tenantFilter(user);
    const isDeptScoped =
      user.role === Role.DEPT_NODAL_OFFICER ||
      user.role === Role.DEPT_APPROVING_AUTH;
    const isCspScoped = user.role === Role.CSP_PROVIDER;
    const scopeParam = req.query.scope as RoleScope | undefined;
    const deptParam =
      typeof req.query.departmentId === 'string' && req.query.departmentId.trim()
        ? req.query.departmentId.trim()
        : undefined;

    const where = isDeptScoped
      ? {
          scope: RoleScope.DEPARTMENT,
          cloudProviderId: null,
          OR: [{ departmentId: tenant.departmentId! }, { departmentId: null, isSystem: true }],
        }
      : isCspScoped
        ? {
            scope: RoleScope.CSP,
            departmentId: null,
            OR: [
              { cloudProviderId: tenant.cloudProviderId! },
              { cloudProviderId: null, isSystem: true },
            ],
          }
        : {
          ...(scopeParam && Object.values(RoleScope).includes(scopeParam)
            ? { scope: scopeParam }
            : {}),
          ...(deptParam === 'GLOBAL'
            ? { departmentId: null }
            : deptParam
              ? { departmentId: deptParam }
              : {}),
        };

    const roles = await prisma.dynamicRole.findMany({
      where: { AND: [where, { OR: [
        { isSystem: false, scope: { in: [RoleScope.MAHAIT, RoleScope.DEPARTMENT, RoleScope.CSP] } },
        ...DEFAULT_ROLE_TEMPLATES.map(({ code, scope }) => ({
          isSystem: true, code, scope, departmentId: null, cloudProviderId: null,
        })),
      ] }] },
      include: {
        department: { select: { id: true, code: true, name: true } },
        cloudProvider: { select: { id: true, name: true } },
        permissions: {
          select: {
            permission: {
              select: { key: true, module: true, description: true },
            },
          },
        },
        _count: {
          select: {
            assignments: { where: { isActive: true, user: tenant } },
          },
        },
      },
      orderBy: [{ isSystem: 'desc' }, { scope: 'asc' }, { name: 'asc' }],
    });

    apiSuccess(res, {
      roles: roles.map((r) => ({
        id: r.id,
        code: r.code,
        name: r.isSystem ? systemTemplate(r.code, r.scope)!.name : r.name,
        description: r.description,
        scope: r.scope,
        departmentId: r.departmentId,
        cloudProviderId: r.cloudProviderId,
        cloudProvider: r.cloudProvider,
        department: r.department,
        isSystem: r.isSystem,
        isActive: r.isActive,
        activeUsersCount: r._count.assignments,
        permissions: r.permissions.map((p) => p.permission.key).sort(),
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
      })),
    });
  })
);

router.post(
  '/seed',
  requireAuth,
  requirePermission('rbac:manage'),
  endpoint(async (req, res) => {
    check(
      req.user!.role === Role.MAHAIT_ADMIN,
      'Only platform administrators can bootstrap RBAC defaults.',
      403
    );
    const result = await ensureRbacSeeded();
    apiSuccess(res, result);
  })
);

router.post(
  '/roles',
  requireAuth,
  requirePermission('rbac:manage'),
  endpoint(async (req, res) => {
    const user = req.user!;
    const data = createRoleSchema.parse(req.body);
    check(!DEFAULT_ROLE_TEMPLATES.some(t => t.code === data.code) && !RETIRED_ROLE_CODES.includes(data.code),
      'This role code is reserved.', 400);
    const isPlatformAdmin = user.role === Role.MAHAIT_ADMIN;
    const targetDeptId = data.departmentId ?? (isPlatformAdmin ? null : user.departmentId);
    const targetCspId = data.cloudProviderId ?? (isPlatformAdmin ? null : user.cloudProviderId);
    check(!targetDeptId || data.scope === RoleScope.DEPARTMENT, 'Invalid department.', 400);
    check(!targetCspId || data.scope === RoleScope.CSP, 'Invalid provider.', 400);
    checkTenant(user, { departmentId: targetDeptId, cloudProviderId: targetCspId }, data.scope);
    checkGrant(user, data.permissionKeys);

    const permCheck = validatePermissionsForScope(
      data.scope,
      data.permissionKeys
    );
    check(permCheck.ok, permCheck.ok ? '' : permCheck.error, 400);

    const created = await serial(async (tx) => {
      if (targetDeptId) {
        const dept = await tx.department.findUnique({
          where: { id: targetDeptId },
          select: { id: true },
        });
        check(dept, 'Department not found', 404);
      }

      if (targetCspId) {
        check(await tx.cloudProvider.findUnique({ where: { id: targetCspId }, select: { id: true } }),
          'Provider not found', 404);
      }
      const duplicate = await tx.dynamicRole.findFirst({
        where: {
          code: data.code,
          departmentId: targetDeptId,
          cloudProviderId: targetCspId,
        },
        select: { id: true },
      });
      check(
        !duplicate,
        `A role with code "${data.code}" already exists in this scope.`,
        409
      );

      // Ensure permission records exist before mapping.
      for (const key of permCheck.validKeys) {
        const def = PERMISSION_CATALOG.find((p) => p.key === key)!;
        await tx.permission.upsert({
          where: { key },
          update: {},
          create: {
            key: def.key,
            module: def.module,
            description: def.description,
            allowedScopes: def.allowedScopes,
          },
        });
      }

      const perms = await tx.permission.findMany({
        where: { key: { in: permCheck.validKeys } },
        select: { id: true, key: true },
      });

      const role = await tx.dynamicRole.create({
        data: {
          code: data.code,
          name: data.name,
          description: data.description ?? null,
          scope: data.scope,
          departmentId: targetDeptId,
          cloudProviderId: targetCspId,
          isSystem: false,
          isActive: true,
          createdById: user.sub,
          permissions: {
            create: perms.map((p) => ({ permissionId: p.id })),
          },
        },
        include: {
          department: { select: { id: true, code: true, name: true } },
          permissions: { select: { permission: { select: { key: true } } } },
        },
      });

      await audit(tx, req, 'ROLE_CREATED', 'DynamicRole', role.id, {
        code: role.code,
        name: role.name,
        scope: role.scope,
        departmentId: role.departmentId,
        cloudProviderId: role.cloudProviderId,
        permissions: permCheck.validKeys,
      });

      return role;
    });

    apiSuccess(
      res,
      {
        role: {
          id: created.id,
          code: created.code,
          name: created.name,
          description: created.description,
          scope: created.scope,
          departmentId: created.departmentId,
          cloudProviderId: created.cloudProviderId,
          department: created.department,
          isSystem: created.isSystem,
          isActive: created.isActive,
          activeUsersCount: 0,
          permissions: created.permissions.map((p) => p.permission.key).sort(),
        },
      },
      201
    );
  })
);

router.patch(
  '/roles/:id',
  requireAuth,
  requirePermission('rbac:manage'),
  endpoint(async (req, res) => {
    const user = req.user!;
    const roleId = String(req.params.id);
    const data = updateRoleSchema.parse(req.body);
    const isPlatformAdmin = user.role === Role.MAHAIT_ADMIN;

    const updated = await serial(async (tx) => {
      const existing = await tx.dynamicRole.findUnique({
        where: { id: roleId },
        include: {
          ...roleAccess,
          assignments: { where: { isActive: true }, select: { userId: true } },
        },
      });
      check(existing, 'Role not found', 404);
      check(!existing.isSystem, 'Built-in role templates cannot be modified.', 403);
      checkTenant(user, existing, existing.scope);
      check(!existing.assignments.some(a => a.userId === user.sub),
        'Another administrator must modify your assigned roles.', 403);
      if (!isPlatformAdmin) {
        checkGrant(user, existing.permissions.map(p => p.permission.key));
        checkGrant(user, data.permissionKeys ?? []);
      }

      let validPermKeys: string[] | undefined;
      if (data.permissionKeys) {
        const permCheck = validatePermissionsForScope(
          existing.scope,
          data.permissionKeys
        );
        check(permCheck.ok, permCheck.ok ? '' : permCheck.error, 400);
        validPermKeys = permCheck.validKeys;
      }

      if (validPermKeys) {
        for (const key of validPermKeys) {
          const def = PERMISSION_CATALOG.find((p) => p.key === key)!;
          await tx.permission.upsert({
            where: { key },
            update: {},
            create: {
              key: def.key,
              module: def.module,
              description: def.description,
              allowedScopes: def.allowedScopes,
            },
          });
        }
        const perms = await tx.permission.findMany({
          where: { key: { in: validPermKeys } },
          select: { id: true },
        });
        await tx.dynamicRolePermission.deleteMany({ where: { roleId } });
        await tx.dynamicRolePermission.createMany({
          data: perms.map((p) => ({ roleId, permissionId: p.id })),
        });
      }

      const role = await tx.dynamicRole.update({
        where: { id: roleId },
        data: {
          ...(data.name !== undefined ? { name: data.name } : {}),
          ...(data.description !== undefined
            ? { description: data.description }
            : {}),
          ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
        },
        include: {
          department: { select: { id: true, code: true, name: true } },
          permissions: { select: { permission: { select: { key: true } } } },
        },
      });

      const affectedUserIds = existing.assignments.map((a) => a.userId);
      if (affectedUserIds.length > 0) {
        await tx.user.updateMany({
          where: { id: { in: affectedUserIds } },
          data: { sessionVersion: { increment: 1 } },
        });
      }

      await audit(
        tx,
        req,
        'ROLE_PERMISSIONS_UPDATED',
        'DynamicRole',
        roleId,
        {
          name: role.name,
          isActive: role.isActive,
          permissions: role.permissions.map((p) => p.permission.key).sort(),
        },
        {
          name: existing.name,
          isActive: existing.isActive,
          permissions: existing.permissions
            .map((p) => p.permission.key)
            .sort(),
        }
      );

      return role;
    });

    apiSuccess(res, {
      role: {
        id: updated.id,
        code: updated.code,
        name: updated.name,
        description: updated.description,
        scope: updated.scope,
        departmentId: updated.departmentId,
        cloudProviderId: updated.cloudProviderId,
        department: updated.department,
        isSystem: updated.isSystem,
        isActive: updated.isActive,
        permissions: updated.permissions.map((p) => p.permission.key).sort(),
      },
    });
  })
);

router.post(
  '/users/:id/roles',
  requireAuth,
  requirePermission('rbac:assign'),
  endpoint(async (req, res) => {
    const actor = req.user!;
    const targetUserId = String(req.params.id);
    const { roleIds } = assignUserRolesSchema.parse(req.body);
    const uniqueRoleIds = [...new Set(roleIds)];

    check(
      targetUserId !== actor.sub,
      'Another administrator must modify your assigned roles.',
      403
    );

    const updatedRoles = await serial(async (tx) => {
      const targetUser = await tx.user.findUnique({
        where: { id: targetUserId },
        select: { role: true, departmentId: true, cloudProviderId: true, dynamicRoles: assignmentAccess },
      });
      check(targetUser, 'User not found', 404);
      const roles = await grantableRoles(tx, actor, targetUser, legacyRoleToScope(targetUser.role), uniqueRoleIds);
      checkGrant(actor, accountKeys(targetUser));
      check(roles.length || targetUser.dynamicRoles.length, 'No dynamic assignments to revoke.', 400);
      // Retain inactive history so revocation cannot restore legacy defaults.
      await tx.userDynamicRole.updateMany({
        where: { userId: targetUserId, isActive: true }, data: { isActive: false },
      });
      for (const roleId of uniqueRoleIds) {
        await tx.userDynamicRole.upsert({
          where: { userId_roleId: { userId: targetUserId, roleId } },
          update: { isActive: true, assignedById: actor.sub, assignedAt: new Date() },
          create: { userId: targetUserId, roleId, assignedById: actor.sub },
        });
      }
      await tx.user.update({
        where: { id: targetUserId },
        data: { sessionVersion: { increment: 1 } },
      });

      await audit(
        tx,
        req,
        'USER_ROLE_ASSIGNED',
        'User',
        targetUserId,
        {
          roles: roles.map((r) => ({ id: r.id, code: r.code, name: r.name })),
        },
        {
          roles: targetUser.dynamicRoles.filter(d => d.isActive).map(d => d.role.code),
        }
      );

      return roles;
    });

    apiSuccess(res, {
      userId: targetUserId,
      assignedRoles: updatedRoles,
    });
  })
);

const cloneRoleSchema = z.object({
  code: z
    .string()
    .trim()
    .min(3)
    .max(60)
    .regex(/^[A-Z0-9_]+$/, 'Code must contain only uppercase letters, numbers, and underscores'),
  name: z.string().trim().min(3).max(120),
  description: z.string().trim().max(400).optional(),
});

router.post(
  '/roles/:id/clone',
  requireAuth,
  requirePermission('rbac:manage'),
  endpoint(async (req, res) => {
    const user = req.user!;
    const sourceId = String(req.params.id);
    const data = cloneRoleSchema.parse(req.body);
    check(
      !DEFAULT_ROLE_TEMPLATES.some((t) => t.code === data.code) &&
        !RETIRED_ROLE_CODES.includes(data.code),
      'This role code is reserved.',
      400
    );

    const cloned = await serial(async (tx) => {
      const source = await tx.dynamicRole.findUnique({
        where: { id: sourceId },
        include: { permissions: { select: { permissionId: true, permission: { select: { key: true } } } } },
      });
      check(source, 'Source role not found.', 404);
      check(
        source.scope !== RoleScope.PLATFORM && source.scope !== RoleScope.GLOBAL_AUDIT,
        'Platform and global audit roles cannot be cloned.',
        403
      );
      const isPlatformAdmin = user.role === Role.MAHAIT_ADMIN;
      const targetDeptId = isPlatformAdmin ? source.departmentId : user.departmentId;
      const targetCspId = isPlatformAdmin ? source.cloudProviderId : user.cloudProviderId;
      checkTenant(user, { departmentId: targetDeptId, cloudProviderId: targetCspId }, source.scope);
      const permKeys = source.permissions.map((p) => p.permission.key);
      checkGrant(user, permKeys);

      const created = await tx.dynamicRole.create({
        data: {
          code: data.code,
          name: data.name,
          description: data.description ?? source.description ?? `Cloned from ${source.name}`,
          scope: source.scope,
          departmentId: targetDeptId,
          cloudProviderId: targetCspId,
          isSystem: false,
          isActive: true,
          createdById: user.sub,
          permissions: {
            create: source.permissions.map((p) => ({ permissionId: p.permissionId })),
          },
        },
        include: {
          department: { select: { id: true, code: true, name: true } },
          cloudProvider: { select: { id: true, code: true, name: true } },
          permissions: { select: { permission: { select: { key: true } } } },
        },
      });

      await audit(tx, req, 'ROLE_CLONED', 'DynamicRole', created.id, {
        sourceRoleId: source.id,
        sourceCode: source.code,
        code: created.code,
        name: created.name,
        permissions: permKeys,
      });

      return {
        id: created.id,
        code: created.code,
        name: created.name,
        description: created.description,
        scope: created.scope,
        departmentId: created.departmentId,
        cloudProviderId: created.cloudProviderId,
        department: created.department,
        cloudProvider: created.cloudProvider,
        isSystem: false,
        isActive: true,
        activeUsersCount: 0,
        permissions: created.permissions.map((p) => p.permission.key).sort(),
      };
    });

    apiSuccess(res, { role: cloned }, 201);
  })
);

export default router;
