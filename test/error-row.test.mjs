// ErrorRow: nothing in the layout when the message is empty; a Hint (tone error, role alert)
// when it has one; the shared grow transition (lib/grow.js, --dur-base; 0 if reduced motion).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, document, load } from './helpers/dom.mjs';

// grow.js reads T from ui-tokens.js (styles/_tokens.scss?raw)

let mount;
let unmount;
let flushSync;
let ErrorRow;

before(async () => {
  ({ Component: ErrorRow, mount, unmount, flushSync } = await load('controls/ErrorRow.svelte'));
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
