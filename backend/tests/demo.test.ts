import { strict as assert } from 'node:assert';
import { test } from 'node:test';

test('all public demo roles stay in the tab and never call a real API', async () => {
  const globals = globalThis as Record<string, unknown>;
  const originals = new Map(['window', 'sessionStorage', 'BroadcastChannel', 'fetch']
    .map(key => [key, Object.getOwnPropertyDescriptor(globals, key)] as const));
  const values = new Map<string, string>();
  let requests = 0;
  const mocks = {
    window: {},
    BroadcastChannel: undefined,
    sessionStorage: {
      setItem: (key: string, value: string) => values.set(key, value),
      getItem: (key: string) => values.get(key),
      removeItem: (key: string) => values.delete(key),
    },
    fetch: () => { requests++; throw Error('Unexpected network access'); },
  };
  try {
    for (const [key, value] of Object.entries(mocks)) {
      Object.defineProperty(globals, key, { value, configurable: true });
    }
    const { demoRole, demoAccounts, startDemo, currentDemo } = await import('../../frontend/src/lib/demo');
    const { apiFetch } = await import('../../frontend/src/lib/api');
    assert.equal(demoRole('manual@example.org'), undefined);
    assert.equal(Object.keys(demoAccounts).length, 7);
    for (const email of Object.values(demoAccounts)) {
      const role = demoRole(email);
      assert(role);
      startDemo(role);
      const profile = await (await apiFetch('/api/auth/me')).json();
      assert.equal(profile.data.user.role, role);
      const dashboard = await (await apiFetch('/api/dashboard/summary')).json();
      assert(dashboard.data.projects[0].id.startsWith('demo-'));
      assert.equal((await apiFetch('/api/upload', { method: 'POST' })).status, 403);
      assert.equal((await apiFetch('/api/unknown')).status, 403);
      await apiFetch('/api/auth/logout', { method: 'POST' });
      assert.equal(currentDemo(), undefined);
      assert.equal(values.size, 0);
    }
    assert.equal(requests, 0);
  } finally {
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globals, key, descriptor);
      else delete globals[key];
    }
  }
});
