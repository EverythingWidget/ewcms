// The "Screens and URLs" table in docs/editor.md: every file it names exists, every area is in
// it, and every `at` and `dialog` it lists is one the router (#89) accepts and writes back.
import { setDefaultTimeout, test } from 'bun:test';

setDefaultTimeout(120000);
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ownViteCache } from './helpers/vite-cache.mjs';
import { AREAS, opensIn } from '../src/editor/areas.js';
import { URL_DIALOGS } from '../src/editor/svelte/dialogs/dialogs.svelte.js';
import { formatAt, formatDialog, parseAt, parseDialog } from '../src/editor/svelte/state/at.js';

const root = new URL('..', import.meta.url).pathname;
const doc = readFileSync(path.join(root, 'docs/editor.md'), 'utf8');
const section = doc.slice(doc.indexOf('## Screens and URLs'), doc.indexOf('## How text maps to JSON'));
const rows = section
  .split('\n')
  .filter((l) => l.startsWith('| ') && !l.startsWith('| Screen'))
  .map((l) => l.split('|').slice(1, -1).map((c) => c.trim()));

test('the table names only files that exist, and names some', () => {
  assert.ok(rows.length > 20, `${rows.length} rows`);
  const files = [...section.matchAll(/`((?:src|scripts)\/[^`]+)`/g)].map((m) => m[1]);
  assert.ok(files.length > 20);
  const missing = files.filter((f) => !existsSync(path.join(root, f)));
  assert.deepEqual(missing, [], `files in the table that don't exist: ${missing.join(', ')}`);
});

test('every area appears in the table, and every at in it is one the router accepts and writes back', () => {
  for (const area of AREAS)
    assert.ok(
      rows.some(([label]) => label.startsWith(area.label)),
      `area ${area.id} (${area.label}) is not in the table`,
    );
  const ats = [...section.matchAll(/(?<![\w-])at=([\w/%.-]+)/g)].map((m) => m[1]).filter((v) => !v.endsWith('/'));
  assert.ok(ats.length >= 15, ats.join(' '));
  for (const at of ats) {
    const place = parseAt(at);
    assert.ok(place, `at=${at} is not a place the router knows`);
    assert.equal(formatAt(place), at, `at=${at}`);
  }
  // every panel area's own name is in the table
  for (const area of AREAS.filter((a) => opensIn(a) === 'panel'))
    assert.ok(ats.includes(area.at.name), `at=${area.at.name}`);
});

test('every dialog in the table is one the router accepts and writes back', () => {
  const dialogs = [...section.matchAll(/(?<![\w-])dialog=([\w/%.-]+)/g)].map((m) => m[1]).filter((v) => !v.endsWith('/'));
  assert.ok(dialogs.length >= 5, dialogs.join(' '));
  for (const d of dialogs) {
    const parsed = parseDialog(d);
    assert.ok(parsed, `dialog=${d} is not a dialog the router knows`);
    assert.equal(formatDialog(parsed.entry, parsed.params), d, `dialog=${d}`);
  }
  for (const d of URL_DIALOGS) assert.ok(dialogs.some((v) => v.split('/')[0] === d.at), `dialog=${d.at}`);
});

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
  const { siteConfig } = await import('../vite.js');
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
