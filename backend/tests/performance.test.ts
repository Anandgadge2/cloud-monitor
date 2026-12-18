import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import type { Request } from 'express';
import { listWindow } from '../src/lib/pagination';

test('pagination keeps the extra row out of the result and detects the last page', () => {
  const query = { page: '3', limit: '2', q: 'A_10%' };
  const page = listWindow({ query } as Request);
  assert.deepEqual(page.window, { skip: 4, take: 3 });
  assert.equal(page.match?.contains, 'A\\_10\\%');
  assert.deepEqual(page.result('items', [1, 2, 3]), {
    items: [1, 2],
    pagination: { page: 3, limit: 2, hasMore: true },
  });
  assert.equal(page.result('items', [1, 2]).pagination?.hasMore, false);
});

test('limits malformed requests and preserves legacy unpaged responses', () => {
  const query = { page: 'oops', limit: '100000' };
  assert.deepEqual(listWindow({ query } as Request).window, { skip: 0, take: 101 });
  const legacy = listWindow({ query: {} } as Request);
  assert.deepEqual(legacy.result('items', [1, 2]), { items: [1, 2] });
});

test('reads share requests, respect query keys, and expire after writes or session checks', async () => {
  const original = globalThis.fetch;
  const globals = globalThis as Record<string, unknown>;
  globals.window = {};
  const channel = globals.BroadcastChannel;
  globals.BroadcastChannel = undefined;
  let calls = 0;
  globalThis.fetch = async () => Response.json({ call: ++calls });
  try {
    const { apiFetch, subscribeToWrites } = await import('../../frontend/src/lib/api');
    const writes: string[] = [];
    const unsubscribe = subscribeToWrites(path => writes.push(path));
    const read = async (page = 1) =>
      (await apiFetch('/api/invoices?page=' + page)).json();
    const [first, concurrent] = await Promise.all([read(), read()]);
    assert.deepEqual(first, concurrent);
    assert.deepEqual(await read(), first);
    assert.equal(calls, 1);
    assert.notDeepEqual(await read(2), first);
    await apiFetch('/api/invoices', { method: 'POST' });
    const after = await read();
    assert.notDeepEqual(after, first);
    await apiFetch('/api/auth/me');
    assert.notDeepEqual(await read(), after);
    assert.equal(calls, 6);
    assert.deepEqual(writes, ['/api/invoices']);
    unsubscribe();
    await apiFetch('/api/projects', { method: 'POST' });
    assert.equal(writes.length, 1);
  } finally {
    globalThis.fetch = original;
    globals.BroadcastChannel = channel;
    delete globals.window;
  }
});
