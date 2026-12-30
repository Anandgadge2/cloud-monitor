import { Router } from 'express';
import { Role, RoleScope } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { apiError, apiSuccess } from '../lib/rbac';
import {
  PERMISSION_CATALOG,
  ensureRbacSeeded,
  invalidateAccessCache,
  validatePermissionsForScope,
} from '../lib/permissions';
import { audit, check, endpoint, serial } from '../lib/workflow';
import { requireAuth, requirePermission } from '../middleware/auth';

const router = Router();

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
  permissionKeys: z.array(z.string().trim().min(1)).min(1),
});

const updateRoleSchema = z.object({
  name: z.string().trim().min(3).max(120).optional(),
  description: z.string().trim().max(400).nullable().optional(),
  isActive: z.boolean().optional(),
  permissionKeys: z.array(z.string().trim().min(1)).min(1).optional(),
});

const assignUserRolesSchema = z.object({
  roleIds: z.array(z.string().trim().min(1)).min(1),
});

router.get(
  '/permissions',
  requireAuth,
  requirePermission('rbac:read'),
  endpoint(async (req, res) => {
    const scopeParam = req.query.scope as RoleScope | undefined;
    const isPlatformAdmin = req.user!.role === Role.MAHAIT_ADMIN;
    const isCspUser = req.user!.role === Role.CSP_PROVIDER;
    const effectiveScope = isPlatformAdmin
      ? scopeParam && Object.values(RoleScope).includes(scopeParam)
        ? scopeParam
        : undefined
      : isCspUser
        ? RoleScope.CSP
        : RoleScope.DEPARTMENT;

    const permissions = PERMISSION_CATALOG.filter((p) =>
      effectiveScope ? p.allowedScopes.includes(effectiveScope) : true
    );

    apiSuccess(res, { permissions });
  })
);

router.get(
  '/roles',
  requireAuth,
  requirePermission('rbac:read'),
  endpoint(async (req, res) => {
    const user = req.user!;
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
          OR: [{ departmentId: user.departmentId! }, { departmentId: null }],
        }
      : isCspScoped
        ? {
            scope: RoleScope.CSP,
            OR: [
              { cloudProviderId: user.cloudProviderId! },
              { cloudProviderId: null },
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
      where,
      include: {
        department: { select: { id: true, code: true, name: true } },
        permissions: {
          select: {
            permission: {
              select: { key: true, module: true, description: true },
            },
          },
        },
        _count: {
          select: {
            assignments: { where: { isActive: true } },
          },
        },
      },
      orderBy: [{ isSystem: 'desc' }, { scope: 'asc' }, { name: 'asc' }],
    });

    apiSuccess(res, {
      roles: roles.map((r) => ({
        id: r.id,
        code: r.code,
        name: r.name,
        description: r.description,
        scope: r.scope,
        departmentId: r.departmentId,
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
    invalidateAccessCache();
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
    const isPlatformAdmin = user.role === Role.MAHAIT_ADMIN;
    const isCspAdmin = user.role === Role.CSP_PROVIDER;

    const targetDeptId = isPlatformAdmin
      ? data.scope === RoleScope.DEPARTMENT
        ? (data.departmentId ?? null)
        : null
      : isCspAdmin
        ? null
        : user.departmentId;

    const targetCspId =
      isCspAdmin && data.scope === RoleScope.CSP
        ? user.cloudProviderId
        : null;

    if (isCspAdmin) {
      check(
        data.scope === RoleScope.CSP && !!targetCspId,
        'CSP administrators can only create CSP-scoped roles.',
        403
      );
    } else if (!isPlatformAdmin) {
      check(
        data.scope === RoleScope.DEPARTMENT && !!targetDeptId,
        'Department administrators can only create roles inside their own department.',
        403
      );
    }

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

    const existing = await prisma.dynamicRole.findUnique({
      where: { id: roleId },
      include: {
        permissions: { select: { permission: { select: { key: true } } } },
        assignments: { select: { userId: true } },
      },
    });
    if (!existing) {
      apiError(res, 'Role not found', 404);
      return;
    }

    if (user.role === Role.CSP_PROVIDER) {
      check(
        !existing.isSystem &&
          existing.scope === RoleScope.CSP &&
          existing.cloudProviderId === user.cloudProviderId,
        'You can only modify custom roles inside your own cloud provider.',
        403
      );
    } else if (!isPlatformAdmin) {
      check(
        !existing.isSystem &&
          existing.scope === RoleScope.DEPARTMENT &&
          existing.departmentId === user.departmentId,
        'You can only modify custom roles inside your own department.',
        403
      );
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

    const updated = await serial(async (tx) => {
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

    invalidateAccessCache();

    apiSuccess(res, {
      role: {
        id: updated.id,
        code: updated.code,
        name: updated.name,
        description: updated.description,
        scope: updated.scope,
        departmentId: updated.departmentId,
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

    const isPlatformAdmin = actor.role === Role.MAHAIT_ADMIN;

    const targetUser = await prisma.user.findUnique({
      where: { id: targetUserId },
      select: {
        id: true,
        email: true,
        role: true,
        departmentId: true,
        cloudProviderId: true,
        dynamicRoles: {
          where: { isActive: true },
          select: { role: { select: { id: true, code: true, name: true } } },
        },
      },
    });
    if (!targetUser) {
      apiError(res, 'User not found', 404);
      return;
    }

    if (!isPlatformAdmin) {
      check(
        targetUser.departmentId === actor.departmentId && !!actor.departmentId,
        'You can only assign roles to users within your own department.',
        403
      );
    }

    const roles = await prisma.dynamicRole.findMany({
      where: { id: { in: uniqueRoleIds }, isActive: true },
      select: { id: true, code: true, name: true, scope: true, departmentId: true },
    });
    check(
      roles.length === uniqueRoleIds.length,
      'One or more selected roles are missing or inactive.',
      400
    );

    for (const r of roles) {
      if (targetUser.departmentId) {
        check(
          r.scope === RoleScope.DEPARTMENT &&
            (r.departmentId === null || r.departmentId === targetUser.departmentId),
          `Role "${r.name}" does not belong to the user's department.`,
          400
        );
      } else if (targetUser.cloudProviderId) {
        check(
          r.scope === RoleScope.CSP,
          `Role "${r.name}" is not valid for a CSP user.`,
          400
        );
      } else {
        check(isPlatformAdmin, 'Insufficient scope for this role assignment.', 403);
        check(
          r.scope === RoleScope.PLATFORM ||
            r.scope === RoleScope.MAHAIT ||
            r.scope === RoleScope.GLOBAL_AUDIT,
          `Role "${r.name}" (${r.scope}) cannot be assigned to a platform/internal user.`,
          400
        );
      }
    }

    const updatedRoles = await serial(async (tx) => {
      await tx.userDynamicRole.deleteMany({ where: { userId: targetUserId } });
      await tx.userDynamicRole.createMany({
        data: uniqueRoleIds.map((roleId) => ({
          userId: targetUserId,
          roleId,
          assignedById: actor.sub,
          isActive: true,
        })),
      });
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
          roles: targetUser.dynamicRoles.map((d) => d.role),
        }
      );

      return roles;
    });

    invalidateAccessCache(targetUserId);

    apiSuccess(res, {
      userId: targetUserId,
      assignedRoles: updatedRoles,
    });
  })
);

export default router;
