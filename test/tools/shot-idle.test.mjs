// A shot of a page that never sets its ready flag fails with what the page did, instead of waiting
// forever; a page that is still loading is waited for however long that takes (scripts/shot.mjs).
import { afterAll, setDefaultTimeout, test } from 'bun:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { openShot, waitReady } from '../../scripts/shot.mjs';
import { fileURLToPath } from 'node:url';

setDefaultTimeout(60000);

const root = fileURLToPath(new URL('../..', import.meta.url));
const page = (script) => `<!doctype html><div id="editor"></div><script>${script}</script>`;
const pages = {
  // an error, a missing file, and no ready flag
  '/stuck': page(`console.error('boom'); fetch('/missing.js');`),
  // still loading for 1.5 s (three times the idle limit), then ready
  '/slow': page(
    `fetch('/slow-part').then(() => document.getElementById('editor').setAttribute('data-ready', 'ok'))`,
  ),
};
const server = http.createServer((req, res) => {
  if (req.url === '/slow-part') return void setTimeout(() => res.end('ok'), 1500);
  if (pages[req.url]) return void res.setHeader('content-type', 'text/html').end(pages[req.url]);
  res.statusCode = 404;
  res.end('not found');
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const base = `http://127.0.0.1:${server.address().port}`;
afterAll(() => server.close());

test('a page with no ready flag and nothing loading fails, naming its console errors and failed requests', async () => {
  const shot = await openShot({ width: 400, height: 300 });
  try {
    await shot.page.goto(base + '/stuck');
    await assert.rejects(
      waitReady(shot.page, { idleMs: 500 }),
      (err) => /never set its ready flag/.test(err.message) && /boom/.test(err.message) && /HTTP 404.*missing\.js/.test(err.message),
    );
  } finally {
    await shot.close();
  }
});

test('a page still loading longer than the idle limit is waited for', async () => {
  const shot = await openShot({ width: 400, height: 300 });
  try {
    await shot.page.goto(base + '/slow');
    assert.deepEqual(await waitReady(shot.page, { idleMs: 500 }), { state: 'ok' });
  } finally {
    await shot.close();
  }
});

test('editor:shot on a page that never gets ready exits non-zero with the reason and saves no PNG', async () => {
  // async: this process serves the page, so it must not block while the shot runs
  const r = await new Promise((done) => {
    const child = spawn('bun', ['scripts/editor-shot.mjs', base + '/stuck', '--out', '/nonexistent-dir-for-shot/x.png'], {
      cwd: root,
      env: { ...process.env, EWCMS_SHOT_IDLE_MS: '500' },
    });
    let stderr = '';
    child.stderr.on('data', (d) => (stderr += d));
    child.on('close', (status) => done({ status, stderr }));
  });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /never set its ready flag.*boom/s);
  assert.match(r.stderr, /no PNG saved/);
});
