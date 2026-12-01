// ErrorRow: nothing in the layout when the message is empty; a Hint (tone error, role alert)
// when it has one; the shared grow transition (lib/grow.js, --dur-base; 0 if reduced motion).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync } from 'node:fs';
import { cleanup, document, load } from './helpers/dom.mjs';

// grow.js reads T from ui-tokens.js (styles/_tokens.scss?raw)
register(
  'data:text/javascript,' +
    encodeURIComponent(`
    import { readFile } from 'node:fs/promises';
    import { fileURLToPath } from 'node:url';
    export async function load(url, context, next) {
      if (url.endsWith('?raw')) {
        const text = await readFile(fileURLToPath(url.slice(0, -4)), 'utf8');
        return { format: 'module', source: 'export default ' + JSON.stringify(text), shortCircuit: true };
      }
      return next(url, context);
    }`),
  import.meta.url,
);

const read = (f) => readFileSync(f, 'utf8');

let mount;
let unmount;
let flushSync;
let ErrorRow;

before(async () => {
  ({ Component: ErrorRow, mount, unmount, flushSync } = await load('ErrorRow.svelte'));
});

after(cleanup);

function setup(message = '') {
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(ErrorRow, { target, props: { message } });
  flushSync();
  return {
    target,
    root: () => target.querySelector('.error-row'),
    hint: () => target.querySelector('.hint'),
    set(next) {
      app.message = next;
      flushSync();
    },
    done: () => (unmount(app), target.remove()),
  };
}

test('empty message: nothing in the layout', () => {
  const h = setup('');
  assert.equal(h.root(), null);
  assert.equal(h.hint(), null);
  assert.equal(h.target.childElementCount, 0);
  h.done();
});

test('a message is a Hint error (role alert)', () => {
  const h = setup("This isn't a YouTube or Vimeo link.");
  const hint = h.hint();
  assert.ok(h.root());
  assert.ok(hint);
  assert.match(hint.getAttribute('class'), /\bhint--error\b/);
  assert.equal(hint.getAttribute('role'), 'alert');
  assert.match(hint.textContent, /YouTube or Vimeo/);
  h.done();
});

test('ErrorRow uses the shared grow transition, flow-root, and reduced motion is 0', async () => {
  const src = read('src/editor/svelte/ErrorRow.svelte');
  assert.match(src, /transition:grow/);
  assert.match(src, /display: flow-root/);
  assert.match(src, /padding-top: var\(--space-2\)/);
  const realMatch = globalThis.matchMedia;
  try {
    const { grow, OPEN } = await import('../src/editor/lib/grow.js');
    const { cubicOut } = await import('svelte/easing');
    globalThis.matchMedia = () => ({ matches: false });
    const t = grow({ offsetHeight: 40 });
    assert.equal(t.duration, OPEN.duration * 1000);
    assert.equal(t.easing, cubicOut);
    assert.equal(t.css(0), 'height: 0px; overflow: hidden;');
    assert.equal(t.css(1), 'height: 40px; overflow: hidden;');
    globalThis.matchMedia = () => ({ matches: true });
    assert.deepEqual(grow({ offsetHeight: 40 }), { duration: 0 });
  } finally {
    globalThis.matchMedia = realMatch;
  }
});
