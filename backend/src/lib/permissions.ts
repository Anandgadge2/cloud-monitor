import { randomUUID } from 'node:crypto';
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
  {
    key: 'projects:read',
    module: 'projects',
    description: 'View projects and budgets',
    allowedScopes: [RoleScope.PLATFORM, RoleScope.MAHAIT, RoleScope.DEPARTMENT, RoleScope.GLOBAL_AUDIT],
  },
  {
    key: 'projects:manage',
    module: 'projects',
    description: 'Create and edit department projects',
    allowedScopes: [RoleScope.PLATFORM, RoleScope.DEPARTMENT],
  },
  {
    key: 'projects:delete',
    module: 'projects',
    description: 'Delete or archive department projects',
    allowedScopes: [RoleScope.PLATFORM, RoleScope.DEPARTMENT],
  },
  {
    key: 'projects:approve',
    module: 'projects',
    description: 'Approve or reject projects',
    allowedScopes: [RoleScope.PLATFORM, RoleScope.MAHAIT, RoleScope.DEPARTMENT],
  },
  {
    key: 'providers:create',
    module: 'providers',
    description: 'Register a new cloud provider',
    allowedScopes: [RoleScope.PLATFORM],
  },
  {
    key: 'rates:read',
    module: 'rates',
    description: 'View service rate cards',
    allowedScopes: [RoleScope.PLATFORM, RoleScope.MAHAIT, RoleScope.DEPARTMENT, RoleScope.CSP, RoleScope.GLOBAL_AUDIT],
  },
  {
    key: 'rates:manage',
    module: 'rates',
    description: 'Add and upload service rates',
    allowedScopes: [RoleScope.PLATFORM, RoleScope.CSP],
  },
  {
    key: 'rates:approve',
    module: 'rates',
    description: 'Approve or reject service rates',
    allowedScopes: [RoleScope.PLATFORM, RoleScope.MAHAIT],
  },
  {
    key: 'quotations:submit',
    module: 'quotations',
    description: 'Submit a quotation for a recommended service',
    allowedScopes: [RoleScope.PLATFORM, RoleScope.CSP],
  },
  {
    key: 'quotations:approve',
    module: 'quotations',
    description: 'Accept or return a provider quotation',
    allowedScopes: [RoleScope.PLATFORM, RoleScope.DEPARTMENT],
  },
  {
    key: 'usage:read',
    module: 'usage',
    description: 'View service usage',
    allowedScopes: [RoleScope.PLATFORM, RoleScope.MAHAIT, RoleScope.DEPARTMENT, RoleScope.CSP, RoleScope.GLOBAL_AUDIT],
  },
  {
    key: 'support:read',
    module: 'support',
    description: 'View support tickets',
    allowedScopes: [RoleScope.PLATFORM, RoleScope.MAHAIT, RoleScope.DEPARTMENT, RoleScope.CSP, RoleScope.GLOBAL_AUDIT],
  },
  {
    key: 'support:create',
    module: 'support',
    description: 'Open support tickets',
    allowedScopes: [RoleScope.PLATFORM, RoleScope.MAHAIT, RoleScope.DEPARTMENT, RoleScope.CSP],
  },
  {
    key: 'support:manage',
    module: 'support',
    description: 'Resolve support tickets',
    allowedScopes: [RoleScope.PLATFORM, RoleScope.MAHAIT],
  },
  {
    key: 'mappings:read',
    module: 'mappings',
    description: 'View project assignments',
    allowedScopes: [RoleScope.PLATFORM, RoleScope.MAHAIT, RoleScope.DEPARTMENT, RoleScope.GLOBAL_AUDIT],
  },
  {
    key: 'mappings:manage',
    module: 'mappings',
    description: 'Assign and remove project members',
    allowedScopes: [RoleScope.PLATFORM, RoleScope.DEPARTMENT],
  },
  {
    key: 'office:manage',
    module: 'office',
    description: 'Maintain office structure and staffing',
    allowedScopes: [RoleScope.PLATFORM, RoleScope.DEPARTMENT],
  },
  {
    key: 'office:update',
    module: 'office',
    description: 'Update assigned work',
    allowedScopes: [RoleScope.PLATFORM, RoleScope.MAHAIT, RoleScope.DEPARTMENT],
  },
  {
    key: 'office:configure',
    module: 'office',
    description: 'Configure platform office workflows',
    allowedScopes: [RoleScope.PLATFORM, RoleScope.MAHAIT],
  },
  {
    key: 'users:read',
    module: 'users',
    description: 'View the organisation user directory',
    allowedScopes: [RoleScope.PLATFORM, RoleScope.DEPARTMENT, RoleScope.CSP],
  },
  // Departments & Projects
  {
    key: 'departments:read',
    module: 'departments',
    description: 'View departments within allowed scope',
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
    description: 'Register and update departments',
    allowedScopes: [RoleScope.PLATFORM],
  },
  {
    key: 'departments:approve',
    module: 'departments',
    description: 'Approve or reject department onboarding',
    allowedScopes: [RoleScope.PLATFORM, RoleScope.MAHAIT],
  },

  // Cloud Providers & Rate Cards
  {
    key: 'providers:read',
    module: 'providers',
    description: 'View CSP profiles and permitted KYC metadata',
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
    description: 'Update provider KYC and compliance documents',
    allowedScopes: [RoleScope.PLATFORM, RoleScope.CSP],
  },
  {
    key: 'providers:approve',
    module: 'providers',
    description: 'Verify and approve CSP onboarding',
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
    allowedScopes: [RoleScope.PLATFORM, RoleScope.MAHAIT, RoleScope.DEPARTMENT],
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
    description: 'Manage user accounts and send onboarding invitations',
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
    name: 'MahaIT Technical Officer',
    description: 'Scrutinizes requisitions, CSP KYC, rate cards, and invoice rate compliance',
    scope: RoleScope.MAHAIT,
    legacyRole: Role.MAHAIT_REVIEWER,
    permissions: [
      'projects:read',
      'rates:read',
      'usage:read',
      'support:read',
      'departments:approve',
      'projects:approve',
      'rates:approve',
      'office:update',
      'office:configure',
      'support:create',
      'support:manage',
      'mappings:read',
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
      'projects:read',
      'rates:read',
      'usage:read',
      'support:read',
      'office:update',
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
      'projects:read',
      'rates:read',
      'usage:read',
      'support:read',
      'support:create',
      'projects:manage',
      'projects:delete',
      'projects:approve',
      'mappings:read',
      'mappings:manage',
      'office:manage',
      'office:update',
      'users:read',
      'requisitions:create',
      'requisitions:dept_review',
      'quotations:approve',
      'workorders:issue',
      'requisitions:dept_approve',
      'invoices:verify',
      'invoices:leg1_remit',
      'departments:read',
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
    name: 'Department Officer',
    description: 'Registers projects, drafts requisitions, and confirms monthly delivery',
    scope: RoleScope.DEPARTMENT,
    legacyRole: Role.DEPT_NODAL_OFFICER,
    permissions: [
      'projects:read',
      'rates:read',
      'usage:read',
      'support:read',
      'projects:manage',
      'office:update',
      'support:create',
      'departments:read',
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
    code: 'DEPT_FINANCE_DDO',
    name: 'Department Finance Officer',
    description: 'Authorizes payment advice and records Leg 1 Treasury remittance references',
    scope: RoleScope.DEPARTMENT,
    legacyRole: Role.DEPT_APPROVING_AUTH,
    permissions: [
      'projects:read',
      'usage:read',
      'departments:read',
      'requisitions:read',
      'invoices:read',
      'invoices:verify',
      'invoices:leg1_remit',
      'reports:read',
    ],
  },
  {
    code: 'CSP_MANAGER',
    name: 'CSP Admin',
    description: 'Manages CSP KYC, rate cards, monthly usage uploads, and GST invoices',
    scope: RoleScope.CSP,
    legacyRole: Role.CSP_PROVIDER,
    permissions: [
      'rates:read',
      'rates:manage',
      'usage:read',
      'support:read',
      'support:create',
      'users:read',
      'quotations:submit',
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
];

export const RETIRED_ROLE_CODES: string[] = [
  'DEPT_APPROVING_AUTH', 'DEPT_REVIEWER', 'DEPT_AUDITOR', 'DEPT_SUPERVISOR', 'EXTERNAL_AUDITOR',
];

export function systemTemplate(code: string, scope: RoleScope) {
  return DEFAULT_ROLE_TEMPLATES.find(t => t.code === code && t.scope === scope);
}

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
  // Existing auditors retain only their original read grants, not a delegable template.
  if (role === Role.AUDITOR) return [
    'projects:read', 'rates:read', 'usage:read', 'support:read', 'mappings:read',
    'departments:read', 'providers:read', 'requisitions:read', 'invoices:read',
    'office:read', 'reports:read', 'audit:read', 'rbac:read',
  ];
  const byLegacy: Record<Exclude<Role, 'AUDITOR'>, string> = {
    [Role.MAHAIT_ADMIN]: 'PLATFORM_ADMIN',
    [Role.MAHAIT_REVIEWER]: 'MAHAIT_REVIEWER',
    [Role.MAHAIT_FINANCE]: 'MAHAIT_FINANCE',
    [Role.DEPT_NODAL_OFFICER]: 'DEPT_NODAL_OFFICER',
    [Role.DEPT_APPROVING_AUTH]: 'DEPT_ADMIN',
    [Role.CSP_PROVIDER]: 'CSP_MANAGER',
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
  cloudProviderId: string | null;
}

export interface ResolvedAccess {
  permissions: string[];
  dynamicRoles: DynamicRoleSummary[];
}

type Tenant = { departmentId: string | null; cloudProviderId: string | null };
type Assignment = {
  isActive: boolean;
  role: DynamicRoleSummary & {
    isSystem: boolean;
    isActive: boolean;
    permissions: { permission: { key: string } }[];
  };
};

// An inactive, revoked or out-of-scope assignment must not restore legacy privileges.
export function effectiveAccess(legacyRole: Role, tenant: Tenant, assignments: Assignment[]): ResolvedAccess {
  const scope = legacyRoleToScope(legacyRole);
  if (legacyRole === Role.MAHAIT_ADMIN || !assignments.length) {
    return { permissions: getLegacyDefaultPermissions(legacyRole), dynamicRoles: [] };
  }
  const keys = new Set<string>();
  const dynamicRoles: DynamicRoleSummary[] = [];
  for (const { isActive, role } of assignments) {
    if (!isActive || !role.isActive || role.scope !== scope) continue;
    const { id, code, name, departmentId, cloudProviderId } = role;
    if (departmentId && departmentId !== tenant.departmentId) continue;
    if (cloudProviderId && cloudProviderId !== tenant.cloudProviderId) continue;
    if (!role.isSystem && ((scope === RoleScope.DEPARTMENT && !departmentId) ||
        (scope === RoleScope.CSP && !cloudProviderId))) continue;
    const template = role.isSystem ? systemTemplate(code, scope) : undefined;
    dynamicRoles.push({ id, code, name: template?.name ?? name, scope, departmentId, cloudProviderId });
    for (const { permission: { key } } of role.permissions) {
      if (template && !template.permissions.includes(key)) continue;
      if (PERMISSION_BY_KEY.get(key)?.allowedScopes.includes(scope)) keys.add(key);
    }
  }
  return { permissions: [...keys].sort(), dynamicRoles };
}

// Read live assignments on every authenticated request, even across server instances.
// Errors deliberately propagate: a failed role lookup must never widen access.
export async function resolveUserAccess(userId: string, legacyRole: Role, tenant: Tenant): Promise<ResolvedAccess> {
  if (legacyRole === Role.MAHAIT_ADMIN) return effectiveAccess(legacyRole, tenant, []);
  const assignments = await prisma.userDynamicRole.findMany({
    where: { userId },
    select: {
      isActive: true,
      role: { select: {
        id: true, code: true, name: true, scope: true, isSystem: true, isActive: true,
        departmentId: true, cloudProviderId: true,
        permissions: { select: { permission: { select: { key: true } } } },
      } },
    },
  });
  return effectiveAccess(legacyRole, tenant, assignments);
}

export async function ensureRbacSeeded(): Promise<{
  permissionsCount: number;
  rolesCount: number;
  retiredAssignments: { preserved: number; blocked: number };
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
      where: { code: tpl.code, departmentId: null, cloudProviderId: null, isSystem: true },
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

    await prisma.dynamicRolePermission.deleteMany({
      where: { roleId: role.id, permission: { key: { notIn: tpl.permissions } } },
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

  // Never delete assignment history: an empty assignment list restores legacy defaults.
  const retiredAssignments = await prisma.$transaction(async tx => {
    const counts = { preserved: 0, blocked: 0 };
    const retired = await tx.dynamicRole.findMany({
      where: { isSystem: true, isActive: true, code: { in: RETIRED_ROLE_CODES } },
      include: {
        permissions: { include: { permission: { select: { key: true } } } },
        assignments: { where: { isActive: true }, include: {
          user: { select: { role: true, departmentId: true, cloudProviderId: true } },
        } },
      },
    });
    for (const role of retired) {
      if (role.code === 'EXTERNAL_AUDITOR' && role.scope === RoleScope.GLOBAL_AUDIT && role.assignments.length) {
        // Preserve the original read-only link. This scope cannot be created, edited or assigned.
        await tx.dynamicRole.update({ where: { id: role.id }, data: { isSystem: false } });
        counts.preserved += role.assignments.length;
        continue;
      }
      const copies = new Map<string, string>();
      for (const { user, userId, assignedAt, assignedById } of role.assignments) {
        const { departmentId } = user;
        if (role.scope !== RoleScope.DEPARTMENT || legacyRoleToScope(user.role) !== role.scope ||
            !departmentId || user.cloudProviderId || role.cloudProviderId ||
            (role.departmentId && role.departmentId !== departmentId)) {
          counts.blocked++;
          continue;
        }
        let roleId = copies.get(departmentId);
        if (!roleId) {
          // Never link a legacy user to an existing (possibly broader) custom role by code.
          const copy = await tx.dynamicRole.create({
            data: {
              code: `LEGACY_${randomUUID().replace(/-/g, '').toUpperCase()}`,
              name: role.name, description: role.description, scope: role.scope, departmentId,
              isSystem: false, isActive: true,
              permissions: { create: role.permissions
                .filter(p => PERMISSION_BY_KEY.get(p.permission.key)?.allowedScopes.includes(role.scope))
                .map(p => ({ permissionId: p.permissionId })) },
            },
          });
          roleId = copy.id;
          copies.set(departmentId, roleId);
        }
        await tx.userDynamicRole.create({ data: { userId, roleId, assignedAt, assignedById } });
        counts.preserved++;
      }
      await tx.userDynamicRole.updateMany({ where: { roleId: role.id, isActive: true }, data: { isActive: false } });
      await tx.dynamicRole.update({ where: { id: role.id }, data: { isActive: false } });
    }
    return counts;
  }, { isolationLevel: 'Serializable', timeout: 60000 });

  return {
    retiredAssignments,
    permissionsCount: PERMISSION_CATALOG.length,
    rolesCount: DEFAULT_ROLE_TEMPLATES.length,
  };
}
