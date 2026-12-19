import { test, mock } from 'bun:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';

const { window, document } = parseHTML('<html><body><div id="root"></div></body></html>');
Object.assign(globalThis, { window, document, requestAnimationFrame: (fn) => setTimeout(fn, 0) });
document.getAnimations = () => [];
mock.module('../../src/editor/lib/font-ready.js', () => ({
  fontsReady: async () => ({ failed: [], recovered: [] }),
}));
const { readyFlag } = await import('../../src/editor/lib/page-ready.js');

const until = async (read, expected) => {
  const began = Date.now();
  while (read() !== expected && Date.now() - began < 2000) await new Promise((r) => setTimeout(r, 10));
};

test('ready flag: ok once drawn, gone while drawing again, failed when it cannot be shot', async () => {
  const root = document.getElementById('root');
  const flag = readyFlag(root);
  const value = () => root.getAttribute('data-ready');

  assert.equal(value(), null, 'nothing before the first render');
  flag.drawn();
  assert.equal(value(), null, 'not ok before the fonts are checked');
  await until(value, 'ok');
  assert.equal(value(), 'ok');

  flag.reset();
  assert.equal(value(), null);
  flag.drawn();
  await until(value, 'ok');
  assert.equal(value(), 'ok');

  const again = flag.check();
  assert.equal(value(), null, 'the check takes the flag away until it is done');
  await again;
  assert.equal(value(), 'ok');

  flag.failed('Could not load content: boom');
  assert.equal(value(), 'failed');
  assert.equal(root.getAttribute('data-ready-error'), 'Could not load content: boom');
  flag.drawn();
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(value(), 'failed', 'a failure stays');
});
