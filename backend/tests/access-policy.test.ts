import assert from 'node:assert/strict';
import test from 'node:test';
import { Role, RoleScope } from '@prisma/client';
import { effectiveAccess, PERMISSION_CATALOG, validatePermissionsForScope } from '../src/lib/permissions';
import { hasPermission, requireAnyPermission } from '../src/middleware/auth';
import { auditScope, auditTenant } from '../src/lib/audit';
import { checkGrant, checkTenant } from '../src/routes/rbac';
import { can, canVisit } from '../../frontend/src/lib/access';

const dept = { departmentId: 'D1', cloudProviderId: null };
const provider = { departmentId: null, cloudProviderId: 'C1' };
const officer = Role.DEPT_APPROVING_AUTH;
function assignment(...keys: string[]) {
  return { isActive: true, role: {
    ...dept, scope: RoleScope.DEPARTMENT, isActive: true, isSystem: false,
    id: 'custom', code: 'CUSTOM', name: 'Custom',
    permissions: keys.map(key => ({ permission: { key } })),
  } };
}

test('limited roles replace legacy access, merge grants and reject invalid keys', () => {
  const access = effectiveAccess(officer, dept, [assignment('projects:read', 'invoices:leg2_disburse'), assignment('projects:read', 'reports:read', 'not:a-key')]);
  assert.deepEqual(access.permissions, ['projects:read', 'reports:read']);
  const user = { role: officer, ...access };
  assert.ok(canVisit(user, '/dashboard/onboarding/projects'));
  assert.ok(canVisit(user, '/dashboard/analytics'));
  for (const url of ['onboarding/verification', 'onboarding/departments', 'users', 'rbac', 'payments/123', 'onboarding/unknown']) {
    assert.equal(canVisit(user, `/dashboard/${url}`), false, url);
  }
  assert.equal(hasPermission(user, 'projects:manage'), false);
});

test('revoking or disabling the last assignment never restores administrator defaults', () => {
  const a = assignment('users:invite');
  assert.ok(effectiveAccess(officer, dept, []).permissions.includes('users:invite'));
  for (const item of [{ ...a, isActive: false }, { ...a, role: { ...a.role, isActive: false } }, { ...a, role: { ...a.role, departmentId: 'D2' } }]) {
    assert.deepEqual(effectiveAccess(officer, dept, [item]).permissions, []);
  }
});

test('a custom CSP role is limited to its provider and has no implicit management or approval access', () => {
  const a = assignment('rates:read', 'rates:approve');
  const scoped = { ...a, role: { ...a.role, ...provider, scope: RoleScope.CSP } };
  const user = { role: Role.CSP_PROVIDER, ...effectiveAccess(Role.CSP_PROVIDER, provider, [scoped]) };
  assert.deepEqual(user.permissions, ['rates:read']);
  assert.ok(canVisit(user, '/dashboard/onboarding/rate-cards'));
  assert.equal(canVisit(user, '/dashboard/users'), false);
  assert.deepEqual(effectiveAccess(Role.CSP_PROVIDER, { ...provider, cloudProviderId: 'C2' }, [scoped]).permissions, []);
  assert.deepEqual(effectiveAccess(officer, dept, [scoped]).permissions, []);
});

test('tenant delegation is bounded by organisation and actor grants', () => {
  const actor = { ...dept, role: officer, permissions: ['rbac:assign', 'projects:read'] };
  assert.doesNotThrow(() => checkTenant(actor, dept, RoleScope.DEPARTMENT));
  assert.throws(() => checkTenant(actor, { ...dept, departmentId: 'D2' }, RoleScope.DEPARTMENT));
  assert.throws(() => checkTenant(actor, provider, RoleScope.CSP));
  assert.throws(() => checkGrant(actor, ['projects:manage']));
  assert.ok(validatePermissionsForScope(RoleScope.CSP, ['rbac:manage', 'users:invite']).ok);
  assert.ok(validatePermissionsForScope(RoleScope.DEPARTMENT, ['workorders:issue']).ok);
});

test('frontend and backend agree on every grant; super admin retains all permissions', () => {
  for (const { key } of PERMISSION_CATALOG) {
    for (const role of Object.values(Role)) {
      const bare = { role, permissions: [] };
      assert.equal(can(bare, key), role === Role.MAHAIT_ADMIN);
      assert.equal(hasPermission(bare, key), can(bare, key));
      assert.equal(hasPermission({ role, permissions: [key] }, key), true);
    }
  }
});

test('middleware denies unauthenticated requests and revoked grants, allows either explicit key', () => {
  const guard = requireAnyPermission('projects:approve', 'providers:approve');
  const apply = (user?: { role: Role; permissions: string[] }) => {
    let status = 0;
    const response = { status(n: number) { status = n; return this; }, json() {} };
    guard({ user } as never, response as never, () => { status = 200; });
    return status;
  };
  assert.equal(apply(), 401);
  assert.equal(apply({ role: officer, permissions: ['projects:read'] }), 403);
  assert.equal(apply({ role: officer, permissions: ['projects:approve'] }), 200);
  assert.equal(apply({ role: Role.MAHAIT_REVIEWER, permissions: ['providers:approve'] }), 200);
});

test('audit lookup stays bound to the recorded tenant even when an officer transfers', () => {
  const before = { ...dept, role: officer };
  const after = { ...before, departmentId: 'D2' };
  assert.notEqual(auditTenant(before), auditTenant(after));
  assert.deepEqual(auditScope(before), { newState: { path: ['_auditTenant'], equals: 'department:D1' } });
  assert.deepEqual(auditScope({ ...before, departmentId: null }), { id: { in: [] } });
});
