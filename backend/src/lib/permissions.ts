import { Role, RoleScope } from '@prisma/client';
import { prisma } from './prisma';

export interface PermissionDefinition {
  key: string;
  module: string;
  description: string;
  allowedScopes: RoleScope[];
}

export interface DefaultRoleTemplate {
  code: string;
  name: string;
  description: string;
  scope: RoleScope;
  legacyRole: Role;
  permissions: string[];
}

export const PERMISSION_CATALOG: PermissionDefinition[] = [
  // Departments & Projects
  {
    key: 'departments:read',
    module: 'departments',
    description: 'View departments and project registers within allowed scope',
    allowedScopes: [
      RoleScope.PLATFORM,
      RoleScope.MAHAIT,
      RoleScope.DEPARTMENT,
      RoleScope.GLOBAL_AUDIT,
    ],
  },
  {
    key: 'departments:create',
    module: 'departments',
    description: 'Register departments and projects',
    allowedScopes: [RoleScope.PLATFORM, RoleScope.DEPARTMENT],
  },
  {
    key: 'departments:approve',
    module: 'departments',
    description: 'Approve or reject department and project onboarding',
    allowedScopes: [RoleScope.PLATFORM, RoleScope.MAHAIT],
  },

  // Cloud Providers & Rate Cards
  {
    key: 'providers:read',
    module: 'providers',
    description: 'View CSP profiles, KYC metadata, and rate cards',
    allowedScopes: [
      RoleScope.PLATFORM,
      RoleScope.MAHAIT,
      RoleScope.DEPARTMENT,
      RoleScope.CSP,
      RoleScope.GLOBAL_AUDIT,
    ],
  },
  {
    key: 'providers:manage',
    module: 'providers',
    description: 'Submit CSP onboarding KYC, rate cards, and compliance docs',
    allowedScopes: [RoleScope.PLATFORM, RoleScope.CSP],
  },
  {
    key: 'providers:approve',
    module: 'providers',
    description: 'Verify and approve CSP onboarding and rate-card SKUs',
    allowedScopes: [RoleScope.PLATFORM, RoleScope.MAHAIT],
  },

  // Requisitions & Work Orders
  {
    key: 'requisitions:read',
    module: 'requisitions',
    description: 'View cloud requisitions and issued work orders',
    allowedScopes: [
      RoleScope.PLATFORM,
      RoleScope.MAHAIT,
      RoleScope.DEPARTMENT,
      RoleScope.CSP,
      RoleScope.GLOBAL_AUDIT,
    ],
  },
  {
    key: 'requisitions:create',
    module: 'requisitions',
    description: 'Draft and submit department cloud requisitions',
    allowedScopes: [RoleScope.PLATFORM, RoleScope.DEPARTMENT],
  },
  {
    key: 'requisitions:dept_review',
    module: 'requisitions',
    description: 'Conduct internal department technical or budget review',
    allowedScopes: [RoleScope.PLATFORM, RoleScope.DEPARTMENT],
  },
  {
    key: 'requisitions:dept_approve',
    module: 'requisitions',
    description: 'Grant departmental administrative & financial sanction',
    allowedScopes: [RoleScope.PLATFORM, RoleScope.DEPARTMENT],
  },
  {
    key: 'requisitions:tech_review',
    module: 'requisitions',
    description: 'Perform MahaIT technical scrutiny and BoQ verification',
    allowedScopes: [RoleScope.PLATFORM, RoleScope.MAHAIT],
  },
  {
    key: 'workorders:issue',
    module: 'requisitions',
    description: 'Sanction and issue official Work Order PDFs',
    allowedScopes: [RoleScope.PLATFORM, RoleScope.MAHAIT],
  },

  // Usage, Invoices & Two-Leg Payments
  {
    key: 'usage:submit',
    module: 'invoices',
    description: 'Upload monthly usage sheets against active Work Orders',
    allowedScopes: [RoleScope.PLATFORM, RoleScope.CSP],
  },
  {
    key: 'invoices:read',
    module: 'invoices',
    description: 'View invoices, TDS breakups, and payment ledger status',
    allowedScopes: [
      RoleScope.PLATFORM,
      RoleScope.MAHAIT,
      RoleScope.DEPARTMENT,
      RoleScope.CSP,
      RoleScope.GLOBAL_AUDIT,
    ],
  },
  {
    key: 'invoices:submit',
    module: 'invoices',
    description: 'Submit GST tax invoices against approved usage',
    allowedScopes: [RoleScope.PLATFORM, RoleScope.CSP],
  },
  {
    key: 'invoices:verify',
    module: 'invoices',
    description: 'Confirm service delivery and verify invoice against rate cards',
    allowedScopes: [RoleScope.PLATFORM, RoleScope.MAHAIT, RoleScope.DEPARTMENT],
  },
  {
    key: 'invoices:leg1_remit',
    module: 'invoices',
    description: 'Record Leg 1 Department-to-MahaIT/Treasury payment advice & UTR',
    allowedScopes: [RoleScope.PLATFORM, RoleScope.MAHAIT, RoleScope.DEPARTMENT],
  },
  {
    key: 'invoices:leg2_disburse',
    module: 'invoices',
    description: 'Disburse Leg 2 net payable amount to CSP with TDS deductions',
    allowedScopes: [RoleScope.PLATFORM, RoleScope.MAHAIT],
  },

  // Office Management & Workload
  {
    key: 'office:read',
    module: 'office',
    description: 'View officer directory, workloads, and project assignments',
    allowedScopes: [
      RoleScope.PLATFORM,
      RoleScope.MAHAIT,
      RoleScope.DEPARTMENT,
      RoleScope.GLOBAL_AUDIT,
    ],
  },
  {
    key: 'office:reassign',
    module: 'office',
    description: 'Transfer pending work and rebalance workloads across officers',
    allowedScopes: [RoleScope.PLATFORM, RoleScope.MAHAIT, RoleScope.DEPARTMENT],
  },

  // Reports & Audit
  {
    key: 'reports:read',
    module: 'audit',
    description: 'View aging dashboards and filtered operational reports',
    allowedScopes: [
      RoleScope.PLATFORM,
      RoleScope.MAHAIT,
      RoleScope.DEPARTMENT,
      RoleScope.CSP,
      RoleScope.GLOBAL_AUDIT,
    ],
  },
  {
    key: 'audit:read',
    module: 'audit',
    description: 'Read immutable audit logs within allowed scope',
    allowedScopes: [
      RoleScope.PLATFORM,
      RoleScope.MAHAIT,
      RoleScope.DEPARTMENT,
      RoleScope.GLOBAL_AUDIT,
    ],
  },

  // Dynamic RBAC & Invites
  {
    key: 'rbac:read',
    module: 'rbac',
    description: 'View roles, sub-roles, permissions, and pending invites',
    allowedScopes: [
      RoleScope.PLATFORM,
      RoleScope.DEPARTMENT,
      RoleScope.CSP,
      RoleScope.GLOBAL_AUDIT,
    ],
  },
  {
    key: 'rbac:manage',
    module: 'rbac',
    description: 'Create and edit dynamic roles and permission mappings within scope',
    allowedScopes: [RoleScope.PLATFORM, RoleScope.DEPARTMENT, RoleScope.CSP],
  },
  {
    key: 'rbac:assign',
    module: 'rbac',
    description: 'Assign or revoke dynamic sub-roles on users within scope',
    allowedScopes: [RoleScope.PLATFORM, RoleScope.DEPARTMENT, RoleScope.CSP],
  },
  {
    key: 'users:invite',
    module: 'rbac',
    description: 'Generate credential onboarding invite links and send email invitations',
    allowedScopes: [RoleScope.PLATFORM, RoleScope.DEPARTMENT, RoleScope.CSP],
  },
];

export const PERMISSION_BY_KEY = new Map(
  PERMISSION_CATALOG.map((p) => [p.key, p])
);

export const DEFAULT_ROLE_TEMPLATES: DefaultRoleTemplate[] = [
  {
    code: 'PLATFORM_ADMIN',
    name: 'MahaIT Super Admin',
    description: 'Full platform governance, dynamic RBAC, and tenant administration',
    scope: RoleScope.PLATFORM,
    legacyRole: Role.MAHAIT_ADMIN,
    permissions: PERMISSION_CATALOG.map((p) => p.key),
  },
  {
    code: 'MAHAIT_REVIEWER',
    name: 'MahaIT Technical Reviewer',
    description: 'Scrutinizes requisitions, CSP KYC, rate cards, and invoice rate compliance',
    scope: RoleScope.MAHAIT,
    legacyRole: Role.MAHAIT_REVIEWER,
    permissions: [
      'departments:read',
      'providers:read',
      'providers:approve',
      'requisitions:read',
      'requisitions:tech_review',
      'invoices:read',
      'invoices:verify',
      'office:read',
      'reports:read',
    ],
  },
  {
    code: 'MAHAIT_FINANCE',
    name: 'MahaIT Finance Officer',
    description: 'Issues Work Orders, verifies Leg 1 receipts, and disburses Leg 2 with TDS',
    scope: RoleScope.MAHAIT,
    legacyRole: Role.MAHAIT_FINANCE,
    permissions: [
      'departments:read',
      'providers:read',
      'requisitions:read',
      'workorders:issue',
      'invoices:read',
      'invoices:verify',
      'invoices:leg1_remit',
      'invoices:leg2_disburse',
      'office:read',
      'reports:read',
    ],
  },
  {
    code: 'DEPT_ADMIN',
    name: 'Department Admin',
    description: 'Manages department sub-roles and invites department officers',
    scope: RoleScope.DEPARTMENT,
    legacyRole: Role.DEPT_APPROVING_AUTH,
    permissions: [
      'departments:read',
      'departments:create',
      'providers:read',
      'requisitions:read',
      'invoices:read',
      'office:read',
      'office:reassign',
      'reports:read',
      'audit:read',
      'rbac:read',
      'rbac:manage',
      'rbac:assign',
      'users:invite',
    ],
  },
  {
    code: 'DEPT_NODAL_OFFICER',
    name: 'Department Nodal Officer',
    description: 'Registers projects, drafts requisitions, and confirms monthly delivery',
    scope: RoleScope.DEPARTMENT,
    legacyRole: Role.DEPT_NODAL_OFFICER,
    permissions: [
      'departments:read',
      'departments:create',
      'providers:read',
      'requisitions:read',
      'requisitions:create',
      'invoices:read',
      'invoices:verify',
      'office:read',
      'reports:read',
    ],
  },
  {
    code: 'DEPT_APPROVING_AUTH',
    name: 'Department Approving Authority',
    description: 'Grants departmental administrative & budget sanction for requisitions and bills',
    scope: RoleScope.DEPARTMENT,
    legacyRole: Role.DEPT_APPROVING_AUTH,
    permissions: [
      'departments:read',
      'providers:read',
      'requisitions:read',
      'requisitions:dept_approve',
      'invoices:read',
      'invoices:verify',
      'invoices:leg1_remit',
      'office:read',
      'reports:read',
      'rbac:read',
      'rbac:manage',
      'rbac:assign',
      'users:invite',
    ],
  },
  {
    code: 'DEPT_FINANCE_DDO',
    name: 'Department Finance / DDO',
    description: 'Authorizes payment advice and records Leg 1 Treasury remittance references',
    scope: RoleScope.DEPARTMENT,
    legacyRole: Role.DEPT_APPROVING_AUTH,
    permissions: [
      'departments:read',
      'requisitions:read',
      'invoices:read',
      'invoices:verify',
      'invoices:leg1_remit',
      'reports:read',
    ],
  },
  {
    code: 'DEPT_REVIEWER',
    name: 'Department Reviewer',
    description: 'Performs internal departmental technical and budget checks on requisitions',
    scope: RoleScope.DEPARTMENT,
    legacyRole: Role.DEPT_NODAL_OFFICER,
    permissions: [
      'departments:read',
      'providers:read',
      'requisitions:read',
      'requisitions:dept_review',
      'invoices:read',
      'office:read',
      'reports:read',
    ],
  },
  {
    code: 'DEPT_AUDITOR',
    name: 'Department Auditor',
    description: 'Read-only access to a single department’s requisitions, ledger, and audit logs',
    scope: RoleScope.DEPARTMENT,
    legacyRole: Role.DEPT_NODAL_OFFICER,
    permissions: [
      'departments:read',
      'providers:read',
      'requisitions:read',
      'invoices:read',
      'office:read',
      'reports:read',
      'audit:read',
      'rbac:read',
    ],
  },
  {
    code: 'DEPT_SUPERVISOR',
    name: 'Department Supervisor',
    description: 'Monitors department officer workloads and reassigns pending tasks',
    scope: RoleScope.DEPARTMENT,
    legacyRole: Role.DEPT_APPROVING_AUTH,
    permissions: [
      'departments:read',
      'requisitions:read',
      'invoices:read',
      'office:read',
      'office:reassign',
      'reports:read',
    ],
  },
  {
    code: 'CSP_MANAGER',
    name: 'CSP Billing & Catalogue Manager',
    description: 'Manages CSP KYC, rate cards, monthly usage uploads, and GST invoices',
    scope: RoleScope.CSP,
    legacyRole: Role.CSP_PROVIDER,
    permissions: [
      'providers:read',
      'providers:manage',
      'requisitions:read',
      'usage:submit',
      'invoices:read',
      'invoices:submit',
      'reports:read',
      'rbac:read',
      'rbac:manage',
      'rbac:assign',
      'users:invite',
    ],
  },
  {
    code: 'EXTERNAL_AUDITOR',
    name: 'Statutory / CAG Auditor',
    description: 'Read-only cross-department visibility across ledgers, reports, and audit trail',
    scope: RoleScope.GLOBAL_AUDIT,
    legacyRole: Role.AUDITOR,
    permissions: [
      'departments:read',
      'providers:read',
      'requisitions:read',
      'invoices:read',
      'office:read',
      'reports:read',
      'audit:read',
      'rbac:read',
    ],
  },
];

export function legacyRoleToScope(role: Role): RoleScope {
  switch (role) {
    case Role.MAHAIT_ADMIN:
      return RoleScope.PLATFORM;
    case Role.MAHAIT_REVIEWER:
    case Role.MAHAIT_FINANCE:
      return RoleScope.MAHAIT;
    case Role.DEPT_NODAL_OFFICER:
    case Role.DEPT_APPROVING_AUTH:
      return RoleScope.DEPARTMENT;
    case Role.CSP_PROVIDER:
      return RoleScope.CSP;
    case Role.AUDITOR:
      return RoleScope.GLOBAL_AUDIT;
  }
}

export function defaultLegacyRoleForScope(scope: RoleScope): Role {
  switch (scope) {
    case RoleScope.PLATFORM:
      return Role.MAHAIT_ADMIN;
    case RoleScope.MAHAIT:
      return Role.MAHAIT_REVIEWER;
    case RoleScope.DEPARTMENT:
      return Role.DEPT_NODAL_OFFICER;
    case RoleScope.CSP:
      return Role.CSP_PROVIDER;
    case RoleScope.GLOBAL_AUDIT:
      return Role.AUDITOR;
  }
}

export function getLegacyDefaultPermissions(role: Role): string[] {
  const byLegacy: Record<Role, string> = {
    [Role.MAHAIT_ADMIN]: 'PLATFORM_ADMIN',
    [Role.MAHAIT_REVIEWER]: 'MAHAIT_REVIEWER',
    [Role.MAHAIT_FINANCE]: 'MAHAIT_FINANCE',
    [Role.DEPT_NODAL_OFFICER]: 'DEPT_NODAL_OFFICER',
    [Role.DEPT_APPROVING_AUTH]: 'DEPT_APPROVING_AUTH',
    [Role.CSP_PROVIDER]: 'CSP_MANAGER',
    [Role.AUDITOR]: 'EXTERNAL_AUDITOR',
  };
  const tpl = DEFAULT_ROLE_TEMPLATES.find((t) => t.code === byLegacy[role]);
  return tpl ? [...tpl.permissions] : [];
}

export function validatePermissionsForScope(
  scope: RoleScope,
  permissionKeys: string[]
): { ok: true; validKeys: string[] } | { ok: false; error: string } {
  const unique = [...new Set(permissionKeys)];
  for (const key of unique) {
    const def = PERMISSION_BY_KEY.get(key);
    if (!def) {
      return { ok: false, error: `Unknown permission key: ${key}` };
    }
    if (!def.allowedScopes.includes(scope)) {
      return {
        ok: false,
        error: `Permission "${key}" is not allowed for scope ${scope}`,
      };
    }
  }
  return { ok: true, validKeys: unique };
}

export interface DynamicRoleSummary {
  id: string;
  code: string;
  name: string;
  scope: RoleScope;
  departmentId: string | null;
}

export interface ResolvedAccess {
  permissions: string[];
  dynamicRoles: DynamicRoleSummary[];
}

const ACCESS_CACHE_TTL_MS = 5 * 60_000;
const MISSING_TABLE_BACKOFF_MS = 5 * 60_000;
let rbacTableUnavailableUntil = 0;
const accessCache = new Map<
  string,
  { expiresAt: number; access: ResolvedAccess }
>();

export function invalidateAccessCache(userId?: string): void {
  rbacTableUnavailableUntil = 0;
  if (!userId) {
    accessCache.clear();
    return;
  }
  const prefix = `${userId}:`;
  for (const key of accessCache.keys()) {
    if (key.startsWith(prefix)) {
      accessCache.delete(key);
    }
  }
}

export async function resolveUserAccess(
  userId: string,
  sessionVersion: number,
  legacyRole: Role
): Promise<ResolvedAccess> {
  const cacheKey = `${userId}:${sessionVersion}`;
  const cached = accessCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.access;
  }

  // If the optional RBAC tables are not yet created on this DB, skip failing queries temporarily.
  if (rbacTableUnavailableUntil > Date.now()) {
    return {
      permissions: getLegacyDefaultPermissions(legacyRole),
      dynamicRoles: [],
    };
  }

  let access: ResolvedAccess;
  try {
    const assignments = await prisma.userDynamicRole.findMany({
      where: {
        userId,
        isActive: true,
        role: { isActive: true },
      },
      select: {
        role: {
          select: {
            id: true,
            code: true,
            name: true,
            scope: true,
            departmentId: true,
            permissions: {
              select: {
                permission: { select: { key: true } },
              },
            },
          },
        },
      },
    });

    if (assignments.length === 0) {
      access = {
        permissions: getLegacyDefaultPermissions(legacyRole),
        dynamicRoles: [],
      };
    } else {
      const permSet = new Set<string>();
      const dynamicRoles: DynamicRoleSummary[] = [];
      for (const a of assignments) {
        dynamicRoles.push({
          id: a.role.id,
          code: a.role.code,
          name: a.role.name,
          scope: a.role.scope,
          departmentId: a.role.departmentId,
        });
        for (const p of a.role.permissions) {
          permSet.add(p.permission.key);
        }
      }
      // Guarantee legacy platform admin always retains access to avoid lockouts.
      if (legacyRole === Role.MAHAIT_ADMIN) {
        for (const def of PERMISSION_CATALOG) {
          permSet.add(def.key);
        }
      }
      access = {
        permissions: [...permSet].sort(),
        dynamicRoles,
      };
    }
  } catch (err) {
    // Graceful fallback if additive rbac.sql tables have not yet been applied.
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    if (code === 'P2021' || code === 'P2022') {
      rbacTableUnavailableUntil = Date.now() + MISSING_TABLE_BACKOFF_MS;
    }
    access = {
      permissions: getLegacyDefaultPermissions(legacyRole),
      dynamicRoles: [],
    };
  }

  accessCache.set(cacheKey, {
    expiresAt: Date.now() + ACCESS_CACHE_TTL_MS,
    access,
  });
  return access;
}

export async function ensureRbacSeeded(): Promise<{
  permissionsCount: number;
  rolesCount: number;
}> {
  for (const perm of PERMISSION_CATALOG) {
    await prisma.permission.upsert({
      where: { key: perm.key },
      update: {
        module: perm.module,
        description: perm.description,
        allowedScopes: perm.allowedScopes,
      },
      create: {
        key: perm.key,
        module: perm.module,
        description: perm.description,
        allowedScopes: perm.allowedScopes,
      },
    });
  }

  const allPerms = await prisma.permission.findMany({
    select: { id: true, key: true },
  });
  const permIdByKey = new Map(allPerms.map((p) => [p.key, p.id]));

  for (const tpl of DEFAULT_ROLE_TEMPLATES) {
    const existing = await prisma.dynamicRole.findFirst({
      where: { code: tpl.code, departmentId: null },
      select: { id: true },
    });

    const role = existing
      ? await prisma.dynamicRole.update({
          where: { id: existing.id },
          data: {
            name: tpl.name,
            description: tpl.description,
            scope: tpl.scope,
            isSystem: true,
            isActive: true,
          },
          select: { id: true },
        })
      : await prisma.dynamicRole.create({
          data: {
            code: tpl.code,
            name: tpl.name,
            description: tpl.description,
            scope: tpl.scope,
            departmentId: null,
            isSystem: true,
            isActive: true,
          },
          select: { id: true },
        });

    for (const permKey of tpl.permissions) {
      const permId = permIdByKey.get(permKey);
      if (!permId) continue;
      await prisma.dynamicRolePermission.upsert({
        where: {
          roleId_permissionId: {
            roleId: role.id,
            permissionId: permId,
          },
        },
        update: {},
        create: {
          roleId: role.id,
          permissionId: permId,
        },
      });
    }
  }

  return {
    permissionsCount: PERMISSION_CATALOG.length,
    rolesCount: DEFAULT_ROLE_TEMPLATES.length,
  };
}
