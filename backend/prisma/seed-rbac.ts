import 'dotenv/config';
import { RoleScope } from '@prisma/client';
import { prisma } from '../src/lib/prisma';
import { ensureRbacSeeded } from '../src/lib/permissions';

async function main() {
  console.log('Seeding canonical RBAC permissions and default role templates...');
  const base = await ensureRbacSeeded();
  console.log(
    `Seeded ${base.permissionsCount} permissions and ${base.rolesCount} global role templates.`
  );

  // Seed dummy Agriculture Department + sub-roles for immediate RBAC testing.
  const agriDept = await prisma.department.upsert({
    where: { code: 'AGRI' },
    update: {},
    create: {
      code: 'AGRI',
      name: 'Agriculture Department',
      nameMr: 'कृषी विभाग',
      status: 'APPROVED',
      allocatedBudget: '5000000.00',
    },
  });

  const subRoles: Array<{
    code: string;
    name: string;
    description: string;
    permissions: string[];
  }> = [
    {
      code: 'AGRI_DEPT_ADMIN',
      name: 'Agriculture Dept Admin',
      description: 'Manages Agriculture Department sub-roles and invites officers',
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
      code: 'AGRI_AUTHORITY',
      name: 'Agriculture Dept Approving Authority',
      description: 'Grants administrative & budget sanction for Agriculture Dept',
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
      ],
    },
    {
      code: 'AGRI_REVIEWER',
      name: 'Agriculture Dept Reviewer',
      description: 'Internal technical and budget scrutiny inside Agriculture Dept',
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
      code: 'AGRI_AUDITOR',
      name: 'Agriculture Dept Auditor',
      description: 'Read-only audit access restricted to Agriculture Department',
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

  const allPerms = await prisma.permission.findMany({
    select: { id: true, key: true },
  });
  const permIdByKey = new Map(allPerms.map((p) => [p.key, p.id]));

  for (const sr of subRoles) {
    const existing = await prisma.dynamicRole.findFirst({
      where: { code: sr.code, departmentId: agriDept.id },
      select: { id: true },
    });
    const role = existing
      ? await prisma.dynamicRole.update({
          where: { id: existing.id },
          data: {
            name: sr.name,
            description: sr.description,
            scope: RoleScope.DEPARTMENT,
            isActive: true,
          },
          select: { id: true },
        })
      : await prisma.dynamicRole.create({
          data: {
            code: sr.code,
            name: sr.name,
            description: sr.description,
            scope: RoleScope.DEPARTMENT,
            departmentId: agriDept.id,
            isSystem: false,
            isActive: true,
          },
          select: { id: true },
        });

    for (const key of sr.permissions) {
      const permissionId = permIdByKey.get(key);
      if (!permissionId) continue;
      await prisma.dynamicRolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId } },
        update: {},
        create: { roleId: role.id, permissionId },
      });
    }
  }

  console.log('Seeded Agriculture Department (AGRI) and 4 department sub-roles.');
}

main()
  .catch((err) => {
    console.error('RBAC seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
