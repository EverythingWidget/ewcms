// covers: src/cli/, vite.js, test/helpers/temp-dir.mjs
// #129: a request whose URL can't be read ("//") is answered 404, and the dev server stays up.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { createServer } from 'vite';
import { siteConfig } from '../vite.js';
import { enginePath } from '../src/cli/engine.mjs';
import { tempDir } from './helpers/temp-dir.mjs';

let server;
let port;
let root;

before(async () => {
  root = tempDir('ewcms-bad-url-');
  fs.cpSync(enginePath('test', 'fixtures', 'site-a'), root, { recursive: true });
  server = await createServer({
    configFile: false,
    ...siteConfig({ root }),
    logLevel: 'error',
    server: { port: 0 },
  });
  await server.listen();
  port = Number(new URL(server.resolvedUrls.local[0]).port);
});

after(async () => {
  await server?.close();
});

// the path is sent as written (fetch would rewrite "//")
const get = (p) =>
  new Promise((resolve, reject) => {
    const req = http.request({ host: 'localhost', port, path: p }, (res) => {
      res.resume();
      res.on('end', () => resolve(res.statusCode));
    });
    req.on('error', reject);
    req.end();
  });

test('#129: requests for // and //x are answered, and a normal page request after them still works', async () => {
  assert.equal(await get('/'), 200);
  assert.equal(await get('//'), 404);
  const x = await get('//x');
  assert.ok(x >= 200 && x < 500, '//x answered ' + x);
  assert.equal(await get('///'), 404);
  assert.equal(await get('/'), 200);
});
