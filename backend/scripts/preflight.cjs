// Read-only deployment checks. Never log credentials, account identifiers or database URLs.
require('dotenv/config');
const { PrismaClient } = require('@prisma/client');
const db = new PrismaClient({ log: [] });
const env = process.env;
function check(name, pass) {
  console.log(pass ? 'PASS' : 'FAIL', name);
  if (!pass) process.exitCode = 1;
}
async function run() {
  check(
    'Default pilot origin disabled',
    env.PORTAL_EXPLICIT_ORIGINS === 'true'
  );
  check('Production runtime', env.NODE_ENV === 'production');
  check(
    'Demo disabled in frontend build environment',
    env.NEXT_PUBLIC_DISABLE_DEMO === 'true'
  );
  const trustedOrigins = [env.FRONTEND_URL || '', env.CORS_ORIGIN || '']
    .flatMap((v) => v.split(','))
    .map((v) => v.trim())
    .filter(Boolean);
  check(
    'Explicit trusted HTTPS origins',
    trustedOrigins.length > 0 &&
      trustedOrigins.every((item) => {
        try {
          const url = new URL(item);
          return (
            url.protocol === 'https:' &&
            url.origin === item &&
            !url.hostname.includes('*')
          );
        } catch {
          return false;
        }
      })
  );
  check(
    'Session signing key length',
    Buffer.byteLength(env.JWT_SECRET || '') >= 32 &&
      !env.JWT_SECRET?.startsWith('replace-')
  );
  check(
    'Payment webhook secret configured',
    Buffer.byteLength(env.PAYMENT_GATEWAY_WEBHOOK_SECRET || '') >= 32 &&
      !env.PAYMENT_GATEWAY_WEBHOOK_SECRET?.startsWith('replace-') &&
      !env.PAYMENT_GATEWAY_WEBHOOK_SECRET?.startsWith('dev-')
  );
  check(
    'Sandbox payment gateway disabled',
    env.ENABLE_SANDBOX_GATEWAY !== 'true'
  );
  check(
    'SMTP email delivery configured',
    Boolean(
      env.SMTP_HOST?.trim() && env.SMTP_USER?.trim() && env.SMTP_PASS?.trim()
    )
  );
  check('Mandatory verification', env.PORTAL_REQUIRE_MFA === 'true');
  let secrets = {};
  try {
    secrets = JSON.parse(env.PORTAL_TOTP_KEYS || '{}') || {};
  } catch {
    check('Valid enrolment configuration', false);
  }
  let scanner = false;
  if (env.PORTAL_REQUIRE_SCAN === 'true' && env.PORTAL_CLAMD_PORT) {
    try {
      scanner =
        (await require('../dist/lib/scanner').scanDocument(
          Buffer.from('Portal readiness check')
        )) === 'clean';
    } catch {}
  }
  check('Required document scanner responds', scanner);
  const users = await db.user.findMany({
    where: { isActive: true },
    select: { id: true, role: true, departmentId: true, cloudProviderId: true },
  });
  const keys = users.map((u) => secrets[u.id]);
  check(
    'Distinct enrolled keys for active accounts',
    users.length > 0 &&
      keys.every(
        (key) => typeof key === 'string' && /^[A-Z2-7]{32,}$/.test(key)
      ) &&
      new Set(keys).size === users.length
  );
  check(
    'Two active administrators',
    users.filter((u) => u.role === 'MAHAIT_ADMIN').length >= 2
  );
  check(
    'All roles staffed',
    Object.values(require('@prisma/client').Role).every((role) =>
      users.some((u) => u.role === role)
    )
  );
  check(
    'Organisation assignments',
    users.every(
      (u) =>
        u.role.startsWith('DEPT_') === !!u.departmentId &&
        (u.role === 'CSP_PROVIDER') === !!u.cloudProviderId
    )
  );
  const [controls] = await db.$queryRaw`SELECT
 (SELECT count(*)::int FROM pg_trigger WHERE (tgrelid,tgname) IN (('"AuditLog"'::regclass,'protect_audit'),('"Project"'::regclass,'budget_guard'),('"RateHistory"'::regclass,'protect_history'),('"RateCardItem"'::regclass,'archive_rate')) AND tgenabled IN ('O','A')) AS triggers,
 to_regclass('"UploadedFile"') IS NOT NULL AND to_regclass('"OtpCounter"') IS NOT NULL AS tables,
 NOT EXISTS (SELECT FROM pg_class WHERE oid IN ('"AuditLog"'::regclass,'"RateHistory"'::regclass) AND (pg_has_role(relowner,'USAGE') OR has_table_privilege(oid,'UPDATE,DELETE,TRUNCATE'))) AS restricted`;
  check(
    'Database controls present',
    controls.triggers === 4 && controls.tables
  );
  check('Runtime cannot own or modify history', controls.restricted);
}
run()
  .catch(() => check('Unable to complete database checks', false))
  .finally(() => db.$disconnect());
