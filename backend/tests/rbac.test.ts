import assert from 'node:assert/strict';
import test from 'node:test';
import { Role, RoleScope } from '@prisma/client';
import {
  DEFAULT_ROLE_TEMPLATES,
  PERMISSION_CATALOG,
  defaultLegacyRoleForScope,
  getLegacyDefaultPermissions,
  legacyRoleToScope,
  validatePermissionsForScope,
} from '../src/lib/permissions';

test('all default role templates pass strict scope validation', () => {
  for (const tpl of DEFAULT_ROLE_TEMPLATES) {
    const res = validatePermissionsForScope(tpl.scope, tpl.permissions);
    assert.equal(
      res.ok,
      true,
      `Template ${tpl.code} failed scope validation: ${res.ok ? '' : res.error}`
    );
  }
});

test('department sub-role cannot be granted MAHAIT/PLATFORM-only permissions', () => {
  const blocked = [
    'invoice:leg2_disburse',
    'invoices:leg2_disburse',
    'providers:approve',
    'departments:approve',
    'rates:approve',
    'requisitions:tech_review',
  ];
  for (const key of blocked) {
    const res = validatePermissionsForScope(RoleScope.DEPARTMENT, [key]);
    assert.equal(res.ok, false, `DEPARTMENT should reject ${key}`);
  }
});

test('CSP role cannot hold departmental or platform approval permissions', () => {
  for (const key of [
    'departments:approve',
    'requisitions:dept_approve',
    'invoices:leg2_disburse',
    'projects:approve',
    'office:manage',
  ]) {
    const res = validatePermissionsForScope(RoleScope.CSP, [key]);
    assert.equal(res.ok, false, `CSP should reject ${key}`);
  }
});

test('GLOBAL_AUDIT role is strictly read-only', () => {
  for (const key of [
    'requisitions:create',
    'requisitions:dept_approve',
    'invoices:submit',
    'invoices:leg1_remit',
    'invoices:leg2_disburse',
    'office:reassign',
    'rbac:manage',
    'rbac:assign',
    'users:invite',
  ]) {
    const res = validatePermissionsForScope(RoleScope.GLOBAL_AUDIT, [key]);
    assert.equal(res.ok, false, `GLOBAL_AUDIT should reject ${key}`);
  }
});

test('unknown permission key is rejected', () => {
  const res = validatePermissionsForScope(RoleScope.PLATFORM, [
    'nonexistent:action',
  ]);
  assert.equal(res.ok, false);
});

test('legacy roles map to valid scopes and default permissions', () => {
  const roles = Object.values(Role);
  for (const role of roles) {
    const scope = legacyRoleToScope(role);
    const perms = getLegacyDefaultPermissions(role);
    assert.ok(perms.length > 0, `Expected default permissions for ${role}`);
    const check = validatePermissionsForScope(scope, perms);
    assert.equal(
      check.ok,
      true,
      `Legacy defaults for ${role} failed for scope ${scope}: ${check.ok ? '' : check.error}`
    );
  }
  assert.equal(defaultLegacyRoleForScope(RoleScope.DEPARTMENT), Role.DEPT_NODAL_OFFICER);
  assert.equal(defaultLegacyRoleForScope(RoleScope.CSP), Role.CSP_PROVIDER);
  assert.equal(defaultLegacyRoleForScope(RoleScope.GLOBAL_AUDIT), Role.AUDITOR);
});

test('permission catalog keys are unique', () => {
  const keys = PERMISSION_CATALOG.map((p) => p.key);
  assert.equal(new Set(keys).size, keys.length);
});
