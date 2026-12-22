import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, document, load } from '../helpers/dom.mjs';


let mount;
let unmount;
let flushSync;
let ErrorMessage;

before(async () => {
  ({ Component: ErrorMessage, mount, unmount, flushSync } = await load('controls/ErrorMessage.svelte'));
});

after(cleanup);

function setup(message = '') {
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(ErrorMessage, { target, props: { message } });
  flushSync();
  return {
    target,
    root: () => target.querySelector('.error-message'),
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
