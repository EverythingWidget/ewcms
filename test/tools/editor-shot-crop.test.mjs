// editor:shot's own options (scripts/editor-shot.mjs): the usage text, and --crop.
import { setDefaultTimeout, test } from 'bun:test';

setDefaultTimeout(120000);
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ownViteCache } from '../helpers/vite-cache.mjs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));

const shot = (args) =>
  spawnSync('bun', ['scripts/editor-shot.mjs', ...args], { cwd: root, encoding: 'utf8', timeout: 150000 });

// a shot while a dev server runs in this process: it must not block the event loop that serves it
const shotAsync = (args) =>
  new Promise((done) => {
    const child = spawn('bun', ['scripts/editor-shot.mjs', ...args], { cwd: root });
    let stderr = '';
    child.stderr.on('data', (d) => (stderr += d));
    child.on('close', (status) => done({ status, stderr }));
  });

test('editor:shot with no URL prints a usage that mentions --crop and the at table', () => {
  const r = shot([]);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /usage: bun run editor:shot/);
  assert.match(r.stderr, /--crop x,y,w,h/);
  assert.match(r.stderr, /at URL/);
});

test('--crop 1080,0,360,900 on a 1440×900 shot gives a 360×900 PNG (times dpr); a crop outside the viewport fails', async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'ewcms-crop-test-'));
  const { createServer } = await import('vite');
  const { siteConfig } = await import('../../vite.js');
  const server = await createServer({ ...siteConfig({ root: path.join(root, 'test/fixtures/site-b') }), cacheDir: ownViteCache(), server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
  await server.listen();
  const base = `http://localhost:${server.httpServer.address().port}`;
  const size = (file) => {
    const b = readFileSync(file);
    return [b.readUInt32BE(16), b.readUInt32BE(20)];
  };
  try {
    for (const dpr of [1, 2]) {
      const out = path.join(dir, `crop-${dpr}.png`);
      const r = await shotAsync([`${base}/?edit&at=theme`, '--width', '1440', '--height', '900', '--dpr', String(dpr), '--crop', '1080,0,360,900', '--out', out]);
      assert.equal(r.status, 0, r.stderr);
      assert.deepEqual(size(out), [360 * dpr, 900 * dpr]);
    }
    for (const crop of ['1200,0,360,900', '0,800,100,200', '-1,0,10,10', 'a,b,c,d']) {
      const out = path.join(dir, 'outside.png');
      const r = await shotAsync([`${base}/?edit`, '--crop', crop, '--out', out]);
      assert.notEqual(r.status, 0, crop);
      assert.match(r.stderr, /--crop/, crop);
      assert.equal(existsSync(out), false, crop);
    }
  } finally {
    await server.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
