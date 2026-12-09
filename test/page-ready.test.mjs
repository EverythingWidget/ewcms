// The ready flag screenshots wait for (#30, src/editor/lib/page-ready.js): data-ready on the
// page root is "ok" once the page is drawn and its fonts are in, goes while the page draws
// again (the editor's preview loads a page), and says "failed" when the page can't be shot.
import { test, mock } from 'bun:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';

const { window, document } = parseHTML('<html><body><div id="root"></div></body></html>');
Object.assign(globalThis, { window, document, requestAnimationFrame: (fn) => setTimeout(fn, 0) });
document.getAnimations = () => [];
mock.module('../src/editor/lib/font-ready.js', () => ({
  fontsReady: async () => ({ failed: [], recovered: [] }),
}));
const { readyFlag } = await import('../src/editor/lib/page-ready.js');

const tick = () => new Promise((r) => setTimeout(r, 30));

test('ready flag: ok once drawn, gone while drawing again, failed when it cannot be shot', async () => {
  const root = document.getElementById('root');
  const flag = readyFlag(root);
  const value = () => root.getAttribute('data-ready');

  assert.equal(value(), null, 'nothing before the first render');
  flag.drawn();
  assert.equal(value(), null, 'not ok before the fonts are checked');
  await tick();
  assert.equal(value(), 'ok');

  flag.reset(); // the preview loads another page
  assert.equal(value(), null);
  flag.drawn();
  await tick();
  assert.equal(value(), 'ok');

  const again = flag.check(); // a click step: checked again
  assert.equal(value(), null, 'the check takes the flag away until it is done');
  await again;
  assert.equal(value(), 'ok');

  flag.failed('Could not load content: boom');
  assert.equal(value(), 'failed');
  assert.equal(root.getAttribute('data-ready-error'), 'Could not load content: boom');
  flag.drawn();
  await tick();
  assert.equal(value(), 'failed', 'a failure stays');
});
