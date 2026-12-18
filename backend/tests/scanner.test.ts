import { createServer } from 'node:net';
import test from 'node:test';
import assert from 'node:assert/strict';
import { scanDocument } from '../src/lib/scanner';

test('Document scan requires a complete clean response before storage', async (t) => {
  const config = { ...process.env };
  t.after(() => {
    process.env = config;
  });
  process.env.PORTAL_REQUIRE_SCAN = 'true';
  delete process.env.PORTAL_CLAMD_PORT;
  const sample = Buffer.from('sample');
  await assert.rejects(scanDocument(sample), { status: 503 });
  let verdict = 'OK';
  const server = createServer((client) => {
    let data = Buffer.alloc(0);
    client.on('data', (chunk) => {
      data = Buffer.concat([data, chunk]);
      if (data.length < 24) return;
      assert.equal(
        data.toString('hex'),
        Buffer.from('zINSTREAM\0\0\0\0\x06sample\0\0\0\0').toString('hex')
      );
      client.end('stream: ' + verdict + '\0');
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => {
    server.close();
  });
  process.env.PORTAL_CLAMD_PORT = String(
    (server.address() as { port: number }).port
  );
  assert.equal(await scanDocument(sample), 'clean');
  verdict = 'Test FOUND';
  await assert.rejects(scanDocument(sample), { status: 422 });
  verdict = 'ERROR';
  await assert.rejects(scanDocument(sample), { status: 503 });
});
