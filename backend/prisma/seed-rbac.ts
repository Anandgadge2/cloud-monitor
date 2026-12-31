import 'dotenv/config';
import { prisma } from '../src/lib/prisma';
import { ensureRbacSeeded } from '../src/lib/permissions';

async function main() {
  console.log('Seeding canonical RBAC permissions and default role templates...');
  const base = await ensureRbacSeeded();
  console.log(
    `Seeded ${base.permissionsCount} permissions and ${base.rolesCount} global role templates. Retired assignments: preserved=${base.retiredAssignments.preserved}, blocked=${base.retiredAssignments.blocked}.`
  );
}

main()
  .catch((err) => {
    console.error('RBAC seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
