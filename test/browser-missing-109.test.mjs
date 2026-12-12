// #109: CHROME pointing to a missing file: the shared browser fails within seconds, naming the path
// (moved out of overlay.browser.test.mjs: it starts no browser).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

test('with CHROME pointing to a missing file, the shared browser fails within seconds and names the path', { timeout: 30000 }, () => {
  const missing = fileURLToPath(new URL(`../node_modules/.ewcms-109-missing-chrome-${process.pid}`, import.meta.url));
  const helper = new URL('./helpers/browser-server.mjs', import.meta.url).href;
  const code = `const { sharedBrowser } = await import(${JSON.stringify(helper)}); try { await sharedBrowser(); console.log('STARTED'); } catch (e) { console.error('FAILED: ' + e.message); } process.exit(0);`;
  const t0 = Date.now();
  const r = spawnSync(process.execPath, ['-e', code], {
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    env: { ...process.env, CHROME: missing },
    encoding: 'utf8',
    timeout: 25000,
  });
  const secs = (Date.now() - t0) / 1000;
  assert.doesNotMatch(r.stdout, /STARTED/, 'no browser starts');
  assert.ok(r.stderr.includes(missing), `the message names the path:\n${r.stderr}`);
  assert.ok(secs < 10, `failed within seconds, took ${secs}s`);
});
