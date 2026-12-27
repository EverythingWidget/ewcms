import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import { preview } from '../../src/cli/cli.mjs';
import { enginePath } from '../../src/cli/engine.mjs';
import { tempDir } from '../helpers/temp-dir.mjs';

async function unusedPort() {
  const s = net.createServer();
  await new Promise((resolve, reject) => {
    s.once('error', reject);
    s.listen({ port: 0, host: '127.0.0.1' }, resolve);
  });
  const { port } = s.address();
  await new Promise((done) => s.close(done));
  return port;
}

test('ewcms preview listens on 127.0.0.1 so a fetch to that address connects', async () => {
  const root = tempDir('ewcms-preview-');
  fs.cpSync(enginePath('test', 'fixtures', 'site-a'), root, { recursive: true });
  const port = await unusedPort();
  const server = await preview(root, { port });
  try {
    const addr = server.httpServer.address();
    assert.equal(addr.address, '127.0.0.1');
    assert.equal(addr.port, port);
    const res = await fetch(`http://127.0.0.1:${port}/`);
    assert.ok(res.status > 0, '127.0.0.1 answered');
  } finally {
    await server.close();
  }
});
